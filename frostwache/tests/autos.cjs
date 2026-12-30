// Textured cars: packed data, class sizes, parts, snow caps, dents, parked instances.
const fs=require('fs'),vm=require('vm'),assert=require('assert').strict,path=require('path');
const W=path.join(__dirname,'../game/world/'),c={console,Math,performance,Uint8Array,Float32Array,atob,setTimeout,Image:class{decode(){return Promise.resolve();}}};c.window=c;c.self=c;c.globalThis=c;
vm.createContext(c);
for(const f of ['three.min','autos-data','gear-data','autos'])vm.runInContext(fs.readFileSync(W+f+'.js','utf8'),c,{filename:f});
c.assert=assert;
vm.runInContext(`var T=THREE,ground=()=>0,Props={snowMat:new T.MeshStandardMaterial({vertexColors:true})};`,c);
for(const f of ['actors','deform'])vm.runInContext(fs.readFileSync(W+f+'.js','utf8'),c,{filename:f});
vm.runInContext(`(()=>{
 assert(Autos.on);const finite=g=>{for(const v of g.attributes.position.array)if(!Number.isFinite(v))return false;return true;};
 for(const name in Autos.D){
  const d=Autos.D[name],g=Autos.whole(name);assert(finite(g),name);g.computeBoundingBox();const b=g.boundingBox;
  assert(Math.abs(b.max.z-d.hl)<.1&&Math.abs(b.min.z+d.hl)<.1&&b.max.x<d.hw+.25&&b.min.y>-.12,name+' measures '+JSON.stringify(b));
  assert(g.index.count/3<(d.more?11000:10600),name+' triangle budget');
  const s=Autos.cap(name,.19);assert(finite(s)&&(d.hl<.6||s.index.count>300),name+' snow cap');
 }
 for(const kind in Autos.KINDS){
  const S=Actors.VEHICLES[kind],n=Autos.KINDS[kind].length,used=new Set();
  for(let i=0;i<n*3;i++){
   const {name}=Autos.pick(kind,i);used.add(name);const d=Autos.D[name];
   assert(Math.abs(S.hl-d.hl)<.35&&Math.abs(S.hw-d.hw)<.16,kind+'/'+name+' body fits its collision size '+[S.hl,d.hl,S.hw,d.hw]);
  }
  assert.equal(used.size,n,kind+' shows every model');
  const m=Actors.vehicle(kind,0);m.userData.animate(1,.4,false,0,0,1,0,true);m.userData.snowCap(1);m.userData.shedSnow(false);
  const mesh=[];m.traverse(o=>{if(o.isMesh&&o.geometry.userData.weld)mesh.push(o);});assert(mesh.length>=5,kind+' has body and wheels');
  m.userData.crush(S.hl>3?1:.8,.6,S.hl*.95,-.1,-1,.8);
  const moved=mesh.some(o=>o.geometry.attributes.position.array.some(v=>!Number.isFinite(v)));assert(!moved,kind+' dents stay finite');
  if(S.hl<3&&m.userData.parts.bumper1){const p=m.userData.detach('bumper1');assert(p,kind+' loses its bumper');}
 }
 const scene=new T.Scene(),lot=new Autos.Lot(scene);
 lot.add('semi',0,0,1,{snow:1});lot.add('classic',9,0,1,{snow:0});lot.add('van',500,0,1,{snow:.4});
 lot.ready().stream((x)=>x<100);
 const n=lot.meshes.reduce((s,m)=>s+m.count,0);assert.equal(n,5,'two bodies, their shadow shells and one snow cap in view');
})()`,c);
console.log('Autos: data, sizes, parts, snow, dents and parked instances passed.');
