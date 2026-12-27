// Localised vehicle body deformation.
//
// Every vehicle model registers its body meshes with Deform.prepare(). Each
// instance gets private geometry (the shared part cache keeps the pristine
// copy), a rest copy of its positions and colours and an offset buffer that
// accumulates dents. Deform.crush() pushes the vertices around a contact point
// (vehicle-local) along the impact direction:
//   - ellipsoidal reach: wide across the struck face, shallow into the body,
//   - smoothstep falloff to zero at the radius, so the dent has soft edges,
//   - position-hashed sine noise for creases (a pure function of the rest
//     position, so split box corners never tear apart),
//   - a cap on the accumulated depth along the impact axis and on the total
//     offset, so nothing pushes through the cabin however often it is hit,
//   - scraped paint (towards bare grey) where the metal is bent, crazed glass
//     (pale) and smashed lamp lenses (dark) inside the dent.
// Recomputed normals make the creases catch the light. Side and rear windows
// get spider cracks on the struck side; lamp glass bursts into Shards.
// Each hit is recorded compactly ([x,y,z,dx,dz,energy], vehicle-local) so the
// save can replay the exact deformation later (Deform.replay).
var Deform=(()=>{
 const GLASS=new THREE.Color(0x243849),SCUFF=[.46,.47,.49],CRAZE=[.74,.82,.88],DEAD=[.07,.07,.075];
 const crackMat=new THREE.LineBasicMaterial({color:0xf2f8fc});
 const v3=new THREE.Vector3();
 // Matching colours stay exact in Float32 after the merge in actors.js part().
 const near=(a,i,c)=>Math.abs(a[i]-c.r)<.004&&Math.abs(a[i+1]-c.g)<.004&&Math.abs(a[i+2]-c.b)<.004;

 // Low-poly parts are mostly long boxes whose only vertices sit at the
 // corners; a dent in the middle of a door would not show. Split every
 // triangle with an edge longer than `edge` into four (shared edge midpoints,
 // so neighbours split the same edge and no cracks open), a few rounds.
 function subdivide(g,edge=.34,rounds=4,limit=40000){
  let pos=Array.from(g.attributes.position.array),nor=Array.from(g.attributes.normal?.array||[]),col=Array.from(g.attributes.color?.array||[]);
  let idx=g.index?Array.from(g.index.array):Array.from({length:pos.length/3},(_,i)=>i);
  const e2=edge*edge;
  const d2=(a,b)=>{const x=pos[a*3]-pos[b*3],y=pos[a*3+1]-pos[b*3+1],z=pos[a*3+2]-pos[b*3+2];return x*x+y*y+z*z;};
  for(let r=0;r<rounds&&pos.length/3<limit;r++){
   const mid=new Map(),out=[];let split=false;
   const half=(a,b)=>{
    const key=a<b?a*1e6+b:b*1e6+a;
    let m=mid.get(key);if(m!==undefined)return m;
    m=pos.length/3;mid.set(key,m);
    for(const arr of [pos,nor,col])if(arr.length)for(let q=0;q<3;q++)arr.push((arr[a*3+q]+arr[b*3+q])/2);
    return m;
   };
   for(let t=0;t<idx.length;t+=3){
    const a=idx[t],b=idx[t+1],c=idx[t+2];
    if(Math.max(d2(a,b),d2(b,c),d2(c,a))<=e2){out.push(a,b,c);continue;}
    split=true;
    const ab=half(a,b),bc=half(b,c),ca=half(c,a);
    out.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
   }
   idx=out;if(!split)break;
  }
  const n=new THREE.BufferGeometry();
  n.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  if(nor.length)n.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  if(col.length)n.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  n.setIndex(idx);
  return n;
 }

 // meshes: body shells; lamps: lamp lens meshes (heads and tails); S: VEHICLES
 // entry {hl,hw,h,dent}. Returns the per-model state.
 // The private, subdivided geometry is made on the first dent only, so a
 // parked car that is never touched keeps sharing the cached buffers.
 function prepare(root,{meshes,lamps=[],S}){
  const st={root,list:[],meshes:meshes.filter(m=>m?.geometry),lamps:lamps.filter(m=>m?.geometry),ready:false,
   S,scale:S.dent||1,hits:[],cracks:[],shell:meshes[0]?.parent||root};
  root.userData.deform=st;
  return st;
 }
 // Recomputed normals, averaged across UV seams where a mesh has them.
 function normals(g){
  g.computeVertexNormals();
  const w=g.userData.weld;if(!w)return;
  const n=g.attributes.normal.array,sum=new Float32Array(n.length);
  for(let i=0;i<w.length;i++)for(let q=0;q<3;q++)sum[w[i]*3+q]+=n[i*3+q];
  for(let i=0;i<w.length;i++){const a=w[i]*3,l=Math.hypot(sum[a],sum[a+1],sum[a+2])||1;for(let q=0;q<3;q++)n[i*3+q]=sum[a+q]/l;}
 }
 function ensure(st){
  if(st.ready)return st;
  st.ready=true;
  for(const m of st.meshes.concat(st.lamps)){
   const lamp=st.lamps.includes(m);
   // Textured shells (autos.js) are dense already and carry UVs.
   const skin=!lamp&&m.geometry.userData.weld;
   const src=m.geometry;m.geometry=lamp||skin?src.clone():subdivide(src);if(skin)m.geometry.userData={weld:skin,glass:src.userData.glass};
   const g=m.geometry,pos=g.attributes.position.array,col=g.attributes.color?.array;
   m.userData.rest=pos.slice();
   const kind=new Uint8Array(pos.length/3); // 0 paint, 1 glass, 2 lamp
   if(col)for(let i=0;i<kind.length;i++)kind[i]=lamp?2:(skin?src.userData.glass[i]:near(col,i*3,GLASS))?1:0;
   st.list.push({m,rest:m.userData.rest,off:new Float32Array(pos.length),col:col?col.slice():null,kind,lamp});
  }
  return st;
 }

 // Smooth, deterministic noise in [-1,1] from a rest position.
 const crease=(x,y,z)=>Math.sin(x*9.1+z*3.7+1.3)*Math.sin(y*11.3-z*7.9)*.7+Math.sin(x*23.1-y*17.7+z*13.3)*.3;
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

 // Dent at local point (x,y,z) pushed along the horizontal direction (dx,dz)
 // (pointing into the body) with impact energy e (0..~1.2, play.js scale).
 function crush(st,x,y,z,dx,dz,e,replay=false){
  if(!st||!Number.isFinite(x+y+z+dx+dz+e)||e<=0)return null;
  ensure(st);
  const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
  const k=st.scale,E=Math.min(1.2,e);
  const r=(.48+.72*Math.min(1,E))*k;                 // reach across the face
  const longi=Math.abs(dz)>.7;
  const maxD=(longi?.6:.33)*k;                        // crumple zone vs door depth
  const depth=Math.min(maxD,.04+.8*E);
  const tx=dz,tz=-dx,belt=st.S.h*.62;
  // A nose or tail hit folds the whole front up to the hood line; a side hit stays below the windows.
  const vw=longi?.45:.9;
  const broken=[];let glassHit=0,gx=0,gy=0,gz=0,gn=0;
  for(const p of st.list){
   const a=p.m.geometry.attributes.position.array,rest=p.rest,off=p.off,col=p.col;
   const ca=p.m.geometry.attributes.color?.array;
   let moved=false,tinted=false;
   for(let i=0,j=0;i<a.length;i+=3,j++){
    const qx=rest[i],qy=rest[i+1],qz=rest[i+2];
    const vx=qx-x,vy=qy-y,vz=qz-z,along=vx*dx+vz*dz;
    const px=vx-along*dx,pz=vz-along*dz;
    // Windows above a struck panel craze further up than the metal bends.
    if(col&&p.kind[j]===1&&E>.09){
     const g=Math.sqrt(px*px+pz*pz+vy*vy*.3+along*along*.45)/(r*1.15);
     if(g<1){
      const wg=smooth(1-g),c=Math.min(.92,wg*2.4*Math.min(1,E*2.6));
      if(c>.08){
       for(let q=0;q<3;q++)ca[i+q]=Math.max(ca[i+q],col[i+q]+(CRAZE[q]-col[i+q])*c);
       tinted=true;glassHit+=wg;gx+=qx*wg;gy+=qy*wg;gz+=qz*wg;gn+=wg;
      }
     }
    }
    const reach=Math.sqrt(px*px+pz*pz+vy*vy*vw+along*along*(along<0?3:.45));
    if(reach>=r)continue;
    let w=smooth(1-reach/r);
    if(qy>belt)w*=.55; // pillars and roof are stiffer than the panels
    const n=crease(qx,qy,qz),push=depth*w*(.7+.55*n);
    off[i]+=dx*push+tx*push*.34*n;
    // Sheet metal folds: up and down along creases; a crushed nose tents upwards.
    off[i+1]+=push*(.42*crease(qz,qx,qy)-.08+(longi?.28*Math.max(0,n):0));
    off[i+2]+=dz*push+tz*push*.34*n;
    // Limit: along the impact axis and overall.
    const in_=off[i]*dx+off[i+2]*dz;
    if(in_>maxD){off[i]-=dx*(in_-maxD);off[i+2]-=dz*(in_-maxD);}
    const len=Math.hypot(off[i],off[i+1],off[i+2]),cap=maxD*1.2;
    if(len>cap){const s=cap/len;off[i]*=s;off[i+1]*=s;off[i+2]*=s;}
    a[i]=qx+off[i];a[i+1]=qy+off[i+1];a[i+2]=qz+off[i+2];moved=true;
    if(!col)continue;
    const kind=p.kind[j];
    if(kind===2){
     if(w>.12&&E>.035){ca[i]=DEAD[0];ca[i+1]=DEAD[1];ca[i+2]=DEAD[2];broken.push(qx,qy,qz);}
    }else if(kind===1){
     // Crazed above.
    }else{
     const bent=Math.min(1,Math.hypot(off[i],off[i+1],off[i+2])/maxD);
     // Scraped to bare grey where it bent most; creases fall dark, ridges catch light.
     const c=Math.min(.62,bent*.8)*(.7+.3*n);
     const shade=bent>.25?(n<-.35?.55:n>.45?1.18:1):1;
     for(let q=0;q<3;q++)ca[i+q]=Math.min(1,(col[i+q]+(SCUFF[q]-col[i+q])*c)*shade);
    }
   }
   if(tinted&&!moved)p.m.geometry.attributes.color.needsUpdate=true;
   if(moved){
    const g=p.m.geometry;
    g.attributes.position.needsUpdate=true;if(ca)g.attributes.color.needsUpdate=true;
    normals(g);g.computeBoundingSphere();
   }
  }
  if(glassHit>.4&&E>.12&&st.cracks.length<8)crack(st,gx/gn,gy/gn,gz/gn,dx,dz,E);
  if(!replay&&typeof Shards!=='undefined'){
   const world=(lx,ly,lz)=>{st.shell.updateWorldMatrix(true,false);return st.shell.localToWorld(v3.set(lx,ly,lz));};
   if(broken.length){
    let sx=0,sy=0,sz=0;const m=broken.length/3;
    for(let i=0;i<broken.length;i+=3){sx+=broken[i];sy+=broken[i+1];sz+=broken[i+2];}
    const p=world(sx/m,sy/m,sz/m);Shards.burst(p.x,p.y,p.z,0,0,Math.min(14,4+Math.round(E*20)),'glass');
   }
   if(glassHit>.4&&E>.12){const p=world(gx/gn,gy/gn,gz/gn);Shards.burst(p.x,p.y,p.z,0,0,Math.min(16,3+Math.round(E*18)),'glass');}
  }
  const rec=[x,y,z,dx,dz,Math.min(1.2,e)].map(n=>Math.round(n*1000)/1000);
  st.hits.push(rec);
  return rec;
 }

 // Spider cracks on the window nearest the dent, in the glass plane facing out.
 function crack(st,cx,cy,cz,dx,dz,E){
  const ox=-dx,oz=-dz,ux=-oz,uz=ox; // u: horizontal in the pane, y: up
  let seed=(Math.abs(cx*7919+cz*104729+cy*31)|0)%2147483646+1;
  const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const pts=[],arms=6+Math.round(E*6),size=.12+E*.22;
  for(let k=0;k<arms;k++){
   let a=k/arms*2*Math.PI+rnd()*.6,u=0,y=0;
   for(let n=0;n<3;n++){
    const l=size*(.35+rnd()*.5),nu=u+Math.cos(a)*l,ny=y+Math.sin(a)*l*.8;
    pts.push(cx+ux*u+ox*.05,cy+y,cz+uz*u+oz*.05,cx+ux*nu+ox*.05,cy+ny,cz+uz*nu+oz*.05);
    u=nu;y=ny;a+=rnd()-.5;
   }
  }
  // A ring around the impact centre.
  for(let k=0;k<10;k++){
   const a=k/10*2*Math.PI,b=(k+1)/10*2*Math.PI,q=size*.3;
   pts.push(cx+ux*Math.cos(a)*q+ox*.05,cy+Math.sin(a)*q*.8,cz+uz*Math.cos(a)*q+oz*.05,
    cx+ux*Math.cos(b)*q+ox*.05,cy+Math.sin(b)*q*.8,cz+uz*Math.cos(b)*q+oz*.05);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  const lines=new THREE.LineSegments(g,crackMat);lines.userData.crack=true;
  st.shell.add(lines);st.cracks.push(lines);
 }

 function reset(st){
  if(!st)return;
  for(const p of st.list){
   const g=p.m.geometry;
   g.attributes.position.array.set(p.rest);p.off.fill(0);g.attributes.position.needsUpdate=true;
   if(p.col){g.attributes.color.array.set(p.col);g.attributes.color.needsUpdate=true;}
   normals(g);g.computeBoundingSphere();
  }
  for(const c of st.cracks){c.parent?.remove(c);c.geometry.dispose();}
  st.cracks.length=0;st.hits.length=0;
 }
 function replay(st,hits){
  if(!st||!Array.isArray(hits))return 0;
  let n=0;
  for(const h of hits)if(Array.isArray(h)&&h.length===6&&h.every(Number.isFinite)&&crush(st,...h,true))n++;
  return n;
 }

 // Contact on the body box: from the point `at` on the long axis, walk out
 // against the inward direction (dx,dz) to the box face. Vehicle-local.
 // `side` shifts the start across the body (local x) for off-centre hits.
 function contact(S,at,dx,dz,y=S.h*.52,side=0){
  const l=Math.hypot(dx,dz)||1,ox=-dx/l,oz=-dz/l;
  const hl=S.hl*.97,hw=S.hw*.97,a=Math.max(-hl,Math.min(hl,at)),b=Math.max(-hw,Math.min(hw,side));
  const t1=Math.abs(ox)>1e-6?(ox>0?hw-b:hw+b)/Math.abs(ox):Infinity,t2=Math.abs(oz)>1e-6?(oz>0?hl-a:hl+a)/Math.abs(oz):Infinity;
  const t=Math.min(t1,t2);
  return {x:b+ox*t,y,z:a+oz*t,dx:dx/l,dz:dz/l};
 }
 // World impact (normal from the obstacle towards the vehicle) to local.
 function local(s,S,at,nx,nz,y,side=0){
  const ax=Math.sin(s.yaw),az=Math.cos(s.yaw);
  return contact(S,at,nx*az-nz*ax,nx*ax+nz*az,y,side);
 }
 return {prepare,ensure,crush,reset,replay,contact,local,subdivide};
})();
