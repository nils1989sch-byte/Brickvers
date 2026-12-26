/* One indexed vertex-coloured mesh per moving assembly. All instances share buffers. */
(() => {
  const T=THREE, PI=Math.PI, sides=[-1,1], cache=new Map();
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.92}),
    enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:.18}),
    trim=new T.MeshPhongMaterial({vertexColors:true,specular:0x848893,shininess:54}),
    lamps=new T.MeshBasicMaterial({vertexColors:true});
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
      hip.position.set(c*sway,height,-s*sway);
      for(const leg of legs)plant(leg,leg.x,height-leg.y,leg.z,leg.pitch,leg.toe);

      const lean=.093+.125*jog*forward+.074*sprint*forward-.076*shoot+.057*load;
      const counter=.053*drive*facing;
      const roll=-.037*weight-.087*side*jog;
      torso.rotation.set(lean,counter-yaw,roll,'YXZ');
      head.rotation.set(-.86*lean+.15*load+.011*breath,-counter,-.72*roll+.016,'YXZ');
      // Both hands and the rifle share one parent. Stabilise aim while letting
      // heel strikes, breathing and recoil carry through into the shoulders.
      upper.position.set(0,.485+.004*breath-.14*(height-.875),-.059*shoot);
      upper.rotation.set(.052-lean+.027*weight+.007*breath-.13*shoot+.64*load,
        -.82*counter,-.77*roll-.42*load,'YXZ');
      scarf.rotation.set(.053+.52*speed+.12*speed*Math.sin(2*phase-.47),
        .091+.215*weight-.37*side*speed,.071*drive);
    };
  }

  function person(type=0){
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
    root.userData.animate=hero?heroMotion(hip,torso,head,upper,scarf,limbs):(phase,speed,shoot=0,reload=0)=>{
      const stride=Math.sin(phase), run=.76, sway=Math.sin(phase+.3*type), load=Math.sin(PI*reload);
      hip.position.y=.909-.037*speed*(1-Math.abs(Math.cos(phase)))-.004*Math.sin(phase*.5);
      hip.rotation.z=-sway*speed*.091;
      torso.rotation.x=.24+.055*type+.1*speed-.095*shoot+.045*load;
      torso.rotation.y=.097*stride*speed;
      head.rotation.x=.12-.045*speed+.2*load;
      head.rotation.z=Math.sin(type*2.7)*.267;
      head.rotation.y=-torso.rotation.y;
      for(const {s,thigh,shin} of limbs){
        const bend=Math.max(0,-s*Math.cos(phase));
        thigh.rotation.x=-.145+speed*run*(stride*.645*s-.32*bend);
        shin.rotation.x=.266+speed*run*(.12+.921*bend);
      }
      for(const {s,sleeve} of arms){
        sleeve.rotation.x=-.86-.48*Math.sin(type+s*2)-.48*stride*s*speed-.66*shoot;
        sleeve.rotation.z=.173*s+.087*sway;
      }
    };
    root.userData.animate(0,0);
    // Limb groups for ragdolls (physics.js). Child order stays untouched.
    root.userData.rig={hip,torso,head,upper,legs:limbs,arms};
    return root;
  }

  function truck(){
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
    for(const m of hoodSkin){m.geometry=m.geometry.clone();m.userData.rest=m.geometry.attributes.position.array.slice();}
    // Buckle the hood into a tent between hinge and latch, twisted to one side.
    let hoodState='';
    function buckle(amount,twist){
      const key=amount.toFixed(3)+twist.toFixed(3);
      if(key===hoodState)return;hoodState=key;
      for(const m of hoodSkin){
        const attr=m.geometry.attributes.position,a=attr.array,rest=m.userData.rest;
        for(let i=0;i<a.length;i+=3){
          const t=Math.max(0,Math.min(1,(rest[i+2]-1.07)/1.37));
          a[i]=rest[i];
          a[i+1]=rest[i+1]+amount*(.34*Math.sin(PI*Math.pow(t,.8))+.05*Math.sin(rest[i]*9))+twist*rest[i]*.22*t;
          a[i+2]=rest[i+2]-amount*.3*t;
        }
        attr.needsUpdate=true;m.geometry.computeVertexNormals();
      }
    }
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
    // Private geometry for the dentable shells; the shared cache keeps pristine copies.
    for(const m of crumple){m.geometry=m.geometry.clone();m.userData.rest=m.geometry.attributes.position.array.slice();}
    // Push vertices near a local impact point inwards along (nx,nz).
    function dent(px,py,pz,nx,nz,depth,radius=1.05){
      for(const m of crumple){
        const attr=m.geometry.attributes.position,a=attr.array,rest=m.userData.rest;
        let moved=false;
        for(let i=0;i<a.length;i+=3){
          const dx=rest[i]-px,dy=(rest[i+1]-py)*1.4,dz=rest[i+2]-pz,d=Math.hypot(dx,dy,dz);
          if(d>=radius)continue;
          const w=(1-d/radius)**2*(.7+.6*((i*2654435761>>>0)%997)/997);
          const done=(a[i]-rest[i])*nx+(a[i+2]-rest[i+2])*nz;
          const push=Math.min(depth*w,Math.max(0,.34*w-done));
          if(push<=0)continue;
          // Crumple: sheet metal folds up or down, not only inwards.
          const fold=((i*40503>>>0)%1000)/500-1;
          a[i]+=nx*push;a[i+2]+=nz*push;a[i+1]+=push*(.55*fold-.12);a[i+(nx?2:0)]+=push*.35*fold;moved=true;
        }
        if(moved){attr.needsUpdate=true;m.geometry.computeVertexNormals();}
      }
    }
    function restore(){
      buckle(0,0);
      for(const m of crumple){m.geometry.attributes.position.array.set(m.userData.rest);m.geometry.attributes.position.needsUpdate=true;m.geometry.computeVertexNormals();}
    }
    const ease=(a,b,x)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
    // zones [front, rear, left(+x), right(-x)] in 0..1, lights [left, right].
    function wreck(zones,lights=[true,true]){
      const [f,b,l,r]=zones,shed=[];
      const lose=(name,gone)=>{const g=parts[name];if(gone&&g.visible)shed.push(name);g.visible=!gone;};
      hood.rotation.x=-.16*ease(.5,.9,f);hood.rotation.z=.06*ease(.5,.9,f)*(l>r?1:-1);
      buckle(ease(.2,.75,f),ease(.45,.9,f)*(l>r?1:-1));
      lose('hood',f>.96);
      front.rotation.set(.18*ease(.4,.75,f),0,.22*ease(.4,.75,f));front.position.y=.55-.08*ease(.4,.75,f);
      lose('bumper1',f>.85);
      rear.rotation.set(-.15*ease(.4,.75,b),0,-.2*ease(.4,.75,b));rear.position.y=.52-.08*ease(.4,.75,b);
      lose('bumper0',b>.85);
      lose('mirror1',l>.4);lose('mirror-1',r>.4);
      heads.forEach((m,i)=>m.material.color.setHex(lights[i]?0xffffff:0x161616));
      root.userData.lights=[!!lights[0],!!lights[1]];
      crack.visible=f>.45;
      return shed;
    }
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
    Object.assign(root.userData,{dent,restore,wreck,detach,parts});
    root.userData.animate(0,0,false);
    return root;
  }
  window.Actors={truck,person,stepLength,footLead};
})();
