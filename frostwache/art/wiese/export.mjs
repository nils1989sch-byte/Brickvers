import {createTree,createMeshLOD,createHangingPlants,createRock,rockPresets,createGrassTile,generateGroundMaps,groundSettings} from 'threejs-tree-gen';
import fs from 'fs';import vm from 'vm';
const [,,part='0',of='1']=process.argv,OUT='raw';fs.mkdirSync(OUT,{recursive:true});
// id, species, extra, triangles near, far, texture size
const L=[
['pine','Eastern White Pine',{},9000,1600],['pine2','Eastern White Pine',{seed:31,variant:'old'},9000,1600],['spruce','Red Spruce',{},9000,1600],['fir','Balsam Fir',{seed:9},8000,1500],
['birch','Paper Birch',{},12000,1500],['maple','Sugar Maple',{leaf:'#5f8f35',tips:'#a9c558'},15000,1600],['oak','Northern Red Oak',{seed:12,leaf:'#4d7a30',tips:'#93b04c'},15000,1600],['dead','Northern Red Oak',{seed:3,variant:'dead'},16000,5000],['maplered','Sugar Maple',{seed:21},15000,1600],['sapling','Quaking Aspen',{variant:'sapling',height:5,leaf:'#6f9a3c',tips:'#b6cc62'},3500,700],
['blueberry','Highbush Blueberry',{},2600,500],['dogwood','Red Osier Dogwood',{},2600,500],['ninebark','Common Ninebark',{},2600,500],['bramble','Blackberry Bramble',{},2600,500],
['fern','Ostrich Fern',{},700,120],['bracken','Bracken',{},700,120],
['lupine','Large-leaved Lupine',{},900,120],['daisy','Oxeye Daisy',{},900,120],['susan','Black-eyed Susan',{},900,120],['fireweed','Fireweed',{},900,120],['goldenrod','Canada Goldenrod',{},900,120],['poppy','Common Poppy',{},900,120],['dandelion','Dandelion',{},700,100],['nettle','Stinging Nettle',{},700,120],
['reed','Common Reed',{},900,160],['cattail','Broadleaf Cattail',{},900,160],
['maize','Maize',{},900,160],['log','Mossy Fallen Timber',{},1800,400],['stump','Splintered Stump',{},1200,300],['agaric','Fly Agaric',{},700,150],
];
const CARDS=new Set(['reed','maize']);
const tri=m=>(m.geometry.index?.count||m.geometry.attributes.position.count)/3;
function put(id,k,lod,g){const f={};for(const n of ['position','normal','uv','color']){const a=g.attributes[n];if(!a)continue;const o=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)o[i*a.itemSize+j]=a.getComponent(i,j);fs.writeFileSync(`${OUT}/${id}.${k}${lod}.${n}`,Buffer.from(o.buffer));f[n]=a.itemSize;}
 const ix=Uint32Array.from(g.index?g.index.array.slice(0,g.index.count):Array.from({length:g.attributes.position.count},(_,i)=>i));fs.writeFileSync(`${OUT}/${id}.${k}${lod}.index`,Buffer.from(ix.buffer));return {f,tris:ix.length/3};}
function maps(id,k,m){const o={};for(const [n,t] of [['a',m.map],['n',m.normalMap],['r',m.roughnessMap]]){const i=t?.image;if(!i?.data||i.width<4)continue;fs.writeFileSync(`${OUT}/${id}.${k}.${n}.rgba`,Buffer.from(i.data.buffer,i.data.byteOffset,i.data.byteLength));o[n]=[i.width,i.height,i.data.length/i.width/i.height,t.flipY];}o.ns=m.normalScale?.toArray();return o;}
function save(id,parts,ms,extra={}){const meta={lods:[],maps:ms,...extra};parts.forEach((gs,l)=>{const o={};for(const [k,g] of Object.entries(gs))if(g&&tri({geometry:g})>0)o[k]=put(id,k,l,g);meta.lods.push(o);});fs.writeFileSync(`${OUT}/${id}.json`,JSON.stringify(meta));console.log(id,meta.lods.map(l=>Object.entries(l).map(([k,v])=>k+v.tris).join('+')).join(' | '),JSON.stringify(ms).slice(0,150));}
let n=0;const mine=()=>n++%of==part;
for(const [id,species,x,near,far] of L){if(!mine())continue;try{
 const patch=near<=900,t=createTree({species,seed:5,detail:patch&&!CARDS.has(id)?'closeup':'balanced',resolution:512,barkResolution:256,...(patch&&!CARDS.has(id)?{patchCards:'on'}:{}),...x});
 const full=tri(t.children[0])+tri(t.children[1]),pick=goal=>{if(full<=goal*1.15)return t;let lo=.0005,hi=.99,best=null;for(let i=0;i<11;i++){const f=Math.sqrt(lo*hi),m=createMeshLOD(t,f),c=tri(m.children[0])+tri(m.children[1]);if(!best||Math.abs(c-goal)<Math.abs(best.c-goal))best={m,c};if(c>goal)hi=f;else lo=f;}return best.m;};
 const parts=[near,far].map(g=>{const m=pick(g);return {wood:m.children[0].geometry,leaf:m.children[1].geometry};});
 save(id,parts,{wood:maps(id,'wood',t.children[0].material),leaf:maps(id,'leaf',t.children[1].material)},{species,full,h:t.recipe.height});}catch(e){console.log(id,'ERR',e.stack.slice(0,400));}}
for(const [id,species] of [['rock','Glacial Erratic'],['rock2','Granite Boulder']])if(mine())try{const t=createRock({species,seed:4,resolution:512});const ch=[];t.traverse(m=>m.isMesh&&ch.push(m));let far=t;try{far=createMeshLOD(t,.1);}catch{}
 save(id,[t,far].map(q=>{const c=[];q.traverse(m=>m.isMesh&&c.push(m));return {wood:c[0].geometry};}),{wood:maps(id,'wood',ch[0].material)},{species});}catch(e){console.log(id,'ERR',e.message);}
// Ivy on the wall of a ruin and over a car.
if(mine()){const c=vm.createContext({});vm.runInContext(fs.readFileSync('/home/user/Brickvers/frostwache/game/world/autos-data.js','utf8'),c);const D=c.AUTOS_DATA;
 const tris=fs.existsSync('ruin.json')?JSON.parse(fs.readFileSync('ruin.json')):[];
 const car=name=>{const d=D[name],b=s=>{const u=Buffer.from(s,'base64');return u.buffer.slice(u.byteOffset,u.byteOffset+u.length);},p=new Int16Array(b(d.p)),i=new Uint16Array(b(d.i)),o=new Float32Array(i.length*3);i.forEach((v,k)=>{for(let j=0;j<3;j++)o[k*3+j]=p[v*3+j]/(d.scale||3000);});return o;};
 const go=(id,area,surf,plants,x={})=>{try{const m=createHangingPlants({seed:7,plants,maxVertices:48000,size:1.7,...area,...x},surf,()=>0);if(!m)return console.log(id,'null');save(id,[{leaf:m.geometry}],{leaf:maps(id,'leaf',m.material)},{stats:m.stats});}catch(e){console.log(id,'ERR',e.stack.slice(0,500));}};
 if(tris.length)go('ivywall',{area:[[-4,2.4,.16,0,0,1,1.5],[-1.6,1.4,.16,0,0,1,1.3],[3.6,1.9,.16,0,0,1,1.6],[2.2,3.1,.16,0,0,1,.8]]},new Float32Array(tris),[{name:'English Ivy',amount:1}]);
 go('ivycar',{area:[[0,1.45,-.3,0,1,0,.95],[.9,.8,-.6,1,0,0,.8],[0,1,1.7,0,1,0,.6]]},car('wagon'),[{name:'English Ivy',amount:1}]);}
if(mine()){const p=groundSettings({preset:'meadow',seed:11}),m=generateGroundMaps(p,512);console.log('ground',Object.entries(m).map(([k,t])=>k+t.image?.width));for(const [k,t] of Object.entries(m))if(t.image?.data)fs.writeFileSync(`${OUT}/ground.${k}.rgba`,Buffer.from(t.image.data.buffer,t.image.data.byteOffset,t.image.data.byteLength));
 for(const q of ['mobile','balanced'])for(const [id,pr] of [['meadow','meadow'],['prairie','prairie']]){const g=createGrassTile({preset:pr,seed:11,quality:q,size:4},64);save(id+(q==='mobile'?'M':''),[{leaf:g.children[1].geometry}],{},{size:4});}}
