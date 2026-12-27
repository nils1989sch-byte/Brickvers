// Weather: every state appears, no storm at the start, values ease without jumps.
const fs=require('fs'),vm=require('vm'),assert=require('assert').strict,path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../game/world/climate.js'),'utf8');
const load=(search='')=>{const c={Math,console,URLSearchParams,location:{search}};vm.createContext(c);vm.runInContext(src,c);return vm.runInContext('Climate',c);};
const C=load();
assert.equal(C.planned(1),'leicht','the first evening starts gently');
const seen={};let last='';
for(let h=0;h<600;h+=2.5){const s=C.planned(h);assert.notEqual(s,last,'never the same weather twice in a row');last=s;seen[s]=(seen[s]||0)+1;}
for(const k of C.KEYS)assert(seen[k]>=12,k+' appears regularly ('+seen[k]+')');
assert.equal(load().planned(333),C.planned(333),'the calendar is a function of game time');
C.update(1,1/60);assert.equal(C.now.gale,0);
C.force('sturm',1,3);let before={...C.now},push=C.push[1];
for(let i=0;i<600;i++){
 C.update(1+i/3600,1/60);
 for(const k in before)assert(Math.abs(C.now[k]-before[k])<.03,'no jump in '+k);
 assert(C.push[1]>=push&&C.push[1]-push<.2);push=C.push[1];before={...C.now};
}
assert(C.now.gale>.95&&C.now.flakes>.95&&C.state==='sturm');
C.update(4.5,1/60);assert.equal(C.held,null,'a forced weather ends');
let s=C.state;const order=new Set();for(let i=0;i<C.KEYS.length;i++){C.next(5);C.update(5,1/60);order.add(C.state);}assert.equal(order.size,C.KEYS.length,'the key walks through all states');
const N=load('?wetter=nebel');N.update(1,1/60);assert.equal(N.state,'nebel');assert.equal(N.now.fog,1);
console.log('Climate: schedule, transitions, key and address passed.',JSON.stringify(seen));
