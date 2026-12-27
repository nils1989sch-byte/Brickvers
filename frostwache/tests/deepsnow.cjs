// Drifted snow depth, knee-deep sinking, trenches and the chassis plough.
const fs=require('node:fs'),vm=require('node:vm');
const assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const src=fs.readFileSync('game/world/roads.js','utf8')+fs.readFileSync('game/world/terrain.js','utf8');
vm.runInNewContext(src+`
// Value noise reproduces the lattice at integer points and is continuous.
assert.equal(valueNoise(3,7,2),LATTICE[(7*256+3)*4+2]/255);
assert.equal(valueNoise(259,263,1),valueNoise(3,7,1));
assert(Math.abs(valueNoise(4.9999,7,0)-valueNoise(5,7,0))<1e-3);

// Ploughed roads carry no drift, open fields reach knee depth, nothing exceeds 0.74 m.
for(const [x,z] of [[0,0],[40,3],[-82,-150],[200,280.5],[365,-90]])assert.equal(driftDepth(x,z),0);
let deepest=0,deep=null,sum=0,count=0;
for(let z=-560;z<560;z+=3.7)for(let x=-560;x<500;x+=4.3){
 if(!land(x,z))continue;
 const d=driftDepth(x,z);
 assert(d>=0&&d<=.7401,'depth '+d);
 sum+=d;count++;
 if(d>deepest){deepest=d;}
 if(!deep&&d>.55&&roadDist(x,z)>20&&district(x,z)!=='Pinebrook')deep=[x,z];
}
assert(deepest>.6,'deepest drift '+deepest);
assert(sum/count>.15&&sum/count<.45,'mean drift '+sum/count);
assert(deep,'no knee-deep field found');
// Town yards stay shallower than open country on average.
let town=0,tn=0;
for(let z=-75;z<75;z+=2.3)for(let x=-95;x<95;x+=2.9){town+=driftDepth(x,z);tn++;}
assert(town/tn<.2,'town drift '+town/tn);

const snow=new Snowpack();
snow.follow(deep[0],deep[1],0);
const [x,z]=deep,cover=snow.cover(x,z);
assert.equal(cover,driftDepth(x,z));
assert(Math.abs(snow.depthAt(x,z)-cover)<1e-9);
assert(Math.abs(snow.sinkAt(x,z)-Math.min(.5,cover))<1e-9);

// A boot sinks to about half a metre and leaves the rest packed underneath.
snow.stamp(x,z,0);
const footFloor=snow.floorAt(x,z);
assert(snow.depthAt(x,z)<.12,'loose snow left in print '+snow.depthAt(x,z));
assert(Math.abs(footFloor-Math.max(0,cover-.5))<.06,'floor '+footFloor);
// Deep powder ploughs a trench: steps 0.7 m apart join into one furrow.
for(let i=1;i<6;i++)snow.stamp(x+(i%2?.11:-.11),z+i*.7,0);
for(let t=.35;t<3.2;t+=.7)assert(snow.depthAt(x,z+t)<cover*.6,'gap in trench at '+t);
// The furrow is wider than a boot in shallow snow.
assert(snow.depthAt(x+.13,z+1.4)<cover*.8,"furrow width");

// Tyres push the drift down to the packed base, the chassis scrapes the hump
// between the wheels down to its ground clearance.
const s2=new Snowpack();
const cx=deep[0],cz=deep[1];
let cy=cz,best=0;
for(let dz=-20;dz<=20;dz+=.5){const c=driftDepth(cx,cz+dz);if(c>best){best=c;cy=cz+dz;}}
assert(best>.4,'need a deep spot for the car '+best);
s2.follow(cx,cy,0);
for(let k=0;k<8;k++){
 const along=cy+k*.089;
 s2.stamp(cx-.89,along,0,true);s2.stamp(cx+.89,along,0,true);
}
assert(s2.depthAt(cx-.89,cy+.3)<.12,'tyre rut not ploughed '+s2.depthAt(cx-.89,cy+.3));
const middle=s2.depthAt(cx,cy+.3);
assert(middle<=.3&&middle>=.15,'belly clearance '+middle+' of '+s2.cover(cx,cy+.3));

// Snow cleared around crates and houses, a cornice downwind of a wall.
const field=new ContactField();
const county={last:1,items:[{x:cx,z:cy,collected:false}],batch:[],
 bucket:(bx,bz)=>Math.abs(bx-cx)<25&&Math.abs(bz-cy)<25?{solid:[{x:cx-10,z:cy+8,w:4,d:3}]}:null};
field.update(county,cx,cy);
s2.contacts=field;
assert(s2.cover(cx,cy)<.02,'crate buried '+s2.cover(cx,cy));
const leeIn=s2.cover(cx-10+4+2.5,cy+8),windward=driftDepth(cx-10+4+2.5,cy+8);
assert(leeIn>windward*0+.2,'no cornice '+leeIn);
assert(s2.cover(cx-10-4-.5,cy+8)<.05,'wall not sheltered');
// Plough banks raise the same snow field; a tyre cuts through the whole bank.
Berms.paint(30,6.9,Math.PI/2,6,1.2,6.75,1.3);
const s3=new Snowpack();s3.follow(30,6.9,0);
let bankTop=0;for(let d=5;d<10;d+=.1)bankTop=Math.max(bankTop,s3.cover(30,d));
assert(bankTop>.85&&bankTop<1.8,'bank '+bankTop);
assert(s3.cover(30,3)===0&&s3.cover(30,4.4)<.01,'lane stays clear');
assert(s3.cover(40,6.9)===driftDepth(40,6.9),'bank ends');
const bz=6.75;
for(let k=0;k<14;k++)s3.stamp(30,bz-.35+k*.05,0,true);
assert(s3.depthAt(30,bz)<.3,'tyre through bank '+s3.depthAt(30,bz));
Berms.clear();
assert(s3.cover(30,bz)===driftDepth(30,bz));
console.log('deepest',deepest.toFixed(2),'mean',(sum/count).toFixed(3),'town',(town/tn).toFixed(3),
 'knee spot',deep.map(v=>v.toFixed(1)),'cover',cover.toFixed(2),'floor',footFloor.toFixed(2),'belly',middle.toFixed(2),'lee',leeIn.toFixed(2),'bank',bankTop.toFixed(2));
`,{THREE,console,assert,Math});
