"""Voices of the infected, their different walks, and the axe in both hands, in a real browser."""
import json
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,
                                args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page(viewport={'width': 480, 'height': 300})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' or 'Ton fehlt' in m.text else None)
    page.goto(os.environ.get('URL', 'http://127.0.0.1:3000/') + '?start=spiel&quality=low')
    page.wait_for_function("typeof mode!=='undefined'&&mode==='ready'", timeout=60000, polling=100)
    page.evaluate("()=>{window.requestAnimationFrame=()=>0;spawnTimer=1e9;Horde.state.timer=1e9;enemies.length=0;mode='play';sound.unlock();}")
    page.wait_for_function("sound.records?.size===39", timeout=20000, polling=100)
    length = page.evaluate("sound.records.get('crowd').duration")
    assert length > 29.85, f'the loop needs its overlap: {length}'

    run = lambda js: json.loads(page.evaluate('()=>JSON.stringify((' + js + ')())'))
    # Neighbours walk differently, at their own rhythm.
    gaits = run('''()=>{Object.assign(player,{x:-918,z:-275,yaw:0,inv:1e9,light:false});county.up=null;const out=[];
      for(let i=0;i<8;i++){const n=enemies.length;spawn(-918+(i%4)*1.5-2,-268+(i>>2)*2,'shambler');if(enemies[n])out.push([enemies[n].gait.name,enemies[n].gait.rate]);}return out;}''')
    assert len(gaits) == 8 and len({g[0] for g in gaits}) >= 7 and len({round(g[1], 2) for g in gaits}) >= 5, gaits

    # What leaves the speakers: only voices, the breeze is taken out.
    page.evaluate('''()=>{sound.outdoor.gain.cancelScheduledValues(0);for(const b of sound.breeze)b.src.stop();sound.loops.get('winter')?.src.stop();
      window.ear=sound.ctx.createAnalyser();ear.fftSize=8192;sound.outdoor.connect(ear);sound._source=()=>null;
      window.hear=()=>{const a=new Float32Array(8192);ear.getFloatTimeDomainData(a);return Math.sqrt(a.reduce((s,x)=>s+x*x,0)/8192);};}''')

    def listen(seconds, level):
        page.evaluate(f'Voices.level={level}')
        loud = 0
        for _ in range(int(seconds * 10)):
            page.evaluate("()=>{for(const e of enemies){e.alert=true;}Voices.update(.1)}")
            page.wait_for_timeout(100)
            loud = max(loud, page.evaluate('hear()'))
        return loud
    page.wait_for_timeout(1500)
    page.evaluate('Voices.calls=0')
    on = listen(6, 1)
    calls = page.evaluate('Voices.calls')
    assert on > .004 and 2 <= calls <= 30, (on, calls)
    assert page.evaluate('sound.speaking') <= 7
    listen(5, 0)
    page.wait_for_timeout(1500)
    off = page.evaluate('hear()')
    assert off < on * .2, (on, off)

    # Close is loud, far is faint, and a voice swells while its owner comes nearer.
    near = run('''()=>{const l=[1,3,6,10,15,25,40].map(Voices.loud);const e={x:player.x+18,z:player.z,kind:'shambler'};let src=null;const real=sound.voice.bind(sound);sound.voice=(...a)=>src=real(...a);
      sound.speaking=0;Voices.level=1;Voices.say(e,'hunt');sound.voice=real;const a=src.mix.gain.value;e.x=player.x+2;const keep=enemies.splice(0);window.swell=src;window.was=a;Voices.update(.05);enemies.push(...keep);return l;}''')
    assert all(a > b for a, b in zip(near, near[1:])) and near[1] > near[3] * 3.5 and near[0] > near[4] * 10 and near[-1] == 0, near
    page.wait_for_function('swell.mix.gain.value>was*5', timeout=5000)

    # Both hands stay on the shaft: at rest, running, crouched and all through a blow.
    grip = run('''()=>{Voices.level=0;enemies.length=0;swap('axe');v.settle(v.hero,player.x,player.z,0);
      const r=v.hero.userData.rig,axe=v.hero.userData.guns.axe,P=new T.Vector3(),out={};
      const off=mo=>{v.hero.userData.weapon('axe');v.hero.userData.animate(1,mo.pace?1:0,0,0,{axe:1,time:2,...mo});v.hero.updateMatrixWorld(true);
        return Math.max(...r.arms.map(a=>{const l=a.h.clone().sub(a.e);l.multiplyScalar((l.length()+.07)/l.length());P.copy(l);a.fore.localToWorld(P);axe.worldToLocal(P);return Math.max(Math.hypot(P.x,P.y),Math.abs(P.z)-.46);}));};
      out.rest=off({});out.run=off({pace:6});out.low=off({low:1});out.blow=0;
      for(const side of [1,-1])for(let k=0;k<=1;k+=.02)out.blow=Math.max(out.blow,off({swing:{k,side}}));
      v.hero.userData.weapon('rifle');v.hero.userData.animate(1,0,0,0,{});out.gun=Math.max(...r.arms.map(a=>a.sleeve.quaternion.angleTo(new T.Quaternion())+a.fore.quaternion.angleTo(new T.Quaternion())));return out;}''')
    assert max(grip['rest'], grip['run'], grip['low']) < .02 and grip['blow'] < .1 and grip['gun'] < 1e-6, grip

    # The crowd of the horde mode is heard as a whole.
    mass = run('''()=>{Voices.level=1;Swarm.adapt=false;Swarm.start(400);mode='play';for(let i=0;i<30*8;i++){Swarm.step(1/30);player.hp=100;}
      const c=Swarm.around(player,34);for(let i=0;i<5;i++)Voices.update(.4);return [c.n,c.sum,!!sound.mass];}''')
    assert mass[0] > 10 and mass[2], mass
    assert not errors, errors
    print('Voices, walks and axe grip passed:', {'loud': round(on, 3), 'off': round(off, 4), 'calls': calls, 'mass': mass}, grip)
    browser.close()
