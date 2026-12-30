"""Story, chapter 1 with the real cars: two or three alarms that ring in passing,
no car is searched, shots pass over bonnets, a new game has clean snow."""
import os,sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    page=b.new_page(viewport={'width':480,'height':300});bad=[];page.on('pageerror',lambda e:bad.append(str(e)))
    page.goto('http://127.0.0.1:3000/?start=story&cp=1')
    page.wait_for_function("document.getElementById('loader').hidden&&typeof Story!=='undefined'&&Story.on",timeout=150000,polling=300)
    r=page.evaluate("""()=>{window.requestAnimationFrame=()=>0;v.renderer.render=()=>{};
     const step=s=>{for(let n=s*60;n-->0;){clock+=1/60;tick(1/60);}},out={ids:Story.alarms.size,rang:0,searched:0,cars:0,over:0};
     for(const e of enemies)e.hp=0;enemies.length=0;
     out.gun=Ammo.list.filter(o=>o.gun&&o.m).length;
     for(const id of Story.alarms){const s=Parked.list.find(s=>s.id===id);for(const k of [1,-1]){Object.assign(player,{x:s.x+Math.cos(s.yaw)*(s.spec.hw+1)*k,z:s.z-Math.sin(s.yaw)*(s.spec.hw+1)*k,inv:9});step(.05);}if(s.rang)out.rang++;}
     let others=0;const near=Parked.list.filter(s=>Story.allowed(s.x,s.z));
     for(const s of near){Object.assign(player,{x:s.x+Math.cos(s.yaw)*(s.spec.hw+.5),z:s.z-Math.sin(s.yaw)*(s.spec.hw+.5),inv:9});const h=Loot.here();if(h&&h.kind==='car')out.searched++;Loot.step(.02);if(s.rang&&!Story.alarms.has(s.id))others++;
      if(s.spec.hl<2.7&&s.spec.h<1.75){out.cars++;const q=s.spec.hl*.8,x=s.x+Math.sin(s.yaw)*q,z=s.z+Math.cos(s.yaw)*q;if(!county.stops(x,z,ground(s.x,s.z)+1.4,.04,OVER))out.over++;}}
     out.others=others;out.way=near.length;
     // The snow: tracks of this game are gone in the next one.
     const p=player;let deep=0,after=0;const pts=[];for(let k=0;k<60;k++){const x=p.x+k*.1,z=p.z;v.snow.stamp(x,z,0);pts.push([x,z]);}
     for(const [x,z] of pts)deep+=v.snow.depth(x,z);Story.start(1);for(const [x,z] of pts)after+=v.snow.depth(x,z);out.deep=deep;out.after=after;
     return out;}""")
    print(r);assert not bad,bad
    assert 2<=r['ids']<=3 and r['rang']==r['ids'] and r['others']==0 and r['searched']==0 and r['gun']==1,r
    assert r['over']>r['cars']*.5,r
    assert r['deep']>r['after'],r
    b.close()
print('Story cars: alarms, no searching, shots over bonnets and fresh snow passed.')
