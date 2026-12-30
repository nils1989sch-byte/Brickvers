// Blood and hit effects.
// Gore.init(vista)            once after the scene exists
// Gore.shot(hit)              hit={x,y,z,dx,dz,kill,indoor}  bullet hit on a zombie
// Gore.splat(x,z,dx,dz,power) blood from a vehicle impact or ragdoll landing
// Gore.level                 amount, 0 none … 1 plain … 3.5 (settings.js)
// Gore.update(dt,focus)       every rendered frame
// Everything is pooled: one instanced mesh for droplets, one for mist, one for
// ground decals and a small muzzle flash. Nothing is allocated per frame.
// Decal shapes, growth, drying and fading are evaluated on the GPU from a few
// per-instance values, so stains cost no CPU after they are placed.
var Gore=(()=>{
 'use strict';
 const DROPS=2600,MISTS=220,STAINS=4200,BITS=420;
 let ready=false,vista=null,county=null,clock=0;
 let drops=null,mist=null,stains=null,flash=null,flashLight=null;
 // Droplet state, compacted with swap-remove.
 let dn=0;
 const dp=new Float32Array(DROPS*3),dv=new Float32Array(DROPS*3),dl=new Float32Array(DROPS*2),dsize=new Float32Array(DROPS),dfloor=new Float32Array(DROPS),dmark=new Uint8Array(DROPS);
 let mn=0;
 const mp=new Float32Array(MISTS*3),mv=new Float32Array(MISTS*3),ml=new Float32Array(MISTS*2),msize=new Float32Array(MISTS);
 let bits=null,bn=0;
 let mAlpha=null,sA=null,sB=null,ring=0,dripBudget=0;
 let jets=[],pools=[],soles=0,foot=1,lastFoot=null;
 let pending=[];// delayed pools under fallen bodies: {t,x,z,dx,dz,size,indoor}
 let tmpM,tmpX,tmpY,tmpZ,tmpP,tmpS,tmpQ,lastTorch,flashAge=9;
 let seedState=91173;
 const rnd=()=>{seedState=(Math.imul(seedState,1664525)+1013904223)>>>0;return seedState/4294967296};
 const between=(a,b)=>a+(b-a)*rnd();

 // Height of the visible surface: stairs and floors from the county, outside
 // the same plough ridge and trodden snow that Vista.settle uses.
 function surface(x,z){
  if(county.roomAt(x,z)||county.porchAt(x,z))return county.walkY(x,z);
  let y=ground(x,z);
  if(!bridge(x,z))y+=.28*(1-smooth(0,1.15,Math.abs(roadDist(x,z)-5.04)))*smooth(10,19,waterDist(x,z));
  const snow=vista.snow;
  if(snow&&snow.surfaceAt)return y+snow.surfaceAt(x,z);
  return y-(snow&&snow.depth?snow.depth(x,z):0)*.8;
 }

 // ---------- droplets ----------
 function makeDrops(){
  const geo=new T.OctahedronGeometry(1,0);
  const mat=new T.MeshStandardMaterial({color:0x8c0a0f,roughness:.25,metalness:0,emissive:0x220203});
  const m=new T.InstancedMesh(geo,mat,DROPS);
  m.count=0;m.frustumCulled=false;m.castShadow=false;m.receiveShadow=false;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return m;
 }
 function emitDrop(x,y,z,vx,vy,vz,size,life,floorY,mark){
  if(dn>=DROPS)return;
  const i=dn++;
  dp[i*3]=x;dp[i*3+1]=y;dp[i*3+2]=z;dv[i*3]=vx;dv[i*3+1]=vy;dv[i*3+2]=vz;
  dl[i*2]=life;dl[i*2+1]=life;dsize[i]=size;dfloor[i]=floorY;dmark[i]=+mark||0;
 }
 function killDrop(i){
  const j=--dn;if(i===j)return;
  dp[i*3]=dp[j*3];dp[i*3+1]=dp[j*3+1];dp[i*3+2]=dp[j*3+2];
  dv[i*3]=dv[j*3];dv[i*3+1]=dv[j*3+1];dv[i*3+2]=dv[j*3+2];
  dl[i*2]=dl[j*2];dl[i*2+1]=dl[j*2+1];dsize[i]=dsize[j];dfloor[i]=dfloor[j];dmark[i]=dmark[j];
 }
 // Spray in a cone around (dx,dz), lifted by `up`, `speed` in m/s.
 function spray(x,y,z,dx,dz,count,speed,spread,up,indoor){
  const floorY=surface(x,z);
  const px=-dz,pz=dx;
  for(let k=0;k<count;k++){
   const s=speed*between(.35,1.05),side=between(-1,1)*spread*speed*.5;
   const vx=dx*s+px*side,vz=dz*s+pz*side,vy=between(-.4,1)*up+between(-.6,.8);
   const big=rnd()<.18;
   emitDrop(x+between(-.05,.05),y+between(-.06,.06),z+between(-.05,.05),vx,vy,vz,big?between(.035,.05):between(.016,.03),between(.5,1.1),floorY,big||rnd()<.25);
  }
 }
 function stepDrops(dt){
  const drag=Math.exp(-dt*1.6);
  for(let i=dn-1;i>=0;i--){
   const o=i*3;
   dv[o]*=drag;dv[o+2]*=drag;dv[o+1]=dv[o+1]*drag-9.81*dt;
   dp[o]+=dv[o]*dt;dp[o+1]+=dv[o+1]*dt;dp[o+2]+=dv[o+2]*dt;
   dl[i*2]-=dt;
   if(dp[o+1]<=dfloor[i]){
    // Shreds stay where they fall, in a small stain of their own.
    if(dmark[i]===2){bit(dp[o],dfloor[i],dp[o+2],dsize[i]);stain(dp[o],dp[o+2],dv[o]+.01,dv[o+2],dsize[i]*between(4,7),dsize[i]*between(3,4.5),2,.4,0);killDrop(i);continue;}
    // Larger drops leave a mark where they land. Limited per burst.
    if(dmark[i]&&dripBudget>0){
     dripBudget--;
     const sp=Math.hypot(dv[o],dv[o+2])+1e-4;
     stain(dp[o],dp[o+2],dv[o]/sp,dv[o+2]/sp,dsize[i]*between(5,9)*(1+.12*sp),dsize[i]*between(4,6),2,.15,0);
    }
    killDrop(i);continue;
   }
   if(dl[i*2]<=0)killDrop(i);
  }
  const m=drops;
  for(let i=0;i<dn;i++){
   const o=i*3,vx=dv[o],vy=dv[o+1],vz=dv[o+2];
   const sp=Math.hypot(vx,vy,vz)+1e-5;
   tmpY.set(vx/sp,vy/sp,vz/sp);
   tmpX.set(1,0,0);if(Math.abs(tmpY.x)>.9)tmpX.set(0,0,1);
   tmpZ.crossVectors(tmpX,tmpY).normalize();tmpX.crossVectors(tmpY,tmpZ);
   const fade=Math.min(1,dl[i*2]/(dl[i*2+1]*.3)),r=dsize[i]*fade;
   const stretch=1+Math.min(3.2,sp*.32);
   tmpM.makeBasis(tmpX,tmpY,tmpZ);
   const e=tmpM.elements;
   e[0]*=r*.8;e[1]*=r*.8;e[2]*=r*.8;e[4]*=r*stretch;e[5]*=r*stretch;e[6]*=r*stretch;e[8]*=r*.8;e[9]*=r*.8;e[10]*=r*.8;
   e[12]=dp[o];e[13]=dp[o+1];e[14]=dp[o+2];
   m.setMatrixAt(i,tmpM);
  }
  m.count=dn;
  if(dn)m.instanceMatrix.needsUpdate=true;
 }

 // Shreds of flesh, lying about until newer ones need the place.
 function makeBits(){
  const m=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({color:0x5e0b0d,roughness:.32,metalness:0}),BITS);
  tmpM.makeScale(0,0,0);for(let i=0;i<BITS;i++)m.setMatrixAt(i,tmpM);m.frustumCulled=false;m.receiveShadow=true;return m;
 }
 function bit(x,y,z,s){
  tmpP.set(x,y+s*.35,z);tmpQ.setFromAxisAngle(tmpS.set(0,1,0),rnd()*6.28);tmpS.set(s*between(.8,1.7),s*between(.4,.7),s*between(.7,1.1));
  bits.setMatrixAt(bn,tmpM.compose(tmpP,tmpQ,tmpS));bn=(bn+1)%BITS;bits.instanceMatrix.needsUpdate=true;
 }
 function shreds(x,y,z,dx,dz,count,speed){
  const f=surface(x,z);for(let k=0;k<count;k++){const a=between(-.8,.8),c=Math.cos(a),s=Math.sin(a),q=speed*between(.3,1);emitDrop(x,y,z,(dx*c-dz*s)*q,between(1,3.4),(dz*c+dx*s)*q,between(.035,.075),3,f,2);}
 }
 // What stands behind the victim is hit as well: walls, fences, cars, rocks.
 // A look along the shot finds the surface, the blood sticks there and runs.
 function wall(x,y,z,dx,dz,len,k){
  if(!county.stops)return false;
  for(let q=.25;q<len;q+=.12){
   const a=x+dx*q,b=z+dz*q;let h=y+between(-.05,.05)-q*.12;if(!county.stops(a,b,h))continue;
   // The normal: which side of the obstacle is open.
   let nx=0,nz=0;for(let j=0;j<8;j++){const w=j*.7854,c=Math.cos(w),s=Math.sin(w);if(!county.stops(a+c*.22,b+s*.22,h)){nx+=c;nz+=s;}}
   const n=Math.hypot(nx,nz);if(n<.3)return false;nx/=n;nz/=n;
   const top=county.topAt?.(a,b),r=between(.55,1)*(1.12-.35*q/len)*Math.min(1.6,.75+.25*k);
   if(top)h=Math.min(h,top.y-r*.32); // nothing hangs above the edge of a car
   plate(x+dx*(q-.1),h-.05,z+dz*(q-.1),nx,nz,r,r*between(1,1.35),top?.09:.03);
   if(k>1.2)plate(x+dx*(q-.1)-nz*between(-.4,.4),h+between(-.35,top?0:.3),z+dz*(q-.1)+nx*between(-.4,.4),nx,nz,r*.6,r*.6,top?.09:.03);
   // On a car also the bonnet, the roof.
   if(top)for(let j=0;j<1+k*.7;j++){
    const c=a+dx*between(.15,.9)-dz*between(-.5,.5),d=b+dz*between(.15,.9)+dx*between(-.5,.5),t=county.topAt(c,d);
    if(t&&t.y<y+.75)lay(c,t.y+.03,d,0,1,0,dx+between(-.4,.4),dz+between(-.4,.4),r*between(.8,1.6),r*between(.6,1),rnd()<.7?1:0,.4,1);
   }
   return true;
  }
  return false;
 }
 // Blood goes to all sides, not only along the shot: a fan of looks around the
 // victim, at different heights. Between two cars both of them get their share.
 function around(x,y,z,dx,dz,k,kill){
  const n=Math.round((kill?8:3)+(kill?3.4:1.5)*k),turn=between(0,1);
  for(let i=0;i<n;i++){
   const a=((i+turn)/n-.5)*(kill?5.4:3.6),c=Math.cos(a),s=Math.sin(a);
   wall(x,y-between(0,.75),z,dx*c-dz*s,dz*c+dx*s,(kill?3.5:2.4)*(1-.2*Math.abs(a)/Math.PI),k*between(.55,1.1));
  }
 }
 // A torn artery: pulses of blood in an arc while the body goes down.
 function jet(x,y,z,dx,dz,k){if(jets.length<24)jets.push({t:0,T:between(.9,1.7),x,y,z,a:Math.atan2(dx,dz)+between(-1.6,1.6),w:between(-1.4,1.4),k,due:0,mark:0});}
 function stepJets(dt){
  for(let i=jets.length-1;i>=0;i--){
   const j=jets[i];j.t+=dt;if(j.t>j.T){jets.splice(i,1);continue;}
   const f=1-j.t/j.T,beat=.35+.65*Math.pow(Math.max(0,Math.sin(j.t*15)),1.5),y=Math.max(surface(j.x,j.z)+.25,j.y-1.1*Math.min(1,j.t*1.3)),a=j.a+j.w*j.t,u=Math.sin(a),w=Math.cos(a);
   for(j.due+=dt*95*Math.min(2,j.k)*beat;j.due>0;j.due--)emitDrop(j.x,y,j.z,u*f*beat*between(1.6,3.4)+between(-.25,.25),beat*f*between(2,3.7),w*f*beat*between(1.6,3.4)+between(-.25,.25),between(.018,.045),1.5,surface(j.x+u*.8,j.z+w*.8),rnd()<.3);
   if((j.mark-=dt)<0){j.mark=.16;const q=between(.5,1.5)*f*1.3;stain(j.x+u*q,j.z+w*q,u,w,between(.6,1.1),between(.3,.5),1,.05);wall(j.x,y+.3,j.z,u,w,1.9,j.k*.6);}
  }
 }
 // Whoever walks through a pool carries it on: red prints that fade out.
 function prints(f){
  if(typeof player==='undefined'||!player||typeof driving!=='undefined'&&driving||county.up!=null){lastFoot=null;return;}
  const x=player.x,z=player.z;if(!lastFoot){lastFoot={x,z};return;}
  const d=Math.hypot(x-lastFoot.x,z-lastFoot.z);if(d<.62)return;if(d>3){lastFoot={x,z};return;}
  const u=(x-lastFoot.x)/d,w=(z-lastFoot.z)/d;lastFoot={x,z};foot=-foot;
  for(const p of pools)if(clock-p.t<90&&Math.hypot(p.x-x,p.z-z)<p.r){soles=14;break;}
  if(soles>0){soles--;const i=stain(x-w*.13*foot,z+u*.13*foot,u,w,.36,.17,4,0);if(i!=null)sB.setY(i,.25+.7*soles/14);}
 }
 // A stain on something upright; nx,nz points away from it.
 function plate(x,y,z,nx,nz,w,h,out){lay(x+nx*out,y,z+nz*out,nx,0,nz,0,0,h,w,3,1.6,1,-1);}
 // Blood on a vehicle moves along with it: a few stains fixed to its body.
 function smear(group,spec,front=1){
  if(!ready||!group)return;
  let m=group.userData.gore;
  if(!m){const g=stains.geometry.clone();g.setAttribute('stainA',new T.InstancedBufferAttribute(new Float32Array(56),4));g.setAttribute('stainB',new T.InstancedBufferAttribute(new Float32Array(56),4));
   m=group.userData.gore=new T.InstancedMesh(g,stains.material,14);m.frustumCulled=false;m.renderOrder=2;m.count=0;m.userData.n=0;group.add(m);}
  for(let k=0;k<2;k++){
   const i=m.userData.n++%14;m.count=Math.min(14,m.userData.n);
   const side=between(-.75,.75)*spec.hw;
   if(rnd()<.55)basis(side,spec.h*between(.34,.52),front*(spec.hl+.05),0,0,front,0,0,between(.4,.7),between(.4,.8),-1);
   else basis(side,spec.h*.62+.05,front*spec.hl*between(.55,.8),0,1,0,0,-front,between(.7,1.1),between(.4,.7));
   m.setMatrixAt(i,tmpM);m.geometry.attributes.stainA.setXYZW(i,between(0,50),clock,.8,rnd()<.5?3:1);m.geometry.attributes.stainB.setXYZW(i,1,.95,.16,0);
  }
  m.instanceMatrix.needsUpdate=m.geometry.attributes.stainA.needsUpdate=m.geometry.attributes.stainB.needsUpdate=true;
 }
 function basis(x,y,z,nx,ny,nz,dx,dz,len,wid,down=0){
  tmpY.set(nx,ny,nz).normalize();tmpX.set(dx,down,dz);if(tmpX.lengthSq()<1e-6)tmpX.set(1,0,0);
  tmpX.addScaledVector(tmpY,-tmpX.dot(tmpY)).normalize();tmpZ.crossVectors(tmpX,tmpY);
  tmpM.makeBasis(tmpX,tmpY,tmpZ);const e=tmpM.elements;
  e[0]*=len;e[1]*=len;e[2]*=len;e[8]*=wid;e[9]*=wid;e[10]*=wid;e[12]=x;e[13]=y;e[14]=z;
 }
 function lay(x,y,z,nx,ny,nz,dx,dz,len,wid,kind,grow,sk,down=0){
  const i=ring;ring=(ring+1)%STAINS;basis(x,y,z,nx,ny,nz,dx,dz,len,wid,down);
  stains.setMatrixAt(i,tmpM);
  sA.setXYZW(i,between(0,50),clock,grow,kind);sB.setXYZW(i,sk,between(.85,1),.1,0);touched(i);
 }

 // ---------- mist ----------
 function makeMist(){
  const geo=new T.PlaneGeometry(1,1);
  mAlpha=new T.InstancedBufferAttribute(new Float32Array(MISTS),1);mAlpha.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('mistAlpha',mAlpha);
  const mat=new T.MeshLambertMaterial({color:0x8a0d10,emissive:0x1a0203,transparent:true,depthWrite:false});
  mat.onBeforeCompile=sh=>{
   sh.vertexShader='attribute float mistAlpha;varying float vMist;varying vec2 vMistUv;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vMist=mistAlpha;vMistUv=uv;');
   sh.fragmentShader='varying float vMist;varying vec2 vMistUv;\n'+sh.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
    { vec2 q=vMistUv*2.-1.; float r=dot(q,q);
      diffuseColor.a*=vMist*(1.-smoothstep(.15,1.,r))*(.75+.25*sin(9.*q.x+5.*q.y)); }`);
  };
  const m=new T.InstancedMesh(geo,mat,MISTS);
  m.count=0;m.frustumCulled=false;m.renderOrder=2;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return m;
 }
 function puff(x,y,z,dx,dz,size,count){
  for(let k=0;k<count&&mn<MISTS;k++){
   const i=mn++,s=between(.6,1.9);
   mp[i*3]=x+dx*.08;mp[i*3+1]=y+between(-.05,.08);mp[i*3+2]=z+dz*.08;
   mv[i*3]=dx*s+between(-.3,.3);mv[i*3+1]=between(-.1,.35);mv[i*3+2]=dz*s+between(-.3,.3);
   const life=between(.28,.5);ml[i*2]=life;ml[i*2+1]=life;msize[i]=size*between(.7,1.2);
  }
 }
 function stepMist(dt,camera){
  const drag=Math.exp(-dt*5);
  for(let i=mn-1;i>=0;i--){
   ml[i*2]-=dt;
   if(ml[i*2]<=0){
    const j=--mn;
    if(i!==j){for(let a=0;a<3;a++){mp[i*3+a]=mp[j*3+a];mv[i*3+a]=mv[j*3+a];}ml[i*2]=ml[j*2];ml[i*2+1]=ml[j*2+1];msize[i]=msize[j];}
    continue;
   }
   for(let a=0;a<3;a++){mv[i*3+a]*=drag;mp[i*3+a]+=mv[i*3+a]*dt;}
   mv[i*3+1]-=.6*dt;
  }
  for(let i=0;i<mn;i++){
   const t=1-ml[i*2]/ml[i*2+1];
   const s=msize[i]*(.45+1.1*Math.sqrt(t));
   tmpP.set(mp[i*3],mp[i*3+1],mp[i*3+2]);tmpS.set(s,s,s);
   tmpM.compose(tmpP,camera.quaternion,tmpS);mist.setMatrixAt(i,tmpM);
   mAlpha.array[i]=.62*(1-t)*(1-t);
  }
  mist.count=mn;
  if(mn){mist.instanceMatrix.needsUpdate=true;mAlpha.needsUpdate=true;}
 }

 // ---------- decals ----------
 const decalVertex=`
  attribute vec4 stainA; // seed, birth, grow seconds, kind
  attribute vec4 stainB; // surface 0 snow 1 hard 2 indoor, strength
  varying vec4 vStainA,vStainB;varying vec2 vStainUv;
 `;
 const decalFragment=`
  uniform float stainClock;
  varying vec4 vStainA,vStainB;varying vec2 vStainUv;
  float sHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float sNoise(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(sHash(i),sHash(i+vec2(1,0)),f.x),mix(sHash(i+vec2(0,1)),sHash(i+vec2(1,1)),f.x),f.y);
  }
  float sFbm(vec2 p){return .55*sNoise(p)+.3*sNoise(p*2.13+7.1)+.15*sNoise(p*4.7+3.3);}
  // Thickness 0..1 of the stain. p spans -1..1, +x points along the spray.
  float stainShape(vec2 p,float seed,float grow,float kind){
   float s=0.;
   if(kind<.5){
    // Pool: lobed blob that spreads with time, plus a few satellites.
    float r=length(p*vec2(1.,1.08));
    float edge=(.36+.38*sFbm(p*2.2+seed*13.))*grow;
    s=1.-smoothstep(edge-.05,edge+.02,r);
    s*=.7+.3*smoothstep(0.,edge,edge-r+.15);
    for(int i=0;i<5;i++){
     float fi=float(i);
     vec2 h=vec2(sHash(vec2(seed,fi)),sHash(vec2(fi,seed+.37)));
     vec2 c=(h*2.-1.)*.78*grow;
     float rr=mix(.03,.09,sHash(vec2(seed+fi,2.1)))*grow;
     s=max(s,1.-smoothstep(rr*.6,rr,length(p-c)));
    }
   }else if(kind<1.5){
    // Directional spatter: a blot, then drops and streaks thinning outwards.
    float warp=sFbm(p*3.+seed*7.)-.5;
    s=1.-smoothstep(.2,.3,length((p-vec2(-.62,0.))*vec2(1.,1.25))+warp*.18);
    for(int i=0;i<11;i++){
     float fi=float(i);
     float hx=sHash(vec2(seed*3.1,fi)),hy=sHash(vec2(fi*1.7,seed)),hr=sHash(vec2(seed+fi,9.2));
     float x=-.5+1.38*hx;
     float t=(x+.5)/1.38;
     vec2 c=vec2(x,(hy-.5)*.75*(.25+t));
     float rr=mix(.13,.028,t)*(.5+hr);
     vec2 q=(p-c)*vec2(mix(.75,.33,t),1.);
     s=max(s,1.-smoothstep(rr*.65,rr,length(q)));
    }
    // Fine mist speckle in the cone.
    float cone=smoothstep(.9,.1,abs(p.y)/(.25+.6*(p.x+1.)*.5))*smoothstep(1.,.6,p.x);
    s=max(s,step(.93,sNoise(p*26.+seed*31.))*cone*.8);
   }else if(kind>3.5){
    // The sole of a boot: ball and heel, broken by the tread.
    float ball=length((p-vec2(.28,0.))*vec2(1.7,1.25)),heel=length((p+vec2(.55,0.))*vec2(2.6,1.6));
    s=max(1.-smoothstep(.8,.95,ball),1.-smoothstep(.72,.9,heel))*(.45+.55*step(.35,fract(p.x*4.5)))*(.6+.6*sFbm(p*4.+seed));
   }else if(kind>2.5){
    // On something upright (+x is down): a burst that runs down in streaks.
    vec2 c=p-vec2(-.42,0.);float r=length(c);
    s=1.-smoothstep(.3,.4,r+(sFbm(p*3.4+seed*9.)-.5)*.42);
    for(int i=0;i<8;i++){
     float fi=float(i),a=sHash(vec2(seed*2.3,fi)),b=sHash(vec2(fi,seed*1.7));
     float y=(a-.5)*.95,from=-.42,to=mix(from+.1,-.05+1.*b,grow),w=mix(.022,.055,sHash(vec2(seed+fi,4.)));
     float x=clamp(p.x,from,to);s=max(s,1.-smoothstep(w*.6,w*(1.+.5*smoothstep(to-.16,to,p.x)),length((p-vec2(x,y+.02*sin(p.x*9.+fi)))*vec2(.8,1.))));
     vec2 q=vec2(cos(a*6.28),sin(a*6.28))*mix(.35,.9,b);s=max(s,1.-smoothstep(.02,.05,length(c-q*vec2(.62,1.))));
    }
   }else{
    // Single drop with a crown of tiny satellites.
    float r=length(p);
    s=1.-smoothstep(.42,.55,r+(sNoise(p*5.+seed*17.)-.5)*.2);
    s=max(s,step(.86,sNoise(p*11.+seed*5.))*(1.-smoothstep(.6,.95,r)));
   }
   return clamp(s,0.,1.);
  }
 `;
 function makeStains(){
  const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
  sA=new T.InstancedBufferAttribute(new Float32Array(STAINS*4),4);
  sB=new T.InstancedBufferAttribute(new Float32Array(STAINS*4),4);
  geo.setAttribute('stainA',sA);geo.setAttribute('stainB',sB);
  const u={value:0};
  // Blood is drawn as a dye: frame = frame * mix(1, tint, alpha). The stain
  // inherits exactly the light, shadow and interior masking of the surface
  // beneath it, dark at night and red under lamps. Tints above one mark wet
  // glints that only brighten where the ground is already lit.
  const mat=new T.ShaderMaterial({
   uniforms:{stainClock:u},transparent:true,depthWrite:false,toneMapped:false,fog:false,
   blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.DstColorFactor,blendDst:T.OneMinusSrcAlphaFactor,
   blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
   polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
   vertexShader:decalVertex+`
    void main(){
     vStainA=stainA;vStainB=stainB;vStainUv=uv;
     vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
     // The orthographic view ray keeps the screen position: nudge toward the
     // camera so low snow mounds, rugs and stair noses do not cut the stain.
     mv.z+=.07+stainB.z;
     gl_Position=projectionMatrix*mv;
    }`,
   fragmentShader:decalFragment+`
    void main(){
     float age=max(0.,stainClock-vStainA.y);
     float grow=vStainA.z>0.?1.-.82*exp(-3.*age/vStainA.z):1.;
     vec2 sp=vStainUv*2.-1.;
     float thick=stainShape(sp,vStainA.x,max(.18,grow),vStainA.w);
     float surf=vStainB.x;
     // Snow wicks blood outwards into a pale pink halo.
     float soak=0.;
     if(surf<.5){
      float halo=stainShape(sp*.84,vStainA.x+.11,max(.18,grow),vStainA.w);
      soak=clamp(halo-thick,0.,1.)*(.45+.3*sFbm(sp*9.));
     }
     float dry=smoothstep(25.,260.,age);
     float core=smoothstep(.25,1.,thick);
     vec3 tint=mix(vec3(.5,.016,.022),vec3(.13,.003,.006),core);
     tint=mix(tint,vec3(.17,.045,.035),dry*.75);
     if(surf>1.5)tint*=vec3(.8,.62,.62);
     // Dark asphalt swallows a dark stain: there it has to be redder to be seen.
     else if(surf>.5)tint=mix(mix(vec3(1.7,.06,.07),vec3(.95,.02,.03),core),vec3(.42,.12,.1),dry*.75);
     // Wet glints on thick fresh blood, aligned so they read as a sheen.
     float glint=smoothstep(.62,.95,sNoise(sp*vec2(5.,9.)+vStainA.x*3.))*core*(1.-dry);
     tint+=vec3(1.1,.5,.45)*glint*.55;
     vec3 pink=vec3(.93,.5,.55);
     float a=max(thick,soak*.6);
     vec3 c=mix(pink,tint,thick/max(a,.001));
     float life=1.-smoothstep(420.,900.,age);
     a*=vStainB.y*life;
     if(a<.004)discard;
     gl_FragColor=vec4(c*a,a);
    }`
  });
  const m=new T.InstancedMesh(geo,mat,STAINS);
  m.frustumCulled=false;m.renderOrder=-3;
  // Collapse every slot until it is used.
  tmpM.makeScale(0,0,0);for(let i=0;i<STAINS;i++)m.setMatrixAt(i,tmpM);
  m.userData.clock=u;
  return m;
 }
 // Only the changed places of the long buffers go to the graphics card.
 function touched(i){
  for(const a of [stains.instanceMatrix,sA,sB]){
   const n=a.itemSize,l=a.updateRanges.at(-1);
   if(l&&l.start+l.count===i*n)l.count+=n;else a.addUpdateRange(i*n,n);a.needsUpdate=true;
  }
 }
 // kind 0 pool, 1 spatter, 2 drop. grow: seconds until full size (0 = instant).
 function stain(x,z,dx,dz,len,wid,kind,grow,surfaceKind){
  if(!ready)return;
  const i=ring;ring=(ring+1)%STAINS;
  const indoor=!!county.roomAt(x,z);
  if(kind===0&&len>.7){pools.push({x,z,r:len*.36,t:clock});if(pools.length>70)pools.shift();}
  const sk=surfaceKind!=null&&surfaceKind!==0?surfaceKind:indoor?(county.roomAt(x,z).tube?1:2):(county.porchAt(x,z)||roadDist(x,z)<4.6||bridge(x,z))?1:0;
  const y=surface(x,z);
  // Tilt to the local slope, except on stairs and floors.
  if(sk===0&&len>.35){
   const e=Math.max(.3,len*.35);
   tmpY.set(surface(x-e,z)-surface(x+e,z),2*e,surface(x,z-e)-surface(x,z+e)).normalize();
  }else tmpY.set(0,1,0);
  tmpX.set(dx,0,dz);
  if(tmpX.lengthSq()<1e-6)tmpX.set(1,0,0);
  tmpX.addScaledVector(tmpY,-tmpX.dot(tmpY)).normalize();
  tmpZ.crossVectors(tmpX,tmpY);
  tmpM.makeBasis(tmpX,tmpY,tmpZ);
  const e=tmpM.elements;
  e[0]*=len;e[1]*=len;e[2]*=len;e[8]*=wid;e[9]*=wid;e[10]*=wid;
  e[12]=x;e[13]=y+.012+(i%7)*.0009;e[14]=z;
  stains.setMatrixAt(i,tmpM);
  sA.setXYZW(i,between(0,50),clock,grow,kind);sB.setXYZW(i,sk,between(.85,1),0,0);
  touched(i);return i;
 }

 // ---------- muzzle flash ----------
 // Muzzle flash, after the usual game recipe: a white core with a jagged tongue
 // along the barrel, short side jets, and a wide glow; every shot differs.
 // Two cards facing the camera: part 0 lies along the barrel, 1 is the bloom.
 function makeFlash(){
  const geo=new T.BufferGeometry(),uv=[],part=[];
  for(const k of [1,0])for(const q of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){uv.push(...q);part.push(k);}
  geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(36),3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('part',new T.Float32BufferAttribute(part,1));
  const mat=new T.ShaderMaterial({
   transparent:true,depthWrite:false,toneMapped:false,premultipliedAlpha:true,side:T.DoubleSide,
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
   uniforms:{heat:{value:0},spin:{value:0},big:{value:0}},
   vertexShader:`attribute float part;uniform float big;varying vec2 q;varying float vPart;
    void main(){vPart=part;vec4 o=modelViewMatrix*vec4(0.,0.,0.,1.),e=modelViewMatrix*vec4(0.,0.,1.,1.);
     vec2 a=normalize(e.xy-o.xy),b=vec2(-a.y,a.x);vec4 m=o;float k=1.+.45*big;
     if(part<.5){q=vec2(uv.y*1.3-.3,uv.x*2.-1.);m.xy+=a*q.x*1.75*k+b*q.y*.72*k;m.z+=.6;}
     else{q=uv*2.-1.;m.xy+=a*.35+q*2.1*k;m.z+=.5;}
     gl_Position=projectionMatrix*m;}`,
   fragmentShader:`uniform float heat,spin,big;varying vec2 q;varying float vPart;
    float h1(float n){return fract(sin(n*12.9898+spin*7.31)*43758.5453);}
    float jet(vec2 p,float a,float len,float w){ // a pointed tongue leaving at angle a
     float c=cos(a),s=sin(a);vec2 u=vec2(p.x*c+p.y*s,-p.x*s+p.y*c);float x=u.x/len;
     float edge=w*pow(max(0.,1.-x),1.15)*(.35+1.5*smoothstep(0.,.3,x))*(1.+.22*sin(x*23.+spin*9.));
     return step(0.,x)*step(x,1.)*(1.-smoothstep(edge*.25,edge+.012,abs(u.y)));}
    void main(){
     if(vPart>.5){float r=length(q),a=max(0.,1.-r);gl_FragColor=vec4(vec3(1.,.42,.1)*(a*a*a*.85+a*a*a*a*a*a*1.6)*heat,0.);return;}
     vec2 p=vec2(q.x*1.75,q.y*.72);float open=.55+.45*heat,a=0.;
     a=max(a,jet(p,0.,(1.15+.55*h1(1.))*open,.15));
     a=max(a,jet(p,.16+.12*h1(2.),(.75+.3*h1(3.))*open,.1));
     a=max(a,jet(p,-.16-.12*h1(4.),(.75+.3*h1(5.))*open,.1));
     for(int i=0;i<3;i++){float f=float(i);
      a=max(a,.8*jet(p,.75+.55*f+.3*h1(6.+f),(.24+.3*h1(9.+f))*open,.062));
      a=max(a,.8*jet(p,-.75-.55*f-.3*h1(12.+f),(.24+.3*h1(15.+f))*open,.062));}
     float core=exp(-dot(p-vec2(.16,0.),p-vec2(.16,0.))*vec2(16.,16.).x)+exp(-abs(p.y)*20.)*exp(-max(0.,p.x)*3.)*step(0.,p.x);
     float e=a*(.35+.9*core)+core*.9;e*=smoothstep(0.,.45,heat);
     vec3 c=vec3(1.5,.52,.06)*e+vec3(1.9,1.25,.35)*e*e+vec3(1.3,1.5,1.3)*e*e*e;
     gl_FragColor=vec4(c*1.7,min(.9,e*1.3));
    }`
  });
  const m=new T.Mesh(geo,mat);m.visible=false;m.frustumCulled=false;m.renderOrder=5;
  return m;
 }

 function init(v){
  if(ready||!v||!v.scene||!v.camera)return;
  vista=v;county=v.county;
  tmpM=new T.Matrix4();tmpX=new T.Vector3();tmpY=new T.Vector3();tmpZ=new T.Vector3();
  tmpP=new T.Vector3();tmpS=new T.Vector3();tmpQ=new T.Quaternion();
  drops=makeDrops();mist=makeMist();stains=makeStains();bits=makeBits();flash=makeFlash();
  v.scene.add(drops,mist,stains,flash,bits);
  lastTorch=v.torch?v.torch.position.clone():new T.Vector3();
  ready=true;
 }

 function shot(h){
  if(!ready||!h)return;
  const n=Math.hypot(h.dx,h.dz)||1,dx=h.dx/n,dz=h.dz/n;
  const x=h.x+dx*.16,z=h.z+dz*.16,y=h.y;
  const k=G.level,more=Math.floor(k+rnd()*.999);
  dripBudget=Math.min(40*Math.max(1,k),dripBudget+(h.kill?18:7)*k);
  // Exit spray along the shot, a short back spatter toward the shooter.
  spray(x,y,z,dx,dz,Math.round((h.kill?95:48)*k),h.kill?5.6:4.4,.75+.1*k,1.1+.3*k,h.indoor);
  spray(h.x-dx*.12,y,h.z-dz*.12,-dx,-dz,Math.round(20*k),2.4,1.2,1,h.indoor);
  // To both sides.
  for(const s of [-1,1])spray(x,y,z,-dz*s,dx*s,Math.round((h.kill?34:12)*k),h.kill?3.8:2.6,.9,1.5+.3*k,h.indoor);
  puff(x,y,z,dx,dz,(h.kill?.8:.5)*(.85+.15*k),Math.round((h.kill?9:4)*Math.min(k,2.4)));
  // Spatter on the ground behind the victim, longer for harder hits.
  const d=between(.9,1.7);
  const len=between(.9,1.4)*(h.kill?1.25:1),wid=len*between(.45,.6);
  const a=between(-.22,.22),c=Math.cos(a),s=Math.sin(a);
  const ux=dx*c-dz*s,uz=dz*c+dx*s;
  stain(h.x+ux*(d-len*.25),h.z+uz*(d-len*.25),ux,uz,len,wid,1,.08);
  // Heavier settings: further fans behind the first, wider and longer.
  for(let j=1;j<more*(h.kill?3:1.6);j++){
   const b=j%3?between(-.6,.6):between(-2.9,2.9),e=Math.cos(b),f=Math.sin(b),vx=dx*e-dz*f,vz=dz*e+dx*f,l=len*between(.8,1.35),q=between(.6,1.3+.5*j);
   stain(h.x+vx*q,h.z+vz*q,vx,vz,l,l*between(.4,.65),1,.08);
  }
  if(rnd()<.6*k)stain(h.x+between(-.2,.2),h.z+between(-.2,.2),dx,dz,between(.18,.3),between(.16,.26),2,.3);
  // Whatever stands behind the victim gets its share.
  wall(h.x,y,h.z,dx,dz,h.kill?2.6:1.9,k);
  around(h.x,y,h.z,dx,dz,k,h.kill);
  if(h.kill&&k>.5)for(let j=0;j<Math.min(3,k);j++)jet(h.x+dx*.2,y+.2,h.z+dz*.2,dx,dz,k);
  if(h.kill&&k>.8){const b=between(-.5,.5);wall(h.x,y-.25,h.z,dx*Math.cos(b)-dz*Math.sin(b),dz*Math.cos(b)+dx*Math.sin(b),2.2,k);}
  if(k>.8)shreds(x,y,z,dx,dz,h.kill?Math.round(6*k):rnd()<.6?1:0,h.kill?4:2.4);
  if(h.kill){
   // A few drips where the body sags, then a pool spreading beneath it.
   for(let j=0;j<3*k;j++)stain(h.x+dx*between(-.1,.5)+between(-.25,.25),h.z+dz*between(-.1,.5)+between(-.25,.25),dx,dz,between(.1,.18),between(.1,.16),2,.5);
   if(vista.shake)vista.shake(.32);
   if(pending.length<40)pending.push({t:.65,x:h.x+dx*.35,z:h.z+dz*.35,dx,dz,size:between(1.8,2.5)*Math.min(1.9,.74+.3*k)});
   if(k>1.5&&pending.length<40)pending.push({t:1.5,x:h.x+dx*between(.5,1.1)+between(-.4,.4),z:h.z+dz*between(.5,1.1)+between(-.4,.4),dx,dz,size:between(1.1,1.7)});
  }
 }

 function splat(x,z,dx,dz,power){
  if(!ready)return;
  const p=Math.max(.15,Math.min(1.6,+power||0));
  let n=Math.hypot(dx,dz);if(!(n>1e-4)){dx=1;dz=0;n=1;}
  dx/=n;dz/=n;
  const y=surface(x,z);
  const m=G.level;dripBudget=Math.min(20*Math.max(1,m),dripBudget+Math.round(6*p*m));
  if(vista.shake)vista.shake(.22+.3*Math.min(1,p));
  spray(x,y+.55,z,dx,dz,Math.round((26+44*p)*m),3+4.5*p,.9,2.2,!!county.roomAt(x,z));
  puff(x,y+.5,z,dx,dz,.5+.4*p,Math.round((2+4*p)*Math.min(m,2)));
  const wide=Math.min(1.7,.75+.25*m);stain(x,z,dx,dz,(1.2+1.1*p)*wide,(1.1+.9*p)*wide,0,3.5);
  around(x,y+1,z,dx,dz,m,true);
  if(m>.8)shreds(x,y+.6,z,dx,dz,Math.round(7*p*m),3+4*p);
  const streaks=Math.max(1,Math.round((1+2.5*p)*Math.sqrt(m)));
  for(let k=0;k<streaks;k++){
   const a=between(-.35,.35),c=Math.cos(a),s=Math.sin(a),ux=dx*c-dz*s,uz=dz*c+dx*s;
   const d=between(.6,1.4)+k*between(.7,1.2)*p,len=between(1,1.8)*(.7+.5*p);
   stain(x+ux*d,z+uz*d,ux,uz,len,len*between(.4,.55),1,.05);
  }
 }

 function update(dt,focus){
  if(!ready)return;
  dt=Math.min(.1,Math.max(0,dt||0));
  clock+=dt;stains.userData.clock.value=clock;
  for(let i=pending.length-1;i>=0;i--){
   const q=pending[i];q.t-=dt;
   if(q.t<=0){stain(q.x,q.z,q.dx,q.dz,q.size,q.size*.92,0,6);pending.splice(i,1);}
  }
  stepJets(dt);prints();stepDrops(dt);stepMist(dt,vista.camera);
  // Muzzle flash: Vista's torch is moved to the muzzle on every shot.
  const torch=vista.torch;
  if(torch&&torch.position.distanceToSquared(lastTorch)>1e-8){
   lastTorch.copy(torch.position);flashAge=0;
   const yaw=vista.hero?vista.hero.rotation.y:0;
   flash.position.copy(torch.position);
   flash.rotation.set(0,yaw,0,'YXZ');
   flash.material.uniforms.spin.value=rnd()*6.283;
   flash.material.uniforms.big.value=typeof player!=='undefined'&&player.weapon==='shotgun'?1:typeof player!=='undefined'&&player.weapon==='pistol'?-1.15:0;
  }else flashAge+=dt;
  const heat=Math.max(0,1-flashAge/.075);
  flash.visible=heat>0;flash.material.uniforms.heat.value=heat;
 }

 const G={level:1,smear:(...a)=>{if(G.level>0)smear(...a);},clear(){if(!ready)return;stains.instanceMatrix.clearUpdateRanges();tmpM.makeScale(0,0,0);for(let i=0;i<STAINS;i++)stains.setMatrixAt(i,tmpM);for(let i=0;i<BITS;i++)bits.setMatrixAt(i,tmpM);stains.instanceMatrix.needsUpdate=bits.instanceMatrix.needsUpdate=true;pending.length=jets.length=pools.length=0;soles=0;lastFoot=null;dn=mn=0;}}; // 0: no blood (settings.js); the muzzle flash stays
 return Object.assign(G,{init,surface,update,spray:(...a)=>{if(ready&&G.level>0)spray(...a);},shot:(...a)=>{if(G.level>0)shot(...a);},splat:(...a)=>{if(G.level>0)splat(...a);},stain:(...a)=>{if(G.level>0)stain(...a);}});
})();
