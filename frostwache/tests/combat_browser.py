"""Hit reactions, axe chain, leap, jumping out of a moving car and snowed-in bodies."""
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

    # Bar and compass.
    assert run("!document.getElementById('compass')&&typeof Compass==='undefined'&&(redraw(.02,true),getComputedStyle($('help')).opacity==='0')")
    assert run("()=>{document.body.dataset.help='1';hud(true);const on=$('help').style.opacity;document.body.dataset.help='0';hud(true);return on==='1'&&$('help').style.opacity==='0';}")

    # Every zone bends the body its own way, stays finite and swings back.
    zones = run("""()=>{const out={};for(const z of ['head','chest','belly','armA','armB','legA','legB']){empty();const e=foe(0,4);e.hp=99;go(4);redraw(.02,true);const r=e.m.userData.rig;
      const see=()=>{redraw(1/60,true);return [r.torso.rotation.x,r.torso.rotation.y,r.head.rotation.x,r.hip.position.y];},a=see();Hurt.hit(e,z,0,1,1);let far=0;const peak=[0,0,0,0];
      for(let i=0;i<70;i++){go(1);const b=see();b.forEach((q,k)=>{if(!Number.isFinite(q))far=1e9;if(Math.abs(q-a[k])>Math.abs(peak[k]))peak[k]=q-a[k];});}
      go(290);redraw(1/60,true);out[z]={peak:peak.map(q=>+q.toFixed(2)),calm:!e.hurt};}return out;}""")
    print('Zones [torso pitch, twist, head pitch, hip]:', zones)
    assert all(z['calm'] for z in zones.values()), zones
    assert abs(zones['head']['peak'][2]) > .3 and abs(zones['armA']['peak'][1]) > .25 and zones['armA']['peak'][1] * zones['armB']['peak'][1] < 0, zones
    assert zones['legA']['peak'][3] < -.08 and zones['belly']['peak'][0] > .2, zones
    deaths = run("""()=>{const out={};for(const z of ['head','legA','belly','armB']){empty();const e=foe(0,4);go(2);kill(e);ragdoll(e,{x:0,y:1.3,z:3.4});Hurt.fell(e,z,0,1);go(90);out[z]=[...e.rag?.p||[]].every(Number.isFinite)&&!!e.rag;}return out;}""")
    assert all(deaths.values()), deaths
    run("()=>{empty();for(const [x,z] of [['head',-1.6],['armA',-.55],['belly',.5],['legA',1.6]]){const e=foe(z,3.5);e.hp=99;e.zone=x;}go(4);redraw(.02,true);for(const e of enemies)Hurt.hit(e,e.zone,0,1,1.2);for(let i=0;i<9;i++){go(1);redraw(1/60,true);}}")
    shot('hits')

    # Axe: three blows for a shambler, the third over the head; a chain breaks off after a pause.
    axe = run("""()=>{empty();open();swap('axe');player.made=[];player.chainEnd=0;const e=foe(0,1.5);const log=[];const at={x:player.x,z:player.z};
      for(let b=0;b<3;b++){const h=e.hp;player.cool=0;player.yaw=0;fire();const o=player.swing.over,s=player.swing.side;Object.assign(e,{x:at.x,z:at.z+1.5});go(55);Object.assign(player,at);log.push([h-Math.max(0,e.hp),!!o,s]);if(e.hp<=0)break;}
      player.chainEnd=0;player.cool=0;fire();return {log,dead:e.hp<=0,again:player.chain};}""")
    print('Axe:', axe)
    assert axe['log'] == [[1, False, 1], [1, False, -1], [1, True, 1]] and axe['dead'] and axe['again'] == 0, axe
    leap = run("""()=>{empty();open();player.swing=null;player.cool=0;player.yaw=0;const a=foe(0,3),b=foe(.9,3.2),x0=player.z;Climb.jump();go(6);const up=!!player.air;fire();const leap=player.swing?.leap,h=[a.hp,b.hp];
      const n=go(120,()=>player.swing?.hit);const hits=[h[0]-a.hp,h[1]-b.hp,!!b.down||b.hp<=0||!!a.down||a.hp<=0];go(80);return {up,leap,n,hits,z:player.z-x0,free:!player.swing&&player.cool<=0};}""")
    print('Leap:', leap)
    assert leap['up'] and leap['leap'] and leap['n'] > 0 and max(leap['hits'][:2]) == 3 and leap['z'] > 1 and leap['free'], leap

    # Out of the moving car: he rolls beside it, the car goes on and mows.
    bail = run("""()=>{empty();player.hp=100;const S=spec(car);let ok=false;
      for(let k=0;k<9000&&!ok;k++){const a=k*2.4,r=30+k*.05,x=Math.sin(a)*r,z=Math.cos(a)*r;ok=[0,5,10,15,20,25,30].every(d=>county.valid(x,z+d,3)&&!nearCar(x,z+d,car,3)&&Math.abs(ground(x,z+d)-ground(x,z))<1.5);if(ok)Object.assign(car,{x,z,yaw:0,vx:0,vz:13,speed:13,spin:0});}
      if(!ok)return null;driving=true;player.x=car.x;player.z=car.z;const e=spawn(car.x,car.z+13,'shambler');e.alert=false;e.speed=0;const z=car.z;enter();const out=!driving,rolls=player.dash>0,x0=player.x-car.x;let far=0;
      go(20);redraw(.02,true);window.mid=player.dash>0;go(300,()=>{far=Math.max(far,Math.hypot(player.x-car.x,player.z-car.z));return false;});
      return {out,rolls,side:Math.abs(x0)>S.hw,ran:car.z-z,dead:e.hp<=0,hp:player.hp,far,rest:Math.hypot(car.vx,car.vz),bail:player.bail,loose:car.loose,valid:county.valid(player.x,player.z,.3)};}""")
    print('Bail:', bail)
    assert bail and bail['out'] and bail['rolls'] and bail['side'] and bail['ran'] > 15 and bail['dead'] and 60 < bail['hp'] <= 100 and not bail['rest'] and not bail['bail'] and not bail['loose'] and bail['valid'], bail

    # Bodies: snow closes over them, then they are gone; nothing burns.
    run("()=>{empty();open();const e=foe(0,2.5);kill(e);ragdoll(e,{x:0,y:1.2,z:2});window.dead1=e;go(60*7.0|0);}")
    shot('body1')
    run("go(60*2.4|0)"); shot('body2')
    run("redraw(.02,true)")
    mid = run("[dead1.sink>0||dead1.dead,Materials.bury!==undefined,Materials.dissolve===undefined,enemies.includes(dead1)]")
    run("go(60*8)")
    assert mid[1] and mid[2] and mid[3] and run("Array.isArray(dead1.moundAt)") and run("!enemies.includes(dead1)"), mid

    assert not errors, errors
    browser.close()
print('Combat: zones, axe chain, leap, bail and burial passed.')
