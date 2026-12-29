import os,io,sys,math,time
from playwright.sync_api import sync_playwright
from PIL import Image
S=os.environ['S'];out=sys.argv[1];a,b=float(sys.argv[2]),float(sys.argv[3]);every=int(sys.argv[4]);W,H=(800,500)
def phys(route):
    t=open('game/world/physics.js').read();assert t.count('*.085;')==2 and t.count('floor=ground+RADIUS[i]')==1
    route.fulfill(body=t.replace('*.085;','*(b.grip??.085);').replace('floor=ground+RADIUS[i]','floor=ground+RADIUS[i]+(b.snow?b.snow[i]:0)'),content_type='text/javascript')
JS=r"""()=>{window.requestAnimationFrame=()=>0;let q=SEED0;Math.random=()=>{q=q+0x6D2B79F5|0;let t=Math.imul(q^q>>>15,1|q);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 globalThis.eval("mode='play'");for(const e of enemies)v.scene.remove(e.m);enemies.length=0;Horde.state.timer=1e9;player.light=false;
 const g=v.renderer,o=g.render.bind(g);g.render=(a,b)=>window.__skip?undefined:o(a,b);
 let O=null;for(let k=0;k<3000&&!O;k++){const x=-925+(k%50)*2,z=-345+(k/50|0)*3;let ok=true;for(let i=-13;i<=13&&ok;i+=2)for(let j=-13;j<=13;j+=2)if(!county.valid(x+i,z+j,.7)||county.roomAt(x+i,z+j)){ok=false;break;}if(ok)O=[x,z];}
 window.O=O;const D=2.4;Object.assign(player,{x:O[0]+Math.sin(D)*4,z:O[1]+Math.cos(D)*4,yaw:D+Math.PI,heading:D+Math.PI,hop:null,air:null,hp:100});county.openHouse=null;county.up=null;county.reveal(player.x,player.z,false);
 window.TT=0;const plans=['rolle','schuss','rolle','fang','rolle','schuss','rolle','rolle'];
 const put=(a,r,kind,leap)=>{for(let k=0;k<20;k++){const e=spawn(player.x+Math.sin(a)*(r+k*.3),player.z+Math.cos(a)*(r+k*.3),kind);if(e){e.alert=true;return e;}}};
 for(let i=0;i<62;i++)put(D+Math.PI+(Math.random()-.5)*2.5,10+Math.random()*15,i%9===0?'runner':'shambler');
 for(const e of enemies){e.speed=1.15+Math.random()*.95;}
 for(let i=0;i<8;i++){const pick=Zombie.pick;Zombie.pick=()=>Zombie.names.indexOf('walker');const e=put(D+Math.PI+[.9,-1,1.2,-.9,1.1,-1.2,.8,-1.1][i],[12,18,25,32,45,51,57,63][i]*.92,'runner');Zombie.pick=pick;if(!e)continue;
  e.leaper=true;e.plan=plans[i];e.speed=4.2;for(let k=0;k<400&&e.gait?.name!=='sprint';k++)e.gait=e.m.userData.animate.gait('runner');e.gait.weave=0;
  e.m.traverse(o=>{if(o.isSkinnedMesh){o.material=o.material.clone();o.material.color.setRGB(1.35,1.42,1.45);}});}
 window.START=enemies.length;let ctl={x:0,z:0},side=1;controls=()=>({...ctl,analog:true});let aimAt=null,still=0;
 const near=()=>{let b=null,bd=15;for(const e of enemies){if(e.hp<=0||e.leaper&&!e.jumped)continue;const d=Math.hypot(e.x-player.x,e.z-player.z)-(e.leaper?1:0);if(d<bd){bd=d;b=e;}}return b;};
 window.sim=()=>{ // one tick of 1/60: a simple player who shoots, backs off and rolls
  const dt=1/60;TT+=dt;spawnTimer=1e9;clock+=dt;ctl={x:0,z:0};
  const L=Leapers,air=L.list.find(l=>!l.fall&&!l.pin);
  if(!L.pin){
   let gx=0,gz=0,n=0,close=9;for(const e of enemies)if(e.hp>0){const x=player.x-e.x,z=player.z-e.z,d=Math.hypot(x,z);if(d<9){gx+=x/d/d;gz+=z/d/d;}close=Math.min(close,d);}
   const l=Math.hypot(gx,gz)||1,hx=O[0]-player.x,hz=O[1]-player.z,far=Math.max(0,Math.hypot(hx,hz)-9)*.1;gx=gx/l+hx*far*.3;gz=gz/l+hz*far*.3;
   if(close<6&&!(air&&air.plan==='fang')&&TT>1)ctl={x:gx,z:gz};
   if(air?.plan==='rolle'&&air.t>.40&&!air.told){air.told=1;const s=(air.e.id%2?1:-1),c=Math.cos(air.a),u=Math.sin(air.a);let S=1,m=-1;for(const k of [1,-1]){let q=9;for(const e of enemies)if(e.hp>0)q=Math.min(q,Math.hypot(e.x-player.x-c*k*3.4,e.z-player.z+u*k*3.4));if(q>m){m=q;S=k;}}ctl={x:c*S,z:-u*S};player.dodge=null;player.rest=0;dodge();}
   const t=air?.plan==='schuss'?{x:air.m.position.x,z:air.m.position.z}:near();
   if(t&&rolling()==null){const a=Math.atan2(t.x-player.x,t.z-player.z),e=wrap(a-player.yaw);aimAt=player.yaw+Math.max(-9*dt,Math.min(9*dt,e));
    if(player.cool<=0&&Math.abs(e)<.12&&TT>.6){player.yaw=a;player.mag=30;player.reload=0;fire();if(air?.plan==='schuss'&&air.u>.3)air.shotdown=true;}}
   else aimAt=null;
  }else aimAt=null;
  tick(dt);if(aimAt!=null&&!Leapers.pin&&rolling()==null)player.yaw=aimAt;{const a=performance.now();Leapers.step(dt);const q=performance.now()-a;window.CO=(window.CO||0)+q;window.CM=Math.max(window.CM||0,q);window.CN=(window.CN||0)+1;}if(player.hp<35)player.hp=35;
 };
 window.cam=()=>{};redraw(.01,true);
}"""
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=br.new_page(viewport={'width':W,'height':H});er=[];pg.on('pageerror',lambda e:er.append(str(e)))
    pg.route('**/physics.js*',phys)
    pg.goto('http://127.0.0.1:3000/?start=spiel&wetter=klar&zeit=12');pg.wait_for_function("document.getElementById('loader').hidden",timeout=60000,polling=100)
    for f in ('leaper','tackle','leapers'):pg.add_script_tag(path=f'{S}/{f}.js')
    pg.evaluate(JS.replace('SEED0',sys.argv[5]));pg.evaluate("v.zoom=.58");pg.add_style_tag(content='#help,#controlHints,#keys,.fw-hints,#hints{display:none!important}')
    d=f'{S}/v33/{out}';os.makedirs(d,exist_ok=True);t0=time.time()
    n=int(b*30)
    for i in range(n):
        shot=i>=a*30 and i%every==0
        pg.evaluate("s=>{window.__skip=!s;sim();sim();redraw(1/30);}",shot)
        if shot:pg.screenshot(path=f'{d}/{i:04d}.jpg',type='jpeg',quality=92)
    print(round(time.time()-t0),er[:3],pg.evaluate("JSON.stringify([START,enemies.filter(e=>e.hp>0).length,player.kills,player.hp|0,Leapers.log,[player.x-O[0],player.z-O[1]],[CO/CN,CM]])"));br.close()
