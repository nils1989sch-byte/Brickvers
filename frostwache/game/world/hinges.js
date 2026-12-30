'use strict';
/* Open doors, boots, tailgates and rear doors of parked wrecks. The panels are
   cut out of the user's own car models (autos-data.js) along the seams below and
   hung on hinges; behind them stands a plain dark interior with seats.
     Hinges.open(county)   leaves some of the parked cars open (q.open)
     Hinges.stream(lot,q,matrix,tint)  called by Autos.Lot for such a car
   Metres in the car's frame: +z ahead, y up from the road, x to its left. */
var Hinges=(()=>{
 const T=THREE,PI=Math.PI;
 // door: outline in (z,y); boot: everything behind z and above y, hinged in front.
 const CARS={
  classic:{door:[[-.08,.33],[.98,.33],[1.03,.93],[.47,1.37],[-.08,1.39]],boot:[-1.6,.74],deck:.98,roof:1.4},
  scarlet:{door:[[-.15,.4],[.95,.4],[1,1.12],[.35,1.53],[-.15,1.56]],boot:[-1.68,.9],deck:1.2,roof:1.58},
  merc:{door:[[-.2,.3],[.85,.3],[.95,.95],[.4,1.35],[-.2,1.37]],boot:[-1.62,.72],deck:1,roof:1.38},
  wagon:{door:[[-.2,.36],[.85,.36],[.95,.95],[.4,1.35],[-.2,1.37]],boot:[-1.8,.72],deck:1.34,roof:1.38},
  police:{door:[[-.25,.38],[.85,.38],[.9,1.06],[.25,1.48],[-.25,1.5]],boot:[-1.86,.84],deck:1.14,roof:1.52},
  suv:{door:[[-.1,.62],[1.08,.62],[1.1,1.34],[.6,1.88],[-.1,1.9]],back:[-2.16,.78,2.08,.88],roof:1.95},
  pickup:{door:[[-.22,.6],[1.05,.6],[1.1,1.38],[.6,1.8],[-.22,1.83]],gate:[-2.3,.86],roof:1.86,rear:-.3},
  ambulance:{wings:[-3.05,.42,2.42,.62],roof:2.5}
 };
 const on=()=>typeof Autos!=='undefined'&&Autos.on;
 // ---------- cutting ----------
 // A vertex is [x,y,z, nx,ny,nz, u,v]; a plane [a,b,c,d] keeps a*x+b*y+c*z+d>=0.
 function split(poly,p){
  const keep=[],rest=[],h=poly.map(v=>p[0]*v[0]+p[1]*v[1]+p[2]*v[2]+p[3]);
  poly.forEach((v,i)=>{
   const j=(i+1)%poly.length,w=poly[j];(h[i]>=0?keep:rest).push(v);
   if(h[i]>=0!==h[j]>=0){const t=h[i]/(h[i]-h[j]),m=v.map((a,k)=>a+(w[k]-a)*t);keep.push(m);rest.push(m);}
  });
  return [keep,rest];
 }
 function carve(tris,planes){
  const inside=[],outside=[];
  for(const t of tris){
   let q=t;
   for(const p of planes){const [a,b]=split(q,p);if(b.length>2)outside.push(b);q=a;if(q.length<3)break;}
   if(q.length>2)inside.push(q);
  }
  return [inside,outside];
 }
 function build(polys){
  const P=[],N=[],U=[];
  for(const q of polys)for(let i=1;i<q.length-1;i++)for(const v of [q[0],q[i],q[i+1]]){P.push(v[0],v[1],v[2]);N.push(v[3],v[4],v[5]);U.push(v[6],v[7]);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.computeBoundingSphere();return g;
 }
 // uv -1: black filler, -2: seats and door panels, -3: light goods (shader in autos.js).
 // belt: [height of the sills, width and length left at the top, shift ahead]; the
 // walls lean inwards above it like the windows, or they would stand out of the car.
 function solid(out,x,y,z,w,h,l,tone,inverse=false,tilt=0,belt=null){
  const b=belt?new T.BoxGeometry(w,h,l,1,2,1):new T.BoxGeometry(w,h,l);
  if(belt){const q=b.attributes.position;for(let i=0;i<q.count;i++){const k=q.getY(i);if(Math.abs(k)<1e-4)q.setY(i,belt[0]-y);else if(k>0)q.setXYZ(i,q.getX(i)*belt[1],k,q.getZ(i)*belt[2]+belt[3]);}}
  const g=b.toNonIndexed();if(tilt)g.rotateX(tilt);const p=g.attributes.position,n=g.attributes.normal;
  for(let i=0;i<p.count;i+=3){const t=[0,1,2].map(k=>[p.getX(i+k)+x,p.getY(i+k)+y,p.getZ(i+k)+z,...['X','Y','Z'].map(a=>n['get'+a](i+k)*(inverse?-1:1)),tone,tone]);out.push(inverse?t.reverse():t);}
 }
 const sets=new Map();
 function parts(name){
  if(sets.has(name))return sets.get(name);
  const C=CARS[name],D=Autos.D[name],g=Autos.whole(name),p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,I=g.index.array;let tris=[];
  for(let i=0;i<I.length;i+=3)tris.push([0,1,2].map(k=>{const v=I[i+k];return [p.getX(v),p.getY(v),p.getZ(v),n.getX(v),n.getY(v),n.getZ(v),u.getX(v),u.getY(v)];}));
  const panels=[],hw=D.hw,hl=D.hl;
  // Cut one panel; its back is a second skin a little further in.
  const panel=(key,planes,hinge,axis,sign,inward)=>{
   const [a,b]=carve(tris,planes);tris=b;
   const back=a.map(q=>q.map(v=>[v[0]+inward[0],v[1]+inward[1],v[2]+inward[2],-v[3],-v[4],-v[5],-2,-2]).reverse());
   const geo=build([...a,...back]);geo.translate(-hinge[0],-hinge[1],-hinge[2]);panels.push({key,geo,hinge,axis,sign});
  };
  const inner=[];
  if(C.door){
   for(const s of [1,-1]){
    const o=C.door,pl=[[s,0,0,-hw*.42]];
    // The outline runs against the clock seen from +x with z to the right.
    o.forEach(([z,y],i)=>{const [z2,y2]=o[(i+1)%o.length];pl.push([0,z2-z,-(y2-y),-(z2-z)*y+(y2-y)*z]);});
    panel(s>0?'l':'r',pl,[s*hw*.95,0,o[1][0]],'y',-s,[-s*.05,0,0]);
   }
   const o1=C.door,z1=C.door[2][0]+.06,z0=C.rear??-1.35,y0=C.door[0][1]-.06,w=hw*2-.2;
   // The windscreen runs from the second to the third corner of the door.
   const sill=o1[2][1]-.04,front=o1[3][0]-.1,rear=z0+(name==='suv'||name==='wagon'?.12:.45),top=C.roof-.1;
   solid(inner,0,(y0+top)/2,(z0+z1)/2,w,top-y0,z1-z0,-1,true,0,[sill,name==='pickup'||name==='suv'?.74:.66,(front-rear)/(z1-z0),(front+rear)/2-(z0+z1)/2]);
   for(const s of [1,-1]){solid(inner,s*hw*.42,y0+.17,.28,hw*.62,.2,.56,-2);solid(inner,s*hw*.42,y0+.5,-.05,hw*.62,.66,.16,-2,false,-.2);}
   solid(inner,0,y0+.42,z1-.2,w-.06,.3,.3,-2);solid(inner,hw*.42,y0+.56,z1-.42,.36,.36,.03,-2,false,.5);
  }
  if(C.boot){
   const [z,y]=C.boot,w=hw*.84;
   panel('t',[[0,0,-1,z],[0,1,0,-y],[1,0,0,w],[-1,0,0,w]],[0,C.deck,z],'x',1,[0,-.045,.03]);
   const l=hl+z-.1,h=C.deck-.5;solid(inner,0,.46+h/2,z-l/2+.02,w*2-.02,h-.02,l,-1,true);
   solid(inner,-.3,.6,z-l*.5,.62,.24,l*.55,-3);solid(inner,.38,.57,z-l*.45,.42,.18,l*.6,-2);
  }
  if(C.back){
   const [z,y0,y1,w]=C.back;panel('t',[[0,0,-1,z],[0,1,0,-y0],[0,-1,0,y1],[1,0,0,w],[-1,0,0,w]],[w,0,z],'y',-1,[0,0,.05]);
   solid(inner,0,(y0+C.roof-.12)/2,z+.62,w*2-.06,C.roof-.12-y0,1.24,-1,true,0,[1.3,.8,.94,.03]);solid(inner,-.34,y0+.2,z+.5,.7,.34,.6,-3);solid(inner,.4,y0+.16,z+.4,.5,.24,.5,-2);
  }
  if(C.gate){
   const [z,y]=C.gate,w=hw*.8;panel('t',[[0,0,-1,z],[0,1,0,-y],[1,0,0,w],[-1,0,0,w]],[0,y,z],'x',-1,[0,0,.05]);
  }
  if(C.wings){
   const [z,y0,y1,w]=C.wings;
   for(const s of [1,-1])panel(s>0?'l':'r',[[0,0,-1,z],[0,1,0,-y0],[0,-1,0,y1],[s,0,0,0],[-s,0,0,w]],[s*w,0,z],'y',-s,[0,0,.05]);
   solid(inner,0,(y0+y1)/2,z+1.35,w*2+.5,y1-y0,2.9,-1,true);solid(inner,.02,y0+.42,z+1.2,.56,.12,1.9,-3);solid(inner,-.62,y0+.35,z+1.3,.3,.7,2,-2);
  }
  const r={body:build([...tris,...inner]),panels,lid:C.boot?.[0]??null};sets.set(name,r);return r;
 }
 // ---------- drawing ----------
 const o=new T.Object3D(),m=new T.Matrix4();
 const CAP=26;
 // The meshes of one model, made while the world loads (scene.js extends the materials).
 function ready(lot,name){
  const t=lot.type(name);if(t.hinged)return t.hinged;
  const p=parts(name),mk=(g,n,cast)=>{const q=new T.InstancedMesh(g,t.body.material,n);q.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3);q.count=0;q.castShadow=cast;q.receiveShadow=true;q.frustumCulled=false;lot.scene.add(q);lot.meshes.push(q);return q;};
  return t.hinged={body:mk(p.body,CAP,false),panels:p.panels.map(q=>({...q,mesh:mk(q.geo,CAP,true)})),lid:p.lid,
   cap:p.lid===null?null:(()=>{const q=new T.InstancedMesh(Autos.cap(name,.09,p.lid+.12),Props.snowMat,CAP);q.count=0;q.receiveShadow=true;q.frustumCulled=false;lot.scene.add(q);lot.meshes.push(q);return q;})()};
 }
 function stream(lot,c,matrix,tint){
  const h=lot.type(c.name).hinged;if(!h||h.body.count>=CAP)return null;
  const put=(q,mat)=>{const i=q.count++;q.setMatrixAt(i,mat);if(q.instanceColor)q.instanceColor.setXYZ(i,...tint);};
  put(h.body,matrix);
  for(const p of h.panels){
   const a=(c.open[p.key]||0)*p.sign;o.position.set(...p.hinge);o.rotation.set(p.axis==='x'?a:0,p.axis==='y'?a:0,0);o.updateMatrix();put(p.mesh,m.multiplyMatrices(matrix,o.matrix));
  }
  return h;
 }
 // ---------- which cars ----------
 const hash=(a,b)=>{const s=Math.sin(a*91.7+b*263.3)*43758.5453;return s-Math.floor(s);};
 function open(county,luggage){
  const lot=county.lot;if(!lot||!on())return 0;
  let n=0;
  for(const q of lot.cars){
   const C=CARS[q.name];if(!C||q.snow>1.02||Math.abs(q.roll)>.2||Math.abs(q.pitch)>.25)continue;
   const k=hash(q.x,q.z);if(k>.17)continue;
   const s=Math.sin(q.yaw),c=Math.cos(q.yaw),D=Autos.D[q.name],free=(x,z,r=.3)=>county.valid(q.x+c*x+s*z,q.z-s*x+c*z,r),a={};
   if(C.door)for(const [key,e,p] of [['l',1,.75],['r',-1,.42]])if(hash(q.z+e,q.x)<p&&free(e*(D.hw+.62),.35)&&free(e*(D.hw+.45),0))a[key]=.6+.65*hash(q.x+e,q.z);
   if(C.wings&&free(0,-D.hl-.8,.6)){a.l=1.75;a.r=1.2+hash(q.z,q.x);}
   if((C.boot||C.back||C.gate)&&hash(q.x-3,q.z)<.5&&(C.boot||free(0,-D.hl-.6)))a.t=C.gate?1.5:C.back?1.5:1.05+.2*k;
   if(!Object.keys(a).length)continue;
   q.open=a;n++;ready(lot,q.name);
   if(a.t&&luggage&&free(.3,-D.hl-.75,.35))luggage(q.x+c*.3-s*(D.hl+.75),q.z-s*.3-c*(D.hl+.75),q.yaw+k*9);
  }
  return n;
 }
 return {CARS,parts,ready,stream,open};
})();
