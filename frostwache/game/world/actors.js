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
  function plant({thigh,shin,boot,s},x,down,z,pitch,toe,kneeYaw=0,bank=0){
    const a=thighLength,b=shinLength;
    const reach=clamp(Math.hypot(x,down,z),.22,a+b-.001);
    const knee=Math.acos((reach*reach-a*a-b*b)/(2*a*b));
    const angle=Math.atan2(b*Math.sin(knee),a+b*Math.cos(knee));
    // The knee follows a slightly outward pole, keeping room for the opposite
    // knee through a cross-step while the planted boot stays in world space.
    limbAxis.set(x,-down,z).normalize();
    pole.set(s*.23-2*x+Math.sin(kneeYaw),0,Math.cos(kneeYaw));
    pole.addScaledVector(limbAxis,-pole.dot(limbAxis)).normalize();
    bendAxis.crossVectors(pole,limbAxis);
    limbAxis.multiplyScalar(-Math.cos(angle)).addScaledVector(pole,-Math.sin(angle));
    pole.crossVectors(bendAxis,limbAxis);
    thigh.quaternion.setFromRotationMatrix(thighBasis.makeBasis(bendAxis,limbAxis,pole));
    shin.rotation.x=knee;
    heelRotation.setFromEuler(heelEuler.set(pitch,toe,bank,'YXZ'));
    boot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(heelRotation);
  }
  const blow=w=>{const k=w?w.k:0;return {k,turn:w&&!w.over?w.side:0,deep:w?.over?2:1,wind:smooth(0,.3,k)*(1-smooth(.35,.46,k)),land:smooth(.36,.48,k)*(1-smooth(.64,1,k))};};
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
  // The last of a chain and the blow from a jump: straight over the head and down.
  const OVER=[[.24,{at:[.0,.2,.22],to:[.0,.62,-.78],edge:[0,.8,.6],grip:.33}],[.34,{at:[.0,.24,.2],to:[.0,.5,-.87],edge:[0,.87,.5],grip:.33}],
    [.4,{at:[.0,.27,.4],to:[.0,.97,.24],edge:[0,-.24,.97],grip:.27}],[.445,{at:[.0,-.1,.48],to:[.0,-.08,1],edge:[0,-1,-.08],grip:.19}],
    [.52,{at:[.02,-.4,.34],to:[.0,-.66,.75],edge:[0,-.75,-.66],grip:.17}],[.7,{at:[.03,-.41,.33],to:[.0,-.68,.72],edge:[0,-.72,-.68],grip:.17}]];
  function axeman(axe,arms){
    const V=()=>new T.Vector3(),at=V(),to=V(),edge=V(),hand=V(),x=V(),y=V(),z=V(),bend=V(),elbow=V(),M=new T.Matrix4(),q=new T.Quaternion(),q2=new T.Quaternion();
    const basis=(out,along,normal)=>out.setFromRotationMatrix(M.makeBasis(along,normal,z.crossVectors(along,normal)));
    // Rest frames of upper arm and forearm; both bend about the same axis.
    for(const a of arms){
      const n=a.e.clone().sub(a.u).cross(a.h.clone().sub(a.e)).normalize(),u=a.e.clone().sub(a.u),f=a.h.clone().sub(a.e);
      a.reach=target=>reach(a,target);a.l1=u.length();a.l2=f.length()+.07;a.up=basis(new T.Quaternion(),u.normalize(),n).invert();a.low=basis(new T.Quaternion(),f.normalize(),n).invert();
    }
    const now={at:[0,0,0],to:[0,0,0],edge:[0,0,0],grip:0};
    const mix=(A,B,k)=>{for(const n of ['at','to','edge'])for(let i=0;i<3;i++)now[n][i]=A[n][i]+(B[n][i]-A[n][i])*k;now.grip=A.grip+(B.grip-A.grip)*k;return now;};
    const copy=p=>({at:[...p.at],to:[...p.to],edge:[...p.edge],grip:p.grip});
    // One arm: shoulder to the hand on the shaft, elbow down and outwards.
    function reach(a,goal){
      const S=a.sleeve.position;x.copy(goal).sub(S);
      const full=a.l1+a.l2-.004,d=clamp(x.length(),Math.max(.12,Math.abs(a.l1-a.l2)+.004),full);x.normalize();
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
        const side=w.side,keys=[[0,base],...(w.over?OVER:BLOW).map(([k,f])=>[k,side>0?f:{...f,at:[-f.at[0],f.at[1],f.at[2]],to:[-f.to[0],f.to[1],f.to[2]],edge:[-f.edge[0],f.edge[1],f.edge[2]]}]),[1,base]];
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
  // During a stationary turn both boots begin in the old frame. A lead
  // step, weight transfer and catch step put them into the new one. Only
  // the pelvis lags. The root and the weapon follow the actual aim.
  function pivotMotion(){
    const wrapAngle=x=>Math.atan2(Math.sin(x),Math.cos(x));
    let anchor,turn=0,t=0,lastYaw,rest=0;
    const pose={yaw:0,dip:0,x:0,z:0,blend:0,lead:0,catch:0,dir:1,from:0,angle:0};
    return (m,moving,dt)=>{
      const yaw=m.yaw||0;
      if(m.reset||m.yaw==null||anchor==null||m.climb||m.jump||m.roll!=null||dt>.28){
        anchor=lastYaw=yaw;turn=t=rest=0;
      }
      const delta=wrapAngle(yaw-lastYaw);lastYaw=yaw;
      const idle=m.yaw!=null&&!m.reset&&!m.climb&&!m.jump&&m.roll==null&&moving<.15;
      rest=clamp(rest+(idle?dt*6:-dt*9),0,1);
      const blend=pose.blend=smooth(0,1,rest);
      if(!blend){
        anchor=yaw;turn=t=pose.yaw=pose.x=pose.z=pose.dip=0;
        return pose;
      }
      if(idle&&!turn&&Math.abs(wrapAngle(yaw-anchor))>.56){
        turn=clamp(wrapAngle(yaw-anchor)+clamp(delta/Math.max(.008,dt)*.13,-.41,.41),-1.6,1.6);
        t=0;
      }
      const dir=turn<0?-1:1;
      if(turn)t=Math.min(1,t+dt/(.29+.12*Math.abs(turn)));
      const ease=(a,b)=>smooth(a,b,t);
      const hipK=.14*ease(0,.39)+.37*ease(.24,.57)+.49*ease(.52,.96);
      // A discontinuous 180-degree aim input must never twist the spine through itself.
      let diff=wrapAngle(anchor+turn*hipK-yaw);
      if(Math.abs(diff)>1.03){
        anchor+=clamp(diff,-1.03,1.03)-diff;diff=clamp(diff,-1.03,1.03);
      }
      pose.yaw=diff*blend;pose.from=wrapAngle(anchor-yaw);pose.angle=turn;pose.dir=dir;
      pose.lead=ease(.115,.47);pose.catch=ease(.545,.905);
      const transfer=ease(.43,.58),weight=.079*dir*(2*transfer-1)*ease(.01,.22)*(1-ease(.77,1));
      const load=pose.from+turn*transfer;
      pose.x=blend*weight*Math.cos(load);pose.z=-blend*weight*Math.sin(load);
      pose.dip=blend*(.03+.032*Math.sin(PI*t)+.042*Math.pow(Math.sin(2*PI*t),2));
      if(t>=1){anchor+=turn;turn=t=0;}
      return pose;
    };
  }
  // Alternate hands and feet. In the loaded half of each cycle the target
  // stays on the same rung. Rungs and the slight ladder incline match the mesh.
  function rung(c,side,arm){
    const y=c.rungY,offset=side<0?.64:0;
    const a=(y+(arm?1.28:.32)-offset)/1.28,n=Math.floor(a),k=smooth(.25,.75,a-n);
    const top=Math.max(.32,Math.floor(c.railH/.32)*.32);
    const h=clamp((n+k)*1.28+offset,.32,top);
    return {y:h-y,z:.12+.2*h/c.railH,arc:Math.sin(k*PI)};
  }
  function heroMotion(hip,torso,head,upper,scarf,legs){
    const pivot=pivotMotion(),sight=new T.Quaternion(),line=new T.Euler();
    let carry=0,injury=0,priorHit=0,hitAge=1,hitSide=1;
    let exertion=0,lung=0,still=0,nextPuff=0,oldAim=0;
    let flutter=.9,speedTail=0;

    let heading=0,lastTime=-1,facing=1;
    return (phase,speed,shoot=0,reload=0,motion={})=>{
      const {forward=1,side=0,time=0,pace=speed*4.15}=motion;
      const dt=lastTime<0||time<lastTime?1:time-lastTime;
      lastTime=time;
      const moving=smooth(0,.08,speed), p=clamp(Math.max(pace,speed*3.3),0,6.5);
      const jog=smooth(1.7,3.1,p),sprint=smooth(3.35,6.4,p);
      const load=clamp(reload,0,1),step=Math.min(.1,dt);
      // A continuous respiratory cycle, independent of the stride and shot timers.
      if(motion.reset||dt>.28){still=0;exertion=0;lung=0;oldAim=motion.yaw||0;nextPuff=0;}
      const effortRun=smooth(4.32,6.1,p)*moving;
      exertion+=(effortRun-exertion)*(1-Math.exp(-step*(effortRun>exertion?.42:.24)));
      lung=(lung+step*(2.03+3.26*exertion+.14*Math.sin(time*.76)))%(PI*2);
      const breath=Math.sin(lung)*(1+1.23*exertion);
      motion.puff=0;
      if(motion.cold&&lung>1.61&&lung<2.77&&time>=nextPuff){
        nextPuff=time+.137;
        motion.puff=.78+.44*exertion+.12*Math.sin(lung);
      }
      const yawDelta=(motion.yaw||0)-oldAim;oldAim=motion.yaw||0;
      const relaxed=!moving&&!shoot&&!load&&!motion.climb&&!motion.jump&&!motion.swing&&motion.roll==null&&
        !motion.cast&&!motion.hit&&!motion.reset&&Math.cos(yawDelta)>.99939;
      still=relaxed?still+step:0;
      const idle=still%15.8;
      const cue=(a,b,c,d)=>smooth(a,b,idle)*(1-smooth(c,d,idle));
      const look=cue(1.7,2.4,3.35,4.1)-.81*cue(10.2,10.87,11.38,12.12);
      const check=cue(5.4,6.1,6.9,7.63),shift=cue(2.2,3.31,4.26,5.9)-cue(8.35,9.44,12.66,14.18);

      const turn=pivot(motion,moving,dt),deep=smooth(.065,.48,motion.depth||0)*moving;
      const low=clamp(motion.low||0,0,1);
      turn.x+=.043*shift*turn.blend;
      turn.dip+=.016*Math.abs(shift)*turn.blend;
      const land=motion.land||0,impact=smooth(0,.26,land)*(1-smooth(.26,1,land))*(.48+.85*smooth(.1,2.4,motion.drop||0));
      const jump=motion.jump,flight=jump?smooth(0,.16,jump.t)*(1-.81*smooth(1.2,5.5,-jump.vy)):0;
      const climb=motion.climb,k=climb?.k||0,rail=climb?.rail;
      const vault=climb&&!rail&&(climb.over||climb.rise>.32);
      const effort=climb?smooth(0,rail?.12:.26,k)*(1-smooth(rail?.89:.62,1,k)):0;
      const ladder=rail?climb.onRail*effort:0,brace=vault?smooth(0,.15,k)*(1-smooth(.31,.59,k)):0;
      const grip=motion.firing||motion.swing||load>.05?0:Math.max(ladder,brace);
      motion.handGrip=grip;
      if((motion.hit||0)>priorHit+.03){hitAge=0;hitSide*=-1;}
      else hitAge+=dt;
      priorHit=motion.hit||0;
      const flinch=(1-smooth(.039,.35,hitAge))*(.59+.41*smooth(0,.039,hitAge));
      injury+=((motion.hurt||0)-injury)*(1-Math.exp(-dt*5));
      const limp=injury*moving*Math.max(0,Math.cos(phase-.58));
      const lower=motion.aiming||motion.axe||load||climb||jump?0:sprint*moving;
      carry+=(lower-carry)*(1-Math.exp(-dt*11));
      if(motion.firing||motion.reset)carry=0;

      const length=stepLength(p),lead=footLead(p),support=lead/length;
      const weight=moving*Math.cos(phase-PI*support),drive=moving*Math.cos(phase);
      // Hysteresis keeps the pelvis on the same side of a pure strafe when
      // the aim stick crosses the exact transverse direction.
      if(Math.abs(forward)>.26)facing=Math.sign(forward);
      const steer=clamp(Math.atan2(side*facing,Math.abs(forward)),-1.08,1.08)*moving;
      heading+=(steer-heading)*(1-Math.exp(-dt*17));
      const twist=(.078+.046*jog)*drive*facing;
      const yaw=(heading-twist)*(1-turn.blend)*(1-effort)+turn.yaw;
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const sway=weight*(.038-.017*jog+.013*deep+.018*sprint);
      // In walking, the pelvis is highest at mid-stance. At running speed the
      // loaded leg compresses first, then both feet clear the ground.
      const walk=.88-.057*smooth(.17,.61,length)*(.5+.5*Math.cos(phase*2-.25));
      const run=.837+(.051+.024*sprint)*(-Math.cos(2*(phase-PI*support)));
      const rest=.891+.003*breath;
      let height=rest+moving*(walk+(run-walk)*jog-rest)-.018*load;
      height-=turn.dip+.022*sprint+.035*deep+.043*limp+.043*flinch+.148*impact;
      height-=.15*ladder+.105*brace;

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
          lift=(.092+.125*jog+.145*sprint+.176*deep)*smooth(0,.34,u)*(1-smooth(.34,1,u));
          if(sign<0)lift*=1-.37*injury;
          pitch+=.19*deep*Math.sin(PI*u);
          travel-=.047*sprint*Math.sin(PI*u*2);
        }
        pitch*=moving*along;
        const sole=.119*Math.cos(pitch)+Math.max(.191*Math.sin(pitch),-.085*Math.sin(pitch));
        // Compensate for hip twist so a planted boot stays in its footprint.
        leg.x=travel*lateral*moving-sway+.11*sign*(Math.cos(twist)-1);
        leg.z=travel*along*moving-.047*sign*(1-moving)-.11*sign*Math.sin(twist);
        leg.pitch=pitch;leg.toe=.092*sign+.22*lateral*moving+twist;
        leg.y=sole+lift*moving;leg.kneeYaw=0;
        if(turn.blend){
          const u=sign===turn.dir?turn.lead:turn.catch,arc=Math.sin(PI*u);
          const angle=turn.from+turn.angle*u,footYaw=angle-yaw,tilt=.2*Math.sin(2*PI*u);
          const width=sign*(.149+.036*low+.068*arc),fore=-.045*sign;
          const dx=width*Math.cos(angle)+fore*Math.sin(angle)-turn.x;
          const dz=fore*Math.cos(angle)-width*Math.sin(angle)-turn.z;
          leg.x+=(dx*c-dz*s-.11*sign-leg.x)*turn.blend;
          leg.z+=(dz*c+dx*s-leg.z)*turn.blend;
          leg.y+=(.119*Math.cos(tilt)+Math.max(.191*Math.sin(tilt),-.085*Math.sin(tilt))+.116*arc-leg.y)*turn.blend;
          leg.pitch+=(tilt-leg.pitch)*turn.blend;
          leg.toe+=(footYaw+.118*sign-leg.toe)*turn.blend;
          leg.kneeYaw=.7*footYaw*turn.blend;
        }
        if(flight){
          const raised=sign===(Math.sin(phase)>=0?1:-1);
          leg.y+=flight*(raised?.235:.105);leg.z+=flight*(raised?.092:-.17);leg.pitch+=flight*.28;
        }
        if(climb){
          const lead=sign===(Math.cos(phase)>=0?1:-1);
          const tuck=effort*(1-ladder);
          leg.y+=tuck*(lead?.38:.184);leg.z+=tuck*(lead?.26:-.085);
          leg.pitch+=tuck*(lead?.12:.44);
          if(rail){
            const r=rung(climb,sign,false);
            leg.z+=(r.z+.014-.094*r.arc-leg.z)*ladder;
            leg.y+=(r.y+.121-leg.y)*ladder;
            leg.pitch+=(.13*r.arc-leg.pitch)*ladder;
          }
        }
        leg.bank=0;
        if(motion.grade&&!climb&&!jump){
          const facingYaw=motion.yaw||0,world=facingYaw+yaw,angle=world+leg.toe;
          const sx=leg.x+.11*sign+sway,sz=leg.z;
          const dx=sx*Math.cos(world)+sz*Math.sin(world)+turn.x*Math.cos(facingYaw)+turn.z*Math.sin(facingYaw);
          const dz=sz*Math.cos(world)-sx*Math.sin(world)+turn.z*Math.cos(facingYaw)-turn.x*Math.sin(facingYaw);
          const {x:gx,z:gz}=motion.grade,contact=1-smooth(.14,.31,leg.y);
          leg.y+=clamp(gx*dx+gz*dz,-.123,.123);
          leg.pitch-=contact*Math.atan(gx*Math.sin(angle)+gz*Math.cos(angle));
          leg.bank=contact*Math.atan(gx*Math.cos(angle)-gz*Math.sin(angle));
        }
        // Limit pelvis height to the reach of both legs without snapping a knee.
        const reach=thighLength+shinLength-.004;
        const ceiling=leg.y+Math.sqrt(Math.max(.01,reach*reach-leg.x*leg.x-leg.z*leg.z));
        const blend=Math.max(0,.024-Math.abs(ceiling-height));
        height=Math.min(ceiling,height)-blend*blend/.096;
      }
      height-=.30*low*(1-effort);
      // Delay the weight until the support arm presses down, without changing
      // the movement path or the landing time in Climb.fly.
      const press=vault?Math.min(.39,Math.max(0,climb.up)*.52)*brace:0;
      hip.position.set(c*sway+turn.x,height-press,-s*sway+turn.z-.08*low*(1-effort)-.13*ladder);
      for(const leg of legs)plant(leg,leg.x,height-leg.y,leg.z,leg.pitch,leg.toe,leg.kneeYaw,leg.bank);

      const lean=.093+.125*jog*forward+.158*sprint*forward-.076*shoot+.057*load+.5*low*(1-effort)
        +.108*deep+.16*impact+.086*flight+.08*injury+.172*flinch+.42*brace+.144*ladder;
      const counter=(.053+.045*sprint)*drive*facing;
      const roll=.032*shift-.037*weight-.087*side*jog-.44*turn.x+.082*limp+.145*hitSide*flinch;
      torso.rotation.set(lean,counter-yaw,roll,'YXZ');
      head.rotation.set(-.86*lean+.15*load+.011*breath,-counter,-.72*roll+.016,'YXZ');
      // Both hands and the rifle share one parent. Stabilise aim while letting
      // heel strikes, breathing and recoil carry through into the shoulders.
      upper.position.set(0,.485+.004*breath-.14*(height-.875),-.059*shoot);
      upper.rotation.set(.052-lean+.027*weight+.007*breath-.13*shoot+.64*load,
        -.82*counter,-.77*roll-.42*load,'YXZ');
      if(motion.axe){ // the trunk behind the blow; the arms follow in axeman()
        const {wind,land,turn,deep}=blow(motion.swing);
        torso.rotation.y+=turn*(.42*land-.4*wind);torso.rotation.x+=deep*(.24*land-.13*wind);
        head.rotation.y-=turn*(.36*land-.36*wind);head.rotation.x+=.1*wind-.2*land;
        upper.rotation.x+=.1*land;upper.position.z+=.04*land;
      }
      if(!motion.axe){
        // Keep the gun aligned to the aim axis regardless of pelvis lag, lean
        // or injury. Reload and the muzzle impulse have their own timing.
        upper.rotation.x+=.45*carry+.36*grip;
        upper.rotation.z+=.24*carry;
        upper.position.z-=.075*carry;
        head.rotation.x+=.061*injury+.13*flinch;
        if(motion.yaw!=null&&!grip&&!load&&!carry){
          sight.setFromEuler(line.set(.052+.027*weight+.007*breath-.13*shoot,0,.2*roll,'YXZ'));
          upper.quaternion.copy(hip.quaternion).multiply(torso.quaternion).invert().multiply(sight);
        }
      }
      // Glance to the sides, check the held tool, shift body weight.
      head.rotation.y+=.51*look-.08*check;
      head.rotation.x+=.32*check-.056*Math.abs(look);
      head.rotation.z+=.063*look;
      upper.position.y+=.006*breath*exertion+.022*check;
      if(motion.cast&&!motion.swing&&!motion.firing){
        const {wind,sweep}=motion.cast;
        const twist=-.37*wind+.26*sweep;
        torso.rotation.y+=twist;head.rotation.y-=.91*twist;
        torso.rotation.x+=.13*sweep-.10*wind;
        upper.rotation.x+=.38*wind+.21*sweep;
      }
      const breeze=motion.wind||0;
      const target=.89+.56*speed+.10*Math.sin(2*phase)*speed+.17*breeze+.06*Math.sin(3.2*time);
      // Damped cloth motion is substepped at low frame rates.
      for(let remain=step;remain>0;remain-=1/60){
        const h=Math.min(remain,1/60);
        speedTail+=((target-flutter)*112-speedTail*14)*h;
        flutter+=speedTail*h;
      }
      scarf.rotation.set(flutter,-.13-.19*side*speed-.09*breeze,-.074+.15*drive);
      if(scarf.userData.tip)scarf.userData.tip.rotation.set(-.42-.058*speedTail+.1*Math.sin(time*5+phase)*(.22+speed+breeze),
        .06*Math.sin(time*4.4),.16*Math.sin(phase-.65)*speed);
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

  // Distances are local to the skeleton. Each gait has its own double-support
  // or flight interval, second footfall and swing path, independent of AI speed.
  const TRAVEL={
    //       stride stance next lift   height bob   side   drag-back
    reach:   [1.01, .595, .50, .110, .871, .030, .041, .033],
    shuffle: [ .68, .648, .48, .059, .847, .021, .051, .022],
    limp:    [ .91, .443, .36, .116, .876, .020, .048, .031],
    drag:    [ .81, .388, .31, .092, .859, .016, .063, .040],
    lurch:   [1.18, .575, .46, .157, .859, .049, .072, .077],
    hunch:   [ .97, .618, .51, .104, .828, .025, .053, .049],
    stiff:   [ .85, .595, .50, .048, .889, .014, .038, .007],
    grab:    [1.07, .546, .47, .128, .857, .031, .046, .044],
    sprint:  [2.10, .322, .50, .378, .834, .056, .023, .204],
    crazed:  [1.84, .349, .47, .279, .828, .048, .046, .167],
    gallop:  [1.79, .274, .39, .327, .843, .053, .041, .156]
  };
  // Each scan has different boots, rigidly attached to the shins. Cache
  // their lowest point at each angle once for the shared mesh, not per actor.
  const shoeProfiles=new WeakMap();
  function profileShoes(geo,kneeY){
    if(!geo)return null;
    if(shoeProfiles.has(geo))return shoeProfiles.get(geo);
    const {position:p,skinIndex:index,skinWeight:weight}=geo.attributes;
    const profile=[new Float32Array(81*5),new Float32Array(81*5)];
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);if(y>.15)continue;
      const bone=weight.getX(i)>=.5?index.getX(i):index.getY(i);
      if(bone!==9&&bone!==10)continue;
      const row=profile[bone-9],z=p.getZ(i),x=p.getX(i)-(bone===9?-.11:.11);
      for(let j=0;j<=80;j++){
        const beta=(j-24)/24,depth=(kneeY-y)*Math.cos(beta)+z*Math.sin(beta);
        for(let q=0;q<5;q++){
          const index=j*5+q;
          row[index]=Math.max(row[index],depth-x*(q-2)*.1);
        }
      }
    }
    shoeProfiles.set(geo,profile);
    return profile;
  }
  function shoeDepth(row,beta,side){
    if(!row)return .492*Math.cos(beta)+(beta<0?-.085:.191)*Math.sin(beta);
    const a=clamp(24+24*beta,0,79.9999),j=a|0,q=clamp(2+side*10,0,3.999),h=q|0,f=q-h;
    const i=5*j+h,lo=row[i]+(row[i+1]-row[i])*f,hi=row[i+5]+(row[i+6]-row[i+5])*f;
    return lo+(hi-lo)*(a-j);
  }
  const gaitPulse=(k,at,width)=>1-smooth(0,width,Math.abs((k-at+1.5)%1-.5));

  function zombieMotion(type,hip,torso,head,limbs,arms,base=.909,slump=0,geo=null){
    const {min,max,sin,cos,sqrt,atan2,hypot}=Math;
    const upper=arms[0].sleeve.parent,a=-limbs[0].shin.position.y,b=hip.position.y-a-.01;
    const profiles=profileShoes(geo,hip.position.y-a);
    const legs=limbs.map(({s,thigh,shin})=>({s,thigh,shin,row:profiles?.[s<0?0:1],x:0,z:0,lift:0,offset:0,reach:0}));
    // Do not feed cosmetic cadence back into AI steering, hearing, or attacks.
    function prepare(kind){
      const g=gait(kind),p=TRAVEL[g.name];
      g.travel=p;g.run=p[0]>1.6;g.heavy=kind==='brute';
      g.leader=g.limp?Math.sign(g.limp):g.o<PI?-1:1;
      g.span=p[0]*(.62+.38*g.amp/GAITS[g.name].amp);
      g.stride=g.span*hip.parent.scale.x;
      return g;
    }
    let G=prepare(),lastTime=-1,flinch=0;
    function animate(phase,speed,shoot=0,reload=0,time=0,e=null,distance=0){
      const g=G,n=g.name,p=g.travel,run=g.run,limp=n==='limp'||n==='drag',stiff=n==='stiff';
      const crawl=!!e?.crawl,alive=!e||e.hp>0,move=crawl?0:clamp(speed,0,1);
      const k=g.progress??phase/(2*PI),ph=k*2*PI,lead=g.leader;
      const dt=lastTime<0?.016:clamp(time-lastTime,0,.2);lastTime=time;
      const hit=e&&alive&&!crawl?smooth(0,.105,e.stagger)*(e.hurt?.25:1):0;
      flinch+=(hit-flinch)*(1-Math.exp(-dt*(hit>flinch?52:15)));
      const active=alive&&!crawl&&!e?.over,shock=active?flinch:0;
      const bite=active&&e?smooth(.78,1.21,e.cool)*(1-smooth(1.31,1.405,e.cool)):shoot;
      const stalk=active&&e?.alert?(1-smooth(1.35,2.95,distance))*(1-smooth(.11,.52,e.cool)+smooth(1.24,1.39,e.cool)):0;
      const reach=max(.52*stalk,bite)*(1-shock);
      const t=time+g.o,breath=sin(t*1.82+.45*sin(t*.71)),idle=active?1-move:0;
      const gaze=sin(.91*t+.61*sin(1.27*t)),twitch=gaitPulse((t*.237)%1,.4,.053)*idle;
      const load=cos(ph-(run?.92:1.47)),drive=cos(ph-(limp?-.32:.07));
      const fall=limp?gaitPulse(k,n==='drag'?.123:.15,.212)*move:0;
      const catchFall=limp?gaitPulse(k,.224,.254)*move:0;
      const rush=n==='lurch'||n==='crazed'?gaitPulse(k,.34,.29)*move:0;
      const drop=cos(2*ph-(run?1.94:.38));
      const sway=lead*(p[6]*load*move+.035*fall)+.021*gaze*idle;
      const roll=lead*((stiff?.059:run?.035:.051)*load*move-.109*fall)+.017*gaze*idle;
      const lunge=.094*reach-.056*shock-.036*fall;
      const behind=run?-.074:n==='hunch'?-.104:n==='shuffle'?-.073:-.045;
      let height=.883+.006*breath+move*(p[4]-.883-p[5]*drop)-.078*fall-.045*reach-.043*shock-.027*rush;
      const tilt=(n==='shuffle'?.133:n==='drag'?.047:0)+g.lean+slump;
      const lean=tilt+(run?.066*drop:.045*drive)*move+.21*fall+.145*rush+.018*breath+.236*reach-.33*shock;
      const turn=lead*(min(.35,g.twist*(run?1.25:1.42))*drive*move-.11*fall+.19*shock+.14*reach);
      const rock=-lead*(g.roll*.67*load*move+.14*fall+.19*rush)+idle*.052*gaze;
      hip.rotation.set(0,0,roll,'XYZ');
      upper.rotation.set(0,0,0,'XYZ');
      torso.rotation.set(lean,turn+.073*gaze*idle,rock,'YXZ');
      head.rotation.set(g.head-.48*(lean-g.lean)+.065*sin(2*ph-.82)*move+.195*catchFall
                        +.031*breath+.106*twitch-.18*shock+.15*bite,
                        -.76*turn+idle*gaze*(e?.alert?.065:.36)+.047*move*sin(ph-.91),
                        g.tilt*.69-.43*rock+.063*sin(t*1.31)+lead*(.13*twitch+.21*shock),'YXZ');

      for(let i=0;i<arms.length;i++){
        const {s,sleeve,fore}=arms[i],same=s===lead;
        const [raised,pump,out,bend]=g.arms[s],swing=-s*lead*cos(ph-.14)*move;
        let lift=raised+pump*swing,elbow=bend+.20*pump*max(0,swing),wide=out;
        if(limp){
          if(same){lift=.39+.79*catchFall+.16*swing;elbow=.24+.13*load*move;wide=.18+.28*catchFall;}
          else{lift=(n==='drag'?1.26:.87)+.38*swing;elbow=(n==='drag'?.42:1.03)-.23*drive*move;wide=.14;}
        }else if(n==='shuffle'){
          lift=same?.37+.221*swing:1.46+.158*swing;
          elbow=same?.189+.126*sin(ph-.82)*move:.63+.168*sin(ph+.4)*move;
        }else if(n==='sprint'){
          lift=raised*.57*(1-move)+.874*swing;elbow=1.29-.33*s*lead*cos(ph-.51)*move;
          wide=.225+.103*sin(ph+.42)*move;
        }else if(n==='gallop'){
          lift=same?.24+.72*swing:1.07+.52*swing;
          elbow=same?1.03+.29*swing:.66-.21*swing;
        }else if(n==='lurch'){lift+=.49*rush;wide+=.097*rush;}
        else if(n==='grab'){lift+=.15*max(0,swing);elbow+=.131*sin(ph-.34)*move;}
        lift+=.048*breath+.059*idle*sin(t*1.52+s);
        const grab=reach*(same?1:.86);
        lift+=grab*(1.46+lean-.16*same-lift)-.39*shock;
        elbow+=grab*(.41+.36*bite-elbow)+.31*shock;
        wide=.063+wide+.042*move*load+.029*idle*sin(t*.77)+.164*shock;
        sleeve.rotation.set(-lift,-.119*s,s*wide,'YZX');
        if(fore)fore.rotation.set(-elbow+.047*sin(t*1.95+s),0,-s*(.084+.245*grab),'XYZ');
      }

      // Stance moves backwards at walking speed, swing starts and ends at
      // that same speed. Both phases meet with continuous foot velocity.
      for(let i=0;i<2;i++){
        const l=legs[i],s=l.s,first=s===lead,weak=first&&limp;
        const foot=(k+(first?0:1-p[2]))%1;
        const stance=first?p[1]:limp?1.07-p[2]:n==='gallop'?.355:p[1];
        const u=max(0,(foot-stance)/(1-stance));
        const forward=run?.145:weak?.132:limp?.299:.46*stance;
        const z=move*(g.span*(forward-foot+smooth(0,1,u))-(weak?.052:p[7])*sin(PI*u)**2)
               -.073*s*lead*(1-move)-lunge;
        const x=-sway+s*(weak?.095*sin(PI*u)**2:run?-.03*move:.012+.025*reach);
        const rise=weak?(n==='drag'?.018:.036):n==='shuffle'&&!first?.037:p[3];
        const lift=move*rise*smooth(0,run?.43:.39,u)*(1-smooth(.39,1,u));
        const offset=.11*s*sin(roll);
        l.x=x;l.z=z;l.offset=offset;l.lift=lift;
        const maxLeg=a+b-.008,y=l.reach=sqrt(max(.01,maxLeg*maxLeg-z*z));
        const kneeY=(a*a+maxLeg*maxLeg-b*b)/(2*maxLeg);
        const kneeZ=sqrt(max(0,a*a-kneeY*kneeY));
        const dropY=(kneeY*y-kneeZ*z)/maxLeg,front=(kneeY*z+kneeZ*y)/maxLeg;
        const limit=dropY+shoeDepth(l.row,atan2(front-z,y-dropY),x/.85)-offset+lift-x*x*.61;
        const blend=max(0,.032-Math.abs(height-limit));
        height=min(height,limit)-blend*blend/.128;
      }
      hip.position.set(crawl?0:sway,crawl?base:height,crawl?0:behind+lunge);
      // The leg is a two-link triangle. Match the rotating boot's lowest
      // point to the floor. Distant actors already pose at a reduced rate.
      const iterations=distance<18?8:distance<32?6:4;
      for(let i=0;i<2;i++){
        const {x,z,offset,lift,reach:cap,row,thigh,shin}=legs[i];
        const down=max(.08,height+offset-lift),target=hypot(down,x);
        let lo=max(.04,target-.225),hi=cap,pitch=0,beta=0;
        for(let j=0;j<iterations;j++){
          const y=(lo+hi)*.5,r2=y*y+z*z;
          const along=(r2+a*a-b*b)/(2*r2),bend=sqrt(max(0,a*a/r2-along*along));
          const ky=along*y-bend*z,kz=along*z+bend*y;
          beta=atan2(kz-z,y-ky);
          if(ky+shoeDepth(row,beta,x/down)<target)lo=y;else hi=y;
          if(j===iterations-1)pitch=-atan2(kz,ky);
        }
        thigh.rotation.set(pitch,0,atan2(x,down)-roll,'ZXY');
        shin.rotation.set(beta-pitch,0,0,'XYZ');
      }
    }
    animate.gait=kind=>G=prepare(kind);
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
    root.userData.animate=zombieMotion(type,hip,torso,head,limbs,arms,H+.009,0,root.userData.skin.geometry);root.userData.animate(0,0);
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
    if(guns.rifle&&Autos.D.pistol){const m=Autos.solo('pistol');guns.pistol=group(upper);m.position.set(0,-.05,.07);guns.pistol.add(m);guns.pistol.visible=false;}
    let hold=null;
    if(guns.rifle&&Autos.D.axe){
      const m=Autos.solo('axe');guns.axe=group(upper);m.position.set(0,-.153,0);guns.axe.add(m);guns.axe.visible=false;hold=axeman(guns.axe,arms);
    }
    // A cloth end behind the collar. It clears the pack, with a second
    // joint at the woven border so that it trails turns and acceleration.
    const scarf=group(torso,-.139,.626,-.188),tip=group(scarf,0,-.213,0);
    scarf.userData.tip=tip;
    part(scarf,'heroWool',({box})=>{
      box(0x743937,0,-.108,0,.098,.223,.022);
      box(0x502927,-.036,-.104,.01,.021,.211,.014);
    });
    part(tip,'heroWoolTail',({box})=>{
      box(0x693331,0,-.082,0,.096,.17,.019);
      for(const y of [-.118,-.14])box(0xd0a17d,0,y,0,.098,.009,.021);
      for(let i=0;i<6;i++)box(0x502726,-.04+i*.016,-.174,0,.012,i%2?.029:.045,.009);
    });
    const move=heroMotion(hip,torso,head,upper,scarf,limbs);
    const mouth=new T.Vector3(),coatFrame=new T.Matrix4(),sideAxis=new T.Vector3(0,0,1);
    const upAxis=new T.Vector3(),alongAxis=new T.Vector3(),thrown={};
    const right=arms[0],grasp=right.h.clone().sub(right.e);
    const castPoint=group(right.fore,grasp.x,grasp.y,grasp.z);
    root.userData.castPoint=castPoint;
    function kit(phase,speed,motion){
      // Use the very same weapon and attachments. A slung rifle lives in
      // torso space so it stays on the backpack throughout an axe strike.
      const rifle=guns.rifle;
      if(rifle){
        const carrier=motion.axe?torso:upper;
        if(rifle.parent!==carrier)carrier.add(rifle);
        if(motion.axe){
          const tilt=.54+.031*speed*Math.sin(phase-.34),u=Math.sin(tilt),w=Math.cos(tilt);
          rifle.quaternion.setFromRotationMatrix(coatFrame.makeBasis(sideAxis,upAxis.set(w,-u,0),alongAxis.set(u,w,0)));
          rifle.position.set(-.196*w,.306+.196*u+.011*speed*Math.cos(2*phase),-.397-.018*speed);
        }
      }
      if(motion.puff&&typeof Fx!=='undefined'&&Fx.emit){
        head.localToWorld(mouth.set(0,.026,.162));
        const yaw=(motion.yaw||0)+head.rotation.y,f=motion.puff;
        Fx.emit('mist',mouth.x,mouth.y,mouth.z,.57*Math.sin(yaw),.21,.57*Math.cos(yaw),.147*f,4,.63+.13*f);
      }
      for(const name in thrown)thrown[name].visible=false;
      const cast=motion.cast;
      if(!cast||motion.climb||motion.swing||motion.firing)return;
      const {wind,sweep,kind,held}=cast;
      // Draw the throwing arc in the player's facing frame, then undo
      // the moving shoulder frame before handing the target to arm IK.
      palm.set(-.153-.126*wind+.157*sweep,.355*wind+.26*sweep+.62*wind*sweep,-.275*wind+.486*sweep);
      for(const j of [hip,torso,upper])palm.applyQuaternion(invJoint.copy(j.quaternion).invert());
      // The gesture is relative to the shoulder so crouching and running
      // do not send the projectile hand to a fixed height above the ground.
      palm.add(right.sleeve.position);
      reachWithWeight(right,palm,Math.min(1,wind+sweep));
      if(held&&typeof Toss!=='undefined'&&Toss.model){
        if(!thrown[kind]){
          const obj=thrown[kind]=Toss.model(kind);castPoint.add(obj);
          obj.scale.setScalar(1.1);obj.position.y=kind==='frag'?-.09:-.19;
        }
        const obj=thrown[kind];obj.visible=true;
        castPoint.getWorldQuaternion(invJoint);obj.quaternion.copy(invJoint).invert();
        obj.rotateX(-.42*wind);
      }
    }
    // The pistol in both hands: straight ahead while aiming, low at the hip on the move.
    let ready=0;const gripAt=new T.Vector3();
    function sidearm(phase,speed,motion){
      const g=guns.pistol;if(!g||!motion.pistol||motion.climb||!right.reach)return;
      ready+=((motion.aiming||motion.firing||motion.reloadK?1:0)-ready)*(1-Math.exp(-(motion.dt||.016)*13));
      const run=smooth(2.6,5.6,motion.pace||0)*(1-ready),low=(motion.low||0)*(1-ready),kick=motion.recoil||0;
      g.position.set(-.075+.03*run,-.13-.13*(1-ready)-.05*run+.006*Math.sin((motion.time||0)*2.3)+.02*speed*Math.cos(2*phase)*(1-.6*ready),.5-.11*(1-ready)-.08*run-.05*kick);
      g.rotation.set(.34*(1-ready)+.2*run+.1*low-.24*kick+(motion.reloadK?-.45*Math.sin(PI*motion.reloadK):0),.1*(1-ready),0);
      reachWithWeight(right,gripAt.set(0,.005,-.02).applyQuaternion(g.quaternion).add(g.position),1);
      reachWithWeight(arms[1],gripAt.set(.032,-.012,.012).applyQuaternion(g.quaternion).add(g.position),1);
    }
    const palm=new T.Vector3(),invJoint=new T.Quaternion(),q0=new T.Quaternion(),q1=new T.Quaternion();
    const stow=new T.Quaternion().setFromEuler(new T.Euler(-1.86,.52,-.65,'YXZ'));
    const hook=new T.Vector3(.12,-.17,-.22);
    const mounts=['rifle','shotgun'].filter(key=>guns[key]).map(key=>{
      const g=guns[key];return {g,p:g.position.clone(),q:g.quaternion.clone()};
    });
    function reachWithWeight(a,v,blend){
      if(!a.reach||blend<=0)return;
      q0.copy(a.sleeve.quaternion);q1.copy(a.fore.quaternion);
      a.reach(v);
      a.sleeve.quaternion.slerp(q0,1-blend);
      a.fore.quaternion.slerp(q1,1-blend);
    }
    function supportHands(motion){
      const c=motion.climb,weight=motion.handGrip||0;
      const sling=c?.rail?weight:0;
      for(const {g,p,q} of mounts){
        g.position.copy(p).lerp(hook,sling);g.quaternion.copy(q).slerp(stow,sling);
      }
      if(motion.axe&&guns.axe&&sling){
        guns.axe.position.lerp(hook,sling);guns.axe.quaternion.slerp(stow,sling);
      }
      if(weight&&c){
        for(const a of arms){
          if(!c.rail&&a.s<0)continue;
          if(c.rail){
            const r=rung(c,-a.s,true);
            palm.set(a.s*.188,r.y,r.z-.096*r.arc);
          }else{
            palm.set(a.s*.215,c.handY+.045,c.handZ);
          }
          // From the fixed grip in player space to the shoulder frame.
          for(const j of [hip,torso,upper])palm.sub(j.position).applyQuaternion(invJoint.copy(j.quaternion).invert());
          reachWithWeight(a,palm,weight);
        }
      }else if(motion.reloadK&&!motion.axe){
        const r=motion.reloadK,blend=smooth(.08,.27,r)*(1-smooth(.71,.95,r));
        const fetch=smooth(.19,.42,r)*(1-smooth(.42,.66,r));
        const pump=motion.scatter?.08*Math.sin(PI*4*r):0;
        palm.set(-.065+.235*fetch,-.19-.24*fetch,.227-.108*fetch+pump);
        reachWithWeight(arms[1],palm,blend);
      }
    }
    // The dodge: k runs from 0 to 1. A dive off both feet with the left arm ahead,
    // over the shoulder with everything tucked in, the feet find the ground
    // and he rises out of the crouch into whatever comes next. Every group is
    // turned towards its target and the hip is set so that the lowest point of
    // the body rests on the ground.
    const Q=new T.Quaternion(),E=new T.Euler(),tilt=new T.Quaternion(),axisX=new T.Vector3(1,0,0),axisY=new T.Vector3(0,1,0),spot=new T.Vector3();
    const TOUCH=[[head,0,.12,0,.13],[torso,0,.5,-.09,.17],[torso,0,.26,-.06,.17],[hip,0,0,-.05,.15],[a.fore,0,0,0,.05],[b.fore,0,0,0,.05]];
    for(const o of limbs)TOUCH.push([o.shin,0,0,0,.065],[o.boot,0,-.119,.191,0],[o.boot,0,-.119,-.085,0]);
    const turnTo=(g,w,x,y=0,z=0)=>g.quaternion.slerp(Q.setFromEuler(E.set(x,y,z,'YXZ')),w);
    function somersault(k){
      const w=smooth(0,.12,k)*(1-smooth(.78,1,k));if(w<=0)return;
      const spin=2*PI*smooth(.02,.85,k),dive=smooth(0,.13,k)*(1-smooth(.2,.36,k)),tuck=smooth(.13,.36,k)*(1-smooth(.62,.83,k)),land=smooth(.6,.82,k);
      const base=hip.position.y;
      // The axis lies askew, so it goes over the right shoulder and the hip.
      tilt.setFromAxisAngle(axisY,-.5*Math.sin(PI*smooth(.05,.85,k)));
      Q.setFromAxisAngle(axisX,spin).premultiply(tilt).multiply(tilt.invert());
      hip.quaternion.slerp(Q,w);
      turnTo(torso,w,.16*dive+1.02*tuck+.52*land,.22*tuck,-.16*tuck);
      turnTo(head,w,-.2*dive+.72*tuck-.3*land,0,.2*tuck);
      for(const o of limbs){
        const lead=o.s>0;
        turnTo(o.thigh,w,(lead?.14:-.22)*dive-(lead?2.02:1.72)*tuck-(lead?1.42:.62)*land,0,o.s*(.1+.1*tuck));
        turnTo(o.shin,w,(lead?.12:.34)*dive+(lead?2.05:1.8)*tuck+(lead?1.34:1.52)*land);
        turnTo(o.boot,w,.62*dive+.5*tuck+(lead?-.42:.5)*land);
      }
      // The gun is drawn in across the chest.
      turnTo(upper,w*(tuck+.75*dive+.35*land),.5*tuck,.95*tuck+.4*dive,.35*tuck);
      upper.position.lerp(spot.set(0,.485,-.05),w);
      palm.set(.17,.7,.3).sub(upper.position).applyQuaternion(invJoint.copy(upper.quaternion).invert());
      reachWithWeight(b,palm,dive);
      hip.position.x*=1-w;hip.position.z*=1-w;hip.position.y=0;hip.updateMatrixWorld(true);
      const m=root.matrixWorld.elements;let low=9;
      for(const [g,x,y,z,r] of TOUCH)low=Math.min(low,(g.localToWorld(spot.set(x,y,z)).y-m[13])/m[5]-r);
      hip.position.y=base+(-low-base)*w;
    }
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
      for(const k in guns)guns[k].visible=k===name||(name==='axe'&&k==='rifle'&&(typeof player==='undefined'||!player?.guns));
      if(name==='pistol')lens.position.set(-.075,-.06,.62);else if(name==='axe')lens.position.set(.115,-.12,.19);else lens.position.set(-.145,-.02,.74); // clipped to the chest strap
    };
    root.userData.animate=(phase,speed,shoot=0,reload=0,motion={})=>{
      for(const a of arms){a.sleeve.quaternion.identity();a.fore.quaternion.identity();}
      move(phase,speed,shoot,reload,motion);
      hold?.(phase,speed,motion);sidearm(phase,speed,{...motion,recoil:shoot});
      supportHands(motion);kit(phase,speed,motion);
      if(motion.roll!=null)somersault(motion.roll);
    };
    root.userData.animate(0,0);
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
    suv:{name:'Jeep',lamp:[.68,.95,2.37],hl:2.5,hw:1.08,h:1.9,ride:.42,dent:1},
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
    root.userData.snowSheet=()=>capMesh;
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
