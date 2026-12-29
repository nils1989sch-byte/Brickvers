const fs=require('node:fs'),vm=require('node:vm');
const assert=require('node:assert/strict');
const THREE=require('../game/world/three.min.js');
const src=fs.readFileSync('game/world/roads.js','utf8')+fs.readFileSync('game/world/terrain.js','utf8');
vm.runInNewContext(src+`
const snow=new Snowpack();
snow.follow(0,0,0);
snow.stamp(0,16,0);
const first=snow.depth(0,16);
assert(first>.10 && first<.14);
assert(snow.depth(.125,16)<0);
snow.stamp(1,16,0,true);
assert(snow.depth(1,16)>first);
function read(x,z){
 const u=x*16,v=z*16;
 const t=snow.tiles.get(snow.key(u>>7,v>>7));
 const k=((v&127)*128+(u&127))*4;
 return Array.from(t.data.slice(k,k+4));
}
const fresh=read(1,16);
for(let i=0;i<8;i++)snow.stamp(1,16,0,true);
const worn=read(1,16);
assert(worn[2]>fresh[2]&&worn[3]>fresh[3]);
const ridge=read(1.25,16)[1];
assert(ridge>0);
snow.follow(-375,350,2);
assert(!snow.slots.some(id=>snow.tiles.has(id)));
snow.follow(1,16,60);
const aged=read(1,16);
assert(aged[0]<worn[0]&&aged[0]>0);
assert(aged[2]/worn[2]>aged[0]/worn[0]);
assert(read(1.25,16)[1]/ridge<aged[0]/worn[0]);
// Only the touched tile goes to the graphics card, where the window wraps it.
{const sent=[];const gl={initTexture(){},copyTextureToTexture(at,src){sent.push([at.x,at.y,src.image.data]);}};
snow.flush(gl);sent.length=0;snow.flush(gl);assert.equal(sent.length,0);
snow.stamp(3,19,0);snow.flush(gl);assert.equal(sent.length,1);
assert.deepEqual([sent[0][0],sent[0][1]],[0,256]);assert.equal(sent[0][2],snow.tiles.get(snow.key(0,2)).data);
// Tiles that leave the window are replaced by the ones now in their place.
sent.length=0;snow.follow(97,19,61);snow.flush(gl);assert(sent.length&&sent.every(s=>s[2]===Snowpack.blank));}
snow.stamp(river(0),0,1,true);
assert.equal(snow.depth(river(0),0),0);
snow.stamp(east(25)-1,25,0,true);
assert.equal(snow.depth(east(25)-1,25),0);
console.log('Boot depth in cm',first*100,'Packed tyre rut RGBA before / after 60s',worn,aged,'rim',ridge,read(1.25,16)[1]);
`,{THREE,console,assert});
