// Entwurf, noch nicht im Spiel: springender Zombie (Modell walker), rennt und springt aus dem Lauf.
// Prototype of the leaping infected. Leaper.pose(rig,t,speed): poses the rig, returns {z,lift}:
// the way covered since the start and the height of the jump. All limbs by IK in the sagittal plane.
window.Leaper=(()=>{
 const {sin,cos,min,max,atan2,acos,hypot,PI}=Math,cl=(x,a=0,b=1)=>min(b,max(a,x)),sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x);};
 // hz hy: hip; P: pelvis pitch; T: spine; N: gaze (world pitch); fl fr: feet z,y; hl hr: hands z,y; w: elbows and knees out; r: roll; y: twist
 const F=['hz','hy','P','T','N','flz','fly','frz','fry','hlz','hly','hrz','hry','w','r','y'];
 const K=[ // t, values
  [0,   .00,.82,.14,.24,-.05,  .20,.0,-.28,.10, .30,.82,.05,.72, .20,0,0],
  [.11, .04,.70,.24,.44,-.12,  .06,.0,-.30,.30, .06,.62,-.12,.60,.30,0,.10],
  [.21, .30,.88,.46,.28,-.15,  -.22,.0,.52,.44, .78,1.36,.40,1.02,.24,.04,-.12],
  [.42, .34,.93,.72,.18,-.10,  -.50,.40,.20,.52,1.18,1.26,1.10,1.10,.26,.04,.0],
  [.68, .30,.90,.86,.14,.05,   -.40,.52,.0,.50, 1.28,1.00,1.20,.90, .30,.04,.0],
  [.82, .22,.76,.86,.36,.15,   -.20,.34,.02,.40,1.14,.48,1.02,.36, .34,0,0],
  [.90, .10,.54,.82,.68,.1,    -.18,.06,.04,.12, .92,.02,.78,.02, .42,-.04,-.05],
  [1.01,.06,.32,.62,.96,.25,   -.22,.0,.10,.0,   .72,.02,.56,.02, .60,-.10,-.16],
  [1.24,-.10,.37,.46,.92,-.1,  -.24,.0,.08,.0,   .56,.02,.40,.02, .52,-.12,-.30],
  [1.50,-.12,.46,.42,.80,-.05, -.22,.0,.10,.0,   .48,.02,.36,.02, .42,.03,.28],
  [1.75,-.05,.62,.32,.70,-.1,  -.18,.0,.14,.0,   .48,.24,.36,.16, .32,0,.1],
  [2.10,.0,.82,.14,.36,-.05,   -.10,.0,.12,.0,   .38,.66,.26,.60, .22,0,0]];
 const UP=.20,DOWN=.90,END=2.1,RUN=4.2;
 const key=t=>row(K,cl(t,0,END));
 function row(K,t){
  let i=0;while(i<K.length-2&&K[i+1][0]<=t)i++;
  const a=K[i],b=K[i+1],p=K[max(0,i-1)],n=K[min(K.length-1,i+2)],h=b[0]-a[0],u=(t-a[0])/h,u2=u*u,u3=u2*u,o={};
  F.forEach((f,j)=>{j++;
   // Monotone tangents: no overshoot, no foot below the snow.
   const d0=(b[j]-a[j])/h,dl=i?(a[j]-p[j])/(a[0]-p[0]):d0,dr=i<K.length-2?(n[j]-b[j])/(n[0]-b[0]):d0;
   const m0=dl*d0<=0?0:2*dl*d0/(dl+d0),m1=dr*d0<=0?0:2*dr*d0/(dr+d0);
   o[f]=(2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*h*m0+(3*u2-2*u3)*b[j]+(u3-u2)*h*m1;});
  return o;
 }
 function apply(r,o){
  const {hip,torso,head,upper,legs,arms}=r;
  hip.position.set(0,o.hy,o.hz);hip.rotation.set(o.P,.35*o.y,o.r,'YXZ');
  torso.rotation.set(o.T,.65*o.y,-.4*o.r,'YXZ');head.rotation.set(o.N-(o.P+o.T)*.92,-.8*o.y,-1.3*o.r,'YXZ');
  const two=(l1,l2,dz,dy,s)=>{const d=cl(hypot(dz,dy),.16,l1+l2-.004),a=acos(cl((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1)),k=PI-acos(cl((l1*l1+l2*l2-d*d)/(2*l1*l2),-1,1));return [atan2(-dz,dy)-s*a,s*k];};
  for(const l of legs){
   const L=l.s<0,z=L?o.flz:o.frz,y=L?o.fly:o.fry,l1=-l.shin.position.y,[a,k]=two(l1,.455,z-o.hz,o.hy-y,1);
   l.thigh.rotation.set(a-o.P,l.s*.9*o.w,l.s*.55*o.w,'YXZ');l.shin.rotation.set(k,0,-l.s*.35*o.w,'XYZ');
  }
  const Q=o.P+o.T,up=upper.position.y,sz=o.hz+sin(o.P)*0+sin(Q)*up,sy=o.hy+cos(Q)*up;
  for(const a of arms){
   const L=a.s<0,z=L?o.hlz:o.hrz,y=L?o.hly:o.hry,l1=-a.fore.position.y,[p,k]=two(l1,.42,z-sz,sy-y,-1);
   a.sleeve.rotation.set(p-Q,0,a.s*.75*o.w,'XYZ');a.fore.rotation.set(k,0,-a.s*.55*o.w,'XYZ');
  }
 }
 // In the air he claws and kicks: each hand reaches out high, rakes down and
 // is torn back for the next grab, the legs keep running on nothing.
 function flail(o,t){
  const f=sm(.15,.28,t)*(1-sm(.70,.87,t));if(!f)return;
  const c=(t-UP)*2*PI*2.9,b=(t-UP)*2*PI*2.4+.5,Q=o.P+o.T,sz=o.hz+sin(Q)*.485,sy=o.hy+cos(Q)*.485,mix=(k,x)=>{o[k]+=(x-o[k])*f;};
  for(const [n,q] of [['l',0],['r',PI+.35]]){
   mix('h'+n+'z',sz+.37+.23*cos(c+q));mix('h'+n+'y',sy+.06-.30*sin(c+q));
   mix('f'+n+'z',o.hz-.36+.36*cos(b+q+PI));mix('f'+n+'y',o.hy-.56-.19*sin(b+q+PI));
  }
  o.y+=.34*f*cos(c);o.r+=.11*f*sin(c);o.N+=.06*f*sin(2*c);o.w+=.05*f*sin(c);
 }
 const from=new Map();
 // t<0: the normal run, posed by the game itself (run(phase)); from 0 on the leap.
 function pose(r,t,run,leap=4.5,skid=1.25){
  const G=[r.hip,r.torso,r.head,...r.legs.flatMap(l=>[l.thigh,l.shin]),...r.arms.flatMap(a=>[a.sleeve,a.fore])];
  if(t<.13){run(t*RUN);if(t<0)return {z:t*RUN,lift:0,ground:true,u:0,sl:0};}
  const k=sm(0,.13,t),was=k<1?G.map(g=>g.quaternion.clone()):null,p=r.hip.position.clone();
  const o=key(t);flail(o,t);
  if(t>1.2&&t<1.85){const q=sm(1.2,1.32,t)*(1-sm(1.65,1.85,t));o.r+=.16*q*sin((t-1.2)*23);o.y+=.28*q*sin((t-1.2)*23+.8);}
  apply(r,o,t);
  if(was){G.forEach((g,i)=>g.quaternion.slerp(was[i],1-k));r.hip.position.lerp(p,1-k);}
  const u=cl((t-UP)/(DOWN-UP)),sl=cl((t-DOWN)/.5);
  return {z:RUN*min(t,UP)+leap*u+skid*(1-(1-sl)**3),lift:4*u*(1-u)*.62,ground:u<=0||u>=1,u,sl};
 }
 return {pose,row,apply,UP,DOWN,END,RUN};
})();
