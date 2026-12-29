"""The leaper: every model jumps, the roll evades, shots stop him, the grip is broken by quick presses."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 480, 'height': 300})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ.get('URL', 'http://127.0.0.1:3000/') + '?start=spiel&wetter=klar&zeit=13')
    page.wait_for_function("document.getElementById('loader').hidden", timeout=60000, polling=100)
    run = page.evaluate
    run("""()=>{window.requestAnimationFrame=()=>0;Horde.state.timer=1e9;mode='play';v.paint=()=>{};
      let O=null;for(let k=0;k<3000&&!O;k++){const x=-925+(k%50)*2,z=-345+(k/50|0)*3;let ok=true;for(let i=-13;i<=13&&ok;i+=2)for(let j=-13;j<=13;j+=2)if(!county.valid(x+i,z+j,.7)||county.roomAt(x+i,z+j)){ok=false;break;}if(ok)O=[x,z];}window.O=O;
      window.empty=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;Ragdoll.clear();Leaper.clear();};
      window.put=()=>{empty();Object.assign(player,{x:O[0],z:O[1],yaw:0,heading:0,hop:null,air:null,rest:0,dash:0,inv:0,vx:0,vz:0,hp:100,cool:0,reload:0,mag:30,crouch:false,low:0,after:null});county.up=null;county.openHouse=null;county.reveal(O[0],O[1],false);};
      window.go=(n,f)=>{for(let i=0;i<n;i++){spawnTimer=1e9;clock+=1/60;tick(1/120);tick(1/120);redraw(1/60);if(f?.(i))return i;}return n;};
      window.foe=(x,z,who)=>{const was=Zombie.pick;if(who!=null)Zombie.pick=()=>who;const e=spawn(player.x+x,player.z+z,'leaper');Zombie.pick=was;e.alert=true;return e;};
      window.catchMe=who=>{put();const e=foe(0,4.6,who);Leaper.jump(e);go(70,()=>Leaper.held);return e;};
      window.free=()=>go(400,i=>{if(i%7===0)Leaper.mash();return !Leaper.held&&!enemies.some(e=>e.leap);});}""")

    # On his own: he hurries, screams and jumps; never two at once.
    r = run("""()=>{put();for(const x of [-2,0,2])foe(x,9);let most=0,jumps=0,cry=0;const say=Voices.say;Voices.say=(e,m)=>{if(m==='leap')cry++;return say(e,m);};
      const seen=new Set();go(300,()=>{const n=enemies.filter(e=>e.leap?.k==='fly');most=Math.max(most,n.length);for(const e of n)seen.add(e);if(Leaper.held)Leaper.mash();player.hp=100;});Voices.say=say;return {most,jumps:seen.size,cry};}""")
    assert r['most'] == 1 and r['jumps'] >= 1 and r['cry'] >= r['jumps'], r

    # All ten models: caught, shaken off by quick presses, tumbled and up again.
    names = run("Zombie.names")
    for who, name in enumerate(names):
        r = run("""who=>{const e=catchMe(who),held=!!Leaper.held;let bad=0,low=9;const q=new THREE.Vector3();go(60);
          const y0=county.walkY(player.x,player.z);e.m.updateMatrixWorld(true);e.m.traverse(o=>{if(!Number.isFinite(o.matrixWorld.elements[12]))bad++;});
          const hurt=player.hp,t=free();e.m.traverse(o=>{if(!Number.isFinite(o.matrixWorld.elements[12]))bad++;});
          return {held,bad,hurt,t,hp:e.hp,rag:!!e.rag,y:Math.abs(e.m.position.y-county.walkY(e.x,e.z)),d:Math.hypot(e.x-player.x,e.z-player.z),alive:player.hp,free:!Leaper.held&&!e.leap&&enemies.includes(e)};}""", who)
        assert r['held'] and not r['bad'] and 80 < r['hurt'] < 100 and r['alive'] > 60, (name, r)
        assert r['free'] and not r['rag'] and r['hp'] >= 1 and r['y'] < .5 and r['d'] > 1, (name, r)

    # The roll evades, he tumbles differently every time and comes back.
    r = run("""()=>{const out=[];for(let k=0;k<5;k++){put();const e=foe(0,4.6);Leaper.jump(e);let fell=false,held=false;go(400,i=>{if(i===24){player.dodge=null;pressed.add('KeyD');dodge();pressed.clear();}held||=!!Leaper.held;fell||=e.leap?.k==='fall';if(e.leap?.k==='rise'&&!out[k])out[k]=[e.x-O[0],e.z-O[1]];return i>60&&!e.leap;});if(!fell||held||e.leap)return 'round '+k+[fell,held,!!e.leap];}return out;}""")
    assert isinstance(r, list) and len(r) == 5 and len({(round(a, 1), round(b, 1)) for a, b in r}) >= 4, r

    # Shot in the air he drops as a body with his own speed.
    r = run("""()=>{put();const e=foe(0,4.8);Leaper.jump(e);go(24);const z=e.z;e.hp=1;player.yaw=0;player.cool=0;fire();const dead=e.hp<=0&&!!e.rag;go(40);return {dead,leap:!!e.leap,moved:z-e.rag.p[2],held:!!Leaper.held};}""")
    assert r['dead'] and not r['leap'] and not r['held'] and r['moved'] > .3, r

    # Pinned: nothing else works, others keep away, doing nothing is deadly.
    r = run("""()=>{const e=catchMe();const o=foe(1.2,.6);o.kind='shambler';const s=player.shots,x=player.x;player.cool=0;fire();dodge();enter();swap();crouch();go(50);
      const d=Math.hypot(o.x-player.x,o.z-player.z),busy=player.shots===s&&!(player.dash>0)&&player.weapon==='rifle'&&!player.crouch;go(1200,()=>mode!=='play');const m=mode;mode='ready';$('overlay').hidden=true;return {d,busy,m};}""")
    assert r['d'] > 1.7 and r['busy'] and r['m'] == 'dead', r

    # Real input: keys, and the stick chooses where he flies. The kick makes room.
    run("()=>{mode='play';catchMe();window.o1=foe(1.9,1.2);o1.kind='shambler';go(30);window.E1=enemies[0];}")
    page.keyboard.down('d')
    for _ in range(12):
        page.keyboard.press('e')
        run("go(5)")
    r = run("()=>{go(20);const d=[E1.x-player.x,E1.z-player.z],w=[Math.cos(v.yaw),-Math.sin(v.yaw)];return {along:d[0]*w[0]+d[1]*w[1],down:!!o1.down||o1.stagger>0,shots:player.shots};}")
    page.keyboard.up('d')
    assert r['along'] > .8 and r['down'], r

    # A tap anywhere counts as a press and does not shoot; the axe holds him off too.
    run("()=>{put();swap('axe');const e=foe(0,4.6);Leaper.jump(e);go(70,()=>Leaper.held);go(30);}")
    before = run("Leaper.grip.want")
    page.mouse.click(240, 60)
    assert run("Leaper.grip.want") > before and run("!player.swing")
    r = run("()=>{free();redraw(1/60);let bad=0;v.hero.traverse(o=>{if(!Number.isFinite(o.matrixWorld.elements[12]))bad++;});swap('rifle');return [bad,!!Leaper.held,document.getElementById('mash').hidden];}")
    assert r == [0, False, True], r

    # Not from a car, indoors or up on a roof.
    r = run("""()=>{const quiet=f=>{put();foe(0,6);foe(1,8);f();let n=0;go(200,()=>{n+=enemies.some(e=>e.leap);player.hp=100;});return n;};
      const a=quiet(()=>{driving=true;car.x=player.x;car.z=player.z;car.speed=0;});driving=false;const h=county.houses[0];
      const b=quiet(()=>{const x=h.x,z=h.z;const e=enemies.slice();Object.assign(player,{x,z});for(const q of e){q.x=x;q.z=z+6;}});return [a,b];}""")
    assert r == [0, 0], r

    # Every horde brings two of them, of different models.
    r = run("()=>{put();const ok=Horde.start();const l=enemies.filter(e=>e.kind==='leaper');const n=[ok,l.length];Horde.reset();empty();return n;}")
    assert r[0] and r[1] in (2, 3), r
    assert not errors, errors
    browser.close()
print('Leaper: every model, scream, roll, tumble, shot in the air, grip, keys, tap, axe, kick, death, car, house and horde passed.')
