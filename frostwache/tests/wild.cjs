'use strict';
// The living outdoors (wild.js): places, wires, crows, deer, litter.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path'),root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(__dirname,'world.cjs'),'utf8').split('\n');
const pre=src.slice(0,src.findIndex(l=>l.startsWith('for(const n of'))).join('\n').replace(/\.\.\/game/g,root+'/game');
const context=new Function('require','process',pre+';return context;')(require,process);context.atob=atob;
for(const n of ['roads','terrain','actors','materials','flora','props','houses','interiors','deer-data','wild','county','stairs','places','borders','mall','gamepad','input','deform','physics','fx','blaze','toss','parked','horde','gore','lake','climb','map','play'])
 vm.runInContext(fs.readFileSync(root+'/game/world/'+n+'.js','utf8').replace(/boot\(\);\s*$/,''),context,{filename:n+'.js'});
context.assert=assert;
vm.runInContext(`{
 const C=county=new County(new T.Scene(),false);
 assert.equal(Wild.points.length,3,'evacuation points');assert(Wild.camps.length>=7,'camps '+Wild.camps.length);
 assert(Wild.manholes.length>=14&&Wild.manholes.every(m=>roadDist(m.x,m.z)<3.4),'manholes lie in the road');
 assert(Wild.camps.every(p=>roadDist(p.x,p.z)>5),'camps beside the road');
 assert(C.items.length>=472+3+7,'finds were only added: '+C.items.length);
 // Every wire that used to be baked is now a swaying mesh with fixed ends.
 const lines=C.meshes.filter(m=>m.geometry?.attributes?.sway);assert(lines.length>10&&C.spans.length>100);
 for(const m of lines.slice(0,5)){const s=m.geometry.attributes.sway;assert.equal(s.getX(0),0);let hi=0;for(let i=0;i<s.count;i++)hi=Math.max(hi,s.getX(i));assert(hi>.95);}
 // Animals and litter, without a picture.
 document.createElement=()=>({getContext:()=>new Proxy({},{get:(t,k)=>k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{},set:()=>true})});
 let inside=false;C.lotView=()=>inside;C.posts??=[];
 const said=[];sound.play=n=>said.push(n);
 const scene={scene:new T.Scene(),county:C,low:false,snow:{press(){}},spray(){}};
 Wild.attach(scene);const S=Wild.state(),dt=1/30;let t=0;
 const run=(n,x,z)=>{for(let i=0;i<n;i++)Wild.frame(dt,t+=dt,scene,x,z);};
 const p=Wild.perches.find(p=>p.y!=null);driving=false;player={x:p.x+20,z:p.z,low:0};
 run(60,player.x,player.z);const flock=S.birds.filter(b=>b.on);assert(flock.length>=3&&flock.every(b=>!b.fly),'a flock sits near its pole');
 Wild.scare(player.x,player.z,60);assert(said.includes('caw'));const y0=flock[0].y;inside=true;run(60,player.x,player.z);
 assert(flock[0].fly>0&&flock[0].y>y0+1,'the shot drives it up');run(400,player.x,player.z);assert(!flock.some(b=>b.on),'and away');
 inside=false;run(60,player.x,player.z);assert(!S.birds.some(b=>b.on)||S.flock!==p,'it does not come straight back');
 // Deer: graze, notice, gallop off without crossing anything solid.
 const [X,Z]=[Wild.camps[0].x,Wild.camps[0].z];player.x=X;player.z=Z;inside=true;
 const D=S.deer[0];let u=0,w=0;for(let a=0;a<6.3;a+=.2)if(C.valid(X+Math.sin(a)*9,Z+Math.cos(a)*9,.6)&&roadDist(X+Math.sin(a)*9,Z+Math.cos(a)*9)>6){u=X+Math.sin(a)*9;w=Z+Math.cos(a)*9;break;}
 for(const b of S.birds)b.on=false;
 Object.assign(D,{on:true,x:u,z:w,yaw:0,v:0,k:0,t:0,mode:'graze',graze:1,react:.2,up:0});
 for(let i=0;i<75&&D.on;i++){run(1,X,Z);assert(C.valid(D.x,D.z,.28),'deer in a solid');}
 assert.equal(D.mode,'run');assert(Math.hypot(D.x-X,D.z-Z)>16,'it runs away: '+Math.hypot(D.x-X,D.z-Z).toFixed(1));
 inside=false;run(300,X,Z);assert(!D.on);
 // Litter keeps to the streets and above the ground.
 player.x=0;player.z=0;run(300,0,0);const L=S.bits.filter(b=>b.on);assert(L.length>4,'litter '+L.length);
 assert(L.every(b=>b.y>=ground(b.x,b.z)-.001&&isFinite(b.x+b.y+b.z)));
 assert(S.steam.count>0,'steam over the covers');
 Wild.reset();assert(!S.birds.some(b=>b.on)&&!S.deer.some(d=>d.on));
 console.log('Wild: '+Wild.points.length+' evacuation points, '+Wild.camps.length+' camps, '+Wild.manholes.length+' manholes, '+C.spans.length+' spans, crows, deer and litter passed.');
}`,context,{filename:'wild-test.js'});
