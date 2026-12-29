import os,io,sys,math
from playwright.sync_api import sync_playwright
from PIL import Image
S=os.environ['S'];scene,seed,out=sys.argv[1],int(sys.argv[2]),sys.argv[3];film=out!='sheet';zoom=float(sys.argv[4]) if len(sys.argv)>4 else .2
W,H=(640,400) if film else (300,220)
src=open(S+'/lp.py').read().split('pg.evaluate("""')[1].split('window.show=')[0]
SHOW=r"""
 const V3=THREE.Vector3,TK=Tackle,D=A,sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
 const st=window.ST={fall:null,catch_:null,push:0,want:0,kick:0,up:0,done:false,press:-9};
 const Fm=new THREE.Matrix4();let pose=null;
 const anim=v.hero.userData.animate;v.hero.userData.animate=(...a)=>{anim(...a);pose?.();};
 const ui=document.createElement('div');ui.style.cssText='position:fixed;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;zoom:.8;opacity:0;filter:drop-shadow(0 1px 2px #0007);z-index:99';document.body.append(ui);
 ui.innerHTML='<svg viewBox="0 0 54 54" width="54" style="position:absolute;inset:0"><circle cx="27" cy="27" r="21" fill="#0a121c66" stroke="#fff5" stroke-width="2"/><circle id="arc" cx="27" cy="27" r="21" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 200" transform="rotate(-90 27 27)"/></svg><div id="btn" style="position:absolute;left:14px;top:14px;width:26px;height:26px">'+Glyph.draw('□',false)+'</div>';
 const R=TK.rng(SEED*331+7);R();R();
 const trail=(x,z,r)=>v.snow.press(x,z,r);
 {const W=THREE.WebGLRenderer.prototype,g=v.renderer||v.gl;if(g){const o=g.render.bind(g);g.render=(a,b)=>window.__skip?undefined:o(a,b);window.__ok=1;}}
 window.show=(t,dt)=>{
  const r=m.userData.rig,hitScene=SCENE==='hit',tc=.70,n=Math.max(1,Math.round(dt*60));let cam;
  const run=z=>{GA.progress=(((z/GA.stride)+OFF)%1+1)%1;m.userData.animate(0,1,0,0,clock+t,null,0);};
  if(!st.fall&&!st.catch_){
   const s=Leaper.pose(r,t,run),x=O[0]+U*s.z,z=O[1]+Wz*s.z,rest=ground(x,z)+max(0,v.snow.surfaceAt(x,z))-.05;LS.y=LS.y==null?rest:LS.y+(rest-LS.y)*.35;
   m.position.set(x,LS.y+s.lift,z);m.rotation.y=A;m.updateMatrixWorld(true);cam=[x,z];
   if(t<.17){const f=Math.floor(s.z/GA.stride*2);if(f!==LS.f){LS.f=f;v.snow.stamp(x+Wz*.1*(f%2?1:-1),z-U*.1*(f%2?1:-1),A);v.spray(x,z,-U*.6,-Wz*.6,3);}}
   else if(!LS.j){LS.j=1;v.spray(x-U*.2,z-Wz*.2,-U*2,-Wz*2,16);trail(x-U*.1,z-Wz*.1,.3);}
   if(!hitScene&&t>.42&&!rolled){rolled=true;player.dodge=null;controls=()=>({x:Wz,z:-U,analog:true});player.rest=0;dodge();controls=()=>({x:0,z:0,analog:true});}
   if(!hitScene&&t>=.80){const u=(t-.2)/.7;st.fall=TK.fall(m,{x:U*6.2,y:4*.62*(1-2*u)/.7,z:Wz*6.2},SEED);}
   if(hitScene&&t>=tc){st.catch_={t,q:null,p0:[player.x,player.z],hold:{}};v.spray(player.x,player.z,U*2,Wz*2,20);}
  }
  if(st.catch_){
   const c=st.catch_,s=t-c.t,ease=1-(1-Math.min(1,s/.62))**2.4,q=.95*ease,ox=c.p0[0]+U*q,oz=c.p0[1]+Wz*q;
   const gy=ground(ox,oz)+(LS.hy=LS.hy==null?0:LS.hy);
   Fm.makeRotationY(D).setPosition(ox,gy,oz);
   if(s>.24&&s<.62){trail(ox+U*.35,oz+Wz*.35,.4);v.spray(ox+U*.6,oz+Wz*.6,U*2.4*(1-ease)+.3,Wz*2.4*(1-ease)+.3,s<.3?26:5);}
   // Mashing: every press shoves him a little further, he keeps pressing back.
   const T0=.62,every=.15;if(s>T0&&!st.kick&&s>st.press+every){st.press=s;st.want=Math.min(1.02,st.want+.16);v.trauma=Math.min(.5,(v.trauma||0)+.18);}
   if(!st.kick)st.want=Math.max(0,st.want-dt*.22);st.push+=(st.want-st.push)*(1-Math.exp(-dt*16));
   if(st.push>.93&&!st.kick){st.kick=.001;st.k0=s;}
   if(st.kick)st.kick=Math.min(1,Math.max(.001,(s-st.k0)/.36));
   if(st.kick>.5)st.k1??=s;const free=st.k1!=null&&s>st.k1+.13;
   if(!free){const jab=Math.max(0,Math.sin(s*7.3))**5*(1-st.kick)*(s>.4?1:0),last=!st.fall;
    m.updateMatrixWorld(true);const h0=r.hip.getWorldPosition(new V3());TK.pinZombie(m,Fm,D,s,st.push,jab,sm(.45,1,st.kick),c.hold);}
   else if(!st.fall){
    // Over the head, or to one side: never the same way twice.
    const a=D+(SEED%3-1)*(.75+.5*R())+(R()-.5)*.4;m.updateMatrixWorld(true);st.fall=TK.fall(m,{x:Math.sin(a)*4.4,y:3.5,z:Math.cos(a)*4.4},SEED,{over:3.5+4*R()});v.trauma=.75;v.spray(ox,oz,U,Wz,14);}
   if(st.k1!=null&&s>st.k1+.38)st.up=Math.min(1,(s-st.k1-.38)/1.05);
   const up=st.up,w=sm(0,.12,s)*(1-sm(.86,1,up)),b=-.46*sm(.35,1,up);
   Object.assign(player,{x:ox+U*b,z:oz+Wz*b,run:0});
   if(up>.6&&st.fall){const p=st.fall.b.p,g=st.fall.up?m.position:{x:p[0],z:p[2]};player.yaw+=wrap(Math.atan2(g.x-player.x,g.z-player.z)-player.yaw)*(1-Math.exp(-dt*9))*sm(.6,1,up);}
   else player.yaw=D+Math.PI;player.heading=player.yaw;
   if(w>0){const sink=v.snow.surfaceAt(ox,oz);LS.hy+=((sink>0?Math.min(sink,.12):0)-LS.hy)*.2;}
   pose=w>0?()=>{v.hero.updateMatrixWorld(true);TK.pinHero(v.hero,Fm,D+Math.PI,s,st.push,sm(0,1,st.kick)*(st.k1!=null?1-sm(.3,.6,s-st.k1):1),up,w);}:()=>{TK.pinHero(v.hero,Fm,D+Math.PI,s,0,0,1,0);pose=null;};
   cam=[ox,oz];
   // the button
   const show=sm(T0-.25,T0-.1,s)*(st.kick?1-sm(0,.3,st.kick):1),k=.86+.14*Math.min(1,(s-st.press)/.12);ui.style.opacity=show;
   const P=new V3(ox,gy+1.85,oz).project(v.camera);ui.style.left=(P.x*.5+.5)*innerWidth/.8+'px';ui.style.top=(.5-P.y*.5)*innerHeight/.8+'px';
   document.getElementById('arc').setAttribute('stroke-dasharray',Math.max(.01,Math.min(1,st.push/.93))*132+' 200');document.getElementById('btn').style.transform='scale('+k+')';
  }
  const f=st.fall;
  for(let i=0;i<n;i++){go(1);if(f&&!f.up&&!f.done){const end=TK.muscles(f,1/60);const p=f.b.p;const L=f.b.snow||(f.b.snow=new Float32Array(13));for(let q=0;q<13;q++)L[q]+=(Math.min(.32,max(0,v.snow.surfaceAt(p[q*3],p[q*3+2])-.05))-L[q])*.3;f.b.lift=L[0];
    // The furrow closes in behind him: pressed where he was a moment ago.
    (f.trail??=[]).push([p[0],p[2],p[1]<ground(p[0],p[2])+L[0]+.3]);if(f.trail.length>9){const [x,z,low]=f.trail.shift();if(low&&Math.hypot(x-p[0],z-p[2])>.3)trail(x,z,.27);}
    if(f.speed>1.4)for(const k of [0,3,21])if(p[k+1]<ground(p[k],p[k+2])+L[k/3]+.22)v.spray(p[k],p[k+2],(p[0]-f.b.o[0])*70,(p[2]-f.b.o[2])*70,k>9?1:3);
    if(end)TK.rise(f);}}
  if(f&&!SCENE.startsWith('x')){if(f.up){const a=Math.atan2(player.x-m.position.x,player.z-m.position.z);TK.getUp(f,dt,a);st.end=f.up.t>f.up.len+.25;}
   if(!hitScene)cam=f.up?[m.position.x,m.position.z]:[f.b.p[0],f.b.p[2]];else{const g=f.up?m.position:{x:f.b.p[0],z:f.b.p[2]};cam=[cam[0]*.55+g.x*.45,cam[1]*.55+g.z*.45];}}
  if(!hitScene&&t>1.2)player.yaw+=wrap(Math.atan2(m.position.x-player.x,m.position.z-player.z)-player.yaw)*.12;
  const goal=FILM&&!hitScene?[cam[0]*.75+player.x*.25,cam[1]*.75+player.z*.25]:cam;LS.c=LS.c?[LS.c[0]+(goal[0]-LS.c[0])*(1-Math.exp(-dt*(FILM?7:99))),LS.c[1]+(goal[1]-LS.c[1])*(1-Math.exp(-dt*(FILM?7:99)))]:goal;
  v.target.lerp=()=>v.target.set(LS.c[0],ground(...LS.c)+.6,LS.c[1]);v.frameHeight=19.5*v.zoom;redraw(dt);
  return [f?f.t:0,f?.up?+f.up.back:-1,st.push,st.kick,st.up,!!st.end];
 };}""".replace('SEED',str(seed)).replace('SCENE',"'%s'"%scene).replace('FILM','true' if film else 'false')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':W,'height':H});er=[];pg.on('pageerror',lambda e:er.append(str(e)))
    def phys(route):
        t=open('game/world/physics.js').read();n=t.count('*.085;')
        assert n==2;g='county.walkY(p[0],p[2]):0;';assert t.count(g)==1;t=t.replace(g,'county.walkY(p[0],p[2])+0:0;');g='floor=ground+RADIUS[i]';assert t.count(g)==1;t=t.replace(g,g+'+(b.snow?b.snow[i]:0)');route.fulfill(body=t.replace('*.085;','*(b.grip??.085);'),content_type='text/javascript')
    pg.route('**/physics.js*',phys)
    pg.goto('http://127.0.0.1:3000/?start=spiel&wetter=klar&zeit=12');pg.wait_for_function("document.getElementById('loader').hidden",timeout=60000,polling=100)
    for f in ('leaper','tackle'):pg.add_script_tag(path=f'{S}/{f}.js')
    pg.evaluate((src+SHOW).replace('PI_','Math.PI'),['near'])
    pg.evaluate("z=>{v.zoom=z}",zoom)
    if film:
        d=f'{S}/v33/{out}';os.makedirs(d,exist_ok=True);t=-.55 if scene=="miss" else -.7;i=0
        while i<190:
            r=pg.evaluate("([t,d])=>show(t,d)",[t,1/30]);pg.screenshot(path=f'{d}/{i:03d}.jpg',type='jpeg',quality=92);t+=1/30;i+=1
            if r[5] and (scene=='miss' or r[4]>=1):break
        print(scene,seed,i)
    else:
        pg.evaluate("window.__skip=true;for(let t=.4;t<.879;t+=1/30)show(t,1/30);window.__skip=false") if scene=='miss' else None;ims=[];step=1/30;every,t,end=(2,.88,2.3) if scene=='miss' else (4,.62,4.3);i=0
        while t<end:
            shot=i%every==0
            r=pg.evaluate("([t,d,s])=>{const A_=v.atmosphere||v.post||v.fog;window.__skip=!s;return show(t,d)}",[t,step,shot])
            if shot:ims.append(Image.open(io.BytesIO(pg.screenshot())).convert('RGB'));print(round(t,2),[round(x,2) for x in r])
            t+=step;i+=1
        o=Image.new('RGB',(W*6,H*math.ceil(len(ims)/6)));[o.paste(f,(W*(i%6),H*(i//6))) for i,f in enumerate(ims)];o.save(f'{S}/v33/s-{scene}{seed}.png')
    print(er,pg.evaluate("()=>{const r=m.userData.rig,f=ST.fall;return JSON.stringify([m.position,m.quaternion.toArray(),r.hip.position,r.hip.quaternion.toArray(),f?.up&&{yaw:f.up.yaw,len:f.up.len,t:f.up.t,hip:f.up.hip}])}"));b.close()
