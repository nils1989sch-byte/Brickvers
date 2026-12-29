"""Searching, building, the inventory page, car alarm, screamer and torn limbs with real input."""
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
            page.screenshot(path=f'{SHOTS}/{name}.png')

    # Time only moves when the test says so.
    run("""()=>{window.requestAnimationFrame=()=>0;Horde.state.timer=1e9;mode='play';
      window.empty=()=>{for(const e of enemies)v.scene.remove(e.m);enemies.length=0;};empty();
      window.go=n=>{for(let i=0;i<n;i++){spawnTimer=1e9;clock+=1/60;tick(1/60);}};
      window.beside=(o,hw,hl)=>{const home=o.wreck?null:o.home||null;const s=Math.sin(o.yaw||0),c=Math.cos(o.yaw||0);
        for(const [a,b] of [[hw,0],[-hw,0],[hw,1],[-hw,1],[hw,-1],[-hw,-1],[0,hl],[0,-hl]]){const x=o.x+c*a+s*b,z=o.z-s*a+c*b;
          if(!county.valid(x,z,.33)||(county.roomAt(x,z)||null)!==home)continue;Object.assign(player,{x,z,vx:0,vz:0,hop:null,air:null});county.up=null;county.reveal(x,z,false);if(!home)county.openHouse=null;return true;}return false;};}""")
    counts = run("""()=>{const by={};for(const s of Loot.spots)by[s.kind]=(by[s.kind]||0)+1;by.car=Parked.list.length;by.alarm=Parked.list.filter(Loot.armed).length;return by;}""")
    print('Spots:', counts)
    assert counts['car'] > 100 and counts['kitchen'] > 40 and counts['bin'] > 5 and counts['shelf'] > 40 and counts['crate'] >= 2, counts
    assert counts['car'] * .04 < counts['alarm'] < counts['car'] * .12, counts

    # A cupboard: E starts it, moving away stops it, waiting pays out once.
    assert run("""()=>{const o=Loot.spots.find(s=>s.name==='Kommode'&&beside(s,s.w+.45,s.d+.45)&&Loot.here()===s);window.o1=o;return !!o&&caseLabel()==='Kommode durchsuchen';}""")
    page.keyboard.press('e')
    assert run("!!Loot.search")
    run("()=>{go(20);player.x+=.5;go(2);player.x-=.5}")
    assert run("!Loot.search&&!player.looted.length")
    page.keyboard.press('e'); run("go(70)"); assert run("Trove.open&&!player.looted.length"); page.keyboard.press('r'); run('Trove.close()')
    assert run("player.looted.length===1&&Object.values(player.mats).reduce((a,b)=>a+b)>=2&&Loot.here()!==o1"), run("JSON.stringify([player.looted,player.mats])")

    # A wreck with an alarm: twice the loot, noise, and the infected walk to it.
    assert run("""()=>{const s=Parked.list.find(s=>Loot.armed(s)&&beside(s,s.spec.hw+.45,s.spec.hl+.45)&&Loot.here()?.car===s&&caseLabel().endsWith('durchsuchen'));window.s1=s;return !!s;}""")
    run("()=>{for(let k=0;k<400&&enemies.length<6;k++){const a=k*2.4,r=17+k%12;spawn(s1.x+Math.sin(a)*r,s1.z+Math.cos(a)*r,'shambler');}for(const e of enemies)e.d0=Math.hypot(e.x-s1.x,e.z-s1.z);redraw(.03,true)}")
    page.keyboard.press('e'); run("go(12)")
    assert run("Loot.alarmed(s1)")
    run("()=>{const n=Object.values(player.mats).reduce((a,b)=>a+b);window.n0=n;go(75);Trove.all();Trove.close();}")
    assert run("player.looted.includes(s1.id)&&Object.values(player.mats).reduce((a,b)=>a+b)>=n0+2")
    # The player is out of sight: whoever sees them would hunt them instead.
    run("""()=>{const L=enemies.filter(e=>e.d0);const s=Math.sin(s1.yaw),c=Math.cos(s1.yaw);
      for(let k=0;k<600;k++){const a=k*2.4,r=44+k*.02,x=s1.x+Math.sin(a)*r,z=s1.z+Math.cos(a)*r;if(county.valid(x,z,.5)){Object.assign(player,{x,z});break;}}
      player.light=false;go(60*9);window.L=L;for(let i=0;i<3;i++)redraw(.1,true);}""")
    closer = run("L.map(e=>[e.d0,Math.hypot(e.x-s1.x,e.z-s1.z)])")
    print('Alarm, distance before and after:', [[round(a), round(b)] for a, b in closer])
    assert sum(b < a - 4 or b < 6 for a, b in closer) >= len(closer) * .6 and len(closer) >= 4, closer
    run("go(60*8)")
    assert run("!Loot.sounds.length&&s1.rang")
    run("empty()")

    # The page: real keys, one upgrade built, saved and loaded again.
    run("()=>{Object.assign(player.mats,{metal:9,tape:5,tech:2,chem:3});player.pack=[];Pack.sync()}")
    page.keyboard.press('i')
    assert run("Loot.open&&mode==='pause'&&document.querySelector('#bag').contains(document.activeElement)"), run("document.activeElement.outerHTML")
    run("document.querySelector('[data-plan=silencer]').focus()")
    page.wait_for_timeout(300); shot('bag')
    page.keyboard.press('Enter')
    assert run("built('silencer')&&player.mats.metal===4&&player.mats.tape===2&&document.activeElement.dataset.state==='own'")
    page.keyboard.press('Enter')
    assert run("player.mats.metal===4")
    # Slots: the menu arms, moving swaps, putting down makes a sack.
    page.keyboard.press('ArrowRight'); assert run("document.activeElement.dataset.plan==='drum'"), run("document.activeElement.outerHTML")
    page.locator('[data-tile=shotgun]').click(); assert run("document.activeElement.textContent==='In die Hand'")
    page.keyboard.press('Enter'); assert run("player.weapon==='shotgun'&&mode==='pause'&&document.activeElement.dataset.tile==='shotgun'"), run("document.activeElement.outerHTML")
    page.locator('[data-tile=rifle]').click(); page.keyboard.press('Enter'); assert run("player.weapon==='rifle'")
    page.locator('[data-tile=rifle]').click(); page.keyboard.press('Escape'); assert run("Loot.open&&document.activeElement.dataset.tile==='rifle'")
    at = lambda i: run("i=>player.pack.find(q=>q.id===i)?.at", i)
    a, b = at('rifle'), at('shotgun')
    page.locator('[data-tile=rifle]').click(); page.locator('.slot-menu button', has_text='Verschieben').click(); page.locator('[data-tile=shotgun]').click()
    assert at('rifle') != a and (lambda c: len(set(c)) == len(c))(run('player.pack.flatMap(q=>Pack.cells(q))')), run("player.pack")
    free = run("[...document.querySelectorAll('[data-slot]')].filter(b=>!b.dataset.tile).pop().dataset.slot")
    page.locator('[data-tile=chem]').drag_to(page.locator(f'[data-slot="{free}"]')); assert int(free) in run("Pack.cells(player.pack.find(q=>q.id==='chem'))"), run("player.pack")
    page.locator('[data-tile=chem]').click(); page.locator('.slot-menu button', has_text='Ablegen').click()
    assert run("player.mats.chem===0&&player.sacks.length===1&&player.sacks[0].items.chem===3&&!player.pack.some(q=>q.id==='chem')"), run("[player.sacks,player.pack]")
    page.keyboard.press('Escape')
    assert run("!Loot.open&&mode==='play'"), run("mode")
    page.keyboard.press('p'); page.locator('#pauseBag').click()
    assert run("Loot.open")
    page.keyboard.press('Escape')
    assert run("!Loot.open&&mode==='pause'")
    page.keyboard.press('Escape')
    run("()=>{save();const n=player.looted.length;player.made=[];player.looted=[];reset(true);window.okLoad=built('silencer')&&player.sacks[0]?.items.chem===3&&player.pack.length>=5&&player.looted.length===n&&player.mats.metal===4;reset(false);window.okNew=!built('silencer')&&!player.sacks.length&&player.rows===0&&Pack.size()===30&&!player.looted.length&&player.mats.metal===0;mode='play';empty();}")
    assert run("okLoad&&okNew")

    # A full backpack: the rest stays where it was and can be fetched later; the
    # sack gives back what was put down; a bigger backpack has four slots more.
    full = run("""()=>{const o=Loot.spots.find(o=>o.kind==='shelf'&&beside(o,o.w+.45,o.d+.45)&&Loot.here()===o)||Loot.spots.find(o=>o.kind==='bin'&&beside(o,.8,.8)&&Loot.here()===o);
      const get=()=>{const h=Loot.here();if(!h)return 0;Loot.begin(h);go(70);Trove.all();Trove.close(true);return h.id;};
      player.mats={metal:0,tape:0,tech:0,chem:0};player.frag=player.molotov=0;player.pack=[];Pack.sync();const over=Pack.add('tape',150);const packed=[over,player.mats.tape,Pack.room('metal')];
      const first=get(),left=Object.values(player.left[o.id]||{}).reduce((a,b)=>a+b,0),kept=!player.looted.includes(o.id);
      Pack.take('tape',102);const second=get(),done=player.looted.includes(o.id)&&!player.left[o.id];
      const n=player.mats.tape+player.mats.metal+player.mats.tech+player.mats.chem+player.frag+player.molotov;player.mats.tape=0;Pack.sync();
      Pack.add('tape',6);const tape=player.mats.tape;Pack.drop(player.pack.find(q=>q.id==='tape'));const gone=player.mats.tape;const third=get();
      player.mats.tape=6;player.mats.metal=2;Pack.sync();const grown=[Loot.build('pack'),Pack.size()];
      return {packed,first,left,kept,second,done,n,back:player.sacks.length===0&&tape>gone,third,grown};}""")
    print('Backpack:', full)
    assert full['packed'] == [48, 102, 0] and full['left'] > 0 and full['kept'] and full['done'] and full['n'] == full['left'] and full['back'] and full['grown'] == [True, 36], full

    # Silencer: a sleeper 15 m away stays asleep; without it wakes.
    wake = lambda made: run("""made=>{empty();player.made=made;player.weapon='rifle';player.mag=30;player.crouch=false;player.light=false;driving=false;Horde.state.timer=1e9;
      for(let k=0;k<4000;k++){const a=k*2.4,r=40+k*.05,x=Math.sin(a)*r,z=Math.cos(a)*r;if(county.valid(x,z,14)&&!county.roomAt(x,z)){Object.assign(player,{x,z,yaw:0,pace:0,vx:0,vz:0});break;}}
      county.up=null;const e=spawn(player.x-15,player.z,'shambler');player.cool=0;player.reload=0;fire();go(6);return e.alert;}""", made)
    assert wake([]) is True and wake(['silencer']) is False

    # Buckshot tears limbs off, survivors without a leg crawl on; the switch turns it off.
    torn = run("""()=>{Limbs.on=true;Limbs.clear();let parts=0,crawl=0,arms=0;
      for(let r=0;r<14;r++){empty();player.weapon='shotgun';player.yaw=0;for(let i=0;i<4;i++)spawn(player.x+(i-1.5)*.7,player.z+(r%2?3.5:10),'shambler');
        player.mag=8;player.cool=player.reload=0;fire();for(const e of enemies){parts+=e.torn?.length||0;if(e.crawl&&e.hp>0)crawl++;}
        if(r===13)window.c1=enemies.find(e=>e.hp>0);go(20);}
      return [parts,crawl,Limbs.flying.length];}""")
    print('Limbs:', torn)
    assert torn[0] > 15 and torn[1] >= 1 and 0 < torn[2] <= 36, torn
    assert run("""()=>{empty();const e=spawn(player.x,player.z+9,'shambler');Limbs.sever(e,'legA',0,1,3);e.crawl=true;e.prone=0;e.speed=.7;e.alert=true;const d=e.z-player.z;go(200);redraw(.02,true);
      const w=e.m.userData.rig.head.getWorldPosition(new T.Vector3());return d-(e.z-player.z)>1&&w.y-county.walkY(w.x,w.z)<.9;}""")
    assert run("()=>{Limbs.on=false;empty();const e=spawn(player.x,player.z+3,'shambler');player.mag=8;player.cool=0;fire();const n=e.torn?.length||0;Limbs.on=true;return n===0&&e.hp<=0}")
    assert not errors, errors
    browser.close()
print('Loot: spots, search, alarm, inventory, slots, sack, save, silencer and limbs passed.')
