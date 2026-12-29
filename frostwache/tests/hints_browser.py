"""Hints at the thing itself, wandering zombies, an alarm against the sight of the player."""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://127.0.0.1:3000/')
SHOTS = os.environ.get('SHOTS')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1100, 'height': 620})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL + '?start=spiel&wetter=klar&zeit=13')
    page.wait_for_function("document.getElementById('loader').hidden", timeout=60000, polling=100)
    import time
    t0 = time.time()

    def run(*a):
        t = time.time(); r = page.evaluate(*a)
        if os.environ.get('TIMES'): print(round(t-t0, 1), round(time.time()-t, 1), a[0][:60].replace('\n', ' '), flush=True)
        return r

    def shot(name):
        if SHOTS:
            page.screenshot(path=f'{SHOTS}/{name}.png')

    run("""()=>{window.requestAnimationFrame=()=>0;Horde.state.timer=1e9;mode='play';player.inv=1e9;
      window.empty=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;};empty();
      window.go=n=>{for(let i=0;i<n;i++){spawnTimer=1e9;clock+=1/60;tick(1/60);}};
      window.look=()=>{hud(true);redraw(3,true);redraw(3,true);hud(true);};
      window.stand=(s,gap,ok=()=>true)=>{const S=s.spec||spec(s),u=Math.sin(s.yaw),w=Math.cos(s.yaw);
        for(const k of [1,-1]){const x=s.x+w*k*(S.hw+gap),z=s.z-u*k*(S.hw+gap);if(!county.valid(x,z,.33)||county.roomAt(x,z))continue;
          Object.assign(player,{x,z,vx:0,vz:0,hop:null,air:null,hp:100});county.up=null;county.openHouse=null;county.reveal(x,z,false);if(ok())return true;}return false;};
      window.act=()=>{const r=$('enter').getBoundingClientRect();return {hidden:$('enter').hidden,text:$('enter').innerText.replace(/\\s+/g,' ').trim(),x:r.left+r.width/2,y:r.bottom,h:r.height};};}""")

    # About a third of the wrecks can be searched, every one with an alarm among them.
    share = run("Parked.list.filter(Loot.full).length/Parked.list.length")
    assert .25 < share < .45, share
    assert run("Parked.list.every(s=>!Loot.armed(s)||Loot.full(s))")
    assert run("()=>{const s=Parked.list.find(s=>!Loot.full(s)&&stand(s,.5));return Loot.here()?.car!==s;}")

    # The hint: one word beside a small key, on the car, gone two steps away.
    assert run("()=>{const s=Parked.list.find(s=>Loot.full(s)&&stand(s,.45,()=>Loot.here()?.car===s&&hint()?.text==='Durchsuchen'));window.s1=s;look();return !!s;}")
    h = run("act()"); assert not h['hidden'] and h['text'] == 'E Durchsuchen' and h['h'] < 34, h
    at = run("()=>{const q=new T.Vector3(s1.x,s1.q.y+s1.spec.h,s1.z).project(v.camera);return [(q.x+1)*innerWidth/2,(1-q.y)*innerHeight/2];}")
    assert abs(at[0]-h['x']) < 130 and abs(at[1]-h['y']) < 130, (at, h)
    shot('hinweis')
    run("()=>{empty();const u=player.x-s1.x,w=player.z-s1.z,l=Math.hypot(u,w);player.x+=u/l*1.6;player.z+=w/l*1.6;look();}")
    assert run("$('enter').hidden||act().text!=='E Durchsuchen'"), run("act()")
    # A vehicle to drive: the hint waits until the player is beside it, E already works.
    assert run("()=>{const s=fleet.find(s=>stand(s,2.1,()=>reachable()===s&&caseLabel().startsWith('Einsteigen')&&!Loot.here()));window.f1=s;look();return !!s&&$('enter').hidden;}")
    assert run("()=>{stand(f1,.6);look();return act().text==='E Einsteigen';}"), run("act()")
    shot('einsteigen')

    # Throwing: circle and dots.
    run("()=>{player.frag=3;player.toss='frag';player.yaw=.8;}")
    page.keyboard.down('g'); page.wait_for_timeout(50); run("()=>{go(20);look();}"); shot('werfen'); page.keyboard.up('g'); run("go(200)")

    # Nobody in sight: they wander, stay near, stay calm, and stand now and then.
    r = run("""()=>{empty();const X=player.x+60,Z=player.z;for(let k=0;k<900&&enemies.length<14;k++){const a=k*2.4,r=46+k%30;spawn(player.x+Math.sin(a)*r,player.z+Math.cos(a)*r,'shambler');}
      const L=enemies.map(e=>({e,x:e.x,z:e.z,way:0,still:0}));
      for(let i=0;i<900;i++){const was=L.map(o=>[o.e.x,o.e.z]);go(1);L.forEach((o,k)=>{const d=Math.hypot(o.e.x-was[k][0],o.e.z-was[k][1]);o.way+=d;if(d<1e-4)o.still++;});}
      return L.map(o=>({way:o.way,off:Math.hypot(o.e.x-o.x,o.e.z-o.z),still:o.still/900,alert:o.e.alert}));}""")
    assert len(r) >= 10 and not any(o['alert'] for o in r), r
    assert sum(o['way'] > 2 for o in r) >= len(r)*.8 and max(o['off'] for o in r) < 32, r
    assert sum(o['still'] > .1 for o in r) >= len(r)*.5, r

    # The alarm: whoever sees the player goes for the player, the others for the car.
    r = run("""()=>{empty();const s=Parked.list.find(s=>Loot.armed(s)&&stand(s,14,()=>{
        for(let k=0;k<3;k++){const e=spawn(player.x+(k-1)*1.2,player.z+5,'shambler');if(e&&county.clearPath(e,player)){e.yaw=Math.PI;e.sees=1;}}
        for(let k=0;k<60&&enemies.length<6;k++){const a=k*2.4,x=s.x+Math.sin(a)*(26+k%9),z=s.z+Math.cos(a)*(26+k%9);if(Math.hypot(x-player.x,z-player.z)>27)spawn(x,z,'shambler');}
        const ok=enemies.filter(e=>e.sees).length===3&&enemies.length===6;if(!ok)empty();return ok;}));
      if(!s)return null;Loot.ring(s.x,s.z,60,14,s.spec.hl+.9,s);
      for(const e of enemies){e.d=Math.hypot(e.x-player.x,e.z-player.z);e.c=Math.hypot(e.x-s.x,e.z-s.z);}
      go(110);
      return enemies.map(e=>({sees:!!e.sees,alert:e.alert,noise:!!e.noise,near:e.d-Math.hypot(e.x-player.x,e.z-player.z),car:e.c-Math.hypot(e.x-s.x,e.z-s.z)}));}""")
    assert r, 'no place found'
    for o in r:
        assert o['alert'], r
        assert (not o['noise'] and o['near'] > .8) if o['sees'] else o['noise'], r
    assert sum(o['car'] for o in r if not o['sees']) > 1, r

    if SHOTS:
        for kind in ('ps', 'xbox'):
            run("()=>{mode='pause';localStorage.setItem('frostwache.controls','%s');Controls.show(true)}" % kind); shot('steuerung-' + kind); run("Controls.close()")
    assert not errors, errors
    print('Hints at the thing, a third of the wrecks to search, wandering zombies, alarm and sight passed.')
    browser.close()
