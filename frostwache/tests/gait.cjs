const assert=require('node:assert/strict');
global.THREE=require('../game/world/three.min.js');global.window=global;require('../game/world/actors.js');
const T=THREE;
let minY=1,maxY=-1,n=0;
for(const speed of [0,.15,.6,1.1,1.55,2,2.4,2.8,3.55,4.15,5.3,6.5,12]){
 let yHigh=-1,yLow=1, hiSupport=-1,dzMin=1,dzMax=0, stepLift=0,lampLow=100,lampHigh=0;
 for(let k=0;k<16;k++){
 const heading=Math.PI*k/8,forward=Math.cos(heading),side=Math.sin(heading);
 const p=Actors.person(0),hip=p.children[0],leg=hip.children[2],boot=leg.children[0].children[0];
 const lead=Actors.footLead(speed),L=Actors.stepLength(speed);
 const samples=90,base=new T.Vector3(),v=new T.Vector3();
 for(let i=0;i<samples;i++){
 const t=i/samples,phase=t*2*Math.PI;
 p.userData.animate(phase,Math.min(1,speed/4.15),0,0,{time:3+2*t*L/Math.max(.5,speed),pace:speed,forward,side});p.updateMatrixWorld(true);
 let footH=Infinity;
 for (let x of [-.084,.084])for(let z of [-.085,.191])footH=Math.min(footH,v.set(x,-.119,z).applyMatrix4(boot.matrixWorld).y);
 assert(Number.isFinite(footH));
 if(t<=lead/L) hiSupport=Math.max(hiSupport,footH);
 const h=p.userData.flashlight.getWorldPosition(v).y;
 lampHigh=Math.max(lampHigh,h);lampLow=Math.min(lampLow,h);
 yHigh=Math.max(yHigh,footH);yLow=Math.min(yLow,footH);
 if(i===0&&speed>1){let at=boot.getWorldPosition(v);let z=at.z*forward+at.x*side;dzMin=Math.min(dzMin,z);dzMax=Math.max(dzMax,z);}
 n++;
 }
 }
 minY=Math.min(minY,yLow);maxY=Math.max(maxY,yHigh);
 console.log('p',speed,'max lift in stance cm',Math.round(1000*hiSupport)/10,'low high',Math.round(100*yLow),Math.round(100*yHigh),'lamp',Math.round(100*lampLow),Math.round(100*lampHigh),'lead range',Math.round(100*dzMin),Math.round(100*dzMax));
}
for(const type of [0,1,2,3,4]){
 const p=Actors.person(type);
 for(let i=0;i<90;i++) {
   p.userData.animate(i*.2,(i%7)/6,i%2,Math.sin(i*.05));p.updateMatrixWorld(true);
   p.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
 }
}
assert(Actors.truck());
console.log(n,'poses, absolute foot extents',minY,maxY)
