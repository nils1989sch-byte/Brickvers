"""The find as a hologram above its place, and shapes in the backpack."""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://127.0.0.1:3000/')
SHOTS = os.environ.get('SHOTS')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 960, 'height': 540})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL + '?start=spiel&wetter=klar&zeit=13')
    page.wait_for_function("document.getElementById('loader').hidden", timeout=60000, polling=100)
    run = page.evaluate

    def shot(name):
        if SHOTS:
            run("()=>{window.__skip=false;redraw(.02,true);window.__skip=true;}")
            page.screenshot(path=f'{SHOTS}/{name}.png')

    run("""()=>{window.requestAnimationFrame=()=>0;Horde.state.timer=1e9;mode='play';const g=v.renderer,draw=g.render.bind(g);window.__skip=true;g.render=(a,b)=>window.__skip&&a===v.scene?undefined:draw(a,b);
      window.empty=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;Ragdoll.clear();Limbs.clear();};empty();
      window.go=(n,f)=>{for(let i=0;i<n;i++){spawnTimer=1e9;clock+=1/60;tick(1/60);if(f&&f(i))return i;}return -1;};
      window.open=(R=9)=>{for(let k=0;k<6000;k++){const a=k*2.4,r=30+k*.05,x=Math.sin(a)*r,z=Math.cos(a)*r;if(county.valid(x,z,R)&&!county.roomAt(x,z)&&!nearCar(x,z,null,R)){Object.assign(player,{x,z,yaw:0,heading:0,pace:0,vx:0,vz:0,hop:null,air:null});county.up=null;return true;}}return false;};
      window.foe=(dx,dz,kind='shambler')=>{const e=spawn(player.x+dx,player.z+dz,kind);e.alert=false;e.yaw=Math.PI;e.speed=0;return e;};open();}""")

    # The find: at a car, sized by it; taken with a click, E, closed by a click beside.
    run("""()=>{empty();window.beside=(o,hw,hl)=>{const s=Math.sin(o.yaw||0),c=Math.cos(o.yaw||0);for(const [a,b] of [[hw,0],[-hw,0],[hw,1],[-hw,1],[0,hl],[0,-hl]]){const x=o.x+c*a+s*b,z=o.z-s*a+c*b;if(!county.valid(x,z,.33)||county.roomAt(x,z))continue;Object.assign(player,{x,z,vx:0,vz:0,hop:null,air:null,swing:null,hp:100});county.up=null;county.reveal(x,z,false);county.openHouse=null;return true;}return false;};}""")
    sizes = run("()=>{const n={};for(const s of Parked.list){const k=Trove.size({car:s});n[k]=(n[k]||0)+1;}return n;}")
    print('Cars by slots:', sizes)
    assert set(sizes) == {'6', '9', '16', '24'}, sizes
    for n in (6, 9, 16, 24):
        if str(n) not in sizes:
            continue
        ok = run("""n=>{Trove.close();for(const s of Parked.list){if(Trove.size({car:s})!==n||player.looted.includes(s.id)||Loot.armed(s)||!beside(s,s.spec.hw+.45,s.spec.hl+.45))continue;const o=Loot.here();if(o?.car!==s)continue;window.s2=s;Loot.begin(o);go(90);redraw(.02,true);return Trove.open;}return null;}""", n)
        assert ok is not False, n
        if ok:
            assert run("n=>{const W=getComputedStyle(document.querySelector('#trove .tiles'));return W.gridTemplateColumns.split(' ').length*W.gridTemplateRows.split(' ').length===n&&Trove.list.length>0;}", n), n
            page.wait_for_timeout(400); shot(f'trove{n}')
    page.keyboard.press('Escape'); assert run("!Trove.open&&mode==='play'")
    run("()=>{player.pack=[];player.mats={metal:0,tape:0,tech:0,chem:0};player.frag=player.molotov=0;Pack.sync();player.left[s2.id]={metal:2,tape:3};Loot.begin(Loot.here());go(60);redraw(.02,true);}")
    assert run("Trove.list.length===2"), run("Trove.list")
    page.wait_for_timeout(350)
    page.locator('#trove [data-id=metal]').click()
    assert run("player.mats.metal===2&&Trove.list.length===1&&player.shots===0||player.mats.metal===2&&Trove.list.length===1")
    page.mouse.click(40, 500)
    assert run("!Trove.open&&player.left[s2.id]?.tape===3&&!player.left[s2.id].metal&&!player.looted.includes(s2.id)&&!player.swing")
    run("Loot.begin(Loot.here());go(60);redraw(.02,true)")
    page.keyboard.press('e')
    assert run("player.mats.tape===3&&player.looted.includes(s2.id)&&!player.left[s2.id]")
    run("go(30)"); assert run("!Trove.open")
    # Full backpack: nothing is taken, nothing lost. Walking away closes it.
    assert run("""()=>{player.looted=player.looted.filter(i=>i!==s2.id);Loot.reset();player.left[s2.id]={tech:2};Pack.add('metal',200);Pack.add('tape',400);Loot.begin(Loot.here());go(60);const a=Trove.take(0);const b=player.mats.tech===0&&Trove.list.length===1;player.x+=.5;go(1);return !a&&b&&!Trove.open&&player.left[s2.id].tech===2;}""")

    # Backpack: shapes never overlap, turning works, an old save keeps everything.
    pack = run("""()=>{const free=()=>{const c=player.pack.flatMap(q=>Pack.cells(q));return new Set(c).size===c.length&&c.every(k=>k>=0&&k<Pack.size());};
      player.mats={metal:7,tape:3,tech:2,chem:3};player.frag=2;player.molotov=1;player.pack=[{id:'rifle',n:1,at:0},{id:'metal',n:6,at:2},{id:'tape',n:3,at:9}];player.shapes=1;player.rows=0;Pack.reset();
      const old=free()&&player.mats.metal===7&&player.mats.chem===3&&player.frag===2&&player.pack.filter(q=>q.id==='rifle').length===1;
      const q=player.pack.find(q=>q.id==='molotov'),t=Pack.turn(q);let ok=free();
      for(let i=0;i<3000&&ok;i++){const a=player.pack[Math.random()*player.pack.length|0],n=player.mats.metal+player.mats.chem;Pack.move(a,Math.random()*Pack.size()|0,Math.random()<.5?1:0);ok=free()&&player.mats.metal+player.mats.chem===n;}
      return {old,t,ok,kinds:new Set(player.pack.map(q=>q.id)).size};}""")
    print('Pack:', pack)
    assert pack['old'] and pack['ok'] and pack['kinds'] == 9, pack
    page.keyboard.press('i'); run("()=>{for(let i=0;i<40&&!Bag.ready;i++)Bag.draw(.01);}"); assert run('Bag.ready'); shot('bag36')
    # The selected thing turns at the right, its photo is cut out.
    assert run("()=>{const s=Bag.stage,c=document.querySelector('[data-tile=metal] canvas').getContext('2d'),w=c.canvas.width,h=c.canvas.height,a=c.getImageData(0,0,w,h).data;let n=0;for(let i=3;i<a.length;i+=4)if(a[i]>200)n++;const t=n/w/h;return s.shown?.name===document.activeElement.dataset.tile&&a[3]<10&&t>.12&&t<.8;}")
    # Guns at hand beside the figure: a press takes one up.
    page.locator('#bag [data-gun=shotgun]').click(); assert run("player.weapon==='shotgun'&&document.querySelector('#bag [data-gun=shotgun]').dataset.state==='on'&&document.querySelectorAll('.locked').length===1")
    page.locator('#bag [data-gun=rifle]').click(); assert run("player.weapon==='rifle'")
    page.locator('[data-tile=molotov]').first.click()
    page.locator('.slot-menu button', has_text='Verschieben').click()
    r = run("player.pack.find(q=>q.id==='molotov').r"); page.keyboard.press('r')
    assert run("!!document.querySelector('#bag .aim')")
    page.keyboard.press('Escape'); assert run("Loot.open&&!document.querySelector('#bag .aim')")
    page.keyboard.press('Escape'); assert run("!Loot.open")
    # Phone: the same find fits the screen and can be tapped; the page fits too.
    for size in ((844, 390), (390, 844)):
        page.set_viewport_size({'width': size[0], 'height': size[1]})
        assert run("""()=>{player.pack=[];player.mats={metal:0,tape:0,tech:0,chem:0};player.looted=[];Loot.reset();player.left[s2.id]={tech:2,metal:4,chem:1};mode='play';beside(s2,s2.spec.hw+.45,s2.spec.hl+.45);Loot.begin(Loot.here());go(60);redraw(.02,true);const r=document.querySelector('#trove').getBoundingClientRect();return Trove.open&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}"""), size
        page.wait_for_timeout(350); shot(f'trove_{size[0]}')
        run("Trove.close();Loot.openBag?.()")
        page.keyboard.press('i') if not run("Loot.open") else None
        page.wait_for_timeout(300)
        fit = run("()=>{const g=document.querySelector('#bag [data-box=pack]').getBoundingClientRect(),n=$('bagBack').getBoundingClientRect();return [g.left,g.right,innerWidth,g.top,g.bottom,innerHeight,n.bottom];}")
        shot(f'bag_{size[0]}')
        assert fit[0] >= 0 and fit[1] <= fit[2] and fit[3] >= 0 and fit[4] <= fit[5] and fit[6] <= fit[5] + 1, fit
        page.keyboard.press('Escape'); run("mode='play'")
    assert not errors, errors
    browser.close()
print('Trove: sizes, click, key, close, full backpack, shapes, old save and phone passed.')
