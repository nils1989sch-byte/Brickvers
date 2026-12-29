// Entwurf, noch nicht im Spiel: Bewegung des springenden Zombies (Modell walker).
// Prototype of the leaping infected. Leaper.pose(rig,t,speed): poses the rig, returns {z,lift}:
// the way covered since the start and the height of the jump. All limbs by IK in the sagittal plane.
window.Leaper=(()=>{
 const {sin,cos,min,max,atan2,acos,hypot,PI}=Math,cl=(x,a=0,b=1)=>min(b,max(a,x)),sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x);};
 // hz hy: hip; P: pelvis pitch; T: spine; N: gaze (world pitch); fl fr: feet z,y; hl hr: hands z,y; w: elbows and knees out; r: roll; y: twist
 const F=['hz','hy','P','T','N','flz','fly','frz','fry','hlz','hly','hrz','hry','w','r','y'];
 const K=[ // t, values
  [0,   -.08,.50,.50,.68,-.05,  .16,.0,-.22,.0,  .62,.02,.36,.02, .30,0,0],
  [.22, -.22,.40,.40,.86,-.12,  .10,.0,-.20,.0,  .52,.02,.40,.02, .42,.06,.10],
  [.50, -.34,.31,.26,1.02,-.28, .06,.0,-.20,.0,  .42,.02,.33,.02, .55,-.03,-.06],
  [.86, -.38,.28,.22,1.06,-.32, .06,.0,-.20,.0,  .40,.02,.31,.02, .58,.02,.03],
  [.97, .06,.56,.62,.62,-.1,    .00,.0,-.22,.02, .98,.74,.84,.56, .32,0,0],
  [1.05,.42,.86,.86,.28,.02,    -.12,.05,-.24,.08,1.47,1.18,1.38,1.00,.20,.03,.05],
  [1.22,.40,.92,1.18,.10,.0,    -.42,.62,-.30,.72,1.48,1.14,1.42,.98,.30,.08,.12],
  [1.40,.32,.90,1.22,.06,.12,   -.40,.74,-.22,.62,1.38,.90,1.32,.76, .38,.05,.05],
  [1.56,.22,.74,.98,.42,.2,     -.16,.36,.0,.42,  1.14,.46,1.00,.34, .36,0,0],
  [1.63,.10,.52,.86,.66,.1,     -.18,.06,.04,.12, .92,.02,.78,.02, .42,-.04,-.05],
  [1.74,.06,.31,.62,.96,.25,    -.22,.0,.10,.0,   .72,.02,.56,.02, .60,-.10,-.16],
  [1.98,-.10,.36,.46,.92,-.1,   -.24,.0,.08,.0,   .56,.02,.40,.02, .52,-.12,-.30],
  [2.30,-.12,.45,.42,.80,-.05,  -.22,.0,.10,.0,   .48,.02,.36,.02, .42,.03,.28],
  [2.60,-.06,.60,.34,.74,-.1,   -.16,.0,.12,.0,   .46,.20,.36,.12, .32,0,.1],
  [3.00,.0,.80,.16,.62,-.05,    -.08,.0,.10,.0,   .40,.50,.30,.44, .22,0,0]];
 const UP=1.0,DOWN=1.62,END=3;
 function key(t){
  t=cl(t,0,END);let i=0;while(i<K.length-2&&K[i+1][0]<=t)i++;
  const a=K[i],b=K[i+1],p=K[max(0,i-1)],n=K[min(K.length-1,i+2)],h=b[0]-a[0],u=(t-a[0])/h,u2=u*u,u3=u2*u,o={};
  F.forEach((f,j)=>{j++;
   // Monotone tangents: no overshoot, no foot below the snow.
   const d0=(b[j]-a[j])/h,dl=i?(a[j]-p[j])/(a[0]-p[0]):d0,dr=i<K.length-2?(n[j]-b[j])/(n[0]-b[0]):d0;
   const m0=dl*d0<=0?0:2*dl*d0/(dl+d0),m1=dr*d0<=0?0:2*dr*d0/(dr+d0);
   o[f]=(2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*h*m0+(3*u2-2*u3)*b[j]+(u3-u2)*h*m1;});
  return o;
 }
 // The approach: a loping run on all fours, both hands, then both feet.
 function prowl(ph){
  const o={hz:-.08,hy:.50+.045*cos(ph*2*PI+.6),P:.50+.13*sin(ph*2*PI),T:.68-.16*sin(ph*2*PI),N:-.05,w:.30,r:.05*sin(ph*2*PI),y:.07*cos(ph*2*PI)};
  const foot=(q,c,reach,up)=>{q=((q%1)+1)%1;const st=.46;return q<st?[c+reach*(.5-q/st),0]:[c-reach*.5+reach*sm(0,1,(q-st)/(1-st)),up*sin(PI*(q-st)/(1-st))];};
  [o.hlz,o.hly]=foot(ph,.52,.62,.20);[o.hrz,o.hry]=foot(ph+.13,.50,.62,.20);[o.flz,o.fly]=foot(ph+.5,-.05,.62,.20);[o.frz,o.fry]=foot(ph+.6,-.07,.62,.20);
  o.hly+=.02;o.hry+=.02;return o;
 }
 const mixO=(a,b,k)=>{const o={};for(const f of F)o[f]=a[f]+(b[f]-a[f])*k;return o;};
 function apply(r,o,t){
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
 const RUN=.52; // seconds per bound
 function pose(r,t,speed=3.1,leap=5.4,skid=1.25){ // t<0: approach
  let o=t<0?prowl(t/RUN):key(t);
  if(t>=0&&t<.16)o=mixO(prowl(t/RUN),o,sm(0,.16,t));
  if(t>.4&&t<.92){const q=sm(.4,.6,t)*(1-sm(.84,.92,t));o.hy+=.007*q*sin(t*71);o.r+=.018*q*sin(t*63);o.N+=.03*q*sin(t*47);} // it trembles with tension
  if(t>1.95&&t<2.7){const q=sm(1.95,2.1,t)*(1-sm(2.45,2.7,t));o.r+=.16*q*sin((t-1.95)*21);o.y+=.28*q*sin((t-1.95)*21+.8);} // shakes the snow off
  if(t>2.2){const q=sm(2.2,3,t);o.hy+=.01*q*sin(t*3);}
  apply(r,o,t);
  const u=cl((t-UP)/(DOWN-UP)),sl=cl((t-DOWN)/.52);
  return {z:t<0?t*speed:speed*.10*(1-(1-cl(t/.2))**2)+leap*u+skid*(1-(1-sl)**3),lift:4*u*(1-u)*.62,ground:u<=0||u>=1,u,sl};
 }
 return {pose,UP,DOWN,END};
})();
