/* One indexed vertex-coloured mesh per moving assembly. All instances share buffers. */
(() => {
  const T=THREE, PI=Math.PI, sides=[-1,1], cache=new Map();
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.92}),
    enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:.18}),
    trim=new T.MeshPhongMaterial({vertexColors:true,specular:0x848893,shininess:54}),
    lamps=new T.MeshBasicMaterial({vertexColors:true});
  // materials.js swaps these for per-vehicle clearcoat paint and trim.
  enamel.userData.role='paint';trim.userData.role='trim';
  const dress=(root,kind)=>typeof Materials!=='undefined'?Materials.vehicle(root,kind):root;
  const cube=new T.BoxGeometry(), orb=new T.SphereGeometry(1,10,7), cylinder=new T.CylinderGeometry(1,1,1,16);
  const white=0xeaf4ff, coal=0x171b22, steel=0x5b6268, black=0x101419;
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group(); g.position.set(x,y,z); if(parent) parent.add(g); return g;
  };
  function part(parent,key,draw,material=cloth) {
    if(!cache.has(key)){
      const pos=[], normals=[], colors=[], idx=[];
      function shape(geo,color,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
        const c=new T.Color(color), attr=geo.attributes, offset=pos.length/3;
        const v=new T.Vector3(), q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz));
        for(let i=0;i<attr.position.count;i++){
          v.fromBufferAttribute(attr.position,i).multiply(new T.Vector3(w,h,d)).applyQuaternion(q);
          pos.push(v.x+x,v.y+y,v.z+z);
          v.fromBufferAttribute(attr.normal,i).multiply(new T.Vector3(1/w,1/h,1/d)).normalize().applyQuaternion(q);
          normals.push(v.x,v.y,v.z);
          colors.push(c.r,c.g,c.b);
        }
        for(const i of geo.index.array) idx.push(i+offset);
      }
      const box=(...a)=>shape(cube,...a), ball=(...a)=>shape(orb,...a);
      const rod=(c,a,b,r,r2=r,n=8)=>{
        const v=new T.Vector3(...a), u=new T.Vector3(...b),mid=v.clone().lerp(u,.5);
        const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0,1,0),u.sub(v).normalize()));
        const geo=r2===r&&n===16?cylinder:new T.CylinderGeometry(r2/r,1,1,n);
        shape(geo,c,mid.x,mid.y,mid.z,r,v.distanceTo(mid)*2,r,rot.x,rot.y,rot.z);
      };
      // Rounded cross sections defined by [height, half width, half depth, z, x].
      function loft(color,rings,power=.8,n=12){
        const xyz=[], indices=[];
        const exp=a=>Math.sign(a)*Math.pow(Math.abs(a),power);
        rings.forEach(([y,w,d,z=0,x=0],k)=>{
          for(let i=0;i<n;i++){
            const angle=2*PI*i/n, j=i+k*n,l=(i+1)%n+k*n;
            xyz.push(x+w*exp(Math.sin(angle)),y,z+d*exp(Math.cos(angle)));
            if(k) indices.push(j-n,l-n,j,l-n,l,j);
          }
        });
        const top=(rings.length-1)*n;
        for(let i=1;i<n-1;i++)indices.push(0,i+1,i,top,top+i,top+i+1);
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
        geo.setIndex(indices);geo.computeVertexNormals();
        shape(geo,color,0,0,0);
      }
      draw({box,ball,rod,loft,shape});
      const g=new T.BufferGeometry();
      for(const [k,v] of [['position',pos],['normal',normals],['color',colors]])
        g.setAttribute(k,new T.Float32BufferAttribute(v,3));
      g.setIndex(idx);cache.set(key,g);
    }
    const mesh=new T.Mesh(cache.get(key),material);
    mesh.castShadow=material!==lamps;mesh.receiveShadow=material!==lamps;
    parent.add(mesh);return mesh;
  }

  const palettes=[
    [0x344452,0x29333f,0x202830,0xb68765,0x253343],
    [0x774039,0x362525,0x283336,0xa89b81,0x312c29],
    [0x586c57,0x303d32,0x36302a,0x8e9580,0x5e5b4b],
    [0x566785,0x2a3446,0x393e4b,0xb1a189,0x252229],
    [0x9e8051,0x503b2e,0x403531,0x89887a,0x544e42]
  ];
  const {clamp,smoothstep}=T.MathUtils;
  const smooth=(a,b,x)=>smoothstep(x,a,b);
  const stepLength=pace=>{
    const p=clamp(pace,0,6.5);
    return .18+.39*Math.min(1,p)+.18*Math.max(0,p-1);
  };
  const footLead=pace=>Math.min(.605*stepLength(pace),.36-.04*smooth(1.7,3.1,pace));

  // Solve the two rigid leg segments towards an ankle target, then unrotate the
  // boot so the sole can land flat independently of knee bend.
  const thighLength=.416, shinLength=.373;
  const heelRotation=new T.Quaternion(),heelEuler=new T.Euler();
  const limbAxis=new T.Vector3(),pole=new T.Vector3(),bendAxis=new T.Vector3(),thighBasis=new T.Matrix4();
  function plant({thigh,shin,boot,s},x,down,z,pitch,toe){
    const a=thighLength,b=shinLength;
    const reach=clamp(Math.hypot(x,down,z),.22,a+b-.001);
    const knee=Math.acos((reach*reach-a*a-b*b)/(2*a*b));
    const angle=Math.atan2(b*Math.sin(knee),a+b*Math.cos(knee));
    // The knee follows a slightly outward pole, keeping room for the opposite
    // knee through a cross-step while the planted boot stays in world space.
    limbAxis.set(x,-down,z).normalize();
    pole.set(s*.23-2*x,0,1);
    pole.addScaledVector(limbAxis,-pole.dot(limbAxis)).normalize();
    bendAxis.crossVectors(pole,limbAxis);
    limbAxis.multiplyScalar(-Math.cos(angle)).addScaledVector(pole,-Math.sin(angle));
    pole.crossVectors(bendAxis,limbAxis);
    thigh.quaternion.setFromRotationMatrix(thighBasis.makeBasis(bendAxis,limbAxis,pole));
    shin.rotation.x=knee;
    heelRotation.setFromEuler(heelEuler.set(pitch,toe,0,'YXZ'));
    boot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(heelRotation);
  }
  const blow=w=>{const k=w?w.k:0;return {k,turn:w?w.side:0,wind:smooth(0,.3,k)*(1-smooth(.35,.46,k)),land:smooth(.36,.48,k)*(1-smooth(.64,1,k))};};
  // The axe in both hands. Its keyframes are places in shoulder space (y up,
  // z ahead, -x the right hand): the left hand at the end of the shaft, the way
  // the shaft points, where the edge looks, and how far up the right hand holds.
  // At rest it lies across the chest, head by the right shoulder; for a blow it
  // goes over a shoulder, the right hand slides down and it lands across the body.
  const HOLD={at:[.14,-.4,.23],to:[-.5,.8,.3],edge:[-.55,-.15,.8],grip:.4};
  const RUN={at:[.16,-.36,.2],to:[-.74,.55,.38],edge:[-.3,-.3,.9],grip:.42};
  const LOW={at:[.13,-.3,.3],to:[-.62,.42,.66],edge:[-.3,-.75,.6],grip:.4};
  const BLOW=[[.3,{at:[-.03,.1,.27],to:[-.42,.62,-.62],edge:[0,.4,1],grip:.32}],[.35,{at:[-.03,.12,.27],to:[-.42,.6,-.66],edge:[0,.4,1],grip:.32}],
    [.4,{at:[-.02,.08,.4],to:[-.22,.8,.55],edge:[.05,-.5,1],grip:.24}],[.445,{at:[.0,-.17,.42],to:[.02,-.03,1],edge:[.12,-1,0],grip:.17}],
    [.54,{at:[.05,-.36,.27],to:[.46,-.56,.68],edge:[.5,-.7,-.6],grip:.15}],[.66,{at:[.06,-.37,.26],to:[.5,-.6,.6],edge:[.5,-.7,-.6],grip:.15}]];
  function axeman(axe,arms){
    const V=()=>new T.Vector3(),at=V(),to=V(),edge=V(),hand=V(),x=V(),y=V(),z=V(),bend=V(),elbow=V(),M=new T.Matrix4(),q=new T.Quaternion(),q2=new T.Quaternion();
    const basis=(out,along,normal)=>out.setFromRotationMatrix(M.makeBasis(along,normal,z.crossVectors(along,normal)));
    // Rest frames of upper arm and forearm; both bend about the same axis.
    for(const a of arms){
      const n=a.e.clone().sub(a.u).cross(a.h.clone().sub(a.e)).normalize(),u=a.e.clone().sub(a.u),f=a.h.clone().sub(a.e);
      a.l1=u.length();a.l2=f.length()+.07;a.up=basis(new T.Quaternion(),u.normalize(),n).invert();a.low=basis(new T.Quaternion(),f.normalize(),n).invert();
    }
    const now={at:[0,0,0],to:[0,0,0],edge:[0,0,0],grip:0};
    const mix=(A,B,k)=>{for(const n of ['at','to','edge'])for(let i=0;i<3;i++)now[n][i]=A[n][i]+(B[n][i]-A[n][i])*k;now.grip=A.grip+(B.grip-A.grip)*k;return now;};
    const copy=p=>({at:[...p.at],to:[...p.to],edge:[...p.edge],grip:p.grip});
    // One arm: shoulder to the hand on the shaft, elbow down and outwards.
    function reach(a,goal){
      const S=a.sleeve.position;x.copy(goal).sub(S);
      const full=a.l1+a.l2-.004,d=clamp(x.length(),.12,full);x.normalize();
      const c=(a.l1*a.l1+d*d-a.l2*a.l2)/(2*a.l1*d),s=Math.sqrt(Math.max(0,1-c*c));
      bend.set(a.s*.55,-1,-.25);bend.addScaledVector(x,-bend.dot(x)).normalize();
      elbow.copy(x).multiplyScalar(c).addScaledVector(bend,s); // unit vector along the upper arm
      hand.copy(x).multiplyScalar(d).addScaledVector(elbow,-a.l1).normalize();
      y.crossVectors(elbow,hand).normalize();
      a.sleeve.quaternion.copy(basis(q,elbow,y).multiply(a.up));
      a.fore.quaternion.copy(a.sleeve.quaternion).invert().multiply(basis(q2,hand,y).multiply(a.low));
    }
    let held=false;
    return (phase,speed,motion)=>{
      if(!motion.axe||motion.climb){
        if(held){held=false;for(const a of arms){a.sleeve.quaternion.identity();a.fore.quaternion.identity();}}
        if(!motion.axe)return;
      }
      held=true;
      const run=smooth(3.4,6,motion.pace||0),low=motion.low||0,time=motion.time||0;
      let base=copy(mix(HOLD,RUN,run));base=copy(mix(base,LOW,low));
      const step=smooth(0,.1,speed);
      base.at[1]+=.007*Math.sin(time*2.7)+step*(.013+.02*run)*Math.cos(2*phase);base.at[0]+=step*.02*Math.sin(phase);base.to[0]+=step*.07*Math.sin(phase);
      const w=motion.swing;let p=base;
      if(w){
        const side=w.side,keys=[[0,base],...BLOW.map(([k,f])=>[k,side>0?f:{...f,at:[-f.at[0],f.at[1],f.at[2]],to:[-f.to[0],f.to[1],f.to[2]],edge:[-f.edge[0],f.edge[1],f.edge[2]]}]),[1,base]];
        let i=1;while(i<keys.length-1&&keys[i][0]<w.k)i++;
        const [a,A]=keys[i-1],[b,B]=keys[i],u=clamp((w.k-a)/(b-a),0,1);p=mix(A,B,i===1||i===keys.length-1?smooth(0,1,u):u);
      }
      at.fromArray(p.at);to.fromArray(p.to).normalize();edge.fromArray(p.edge);edge.addScaledVector(to,-edge.dot(to)).normalize();
      // Model: head at -z, edge at -y, middle of the shaft in the origin.
      z.copy(to).negate();y.copy(edge).negate();x.crossVectors(y,z);
      axe.quaternion.setFromRotationMatrix(M.makeBasis(x,y,z));axe.position.copy(at).addScaledVector(to,.37);
      const grip=p.grip;
      for(const a of arms)reach(a,edge.copy(at).addScaledVector(to,a.s<0?grip:0));
    };
  }
  function heroMotion(hip,torso,head,upper,scarf,legs){
    let heading=0,lastTime=-1,facing=1;
    return (phase,speed,shoot=0,reload=0,motion={})=>{
      const {forward=1,side=0,time=0,pace=speed*4.15}=motion;
      const dt=lastTime<0||time<lastTime?1:time-lastTime;
      lastTime=time;
      const moving=smooth(0,.08,speed), p=clamp(Math.max(pace,speed*3.3),0,6.5);
      const jog=smooth(1.7,3.1,p),sprint=smooth(3.35,6.4,p);
      const load=clamp(reload,0,1),breath=Math.sin(time*2.7+.26*Math.sin(time*.8));
      const length=stepLength(p),lead=footLead(p),support=lead/length;
      const weight=moving*Math.cos(phase-PI*support),drive=moving*Math.cos(phase);
      // Hysteresis keeps the pelvis on the same side of a pure strafe when
      // the aim stick crosses the exact transverse direction.
      if(Math.abs(forward)>.26)facing=Math.sign(forward);
      const steer=clamp(Math.atan2(side*facing,Math.abs(forward)),-1.08,1.08)*moving;
      heading+=(steer-heading)*(1-Math.exp(-dt*17));
      const twist=(.078+.046*jog)*drive*facing;
      const yaw=heading-twist;
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const sway=weight*(.038-.017*jog);
      // In walking, the pelvis is highest at mid-stance. At running speed the
      // loaded leg compresses first, then both feet clear the ground.
      const walk=.88-.057*smooth(.17,.61,length)*(.5+.5*Math.cos(phase*2-.25));
      const run=.837+(.051+.024*sprint)*(-Math.cos(2*(phase-PI*support)));
      const rest=.891+.003*breath;
      let height=rest+moving*(walk+(run-walk)*jog-rest)-.018*load;
      hip.rotation.y=yaw;

      const lateral=side*c-forward*s,along=forward*c+side*s;
      for(const leg of legs){
        const sign=leg.s,t=(phase/(PI*2)+(sign<0?.5:0))%1;
        const pickup=.27+.38*jog+.13*sprint;
        const landing=-.128+.098*jog;
        let travel,pitch,lift=0;
        if(t<=support){
          const u=t/support;
          // Match the speed of the ground through the entire support interval.
          travel=lead-2*length*t;
          pitch=landing*(1-smooth(0,.21,u))+pickup*smooth(.65,1,u);
        }else{
          const u=(t-support)/(1-support);
          const kick=(.04+.125*jog+.062*sprint)*(1-smooth(.2,.6,u));
          travel=lead*(2*smooth(0,1,u)-1)-kick*Math.sin(PI*u);
          pitch=pickup+(.23+.07*sprint)*Math.sin(PI*smooth(0,.53,u));
          pitch+=(landing-pitch)*smooth(.28,.92,u);
          lift=(.092+.125*jog+.097*sprint)*smooth(0,.34,u)*(1-smooth(.34,1,u));
        }
        pitch*=moving*along;
        const sole=.119*Math.cos(pitch)+Math.max(.191*Math.sin(pitch),-.085*Math.sin(pitch));
        // Compensate for hip twist so a planted boot stays in its footprint.
        leg.x=travel*lateral*moving-sway+.11*sign*(Math.cos(twist)-1);
        leg.z=travel*along*moving-.047*sign*(1-moving)-.11*sign*Math.sin(twist);
        leg.pitch=pitch;leg.toe=.092*sign+.22*lateral*moving+twist;
        leg.y=sole+lift*moving;
        // Limit pelvis height to the reach of both legs without snapping a knee.
        const reach=thighLength+shinLength-.004;
        const ceiling=leg.y+Math.sqrt(Math.max(.01,reach*reach-leg.x*leg.x-leg.z*leg.z));
        const blend=Math.max(0,.024-Math.abs(ceiling-height));
        height=Math.min(ceiling,height)-blend*blend/.096;
      }
      // Climbing: knees drawn up, one leg leading; the arms reach over the edge
      // first and press down while the body comes up.
      const climb=motion.climb,effort=climb?Math.sin(PI*smooth(0,1,climb.k)):0,grab=climb?.pull?1-smooth(.35,.85,climb.k):0;
      if(climb)for(const leg of legs){
        leg.y+=effort*(climb.pull?.2:.3+.12*leg.s);leg.z+=effort*(.1+.2*leg.s);leg.pitch+=effort*.35;
      }
      const low=clamp(motion.low||0,0,1);height-=.3*low;
      hip.position.set(c*sway,height,-s*sway-.08*low);
      for(const leg of legs)plant(leg,leg.x,height-leg.y,leg.z,leg.pitch,leg.toe);

      const lean=.093+.125*jog*forward+.074*sprint*forward-.076*shoot+.057*load+.5*low;
      const counter=.053*drive*facing;
      const roll=-.037*weight-.087*side*jog;
      torso.rotation.set(lean,counter-yaw,roll,'YXZ');
      head.rotation.set(-.86*lean+.15*load+.011*breath,-counter,-.72*roll+.016,'YXZ');
      // Both hands and the rifle share one parent. Stabilise aim while letting
      // heel strikes, breathing and recoil carry through into the shoulders.
      upper.position.set(0,.485+.004*breath-.14*(height-.875),-.059*shoot);
      upper.rotation.set(.052-lean+.027*weight+.007*breath-.13*shoot+.64*load,
        -.82*counter,-.77*roll-.42*load,'YXZ');
      if(motion.axe){ // the trunk behind the blow; the arms follow in axeman()
        const {wind,land,turn}=blow(motion.swing);
        torso.rotation.y+=turn*(.42*land-.4*wind);torso.rotation.x+=.24*land-.13*wind;
        head.rotation.y-=turn*(.36*land-.36*wind);head.rotation.x+=.1*wind-.2*land;
        upper.rotation.x+=.1*land;upper.position.z+=.04*land;
      }
      if(climb){torso.rotation.x+=.42*effort;upper.rotation.x-=1.75*grab+.35*effort;upper.position.y+=.05*grab;}
      scarf.rotation.set(.053+.52*speed+.12*speed*Math.sin(2*phase-.47),
        .091+.215*weight-.37*side*speed,.071*drive);
    };
  }

  // Walks of the infected. amp: length of step, knee: how far it bends, lean and
  // head: stoop, roll: hips, twist: shoulders, limp: a leg that drags,
  // surge/weave: uneven pace and line (stride in play.js), tilt: head on the side.
  // arm: [lift, swing, away from the body, elbow]; a: right or left at random, b: the other.
  const GAITS={
    reach:  {amp:.42,knee:.9,lean:.17,head:.05,roll:.07,twist:.05,a:[1.32,.1,.1,.22],b:[1.12,.14,.14,.36]},
    shuffle:{amp:.27,knee:.42,lean:.3,head:.24,roll:.055,twist:.06,a:[.1,.14,.1,.2],b:[.2,.12,.07,.42]},
    limp:   {amp:.44,knee:1,lean:.25,head:-.05,roll:.1,twist:.13,limp:1,surge:.42,a:[.42,.12,.02,1.05],b:[.75,.45,.2,.3]},
    drag:   {amp:.36,knee:.8,lean:.38,head:-.2,roll:.15,twist:.2,limp:1,surge:.55,a:[.05,.05,.16,.08],b:[1.2,.2,.1,.35]},
    lurch:  {amp:.56,knee:1.05,lean:.2,head:0,roll:.2,twist:.34,surge:.22,weave:1.1,a:[.3,.62,.34,.3],b:[.18,.55,.3,.2]},
    hunch:  {amp:.45,knee:1,lean:.66,head:-.62,roll:.08,twist:.12,a:[.72,.2,.1,.16],b:[.8,.24,.13,.3]},
    stiff:  {amp:.4,knee:.2,lean:.03,head:.02,roll:.14,twist:.03,surge:.12,a:[.06,.1,.06,.06],b:[.12,.1,.08,.1]},
    grab:   {amp:.47,knee:.95,lean:.27,head:-.12,roll:.09,twist:.16,a:[1.5,.1,.02,.12],b:[.12,.3,.12,.3]},
    sprint: {amp:.66,knee:1.25,lean:.42,head:-.34,roll:.06,twist:.2,a:[.55,.95,.12,1.2],b:[.55,.95,.12,1.2]},
    crazed: {amp:.6,knee:1.15,lean:.3,head:-.15,roll:.13,twist:.26,weave:.8,a:[1.45,.55,.3,.4],b:[1.2,.6,.36,.6]},
    gallop: {amp:.6,knee:1.1,lean:.6,head:-.55,roll:.12,twist:.16,limp:.7,surge:.3,a:[.9,.6,.12,.3],b:[.35,.7,.2,.8]}
  };
  const KIND={runner:['sprint','crazed','gallop'],brute:['lurch','hunch']},WALKS=['reach','shuffle','limp','drag','lurch','hunch','stiff','grab'];
  // Dealt like cards, so neighbours never share a walk.
  const decks={};
  function gait(kind){
    const list=KIND[kind]||WALKS,deck=decks[list[0]]??=[];
    if(kind&&!deck.length)deck.push(...list.map(n=>[Math.random(),n]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]));
    const name=kind?deck.pop():list[Math.floor(Math.random()*list.length)],k=(n,by)=>n*(1+by*(Math.random()*2-1)),g={name,surge:0,weave:0,...GAITS[name]},turn=Math.random()<.5?1:-1;
    for(const n of ['amp','knee','lean','roll','twist'])g[n]=k(g[n],.16);
    const arm=a=>[a[0]+.16*(Math.random()*2-1),k(a[1],.25),k(a[2],.4),k(a[3],.3)],one=arm(g.a),two=arm(g.b);
    g.arms=turn>0?{'1':one,'-1':two}:{'1':two,'-1':one};g.limp=(g.limp||0)*turn;
    g.tilt=(Math.random()*2-1)*.4;g.o=Math.random()*6.28;g.rate=clamp(.49/g.amp,.72,1.7);
    return g;
  }

  function zombieMotion(type,hip,torso,head,limbs,arms,base=.909,slump=0){
    let G=gait();
    const animate=(phase,speed,shoot=0,reload=0,time=0)=>{
      // On a bad leg one step is quick and the other long.
      const lame=G.limp,ph=phase+.5*lame*Math.sin(phase),stride=Math.sin(ph),sway=Math.sin(ph+.3*type),load=Math.sin(PI*reload);
      const t=time+G.o,breath=Math.sin(t*1.6),idle=(1-speed)*Math.sin(t*.62),dip=.062*Math.max(0,stride*lame)*speed;
      hip.position.y=base-.05*G.knee*speed*(1-Math.abs(Math.cos(ph)))*(.5+G.amp)-dip;
      hip.rotation.z=-sway*speed*G.roll+.035*idle-lame*.05;
      torso.rotation.x=G.lean+slump+.05*speed-.095*shoot+.045*load+.018*breath+.05*Math.max(0,stride*lame)*speed;
      torso.rotation.y=G.twist*stride*speed+.07*idle;
      torso.rotation.z=.6*G.roll*Math.sin(ph-.5)*speed+dip*lame*1.6;
      head.rotation.x=G.head-.045*speed+.2*load+.03*Math.sin(t*2.3);
      head.rotation.z=G.tilt+.06*Math.sin(t*.9);
      head.rotation.y=-torso.rotation.y+.22*idle*Math.sin(t*.37);
      for(const {s,thigh,shin} of limbs){
        const bad=s*lame>0?1-.65*Math.abs(lame):1,bend=Math.max(0,-s*Math.cos(ph)),k=G.knee*bad;
        thigh.rotation.x=-.145*k+speed*(stride*G.amp*(.45+.55*bad)*s-.243*bend*k);
        thigh.rotation.z=(1-bad)*.12*s;
        shin.rotation.x=.266*k+speed*.76*(.12*k+.921*bend*k*(.35+1.33*G.amp));
      }
      for(const {s,sleeve,fore} of arms){
        const [lift,swing,out,elbow]=G.arms[s];
        sleeve.rotation.x=-lift-swing*stride*s*speed-(lift>.9?.35:.95)*shoot-.04*breath;
        sleeve.rotation.z=(out+.05*sway)*s;
        if(fore)fore.rotation.x=-elbow-.3*swing*Math.max(0,stride*s)*speed+.05*Math.sin(t*1.9+s);
      }
    };
    animate.gait=kind=>G=gait(kind);
    return animate;
  }
  // The scanned zombie: the same limb groups, one skinned mesh instead of parts.
  function walker(type,who){
    const [K,H,E,S,N]=Zombie.rig(who),root=group(),hip=group(root,0,H+.01,0),torso=group(hip),head=group(torso,0,N-H+.02,.034),limbs=[],arms=[],upper=group(torso,0,S-H-.015,0);
    for(const s of sides){
      const thigh=group(hip,.11*s,0,0),shin=group(thigh,0,K-H+.004,0),sleeve=group(upper,s*.205,0,0),fore=group(sleeve,s*.05,E-S+.005,0);
      limbs.push({s,thigh,shin,boot:null});arms.push({s,sleeve,fore});
    }
    const [L,R]=limbs[0].s<0?[0,1]:[1,0];
    root.userData.skin=Zombie.mesh(root,[hip,torso,head,arms[L].sleeve,arms[R].sleeve,arms[L].fore,arms[R].fore,limbs[L].thigh,limbs[R].thigh,limbs[L].shin,limbs[R].shin],who);root.userData.who=who;
    root.scale.setScalar([1,.98,1.03,.96,1.05][type]*Zombie.size(who));
    root.userData.animate=zombieMotion(type,hip,torso,head,limbs,arms,H+.009,0);root.userData.animate(0,0);
    root.userData.rig={hip,torso,head,upper,legs:limbs,arms};
    return root;
  }

  // The player's own model: legs and boots follow heroMotion, the arms are
  // baked around the gun, which hangs on `upper` like the hands do.
  function survivor(){
    const root=group(),hip=group(root,0,.91,0),torso=group(hip),head=group(torso,0,.62,.034),upper=group(torso,0,.485,0),limbs=[],arms=[];
    // Shoulder, elbow and wrist of the model around the gun (art/zombie/prep.py).
    const joints={'-1':[[-.2,1.395,0],[-.29,1.16,-.02],[-.1,1.27,.2]],'1':[[.2,1.395,0],[.2,1.18,.17],[-.055,1.295,.47]]};
    for(const s of sides){
      const thigh=group(hip,.11*s,0,0),shin=group(thigh,0,-thighLength,0),boot=group(shin,0,-shinLength,0);
      const [u,e,h]=joints[s].map(p=>new T.Vector3(...p)),sleeve=group(upper,u.x,0,0),fore=group(sleeve,e.x-u.x,e.y-u.y,e.z-u.z);
      limbs.push({s,thigh,shin,boot});arms.push({s,sleeve,fore,u,e,h});
    }
    const [l,r]=limbs,[a,b]=arms;
    root.userData.skin=Zombie.mesh(root,[hip,torso,head,a.sleeve,b.sleeve,a.fore,b.fore,l.thigh,r.thigh,l.shin,r.shin,l.boot,r.boot],-1);
    const guns={};
    if(typeof Autos!=='undefined'&&Autos.D?.rifle)for(const [name,y,z] of [['rifle',-.252,.388],['shotgun',-.205,.4]]){
      const g=guns[name]=Autos.solo(name);g.position.set(-.1,y,z);g.visible=name==='rifle';upper.add(g);
    }
    const lens=part(upper,'flashlight',({rod})=>rod(0xfff9da,[0,0,0],[0,0,.005],.015,.015,12),lamps);
    lens.position.set(-.145,-.02,.74);root.userData.flashlight=lens;
    let hold=null;
    if(guns.rifle&&Autos.D.axe){
      const m=Autos.solo('axe');guns.axe=group(upper);m.position.set(0,-.153,0);guns.axe.add(m);guns.axe.visible=false;hold=axeman(guns.axe,arms);
    }
    const move=heroMotion(hip,torso,head,upper,group(),limbs);
    root.userData.guns=guns;
    // The home-made silencer (loot.js): a taped can on the rifle's muzzle.
    if(guns.rifle){
      let far=-9,n=0,mx=0,my=0;const p=new T.Vector3(),pts=[];
      guns.rifle.updateMatrixWorld(true);const inv=guns.rifle.matrixWorld.clone().invert();
      guns.rifle.traverse(o=>{const a=o.geometry?.attributes.position;if(a)for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).applyMatrix4(inv);pts.push([p.x,p.y,p.z]);far=Math.max(far,p.z);}});
      for(const [x,y,z] of pts)if(z>far-.035){n++;mx+=x;my+=y;}
      const s=1/guns.rifle.scale.x,can=group(guns.rifle);can.position.set(mx/n,my/n,far+.07*s);can.scale.setScalar(s);can.visible=false;
      for(const [r,l,z,c] of [[.021,.17,0,0x1d2023],[.0225,.03,-.045,0x6b6f72],[.0225,.03,.03,0x6b6f72]]){
        const m=new T.Mesh(new T.CylinderGeometry(r,r,l,12).rotateX(PI/2),new T.MeshStandardMaterial({color:c,roughness:.6,metalness:.35}));m.position.z=z;m.castShadow=true;can.add(m);
      }
      root.userData.silencer=can;
    }
    root.userData.weapon=name=>{
      for(const k in guns)guns[k].visible=k===name;
      if(name==='axe')lens.position.set(.115,-.12,.19);else lens.position.set(-.145,-.02,.74); // clipped to the chest strap
    };
    root.userData.animate=(phase,speed,shoot=0,reload=0,motion={})=>{move(phase,speed,shoot,reload,motion);hold?.(phase,speed,motion);};root.userData.animate(0,0);
    root.userData.rig={hip,torso,head,upper,legs:limbs,arms};
    return root;
  }

  function person(type=0,who){
    if(type===0&&typeof Zombie!=='undefined'&&Zombie.hero)return survivor();
    if(type>0&&typeof Zombie!=='undefined'&&Zombie.on)return walker(type,who??Zombie.pick());
    const hero=type===0, [coat,seam,pants,skin,hair]=palettes[type];
    const red=0xbd2722,blood=0x601d20, webbing=0x786948, leather=0x383128;
    const root=group(),hip=group(root,0,.91,0),torso=group(hip),head=group(torso,0,.62,.034);
    const limbs=[], arms=[],upper=group(torso,0,.485,0);
    part(torso,'coat'+type,({loft,box,ball,rod})=>{
      loft(coat,[[-.11,.185,.126],[-.074,.211,.157],[.01,.209,.154],[.075,.18,.135],
        [.1,.188,.146],[.28,.197,.16],[.413,.222,.153],[.485,.224,.128],[.55,.144,.103],[.567,.106,.08]],.81);
      box(seam,0,.25,.153,.017,.54,.014);
      loft(seam,[[.024,.209,.157],[.076,.204,.155]]);
      box(steel,0,.05,.164,.065,.044,.014);
      for(const side of sides){
        box(seam,.11*side,.327,.15,.123,.114,.031);
        box(coat,.11*side,.342,.171,.118,.074,.02);
        box(seam,.113*side,.375,.182,.123,.025,.014);
        if(hero){
          rod(leather,[side*.138,.083,.128],[side*.163,.523,.104],.027);
          ball(webbing,side*.164,.498,.063,.043,.045,.112);
          box(webbing,.148*side,.176,.161,.075,.119,.065);
          box(leather,.148*side,.208,.196,.079,.023,.012);
        }
      }
      if(hero){
        // Packed canvas rucksack with carry loop, strapped bedroll and side canteens.
        loft(0x514b38,[[.052,.13,.076,-.206],[.088,.184,.113,-.218],[.38,.182,.123,-.218],
          [.466,.16,.104,-.209],[.488,.115,.067,-.205]],.55);
        box(webbing,0,.224,-.342,.278,.215,.058);
        box(0x443928,0,.305,-.379,.269,.012,.014);
        rod(0x80775a,[-.214,.433,-.283],[.214,.433,-.283],.072,.072,12);
        for(const s of sides){
          rod(leather,[s*.114-.018,.433,-.283],[s*.114+.018,.433,-.283],.076,.076,12);
          box(leather,s*.111,.23,-.377,.032,.285,.018);
          box(0xb3a081,s*.111,.24,-.39,.039,.037,.007);
          rod(0x5d634f,[s*.181,.104,-.21],[s*.181,.281,-.21],.046);
        }
        // Folded wool scarf, pulled up to the cheek.
        loft(red,[[.499,.123,.136,.047],[.54,.178,.157,.04],[.58,.164,.153,.045],
          [.616,.16,.15,.04],[.641,.123,.128,.045]]);
        ball(0x9c1b19,.11,.558,-.086,.072,.062,.083);
      }else{
        loft(seam,[[.486,.17,.126],[.574,.145,.12],[.582,.129,.114]]);
        for(let i=0;i<7;i++){
          const x=.064*Math.sin(13*i+type), y=.48-.033*i;
          ball(blood,x+.041,y,.15,.036-(i*.003),.059,.022);
        }
        box(blood,-.107,-.048,.136,.035,.111,.015,.1,0,.26);
      }
    });
    let scarf;
    if(hero){
      scarf=group(torso,.126,.55,-.105);
      part(scarf,'scarf',({loft})=>loft(red,[[-.38,.046,.017,-.36,.1],[-.31,.048,.018,-.302,.122],
        [-.214,.061,.021,-.245,.085],[-.146,.053,.019,-.176,.108],[0,.049,.022,0]],.5));
    }
    part(head,'head'+type,({ball,box,loft,rod})=>{
      rod(skin,[0,-.116,0],[0,.078,0],.073);
      loft(skin,[[-.018,.066,.071,.047],[.028,.095,.102,.018],[.103,.114,.123,.007],
        [.184,.111,.121],[.219,.094,.1],[.247,.054,.072]]);
      for(const s of sides){
        ball(skin,.111*s,.092,.008,.022,.035,.021);
        ball(hero?coal:0x463836,s*.049,.101,.117,.037,.021,.014);
        if(!hero) box(0xefa754,s*.049,.101,.133,.024,.011,.007);
      }
      ball(skin,0,.077,.131,.021,.034,.027);
      if(hero){
        loft(hair,[[.137,.128,.147],[.202,.126,.143],[.247,.11,.124],[.272,.076,.091],[.282,.031,.044]]);
        loft(0x1d252c,[[.124,.129,.145],[.135,.136,.152],[.182,.135,.152],[.19,.13,.146]]);
        box(0x776b56,0,.155,.152,.052,.026,.008);
        loft(red,[[-.02,.101,.127,.025],[.037,.117,.139,.029],[.067,.111,.131,.028]]);
      }else{
        ball(blood,0,.025,.113,.048,.026,.016);
        box(black,0,.027,.128,.055,.014,.006);
        ball(hair,0,.169,-.023,.124,.103,.15);
        if(type===2 || type===3)ball(hair,0,.086,-.071,.114,.119,.083);
      }
    });
    for(const s of sides){
      const thigh=group(hip,.11*s,0,0),shin=group(thigh,0,-thighLength,0);
      const boot=hero?group(shin,0,-shinLength,0):null;
      limbs.push({s,thigh,shin,boot});
      part(thigh,'leg'+type+s,({loft,box})=>{
        loft(pants,[[-.455,.072,.063],[-.398,.081,.099],[-.31,.086,.093],[-.291,.097,.097],
          [-.25,.094,.096],[-.12,.106,.12],[-.05,.108,.122],[.056,.086,.088]]);
        box(seam,s*.087,-.195,0,.049,.146,.134);
        box(pants,s*.121,-.15,0,.023,.053,.142);
      });
      const footwear=({loft,box},offset)=>{
        loft(0x251f1e,[[offset-.451,.08,.134,.05],[offset-.406,.084,.144,.055],[offset-.373,.081,.116,.032],
          [offset-.352,.076,.087],[offset-.264,.081,.088]],.6);
        box(black,0,offset-.47,.053,.168,.044,.276);
        for(let i=0;i<3;i++)box(steel,0,offset-.37+.027*i,.094-.006*i,.084,.009,.012);
      };
      part(shin,'shin'+type,tools=>{
        const {loft,ball}=tools;
        loft(pants,[[-.335,.081,.092],[-.292,.096,.102],[-.259,.083,.083],[-.163,.09,.102,-.017],
          [-.09,.081,.088],[-.059,.09,.091],[.031,.076,.091]]);
        ball(hero?seam:pants,0,-.012,.076,.077,.094,.044);
        if(hero)ball(0x251f1e,0,-.331,0,.074,.071,.082);
        else footwear(tools,0);
      });
      if(hero)part(boot,'boot',tools=>footwear(tools,shinLength));
      const sleeve=group(upper,s*.214,0,0);
      arms.push({s,sleeve});
      part(sleeve,'arm'+type+s,({rod,ball,box})=>{
        const elbow=hero?(s<0?[-.111,-.248,.127]:[.062,-.231,.195]):[.051*s,-.293,.065];
        const hand=hero?(s<0?[.11,-.126,.31]:[-.296,-.072,.568]):[.063*s,-.513,.249];
        ball(coat,0,0,0,.099,.098,.112);
        rod(coat,[0,0,0],elbow,.094,.073);
        ball(coat,...elbow,.083,.082,.086);
        const cuff=hand.map((v,i)=>.84*v+.16*elbow[i]);
        rod(coat,elbow,cuff,.081,.067);
        rod(seam,cuff,hand,.066,.049);
        ball(hero?coal:skin,...hand,.056,.063,.087);
        if(!hero)box(blood,hand[0],hand[1]-.041,hand[2]+.051,.075,.047,.097);
      });
    }
    if(hero){
      part(upper,'rifle',({rod,box})=>{
        const x=-.099;
        box(leather,x,-.044,.18,.052,.084,.273,.13);
        box(black,x,-.049,.366,.064,.088,.277);
        box(steel,x,-.007,.361,.056,.019,.221);
        box(coal,x,-.134,.304,.039,.126,.049,-.27);
        box(black,x,-.141,.435,.047,.151,.078,-.07);
        box(black,x,-.208,.449,.047,.085,.081,-.34);
        rod(black,[x,-.039,.475],[x,-.039,.943],.018);
        rod(0x704126,[x,-.038,.491],[x,-.038,.68],.043);
        rod(black,[x,-.039,.883],[x,-.039,.97],.027);
        box(black,x,-.003,.82,.022,.078,.024);
        box(black,x,.016,.362,.048,.053,.066);
        box(steel,x+.034,-.066,.69,.08,.043,.045);
        rod(coal,[x+.06,-.078,.625],[x+.06,-.078,.755],.027);
        rod(black,[x+.06,-.078,.752],[x+.06,-.078,.793],.037,.028,12);
        rod(steel,[x+.06,-.078,.79],[x+.06,-.078,.814],.038,.038,12);
      });
      const lens=part(upper,'flashlight',({rod})=>rod(0xfff9da,[0,0,0],[0,0,.005],.032,.032,12),lamps);
      lens.position.set(-.039,-.078,.814);
      root.userData.flashlight=lens;
    }
    const scale=[1,.98,1.05,.945,1.11][type];
    root.scale.setScalar(scale);
    root.userData.animate=hero?heroMotion(hip,torso,head,upper,scarf,limbs):zombieMotion(type,hip,torso,head,limbs,arms);
    root.userData.animate(0,0);
    // Limb groups for ragdolls (physics.js). Child order stays untouched.
    root.userData.rig={hip,torso,head,upper,legs:limbs,arms};
    return root;
  }

  function pickup(){
    const root=group(),paint=0xa83422,edge=0x72231e,snow=0xd4e4ee,chrome=0xadb2b3;
    const axle=[], glass=0x243849, rubber=0x181a1d;
    // The body sways on its springs above the wheels; pivots sit at axle height.
    const body=group(root,0,.62,0),shell=group(body,0,-.62,0);
    const hinge=(x,y,z)=>{const g=group(shell,x,y,z);return [g,group(g,-x,-y,-z)];};
    const parts={},crumple=[];
    const [hood,hoodIn]=hinge(0,1.255,1.07);parts.hood=hood;
    const hoodSkin=[part(hoodIn,'hood',({box,loft})=>{
      box(edge,0,1.249,1.756,1.704,.018,1.373);
      loft(paint,[[1.251,.829,.704,1.764],[1.298,.766,.631,1.752]],.135,24);
    },enamel),
    part(hoodIn,'hood-frost',({ball})=>{for(const s of sides)ball(snow,s*.76,1.293,1.587,.086,.026,.359);})];
    // The hood folds with the body through deform.js (see Deform.prepare below).
    const buckle=()=>{};
    for(const s of sides){
      const [mirror,inner]=hinge(s*.93,1.26,.74);parts['mirror'+s]=mirror;
      part(inner,'mirror'+s,({box,rod,ball})=>{
        rod(black,[s*.908,1.255,.742],[s*1.164,1.345,.651],.029);
        box(black,s*1.147,1.41,.671,.178,.166,.071,0,s*.175);
        box(chrome,s*1.147,1.403,.627,.156,.141,.017,0,s*.175);
        ball(snow,s*1.13,1.489,.672,.103,.025,.048);
      },trim);
    }
    const [front,frontIn]=hinge(0,.55,2.6);parts.bumper1=front;
    part(frontIn,'bumper-front',({box})=>{
      box(chrome,0,.573,2.56,2.041,.149,.207);
      box(coal,0,.527,2.612,1.94,.04,.109);
      box(0xc5c8bb,0,.578,2.674,.404,.119,.022);
      for(const s of sides)box(chrome,s*.239,.571,2.668,.08,.189,.063);
    },trim);
    const [rear,rearIn]=hinge(0,.52,-2.6);parts.bumper0=rear;
    part(rearIn,'bumper-rear',({box})=>{
      box(chrome,0,.517,-2.554,2.039,.176,.173);
      box(0xc5c8bb,0,.519,-2.65,.404,.119,.024);
    },trim);
    crumple.push(part(shell,'truck-body',({box,loft,rod})=>{
      box(black,0,.512,0,1.67,.205,4.76);
      box(coal,0,.53,1.69,1.55,.254,1.22);
      // Open cargo box with corrugated floor, spare, inner wheel wells and capped rails.
      box(edge,0,.743,-1.536,1.96,.171,2.035);
      box(0x929fa9,0,.834,-1.536,1.78,.073,1.973);
      box(paint,0,1.006,-2.508,1.943,.407,.106);
      box(paint,0,1.029,-.564,1.939,.394,.096);
      for(let i=-6;i<=6;i++)box(0xb9cbd6,i*.126,.873,-1.53,.072,.022,1.84);
      box(snow,0,1.228,-2.509,1.968,.041,.134);
      box(black,0,1.105,-2.569,.242,.077,.029);
      box(chrome,0,1.114,-2.59,.189,.026,.032);
      rod(rubber,[.229,.881,-1.026],[.229,1.126,-1.026],.38,.38,24);
      rod(steel,[.229,1.125,-1.026],[.229,1.14,-1.026],.226,.226,16);
      rod(black,[.229,1.14,-1.026],[.229,1.147,-1.026],.114);
      // Cab pillars and sloped windshield.
      loft(paint,[[.514,.943,.943,.48],[.64,.976,.945,.48],[1.149,.995,.943,.48],
        [1.223,.964,.898,.48]],.136,24);
      box(edge,0,1.508,-.432,1.817,.629,.086,.041);
      box(edge,0,1.5,.75,1.784,.64,.06,-.614);
      loft(paint,[[1.774,.863,.502,.061],[1.817,.888,.556,.071],[1.86,.842,.549,.071]],.275,24);
      // Slab hood and the rolled upper edge.
      loft(paint,[[.948,.987,.68,1.873],[1.136,1.01,.686,1.862],[1.226,.987,.645,1.841],
        [1.255,.95,.618,1.837]],.2,24);
      box(edge,0,.824,2.424,1.97,.424,.23);
      box(black,0,.917,2.553,1.962,.444,.045);
      for(const s of sides){
        // Solid sections either side of each open wheel arch.
        for(const [z,d] of [[-2.346,.402],[2.334,.42],[.293,1.71],[-.847,.592]]){
          box(paint,s*.915,.741,z,.165,.446,d);
        }
        box(paint,s*.935,1.067,-1.539,.14,.302,2.027);
        box(edge,s*.91,1.02,-1.538,.112,.05,1.978);
        box(paint,s*.763,.916,-1.658,.332,.14,1.005);
        for(const z of [-1.65,1.65]){
          for(let j=0;j<=8;j++){
            const t=PI*j/8;
            box(edge,s*.986,.549+.477*Math.sin(t),z+.484*Math.cos(t),.082,.204,.076,-t);
          }
          box(black,s*.902,.408,z-.496,.292,.336,.045,.099);
        }
        box(edge,s*.992,.844,.199,.029,.584,1.274);
        box(paint,s*.998,.85,.199,.029,.563,1.249);
        box(paint,s*.928,1.454,-.349,.122,.681,.191,.02,0,s*.14);
        box(paint,s*.919,1.475,.773,.096,.797,.096,-.632,0,s*.16);
        box(paint,s*.931,1.488,.529,.037,.566,.048,0,0,s*.134);
        box(edge,s*.998,.839,.199,.059,.069,1.248);
        box(edge,s*.971,1.209,1.941,.058,.021,1.095);
      }
    },enamel));
    crumple.push(part(shell,'chrome',({box,rod})=>{
      box(glass,0,1.513,-.485,1.585,.452,.029,.04);
      box(glass,0,1.511,.79,1.749,.605,.042,-.627);
      for(const s of sides){
        box(glass,.93*s,1.496,.139,.034,.531,.824,0,0,s*.14);
        for(let i=0;i<8;i++){
          box(glass,.928*s,1.248+i*.062,.772-i*.022,.028,.065,.406-i*.045,0,0,s*.14);
        }
        box(chrome,s*1.021,1.076,-.206,.047,.045,.216);
        box(black,s*1.022,.494,.14,.148,.046,1.777);
        rod(chrome,[s*1.077,.472,-.763],[s*1.077,.472,1.077],.036);
        box(chrome,s*.754,.923,2.586,.426,.379,.044);
        box(coal,s*.754,.929,2.599,.383,.339,.042);
        box(chrome,s*.553,.928,2.587,.022,.407,.035);
        // Windscreen wipers.
        rod(black,[s*.431-.149,1.278,1.006],[s*.431+.217,1.312,.969],.014);
        rod(black,[s*.431-.123,1.304,.979],[s*.431+.374,1.32,.964],.009);
      }
      for(let j=0;j<7;j++)box(steel,0,.737+j*.064,2.587,1.08,.029,.031);
      box(chrome,0,.922,2.608,.187,.117,.017);
      box(0x203045,0,.922,2.619,.167,.097,.012);
    },trim));
    crumple.push(part(shell,'frost',({loft,ball,box})=>{
      loft(snow,[[1.849,.834,.53,.071],[1.904,.856,.525,.072],[1.938,.731,.45,.061],[1.959,.485,.37,.036]],.415,24);
      ball(white,-.066,1.941,.072,.572,.043,.423);
      for(const s of sides){
        box(snow,s*.934,1.23,-1.526,.163,.044,2.051);
        ball(snow,s*.765,.987,-1.64,.163,.057,.532);
        ball(snow,s*.979,1.216,1.726,.052,.044,.629);
        ball(snow,s*.515,1.287,1.166,.429,.064,.157);
        ball(snow,s*.937,1.217,.177,.077,.033,.576);
      }
      for(let i=0;i<10;i++)ball(snow,.646*Math.sin(i*3),.87,-2.281+i*.111,.23,.04,.16);
      for(let j=0;j<6;j++)ball(white,-.7+j*.26,1.318,1.222,.167,.042,.127+.079*Math.cos(j*3));
    }));
    // Headlamps per side so a smashed lamp can go dark: lights[0] left (+x), lights[1] right.
    const heads=[1,-1].map(s=>part(shell,'headlight'+s,({box})=>{
      box(0xfff5c2,s*.757,.99,2.631,.343,.153,.031);
      box(0xf19a3a,s*.757,.836,2.631,.341,.068,.025);
      box(0xe98e36,s*.995,.869,2.392,.023,.064,.123);
    },lamps.clone()));
    part(shell,'rearlamps',({box})=>{
      for(const s of sides){
        box(0xff9f31,s*.886,1.097,-2.581,.141,.069,.021);
        box(0xffead9,s*.886,.859,-2.581,.141,.043,.021);
      }
    },lamps);
    const tail=part(shell,'tail',({box})=>{
      for(const s of sides)box(0xffffff,s*.886,.982,-2.581,.138,.141,.021);
    },lamps.clone());
    for(const s of sides)for(const d of sides){
      const pivot=group(root,s*.89,.442,d*1.65);
      const wheel=part(pivot,'wheel'+s,({rod,box})=>{
        const ring=(x,x2,r,c)=>rod(c,[s*x,0,0],[s*x2,0,0],r,r,24);
        ring(-.164,.164,.422,rubber); ring(.164,.178,.374,0x27272b);
        ring(.178,.19,.272,chrome); ring(.19,.198,.223,steel);ring(.198,.244,.114,chrome);
        ring(.244,.251,.075,coal);
        for(let j=0;j<26;j++){
          const a=j*PI/13;
          box(j%4===0?0x46484a:0x292a2b,0,.42*Math.sin(a),.42*Math.cos(a),.34,.073,.04,-a);
        }
        for(let j=0;j<8;j++){
          const a=j*PI/4;
          box(coal,.2*s,.174*Math.sin(a),.174*Math.cos(a),.023,.074,.068,-a);
          box(steel,.246*s,.096*Math.sin(a),.096*Math.cos(a),.023,.022,.022,-a);
        }
      });
      axle.push({pivot,wheel,d});
    }
    // Spider cracks on the windscreen, shown after a hard frontal hit.
    const crack=group(shell,0,1.511,.79);crack.rotation.x=-.627;
    {
      const pts=[];let seed=7;
      const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
      for(const [cx,cy] of [[-.38,.02],[.27,-.08]]){
        for(let k=0;k<9;k++){
          let x=cx,y=cy,a=k/9*2*PI+rnd()*.5;
          for(let n=0;n<4;n++){
            const l=.05+rnd()*.12,nx=Math.max(-.85,Math.min(.85,x+Math.cos(a)*l)),ny=Math.max(-.29,Math.min(.29,y+Math.sin(a)*l));
            pts.push(x,y,.026,nx,ny,.026);x=nx;y=ny;a+=rnd()-.5;
          }
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:0xdbe8f0,transparent:true,opacity:.75}));
      crack.add(lines);crack.visible=false;
    }
    // Private, dentable geometry (deform.js); the shared cache keeps pristine copies.
    const deform=typeof Deform==='undefined'?null:Deform.prepare(root,{meshes:[...crumple,...hoodSkin,frontIn.children[0],rearIn.children[0]],lamps:[...heads,tail],S:{hl:2.62,hw:1.02,h:1.28,dent:1}});
    // Local dent at a point, pushed along (nx,nz) into the body. Legacy
    // signature: depth in metres maps onto the impact energy scale.
    function dent(px,py,pz,nx,nz,depth){return deform&&Deform.crush(deform,px,py,pz,nx,nz,Math.max(.01,(depth-.03)/.62));}
    const crush=(x,y,z,dx,dz,e,replay)=>deform&&Deform.crush(deform,x,y,z,dx,dz,e,replay);
    function restore(){buckle(0,0);deform&&Deform.reset(deform);}
    const ease=(a,b,x)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
    // zones [front, rear, left(+x), right(-x)] in 0..1, lights [left, right].
    function wreck(zones,lights=[true,true]){
      const [f,b,l,r]=zones,shed=[];
      const lose=(name,gone)=>{const g=parts[name];if(gone&&g.visible)shed.push(name);g.visible=!gone;};
      // The latch lets go on a hard frontal hit: the hood springs up and skews.
      hood.rotation.x=-.16*ease(.5,.9,f)-.22*ease(.35,.7,f);hood.rotation.z=.07*ease(.4,.9,f)*(l>r?1:-1);
      buckle(ease(.2,.75,f),ease(.45,.9,f)*(l>r?1:-1));
      lose('hood',f>.96);
      front.rotation.set(.18*ease(.4,.75,f),0,.22*ease(.4,.75,f));front.position.y=.55-.08*ease(.4,.75,f);
      lose('bumper1',f>.85);
      rear.rotation.set(-.15*ease(.4,.75,b),0,-.2*ease(.4,.75,b));rear.position.y=.52-.08*ease(.4,.75,b);
      lose('bumper0',b>.85);
      lose('mirror1',l>.4);lose('mirror-1',r>.4);
      root.userData.lights=[!!lights[0],!!lights[1]];shine();root.userData.zones=[f,b,l,r];
      crack.visible=f>.45;
      return shed;
    }
    // Lamp glass: lit while driven, dark grey when parked, black when smashed.
    let lit=true;
    const shine=()=>heads.forEach((m,i)=>m.material.color.setHex(root.userData.lights?.[i]===false?0x161616:lit?0xffffff:0x5a5a52));
    function power(on){lit=!!on;shine();}
    // World-space copy of a part that just broke off, for debris.
    function detach(name){
      const g=parts[name];
      g.updateMatrixWorld(true);
      const copy=g.clone();copy.visible=true;
      g.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
      return copy;
    }
    root.userData.animate=(distance,turn,brake,roll=0,pitch=0,rearDistance=distance)=>{
      for(const {pivot,wheel,d} of axle){
        if(d>0)pivot.rotation.y=turn*.48;
        wheel.rotation.x=(d>0?distance:rearDistance)/.442;
      }
      body.rotation.set(pitch,0,roll);
      tail.material.color.setHex(brake?0xff2411:0x94180e);
    };
    Object.assign(root.userData,{dent,crush,restore,wreck,detach,parts,power,kind:'pickup',lamp:[.757,.99,2.677]});
    root.userData.animate=(a=>(...args)=>{root.userData.live=!!args[7];return a(...args);})(root.userData.animate);
    root.userData.animate(0,0,false);
    return dress(root,'pickup');
  }
  // Drivable classes. lamp is the left (+x) headlamp centre in model space; the
  // tail lamps follow from it (see tailOf). hl/hw/h: half length, half width and
  // roof height of the collision box, ride: body pivot height above the ground.
  const VEHICLES={
    pickup:{name:'Pickup',lamp:[.757,.99,2.677],hl:2.62,hw:1.02,h:1.28},
    sedan:{name:'Limousine',lamp:[.62,.68,2.405],hl:2.44,hw:.98,h:1.38,ride:.34,dent:.9},
    wagon:{name:'Kombi',lamp:[.62,.68,2.405],hl:2.44,hw:.98,h:1.42,ride:.34,dent:.9},
    suv:{name:'Geländewagen',lamp:[.68,.95,2.37],hl:2.5,hw:1.08,h:1.9,ride:.42,dent:1},
    police:{name:'Streifenwagen',lamp:[.62,.68,2.405],hl:2.5,hw:.98,h:1.48,ride:.34,dent:.9,flash:2.4},
    plow:{name:'Schneepflug',lamp:[.8,1.55,2.985],hl:3.4,hw:1.52,h:2.75,ride:.52,dent:1.25,flash:1.3},
    tractor:{name:'Traktor',lamp:[.36,1.22,2.28],hl:2.25,hw:1.22,h:2.85,ride:.62,dent:.85,flash:1.1},
    van:{name:'Kastenwagen',lamp:[.828,.93,3.18],hl:3.2,hw:1.16,h:2.6,ride:.5,dent:1.1},
    bus:{name:'Linienbus',lamp:[.922,.66,5.394],hl:5.4,hw:1.28,h:2.6,ride:.5,dent:1.2},
    sled:{name:'Schneemobil',lamp:[.3,.82,1.56],hl:1.66,hw:.62,h:1.2,ride:.3,dent:.6}
  };
  if(typeof Autos!=='undefined'&&Autos.D?.army)Object.assign(VEHICLES,{
    plow:{name:'Schneepflug',lamp:[.65,.98,1.95],hl:2.8,hw:1.18,h:1.95,ride:.45,dent:1,flash:1.3},
    army:{name:'Militärlaster',lamp:[.85,1.33,3.6],hl:3.7,hw:1.28,h:3.2,ride:.62,dent:1.2},
    humvee:{name:'Humvee',lamp:[.62,1.08,2.4],hl:2.45,hw:1.15,h:1.9,ride:.4,dent:1}
  });
  const TONES={
    army:[0x4d5a42],humvee:[0x8a7a5c],
    sedan:[0x5d7189,0x8d908c,0x5b2531,0x2e3a2c],
    wagon:[0x3f5643,0x8c7b5a,0x6e3326],
    suv:[0x27333f,0x7a2c22,0xcfcabd,0x4b5a3a],
    police:[0x15181d],
    plow:[0xdf7a1c,0xd8b21f],
    tractor:[0x3d7a33,0xa8281c],
    van:[0xd8d8d2,0xc9a23a],
    bus:[0xa33324],
    pickup:[0x5b6a6c],
    sled:[0x1d4f94,0xc32f27,0xd9a91c]
  };
  // Pickup tail lamp offsets scaled with the headlamp frame (beams.js, lighting.js).
  const tailOf=L=>[L[0]*.886/.757,L[1]*.982/.99,-L[2]*2.613/2.677];

  // Same construction as the pickup: merged vertex-coloured parts on a sprung
  // body, hinged loose parts, dentable shells and per-side headlamps.
  function vehicle(kind,variant=0){
    const auto=typeof Autos!=='undefined'&&Autos.on&&Autos.KINDS[kind]?Autos.pick(kind,variant):null;
    if(kind==='pickup'&&!auto)return pickup();
    const built=auto?Autos.build(auto.name):null;
    const S=built?{ride:.4,dent:1,...VEHICLES[kind],lamp:built.d.lamp}:VEHICLES[kind],L=S.lamp,R=built?built.d.tail:tailOf(L),tone=TONES[kind];
    // variant: index into the class tones, or a 0xRRGGBB paint (snowed-in cars keep theirs).
    const paint=variant>=16?variant:tone[(variant|0)%tone.length];
    const edge=new T.Color(paint).multiplyScalar(.6).getHex(),snow=0xd4e4ee,chrome=0xadb2b3,glass=0x243849,rubber=0x181a1d;
    const tag=kind+'-'+paint.toString(16);
    const root=group(),body=group(root,0,S.ride,0),shell=group(body,0,-S.ride,0);
    const parts={},crumple=[],axle=[],beacons=[];
    const shellPart=(name,draw,mat=enamel)=>{const m=part(shell,tag+'-'+name,draw,mat);crumple.push(m);return m;};
    const loose=(name,x,y,z,draw,mat=trim)=>{
      const g=group(shell,x,y,z),inner=group(g,-x,-y,-z);parts[name]=g;part(inner,tag+'-'+name,draw,mat);return g;
    };
    const wheels=(x,z,r,w,steer,hub=steel)=>{
      for(const s of sides){
        const pivot=group(root,s*x,r,z);
        const wheel=part(pivot,kind+'-wheel'+s+'-'+r+'-'+hub.toString(16),({rod,box})=>{
          const ring=(a,b,rr,c)=>rod(c,[s*a,0,0],[s*b,0,0],rr,rr,24);
          ring(-w/2,w/2,r,rubber);ring(w/2,w/2+.012,r*.66,hub);ring(w/2+.012,w/2+.03,r*.24,chrome);
          const n=Math.round(r*52);
          for(let j=0;j<n;j++){const a=j*2*PI/n;box(j%3?0x292a2b:0x46484a,0,r*Math.sin(a),r*Math.cos(a),w*.97,.07,.05,-a);}
          for(let j=0;j<5;j++){const a=j*2*PI/5;box(coal,s*(w/2+.016),r*.42*Math.sin(a),r*.42*Math.cos(a),.02,.05,.05,-a);}
        });
        axle.push({pivot,wheel,d:steer?1:-1,r,steer});
      }
    };
    const arches=(box,x,list,r,y0,c=coal)=>{
      for(const s of sides)for(const z of list)for(let j=0;j<=8;j++){
        const t=PI*j/8;box(c,s*x,y0+r*Math.sin(t),z+r*Math.cos(t),.06,.1,.08,-t);
      }
    };
    let screen=[1.09,.69,-.91,.85],hood=null;
    const saloon=kind==='sedan'||kind==='wagon'||kind==='police';
    if(built){
      // Textured model: body, hinged hood, bumpers and four copies of one wheel.
      const d=built.d,[r,f,b,x0]=d.wheel,more=d.more||[];
      shell.add(built.fill);
      const add=(k,to)=>{const m=built.mesh(k);if(m){to.add(m);crumple.push(m);}return m;};
      add(0,shell);
      const hinge=(name,k,y,z)=>{const g=group(shell,0,y,z),inner=group(g,0,-y,-z),m=built.mesh(k);if(!m)return null;inner.add(m);parts[name]=g;return g;};
      if(d.hood)hood=hinge('hood',1,d.hood[1],d.hood[0]);
      hinge('bumper1',2,.45,d.hl-.2);hinge('bumper0',3,.45,-d.hl+.2);
      for(const s of sides)for(const z of [f,b,...more]){
        const pivot=group(root,s*x0,r,z),side=group(pivot);if(s<0)side.rotation.y=PI;
        const wheel=built.mesh(4);side.add(wheel);axle.push({pivot,wheel,d:z===f?1:-1,r,steer:z===f,spin:s});
      }
      screen=[(d.hood?d.hood[1]:1.4)+.26,(d.hood?d.hood[0]:d.hl)-.3,-.95,.8];
      if(kind==='plow')beacons.push({m:part(shell,tag+'-beacon',({box})=>{for(const s of sides)box(0xffffff,s*.42,2.34,-.78,.36,.1,.14);},lamps.clone()),on:0xffa020,off:0x4a2a08,phase:0,at:[0,2.4,-.6]});
      if(kind==='police')for(const [s,on,off,phase] of [[1,0xff3020,0x3a0c0a,0],[-1,0x3060ff,0x0c1636,.5]])
        beacons.push({m:part(shell,tag+'-beacon'+s,({box})=>box(0xffffff,s*.34,1.76,.12,.5,.08,.2),lamps.clone()),on,off,phase,at:[s*.34,1.8,.12]});
    }else if(kind==='van'||kind==='bus'){
      const z=S.hl-.9,h=S.h-.5;
      wheels(S.hw-.2,z,.47,.28,true);wheels(S.hw-.2,-z,.47,.28,false);
      shellPart('body',({box})=>{box(paint,0,.5+h/2,0,2*S.hw,h,2*S.hl);for(const s of sides)box(glass,s*S.hw,1.9,0,.02,.6,1.8*S.hl);box(glass,0,1.9,S.hl,1.7*S.hw,.7,.02);});
    }else if(saloon){
      const wagon=kind==='wagon',cop=kind==='police',roof=cop?0xe9ecef:paint;
      wheels(.83,1.42,.34,.24,true);wheels(.83,-1.38,.34,.24,false);
      shellPart('body',({loft,box,rod})=>{
        loft(paint,[[.3,.86,2.3,.03],[.46,.9,2.38,.03],[.74,.9,2.4,.02],[.86,.85,2.33,0]],.2,24);
        box(edge,0,.866,1.62,1.46,.012,.02);box(edge,0,.866,-1.7,1.46,.012,.02);
        box(roof,0,1.335,wagon?-.74:-.32,wagon?1.42:1.36,.06,wagon?2.78:1.44);
        for(const s of sides){
          box(edge,s*.905,.63,0,.02,.03,4.3);
          for(const z of wagon?[.42,-.5,-1.5]:[.42,-.55])box(edge,s*.906,.6,z,.02,.48,.016);
          rod(roof,[s*.8,.86,.98],[s*.66,1.31,.4],.045);
          box(roof,s*.74,1.1,-.3,.05,.46,.09);
          if(wagon){
            rod(roof,[s*.8,.86,-2.2],[s*.7,1.33,-2.08],.05);box(roof,s*.76,1.1,-1.42,.05,.46,.09);
            rod(chrome,[s*.55,1.39,.5],[s*.55,1.39,-2.0],.02);
            box(0x6e4524,s*.909,.6,-.05,.015,.25,3.3);box(0xc9b48a,s*.911,.74,-.05,.015,.025,3.36);
          }else rod(roof,[s*.8,.86,-1.38],[s*.66,1.31,-1.03],.05);
          if(cop){box(0xe9ecef,s*.909,.6,-.05,.015,.4,2.05);box(0x1b2a55,s*.912,.6,-.05,.01,.06,2.05);}
        }
        arches(box,.915,[1.42,-1.38],.4,.3);
      });
      shellPart('glass',({loft})=>{
        if(wagon)loft(glass,[[.86,.8,1.62,-.62],[1.31,.69,1.38,-.72]],.25,24);
        else loft(glass,[[.86,.8,1.18,-.2],[1.31,.66,.72,-.32]],.25,24);
      },trim);
      shellPart('chrome',({box,rod})=>{
        box(chrome,0,.62,2.402,.98,.22,.02);box(coal,0,.62,2.414,.9,.18,.02);
        for(let j=0;j<4;j++)box(steel,0,.55+j*.045,2.42,.86,.012,.012);
        for(const s of sides){
          box(chrome,s*.912,.74,.2,.02,.03,.12);box(chrome,s*.912,.74,-.8,.02,.03,.12);
          box(0xe98e36,s*.9,.6,2.2,.03,.06,.12);
          rod(black,[s*.38-.15,.9,1.0],[s*.38+.2,.92,.94],.012);
          if(cop)box(chrome,s*.84,1.02,.95,.08,.08,.12);
        }
        box(0xc5c8bb,0,.45,-2.46,.4,.12,.02);
      },trim);
      loose('bumper1',0,.42,2.44,({box,rod})=>{
        box(chrome,0,.42,2.46,1.84,.15,.14);box(coal,0,.38,2.52,1.7,.04,.06);
        if(cop){for(const s of sides)rod(black,[s*.5,.3,2.58],[s*.5,.78,2.6],.035);rod(black,[-.55,.72,2.6],[.55,.72,2.6],.03);rod(black,[-.55,.5,2.62],[.55,.5,2.62],.03);}
      });
      loose('bumper0',0,.42,-2.37,({box})=>box(chrome,0,.42,-2.39,1.84,.15,.14));
      for(const s of sides)loose('mirror'+s,s*.86,.95,.9,({box})=>{box(black,s*1.0,.97,.88,.16,.11,.06);box(chrome,s*1.0,.97,.85,.14,.09,.01);});
      // Hood on its hinge by the windscreen, over a dark engine bay.
      shellPart('bay',({box})=>{box(coal,0,.858,1.99,1.5,.012,.68);box(steel,.3,.87,2.0,.36,.02,.3);},trim);
      hood=loose('hood',0,.872,1.63,({box,ball})=>{
        box(paint,0,.874,2.0,1.64,.028,.76);box(edge,0,.861,2.0,1.6,.004,.72);ball(snow,0,.9,1.86,.66,.035,.46);
      },enamel);
      crumple.push(part(shell,tag+'-frost',({ball})=>{
        ball(white,0,1.38,wagon?-.74:-.32,.62,.05,wagon?1.3:.66);ball(snow,0,.9,-1.8,.66,.04,.4);
      }));
      if(cop){
        part(shell,tag+'-bar',({box})=>box(black,0,1.39,-.3,1.3,.05,.3),trim);
        for(const [s,on,off,phase] of [[1,0xff3020,0x3a0c0a,0],[-1,0x3060ff,0x0c1636,.5]])
          beacons.push({m:part(shell,tag+'-beacon'+s,({box})=>box(0xffffff,s*.32,1.46,-.3,.52,.1,.24),lamps.clone()),on,off,phase,at:[s*.32,1.5,-.3]});
      }
    }else if(kind==='suv'){
      screen=[1.47,.74,-.5,.95];
      wheels(.9,1.42,.42,.3,true);wheels(.9,-1.42,.42,.3,false);
      shellPart('body',({loft,box,rod})=>{
        loft(paint,[[.45,.9,2.26,.03],[.62,.95,2.34,.02],[1.0,.95,2.36,0],[1.13,.92,2.3,0]],.16,24);
        box(paint,0,1.83,-.62,1.7,.07,2.46);
        for(const s of sides){
          rod(paint,[s*.89,1.13,.92],[s*.82,1.8,.55],.05);box(paint,s*.86,1.47,-.2,.06,.66,.1);
          rod(paint,[s*.89,1.13,-1.92],[s*.83,1.8,-1.82],.06);box(paint,s*.86,1.47,-1.2,.06,.66,.08);
          box(coal,s*.95,.54,0,.05,.16,3.0);
          for(const z of [1.42,-1.42])box(coal,s*.97,.9,z,.1,.08,1.0);
          box(edge,s*.957,.8,.35,.02,.5,.016);box(edge,s*.957,.8,-.75,.02,.5,.016);
          rod(steel,[s*.6,1.9,.3],[s*.6,1.9,-1.7],.025);
        }
        for(const z of [.1,-.6,-1.3])rod(steel,[-.6,1.92,z],[.6,1.92,z],.02);
        arches(box,.96,[1.42,-1.42],.48,.42);
      });
      shellPart('glass',({loft})=>loft(glass,[[1.13,.88,1.46,-.5],[1.8,.82,1.2,-.62]],.18,24),trim);
      shellPart('chrome',({box,rod})=>{
        box(coal,0,.92,2.372,1.0,.3,.02);for(let j=0;j<5;j++)box(steel,0,.8+j*.06,2.38,.94,.015,.012);
        box(0xc5c8bb,0,.62,-2.36,.4,.12,.02);
        rod(rubber,[0,1.05,-2.36],[0,1.05,-2.62],.38,.38,24);rod(steel,[0,1.05,-2.62],[0,1.05,-2.64],.2,.2,16);
        for(const s of sides){box(0xe98e36,s*.97,.95,2.15,.03,.06,.12);rod(black,[s*.4-.18,1.16,.95],[s*.4+.2,1.18,.9],.013);}
      },trim);
      loose('bumper1',0,.55,2.42,({box,rod})=>{
        box(coal,0,.55,2.44,1.9,.2,.16);
        for(const s of sides)rod(black,[s*.45,.45,2.6],[s*.45,1.05,2.62],.04);
        rod(black,[-.5,1.0,2.62],[.5,1.0,2.62],.035);
      });
      loose('bumper0',0,.55,-2.36,({box})=>box(coal,0,.55,-2.38,1.9,.2,.14));
      for(const s of sides)loose('mirror'+s,s*.95,1.3,.85,({box})=>{box(black,s*1.1,1.32,.83,.18,.14,.07);});
      shellPart('bay',({box})=>{box(coal,0,1.124,1.68,1.6,.012,1.2);box(steel,-.3,1.135,1.8,.4,.02,.3);},trim);
      hood=loose('hood',0,1.146,1.02,({box,ball})=>{
        box(paint,0,1.148,1.67,1.78,.03,1.3);box(edge,0,1.134,1.67,1.74,.004,1.26);ball(snow,0,1.17,1.62,.8,.035,.55);
      },enamel);
      crumple.push(part(shell,tag+'-frost',({ball})=>{ball(white,0,1.89,-.62,.78,.06,1.15);}));
    }else if(kind==='plow'){
      screen=[2.05,1.96,-.12,1.1];
      wheels(1.0,1.75,.52,.36,true);wheels(1.0,-1.5,.52,.4,false);wheels(1.0,-2.5,.52,.4,false);
      shellPart('body',({loft,box,rod})=>{
        box(black,0,.72,-.2,1.3,.3,5.8);
        loft(paint,[[1.0,1.15,.76,1.25],[2.58,1.1,.7,1.22]],.12,24);
        loft(paint,[[.95,.92,.56,2.43],[1.78,.84,.5,2.4]],.18,24);
        box(paint,0,2.6,1.22,2.24,.06,1.44);
        for(const s of sides){
          box(black,s*1.05,1.18,1.75,.34,.08,1.25);
          box(edge,s*1.16,1.62,1.0,.02,1.1,.016);
          rod(chrome,[s*-1.12,1.0,.42],[s*-1.12,3.0,.42],.06);
          box(steel,s*1.08,.95,-.3,.2,.3,.5);
        }
        // Dump body with sand and salt.
        box(edge,0,1.55,-1.6,2.3,1.1,2.6);
        for(let i=0;i<5;i++)for(const s of sides)box(paint,s*1.16,1.55,-.5-i*.55,.04,1.1,.08);
        box(edge,0,2.12,-1.6,2.34,.06,2.64);
        arches(box,1.1,[1.75],.6,.52,black);
      });
      shellPart('glass',({box})=>{
        box(glass,0,2.05,1.94,1.9,.6,.04,-.12);
        for(const s of sides)box(glass,s*1.16,2.08,1.22,.03,.55,1.05);
      },trim);
      shellPart('chrome',({box})=>{
        box(coal,0,1.36,2.972,1.2,.62,.02);for(let j=0;j<6;j++)box(chrome,0,1.12+j*.09,2.98,1.12,.02,.012);
        box(0xbfb7a8,0,2.08,-1.6,2.1,.04,2.4);
        for(const s of sides)box(0xe98e36,s*.92,1.32,2.96,.1,.06,.03);
      },trim);
      // Front blade on push arms; angled like a working one-way plough.
      const blade=loose('bumper1',0,.75,3.05,({box,rod})=>{
        for(let k=0;k<5;k++)box(k%2?0xe4b21f:0xf0c020,0,.42+k*.21,3.32-.11*Math.sin(k/4*PI),3.0,.23,.07,-.42+k*.21);
        box(steel,0,.3,3.36,3.02,.07,.1);
        for(const s of sides){rod(black,[s*.6,.7,3.2],[s*.6,.75,2.6],.06);box(0x1a1a1a,s*1.48,.85,3.3,.04,.9,.04);}
      });
      blade.rotation.y=.12;
      loose('bumper0',0,.7,-2.95,({box})=>box(black,0,.7,-2.97,2.2,.16,.12));
      for(const s of sides)loose('mirror'+s,s*1.2,2.0,1.7,({box,rod})=>{rod(black,[s*1.16,1.8,1.7],[s*1.42,2.0,1.72],.02);box(black,s*1.45,2.1,1.72,.08,.42,.16);});
      beacons.push({m:part(shell,tag+'-beacon',({box})=>{for(const s of sides)box(0xffffff,s*.7,2.7,1.0,.2,.14,.2);},lamps.clone()),on:0xffa020,off:0x4a2a08,phase:0,at:[0,2.8,1.0]});
      crumple.push(part(shell,tag+'-frost',({ball})=>{ball(white,0,2.65,1.22,1.0,.06,.62);ball(snow,0,1.8,2.42,.7,.04,.4);ball(snow,0,2.15,-1.6,1.0,.06,1.2);}));
    }else if(kind==='tractor'){
      screen=[2.1,-.02,0,.7];
      wheels(.95,-.8,.78,.46,false,0xd8b21f);wheels(.78,1.36,.46,.26,true,0xd8b21f);
      shellPart('body',({loft,box,rod})=>{
        box(black,0,.6,.7,.72,.32,2.6);
        loft(paint,[[.78,.42,1.0,1.27],[1.55,.38,.96,1.22]],.3,24);
        box(black,0,1.45,-.75,1.25,.1,1.4);
        box(paint,0,2.8,-.72,1.5,.08,1.62);
        for(const s of sides){
          for(const z of [-1.42,-.05])rod(black,[s*.62,1.5,z],[s*.62,2.78,z],.04);
          box(paint,s*.95,1.66,-.8,.55,.05,1.2);
          for(let j=0;j<=8;j++){const t=PI*j/8;box(paint,s*.95,.78+.88*Math.sin(t)*.92,-.8+.88*Math.cos(t),.55,.05,.18,-t);}
          rod(black,[s*.52,.95,-2.2],[s*.52,1.3,-2.2],.04);
        }
        rod(black,[.28,1.5,1.7],[.28,2.6,1.7],.05);
        box(black,0,1.0,-2.1,1.2,.15,.15);box(black,0,1.25,-2.2,1.1,.08,.08);
        box(black,0,1.8,-1.05,.5,.08,.45);box(black,0,2.05,-1.3,.5,.45,.08);
        rod(black,[0,1.6,-.35],[0,2.0,-.55],.025);
      });
      shellPart('glass',({box})=>{
        box(glass,0,2.15,-.05,1.18,1.18,.03);box(glass,0,2.15,-1.42,1.18,1.18,.03);
        for(const s of sides)box(glass,s*.62,2.15,-.73,.03,1.18,1.3);
      },trim);
      shellPart('chrome',({box})=>{box(coal,0,1.16,2.262,.62,.66,.02);for(let j=0;j<7;j++)box(steel,0,.9+j*.08,2.27,.58,.02,.012);},trim);
      loose('bumper1',0,.7,2.35,({box})=>{box(coal,0,.68,2.4,.82,.36,.26);box(paint,0,.88,2.42,.84,.06,.28);});
      loose('bumper0',0,.75,-1.95,({box})=>box(black,0,.75,-1.95,.5,.18,.3));
      for(const s of sides)loose('mirror'+s,s*.62,2.5,-.05,({box,rod})=>{rod(black,[s*.64,2.5,-.05],[s*.95,2.4,.05],.015);box(black,s*.97,2.3,.05,.05,.24,.14);});
      beacons.push({m:part(shell,tag+'-beacon',({box})=>box(0xffffff,.55,2.9,-.2,.16,.14,.16),lamps.clone()),on:0xffa020,off:0x4a2a08,phase:0,at:[.55,3,-.2]});
      crumple.push(part(shell,tag+'-frost',({ball})=>{ball(white,0,2.86,-.72,.7,.05,.75);ball(snow,0,1.58,1.22,.36,.04,.9);}));
    }else if(kind==='sled'){
      screen=[1.12,.62,-.5,.42];
      // Skis steer, the track's bogie wheels roll.
      for(const s of sides){
        const pivot=group(root,s*.48,.32,1.02);
        part(pivot,kind+'-ski'+s,({box,rod})=>{
          box(coal,0,-.29,-.05,.13,.04,1.05);box(coal,0,-.2,.55,.13,.04,.26,-.7);
          rod(black,[0,-.27,0],[0,.08,0],.035);rod(black,[0,.0,0],[-s*.3,.08,-.1],.025);
        });
        axle.push({pivot,wheel:null,d:1,r:1,steer:true});
        const bogie=group(root,s*.27,.15,-.55);
        const wheel=part(bogie,kind+'-bogie'+s,({rod,box})=>{rod(0x2b2d31,[0,0,0],[s*.04,0,0],.13,.13,16);box(steel,s*.045,0,0,.01,.05,.2);});
        axle.push({pivot:bogie,wheel,d:-1,r:.13,steer:false});
      }
      shellPart('body',({loft,box,rod})=>{
        box(black,0,.24,-.55,.48,.36,1.9);
        for(let i=0;i<12;i++)box(0x2c2f33,0,.05,-1.45+i*.165,.5,.03,.06);
        loft(paint,[[.25,.5,1.25,-.1],[.55,.56,1.35,-.05]],.35,24);
        loft(paint,[[.5,.52,.62,.98],[.94,.36,.48,.92]],.4,24);
        loft(paint,[[.55,.42,.14,-1.38],[.84,.38,.13,-1.38]],.3,16);
        loft(black,[[.6,.3,.72,-.62],[.84,.26,.66,-.6]],.4,16);
        for(const s of sides){box(coal,s*.5,.32,-.4,.22,.03,1.3);box(white,s*.565,.48,.1,.01,.08,.9);}
        rod(black,[-.38,1.0,.42],[.38,1.0,.42],.02);rod(black,[0,.92,.62],[0,1.0,.42],.03);
      });
      shellPart('glass',({box})=>box(0x6f8ea8,0,1.12,.62,.62,.36,.02,-.5),trim);
      shellPart('chrome',({box})=>{box(coal,0,.7,1.52,.3,.1,.02);},trim);
      loose('bumper1',0,.35,1.6,({box,rod})=>{rod(chrome,[-.32,.35,1.6],[.32,.35,1.6],.025);});
      loose('bumper0',0,.45,-1.56,({rod})=>{rod(chrome,[-.36,.45,-1.6],[.36,.45,-1.6],.025);for(const s of sides)rod(chrome,[s*.36,.45,-1.6],[s*.36,.6,-1.4],.02);});
      crumple.push(part(shell,tag+'-frost',({ball})=>{ball(white,0,.88,-.62,.26,.04,.6);ball(snow,0,.96,.9,.3,.03,.3);}));
    }
    // Headlamps per side so a smashed lamp goes dark: lights[0] left (+x), lights[1] right.
    const lw=built?(kind==='van'||kind==='bus'?.26:.2):kind==='sled'?.16:kind==='tractor'?.16:.3;
    const heads=[1,-1].map(s=>part(shell,tag+'-head'+s,({box})=>box(0xfff5c2,s*L[0],L[1],L[2],lw,kind==='sled'?.09:.12,.03),lamps.clone()));
    const tail=part(shell,tag+'-tail',({box})=>{for(const s of sides)box(0xffffff,s*R[0],R[1],R[2]-.005,lw*.8,.1,.025);},lamps.clone());
    // Spider cracks on the windscreen after a hard frontal hit.
    const crack=group(shell,0,screen[0],screen[1]);crack.rotation.x=screen[2];crack.scale.setScalar(screen[3]);
    {
      const pts=[];let seed=11;
      const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
      for(const [cx,cy] of [[-.36,.02],[.3,-.06]])for(let k=0;k<8;k++){
        let x=cx,y=cy,a=k/8*2*PI+rnd()*.5;
        for(let n=0;n<4;n++){
          const l=.05+rnd()*.12,nx=Math.max(-.8,Math.min(.8,x+Math.cos(a)*l)),ny=Math.max(-.28,Math.min(.28,y+Math.sin(a)*l));
          pts.push(x,y,.03,nx,ny,.03);x=nx;y=ny;a+=rnd()-.5;
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      crack.add(new T.LineSegments(g,new T.LineBasicMaterial({color:0xdbe8f0,transparent:true,opacity:.75})));crack.visible=false;
    }
    // Private, dentable geometry (deform.js): shells, the hood and the lamp lenses.
    const hoodMesh=hood?hood.children[0].children[0]:null;
    const bumpers=['bumper1','bumper0'].map(k=>parts[k]?.children[0]?.children[0]).filter(Boolean);
    const deform=typeof Deform==='undefined'?null:Deform.prepare(root,{meshes:[...crumple,...(hoodMesh?[hoodMesh]:[]),...bumpers],lamps:[...heads,tail],S});
    function dent(px,py,pz,nx,nz,depth){return deform&&Deform.crush(deform,px,py,pz,nx,nz,Math.max(.01,(depth-.03)/.62));}
    const crush=(x,y,z,dx,dz,e,replay)=>deform&&Deform.crush(deform,x,y,z,dx,dz,e,replay);
    function restore(){deform&&Deform.reset(deform);snowCap(capLoad);}
    // Snow load of a car that stood out all winter: cushions on roof, hood and
    // trunk. It slides off backwards once the car is driven (shedSnow).
    const CAP={sedan:[[1.37,-.32,.64,.7],[.9,1.85,.7,.5],[.9,-1.85,.66,.42]],police:[[1.43,-.32,.6,.66],[.9,1.85,.7,.5],[.9,-1.85,.66,.42]],
      wagon:[[1.39,-.74,.64,1.32],[.9,1.85,.7,.5]],suv:[[1.88,-.62,.8,1.18],[1.17,1.65,.8,.6]]}[kind]||built;
    const cap=group(shell);let capLoad=0,capMesh=null,slide=null;
    function snowCap(k=0){
      capLoad=k;slide=null;cap.position.set(0,0,0);cap.rotation.set(0,0,0);
      if(capMesh){cap.remove(capMesh);capMesh=null;}
      cap.visible=!!(CAP&&k>.05);if(!cap.visible)return;
      const q=Math.round(k*4)/4;
      if(built){capMesh=built.cap(q);cap.add(capMesh);return;}
      capMesh=part(cap,tag+'-cap'+q,({ball})=>{
        CAP.forEach(([y,z,w,d],n)=>{
          const t=(n?.6:1)*(.1+.2*q);
          ball(white,0,y,z,w,t,d);
          for(let j=0;j<5;j++){const a=j*2.4+n;ball(j%2?white:snow,Math.sin(a)*w*.45,y+t*.45,z+Math.cos(a*1.3)*d*.5,w*.42,t*.7,d*.4);}
        });
      });
    }
    // Parked cars (not animated every frame) drop the load at once.
    function dropSnow(){
      cap.visible=false;capLoad=0;slide=null;cap.position.set(0,0,0);cap.rotation.set(0,0,0);
      if(typeof Shards==='undefined')return;
      root.updateWorldMatrix(true,false);
      for(const z of [-S.hl-.3,0,S.hl*.6]){const p=root.localToWorld(new T.Vector3(0,S.h*.8,z));Shards.burst(p.x,p.y,p.z,0,0,8,true);}
    }
    function shedSnow(now=false){if(!cap.visible)return;if(now)dropSnow();else if(!slide)slide={t:null,d:null};}
    const ease=(a,b,x)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
    const rest={};for(const k in parts)rest[k]=parts[k].rotation.y;
    let lit=true,glow=[true,true];
    const shine=()=>heads.forEach((m,i)=>{m.material.color.setHex(glow[i]?(lit?0xffffff:0x5a5a52):0x161616);if(built)m.visible=!glow[i]||lit;});
    function wreck(zones,lights=[true,true]){
      const [f,b,l,r]=zones,shed=[];
      const lose=(name,gone)=>{const g=parts[name];if(!g)return;if(gone&&g.visible)shed.push(name);g.visible=!gone;};
      const droop=(name,k,s)=>{const g=parts[name];if(g)g.rotation.set(.18*k*s,rest[name]??0,.22*k*s);};
      droop('bumper1',ease(.4,.75,f),1);lose('bumper1',f>.85);
      if(parts.hood){parts.hood.rotation.set(-.45*ease(.35,.75,f),0,.08*ease(.4,.9,f)*(l>r?1:-1));lose('hood',f>.97);}
      droop('bumper0',ease(.4,.75,b),-1);lose('bumper0',b>.85);
      lose('mirror1',l>.4);lose('mirror-1',r>.4);
      glow=[!!lights[0],!!lights[1]];shine();
      root.userData.lights=glow.slice();root.userData.zones=[f,b,l,r];
      crack.visible=f>.45;
      return shed;
    }
    function detach(name){
      const g=parts[name];g.updateMatrixWorld(true);
      const copy=g.clone();copy.visible=true;
      g.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
      return copy;
    }
    // Parked machines show dark lamp glass; the driven one is lit.
    function power(on){lit=!!on;shine();}
    root.userData.animate=(distance,turn,brake,roll=0,pitch=0,rearDistance=distance,time=0,live=false)=>{
      for(const a of axle){
        if(a.steer)a.pivot.rotation.y=turn*.48;
        if(a.wheel)a.wheel.rotation.x=(a.spin||1)*(a.d>0?distance:rearDistance)/a.r;
      }
      body.rotation.set(pitch,0,roll);
      if(slide){
        // Slides back over the rear in about a second (sooner at speed), then bursts.
        slide.t??=time;slide.d??=distance;
        const k=Math.min(1,Math.max((time-slide.t)/1.1,Math.abs(distance-slide.d)/4));
        cap.position.set(0,-1.2*k*k,-S.hl*1.1*k*k);cap.rotation.x=-.5*k*k;
        if(k>=1)dropSnow();
      }
      tail.material.color.setHex(brake?0xff2411:lit?0x94180e:0x3a0d08);if(built)tail.visible=lit;
      root.userData.live=!!live;beacon(time,live);
    };
    // Light bar pattern; materials.js also runs it for parked police cars at night.
    function beacon(time,on){
      for(const k of beacons){
        const t=(time*(S.flash||1)+k.phase)%1;
        k.lit=!!on&&(kind==='police'?t<.16||t>.3&&t<.46:t<.35);
        k.m.material.color.setHex(k.lit?k.on:k.off);
      }
    }
    Object.assign(root.userData,{dent,crush,restore,wreck,detach,parts,power,kind,lamp:L,variant,snowCap,shedSnow});
    if(beacons.length)Object.assign(root.userData,{beacons,beacon});
    wreck([0,0,0,0]);root.userData.animate(0,0,false);
    if(auto)Object.assign(root.userData,{tint:auto.tint,paintRef:built.d.lum});
    return dress(root,kind);
  }
  // The scene's single "truck" is a rig that carries whichever vehicle is
  // driven. Its scale maps the pickup's lamp frame onto the mounted model, so
  // the fixed headlamp offsets in lighting.js, beams.js and weather.js land on
  // the active vehicle's lamps; the model inside is counter-scaled.
  function truck(model=vehicle('pickup',0)){
    const rig=group(),ud=rig.userData;let cur=null;
    ud.mount=m=>{
      if(cur===m)return m;
      if(cur){rig.remove(cur);cur.scale.set(1,1,1);}
      cur=m;const L=m.userData.lamp,k=[L[0]/.757,L[1]/.99,L[2]/2.677];
      rig.scale.set(k[0],k[1],k[2]);m.scale.set(1/k[0],1/k[1],1/k[2]);m.position.set(0,0,0);m.rotation.set(0,0,0);
      rig.add(m);m.visible=true;m.userData.power?.(true);return m;
    };
    for(const k of ['animate','dent','crush','restore','wreck','detach','power','snowCap','shedSnow'])ud[k]=(...a)=>cur.userData[k]?.(...a);
    for(const k of ['lights','parts','kind','lamp'])Object.defineProperty(ud,k,{get:()=>cur.userData[k],enumerable:true});
    Object.defineProperty(ud,'model',{get:()=>cur});
    ud.mount(model);
    return rig;
  }
  window.Actors={truck,pickup,vehicle,person,stepLength,footLead,VEHICLES};
})();
