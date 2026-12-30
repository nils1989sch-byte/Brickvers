"""Desktop smoke test for the game served at localhost:3000.
Use GPU=1 on a WebGPU Chromium build to also require the WGSL passes.
"""
import os
from playwright.sync_api import sync_playwright

def run(page, gpu):
    errors=[]
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('console', lambda m:errors.append(m.text) if m.type=='error' or
            'rendering failed' in m.text or 'INVALID_OPERATION' in m.text else None)
    page.add_init_script('''{
        const raf=window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame=f=>f.name==='frame'?0:raf(f);
    }''')
    page.goto('http://127.0.0.1:3000/?start=spiel')
    page.wait_for_function("mode==='ready'",timeout=50000,polling=100)

    def verify():
        if gpu:
            page.wait_for_function('v.gpu&&v.gpu.ready&&!v.gpu.pending&&!v.gpu.lost',timeout=30000,polling=100)
        assert page.evaluate('''v.camera.isOrthographicCamera &&
            v.camera.getWorldDirection(new T.Vector3()).distanceTo(
            new T.Vector3(-1,-1,-1).normalize())<1.e-6''')
        assert not errors,errors

    def advance(count):
        page.evaluate('''n=>{
            for(let i=0;i<n;++i){clock+=1/120;tick(1/120)}
            redraw(.01,true)
        }''',count)
        verify()
        print(page.evaluate("({mode,driving,location:district(car.x,car.z),x:car.x,z:car.z,held:[...pressed]})"))

    verify()
    print('Graphics', page.evaluate("v.gpu?'WebGPU and WebGL':'WebGL'"))
    # A new game opens inside the hut by the jeep, at the widest zoom,
    # with every zombie beyond the edge of the view (checked with Three's projection).
    start=page.evaluate('''(()=>{
        const h=county.roomAt(player.x,player.z);
        const shown=enemies.filter(e=>{
            for(const top of [0,1.9]){
                const q=new T.Vector3(e.x,county.walkY(e.x,e.z)+top,e.z).project(v.camera);
                if(Math.abs(q.x)<1&&Math.abs(q.y)<1)return true;
            }
            return false;
        }).length;
        return {home:!!h&&h===county.openHouse&&h===county.hut.home,zoom:v.zoom,far:ZOOM_FAR,
            car:dist(player,car),zombies:enemies.length,shown,mag:player.mag,hud:$('ammo').textContent};
    })()''')
    print('Start',start)
    assert start['home'] and start['zoom']==start['far'] and start['car']<16 and start['zombies']>=4
    assert start['shown']==0 and start['mag']==30 and start['hud']=='30'
    # The rest runs on Main Street with the pickup, between two street lamps.
    page.evaluate('homeStart=false;reset();homeStart=true')
    advance(0)
    # Render the flake mesh in isolation. Valid shader code alone cannot catch
    # a flipped winding that silently removes every particle in the GL fallback.
    particles=page.evaluate('''()=>{
        const s=new T.Scene(),r=v.renderer,c=v.camera;
        const flakes=new SnowGL(s,true);
        const rt=new T.WebGLRenderTarget(480,300);
        const frame=t=>{
            flakes.update(v,t,false);
            flakes.uniforms.screen.value.set(480,300,300/v.frameHeight,1);
            r.setRenderTarget(rt);
            r.render(s,c);
            const bytes=new Uint8Array(480*300*4);
            r.readRenderTargetPixels(rt,0,0,480,300,bytes);r.setRenderTarget(null);
            return bytes.filter((_,idx)=>!(idx%4));
        };
        const a=frame(0),b=frame(.21);
        const count=a.reduce((n,x)=>n+(x>10),0);
        const changed=b.reduce((n,x,i)=>n+(Math.abs(x-a[i])>10),0);
        s.children[0].material.dispose();flakes.geometry.dispose();rt.dispose();
        return {count,changed};
    }''')
    print('Visible and moving snow pixels',particles)
    assert 500 < particles['count'] < 50000 and particles['changed'] > particles['count']*.6
    assert page.evaluate('''v.localLights.poles.concat(v.localLights.heads)
        .every(l=>l.castShadow&&l.shadow.map&&l.intensity>0)''')
    if gpu:
        assert page.evaluate('v.gpu.weather.n>0')
    assert page.evaluate('''v.localLights.hand.intensity>0&&v.localLights.hand.shadow.map!==null
        && v.hero.userData.flashlight.visible''')
    page.keyboard.press('t')
    advance(0)
    assert page.evaluate("!player.light&&!v.hero.userData.flashlight.visible&&v.localLights.hand.intensity===0")
    page.keyboard.press('t')
    page.evaluate("player.x=0;player.z=-6.22")
    page.keyboard.press('e')
    page.evaluate('redraw(.3)')
    assert page.evaluate('''county.fade&&county.fade.k>.1&&county.fade.k<.9
        && county.fade.h.inside.visible && county.fade.h.outside.visible''')
    advance(100)
    assert page.evaluate('''(()=>{
        const h=county.openHouse;
        return h && h.inside.visible && !h.outside.visible && v.frameHeight<19.5*v.zoom*.75
            && v.hero.position.y===h.floor && sound.indoors && v.flakes.uniforms.shelter.value.w===roomCode(h)
            && v.localLights.hand.intensity>0 && v.cutaway.w===roomCode(h)
            && h.inside.children.some(o=>o.castShadow&&!o.material.colorWrite);
    })()''')
    page.keyboard.press('e')
    page.evaluate('redraw(.3)')
    assert page.evaluate('''county.fade&&county.fade.k>.1&&county.fade.k<.9
        && county.fade.h.inside.visible && county.fade.h.outside.visible''')
    advance(100)
    assert page.evaluate('!county.openHouse&&!sound.indoors&&!v.cutaway.w')
    page.evaluate("player.x=-2.7;player.z=2.55;player.yaw=-1.78")
    print('Flashlight, house, shadow walls, cutaway and exit passed.')
    page.keyboard.press('v')
    page.keyboard.press('v')
    advance(0)
    assert page.evaluate('v.zoom===ZOOM_NEAR&&v.frameHeight<19.5')
    page.keyboard.press('e')
    assert page.evaluate("driving&&mode==='play'")
    # The route check is about driving: a zombie on the road would cost speed.
    page.evaluate("for(const e of enemies){v.scene.remove(e.m)}enemies.length=0;spawnTimer=1e9;Horde.state.timer=1e9")
    page.keyboard.down('w')
    advance(1176)
    assert page.evaluate("v.localLights.hand.intensity===0")
    assert page.evaluate("bridge(car.x,car.z)&&v.snow.tiles.size>20")
    page.keyboard.press('m')
    page.keyboard.up('w')
    assert page.evaluate("mode==='map'&&pressed.size===0")
    # Hologram first, then the flat map (both are offered in the settings).
    assert page.evaluate("Holo.open&&$('overlay').hidden&&document.querySelectorAll('.holo-labels>div').length>20")
    page.evaluate("for(let i=0;i<30;i++)Holo.update(.05)")
    page.mouse.click(300,220)
    assert page.evaluate('target!==null')
    page.keyboard.press('Escape')
    assert page.evaluate("mode==='play'&&!Holo.open&&$('holo').hidden")
    page.evaluate("target=null;Holo.on=false")
    page.keyboard.press('m')
    page.locator('#county').click(position={'x':120,'y':210})
    assert page.evaluate('target!==null')
    page.evaluate("Holo.on=true")
    page.keyboard.press('Escape')
    page.keyboard.down('w')
    advance(1600)
    page.keyboard.up('w')
    assert page.evaluate("district(car.x,car.z)==='Cape Haven'")
    page.keyboard.down('Space')
    advance(210)
    page.keyboard.up('Space')
    page.keyboard.press('e')
    assert page.evaluate('!driving')
    # No backpack any more: B does nothing. Thirty rounds, then a reload (R or automatic).
    page.keyboard.press('b')
    assert page.evaluate("mode==='play'")
    page.mouse.click(125,323)
    assert page.evaluate("player.shots===1&&mode==='play'&&player.mag===29")
    page.keyboard.press('r')
    advance(0)
    assert page.evaluate("player.reload>0&&$('mag').classList.contains('loading')")
    advance(200)
    assert page.evaluate("player.reload===0&&player.mag===30&&$('ammo').textContent==='30'")
    page.evaluate("for(let i=0;i<40;i++){player.cool=0;fire()}")
    assert page.evaluate("player.shots===31&&player.mag===0&&player.reload>0")
    advance(200)
    assert page.evaluate("player.mag===30")
    page.keyboard.press('p')
    assert page.evaluate("mode==='pause'&&$('overlay').hidden===false")
    verify()
    print('Desktop controls and isometric drive through Pinebrook to Cape Haven passed.')

if __name__=='__main__':
    gpu=os.getenv('GPU')=='1'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
            args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']
            +(['--enable-unsafe-webgpu'] if gpu else []))
        run(browser.new_page(viewport={'width':960,'height':600}),gpu)
        browser.close()
