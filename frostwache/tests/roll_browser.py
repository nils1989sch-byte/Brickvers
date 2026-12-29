"""The dodge roll: distance, protection, knocking over, guard rails, waiting shots and a smooth pose."""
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
    run("""()=>{window.requestAnimationFrame=()=>0;Horde.state.timer=1e9;mode='play';
      window.empty=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;};empty();
      window.go=(n,f)=>{for(let i=0;i<n;i++){spawnTimer=1e9;clock+=1/60;tick(1/60);f?.(i);}};
      window.put=(x,z,yaw)=>{Object.assign(player,{x,z,yaw,heading:yaw,hop:null,air:null,rest:0,dash:0,inv:0,vx:0,vz:0,hp:100,under:0,cool:0,reload:0,mag:30,crouch:false,low:0,after:null});county.up=null;county.openHouse=null;county.reveal(x,z,false);};
      window.open=()=>{for(let k=0;k<900;k++){const x=-910+(k%30)*2,z=-290+(k/30|0)*2;if([0,1,2,3,4,5,6].every(s=>county.valid(x,z+s,.6)&&!county.roomAt(x,z+s)&&!nearCar(x,z+s)))return put(x,z,0);}throw Error('no room');};}""")

    # Three to five metres where the stick points, then a pause; shots and jumps wait.
    r = run("()=>{open();const x=player.x,z=player.z;dodge();player.cool=0;fire();const s=player.shots;go(20);const mid=player.shots;go(24);return {d:player.z-z,side:player.x-x,early:mid-s,late:player.shots-s,over:rolling()};}")
    assert 3 < r['d'] < 5.2 and abs(r['side']) < .1 and r['early'] == 0 and r['late'] == 1 and r['over'] is None, r
    assert run("()=>{const was=player.dash;dodge();const wait=player.dash<=0;go(20);dodge();return wait&&player.dash>0;}")
    assert run("()=>{open();dodge();go(5);Climb.press();const no=!player.air;go(38);return no&&(!!player.air||!!player.hop);}")

    # Nobody bites while he rolls; small ones fall over, a brute stands.
    r = run("""()=>{open();const at=(x,k)=>{const e=spawn(player.x+x,player.z+2,k);e.alert=true;e.cool=-1;return e;};const a=at(.2,'shambler'),b=at(-.6,'brute');
      dodge();let hp=100;go(36,()=>hp=Math.min(hp,player.hp));const r={hp,a:!!a.down,b:!!b.down,live:a.hp>0};empty();return r;}""")
    assert r == {'hp': 100, 'a': True, 'b': False, 'live': True}, r

    # Under a guard rail, but not through a wall.
    r = run("""()=>{const rails=[];for(const b of county.blocks.values())for(const o of b.solid)if(o.gap)rails.push(o);let tried=0,through=0;
      for(const o of rails){if(tried>=12)break;const flat=o.w<o.d,n=flat?[1,0]:[0,1],q=(flat?o.w:o.d)+.7,x=o.x-n[0]*q,z=o.z-n[1]*q;
       const line=s=>{const a=x+n[0]*s,b=z+n[1]*s;return !nearCar(a,b)&&land(a,b)&&[...county.bucket(a,b,false)?.solid||[]].every(t=>t.gap||Math.abs(a-t.x)>t.w+.4||Math.abs(b-t.z)>t.d+.4);};
       if(!county.valid(x,z,.34)||![0,.5,1,1.5,2,2.5,3,3.5].every(line))continue;
       put(x,z,Math.atan2(n[0],n[1]));dodge();tried++;go(60);if((player.x-o.x)*n[0]+(player.z-o.z)*n[1]>.4&&county.valid(player.x,player.z,.3))through++;}
      return [rails.length,tried,through];}""")
    assert r[1] >= 6 and r[2] == r[1], r
    assert run("""()=>{const h=county.houses[0];let ok=0;for(let k=0;k<12;k++){const a=k*TAU/12,x=h.x+Math.sin(a)*11,z=h.z+Math.cos(a)*11;if(!county.valid(x,z,.4)||nearCar(x,z))continue;put(x,z,a+Math.PI);for(let n=0;n<4;n++){dodge();go(56);}if(!county.roomAt(player.x,player.z)&&!county.valid(player.x,player.z,.2))return false;ok++;}return ok>3;}""")

    run("v.paint=()=>{}") # the pose needs no picture
    # The pose: head, hands and feet move without a jump and never sink in, with
    # both kinds of weapon and also when he rolls away from where he aims.
    for gun, back in (('rifle', 0), ('axe', 0), ('rifle', 2.6)):
        r = run("""([g,back])=>{open();if(player.weapon!==g)swap(g);player.cool=0;if(back)pressed.add('KeyF');go(20);player.yaw=back;redraw(1,true);const R=v.hero.userData.rig,L=[R.head,R.arms[0].fore,R.arms[1].fore,R.legs[0].boot,R.legs[1].boot],q=new T.Vector3();
          const now=()=>{v.hero.updateMatrixWorld(true);return L.map(o=>{o.getWorldPosition(q);return [q.x-player.x,q.y-v.hero.position.y,q.z-player.z];});};
          let last=now(),jump=0,when=0,low=9,flip=false;const y0=last[0][1],aim=player.yaw;
          dodge();player.dodge={x:0,z:1};
          for(let i=0;i<60;i++){go(1);if(back)player.yaw=back;redraw(1/60,true);const n=now();n.forEach((a,k)=>{const g=Math.hypot(a[0]-last[k][0],a[1]-last[k][1],a[2]-last[k][2]);if(g>jump){jump=g;when=[k,i];}low=Math.min(low,a[1]);});if(n[0][1]<n[3][1])flip=true;last=n;}
          pressed.clear();return {jump,when,low,flip,up:last[0][1]/y0};}""", [gun, back])
        assert r['flip'] and r['jump'] < .5 and r['low'] > -.03 and .8 < r['up'] < 1.1, (gun, back, r)
        print(gun, back, {k: round(x, 2) if isinstance(x, float) else x for k, x in r.items()})
    assert not errors, errors
    print('Roll: distance, waiting shot and jump, protection, knocking over, rails, walls and pose passed.')
    browser.close()
