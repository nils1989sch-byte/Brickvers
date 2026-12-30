/* Floor-level cutaways. Distances are local to the corresponding house, before
   its rotation in the county. Furniture and collision footprints are authored
   together. Changing the viewing side does not change the playable floor plan. */
const Interiors=(()=>{
  'use strict';
  const T=THREE, PI=Math.PI, floor=.55;
  const catalog=new Map();
  const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.87});
  // Wood grain, cloth, tiles and metal (room.js). `fin` names the surface of
  // everything built after it: use('wood'), use('wood',0) for grain along x.
  const R=typeof Room!=='undefined'?Room:null;if(R)R.finish(matte);if(typeof Glow!=='undefined')Glow.lit(matte);
  const luminous=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  // Lamp shades go out with the mains, window panes do not.
  if(typeof Glow!=='undefined')luminous.onBeforeCompile=s=>{s.uniforms.mlMains=Glow.U.mlMains;s.fragmentShader='uniform float mlMains;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nif(vColor.r>vColor.b)diffuseColor.rgb*=mix(.012,1.,mlMains);');};
  // In the cutaway the front faces are low, but all walls still have
  // their full height when viewed by a spotlight's shadow camera.
  const hidden=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide});
  const cube=new T.BoxGeometry();
  const round=new T.CylinderGeometry(.5,.5,1,16),shade=new T.CylinderGeometry(.32,.5,1,18);
  const ball=new T.SphereGeometry(.5,10,7);
  const pillow=new T.BoxGeometry(1,1,1,4,4,4);
  // Rounded seams on the upholstery, including the normals on the corners.
  const pt=new T.Vector3(),corner=new T.Vector3();
  for(let i=0;i<pillow.attributes.position.count;i++){
    pt.fromBufferAttribute(pillow.attributes.position,i);
    corner.copy(pt).clampScalar(-.36,.36);
    pt.sub(corner).normalize();pillow.attributes.normal.setXYZ(i,pt.x,pt.y,pt.z);
    pt.multiplyScalar(.14).add(corner);pillow.attributes.position.setXYZ(i,pt.x,pt.y,pt.z);
  }
  const porcelain=0xf2eee3, brass=0xc39857, steel=0x9ca7a9, iron=0x292c30;
  const oak=0xa77853,walnut=0x694736, snow=0xeff6ff;
  const collection=()=>({xyz:[],rgb:[],normal:[],indices:[],surf:[]});

  function build(style,reversed,log=false){
    const group=new T.Group(),blocks=[],loot=[],lamps=[],seats=[];
    const put=(...a)=>seats.push(a); // [slot,x,y,z,yaw,scale]
    let fin=0,grain=-1;const use=(name='plain',axis=-1)=>{fin=R?R.KIND[name]:0;grain=axis;};
    const flip=style&1?-1:1,swap=style>1?-1:1;
    const eyeZ=reversed?-1:1,eyeX=eyeZ*flip;
    group.scale.x=flip;
    const wall=log?0x9a7552:[0xc9c5aa,0xe3ceaf,0xb7c7bd,0xccc0ae][style];
    const trim=log?0x6d5038:[0xefe9d2,0xf4e8d2,0xdfdcca,0xc8ae8a][style];
    const cloth=log?0x8c3b2e:[0x577d81,0xa05d44,0x7d865d,0x425f7c][style];
    const rug=[0x803635,0x395b6f,0x994a38,0x803f36][style];
    const cabinets=log?0x8a6646:[0xb7bfad,0xdedacc,0x779080,0xb08359][style];
    const solid=collection(),glow=collection(),walls=collection();
    const matrix=new T.Matrix4(),normalMatrix=new T.Matrix3(),q=new T.Quaternion(),rot=new T.Euler();
    const p=new T.Vector3(),scale=new T.Vector3(),color=new T.Color();
    // Two batches per cutaway regardless of the amount of small decoration.
    function shape(geo,x,y,z,w,h,d,col,yaw=0,lit=false,tilt=0,roll=0,gain=1,size=null){
      const b=lit===hidden?walls:lit?glow:solid,base=b.xyz.length/3,attr=geo.attributes;
      matrix.compose(p.set(x,y+floor,z),q.setFromEuler(rot.set(tilt,yaw,roll,'YXZ')),scale.set(w,h,d));if(size)[w,h,d]=size;
      normalMatrix.getNormalMatrix(matrix);
      color.setHex(col).multiplyScalar(gain);
      for(let i=0;i<attr.position.count;i++){
        p.fromBufferAttribute(attr.position,i).applyMatrix4(matrix);
        b.xyz.push(p.x,p.y,p.z);
        p.fromBufferAttribute(attr.normal,i).applyMatrix3(normalMatrix).normalize();
        b.normal.push(p.x,p.y,p.z);
        const ao=lit?1:.91+.09*p.y;
        b.rgb.push(color.r*ao,color.g*ao,color.b*ao);
      }
      for(const i of geo.index.array)b.indices.push(base+i);
      // Grain follows the longest side; every piece is cut from another spot.
      const g=grain>=0?grain:w>h&&w>d?0:h>d?1:2,u=Math.abs(Math.round((x*37.7+y*91.3+z*53.9)*10))%251,k=Math.abs(Math.round((x*71.1-y*23.7+z*17.3)*10))%241;
      for(let i=0;i<attr.position.count;i++)b.surf.push(lit?0:fin,g,u,k);
    }
    // Boxes thicker than a board get softened edges.
    const box=(x,y,z,w,h,d,col,yaw=0,lit=false,tilt=0,roll=0,gain=1)=>{
      if(R&&!lit&&Math.min(w,h,d)>.02&&Math.max(w,h,d)<6)shape(R.chamfer(w,h,d,Math.min(w,h,d)>.2?.02:.012),x,y,z,1,1,1,col,yaw,lit,tilt,roll,gain,[w,h,d]);
      else shape(cube,x,y,z,w,h,d,col,yaw,lit,tilt,roll,gain);
    },soft=(...a)=>shape(pillow,...a);
    const drum=(x,y,z,d,h,c)=>shape(round,x,y,z,d,h,d,c);
    const TALL={Bett:.65,Nachttisch:.62,Kommode:.95,Badschrank:.92,'Küchenschrank':.95,Herdzeile:.95,Sofa:.85};
    // h: what is lower than a rifle at the shoulder can be shot over
    function block(x,z,w,d,name,kind,h){blocks.push([flip*x,z,w*.5,d*.5,name,kind,h??TALL[name]])} // name: can be searched (loot.js)
    function wallBlock(x,z,w,d){
      block(x,z,w,d);
      box(x,1.26,z,Math.max(.05,w-.05),2.5,Math.max(.05,d-.05),wall,0,hidden); // inside the wall: no shadow speckle on it
    }
    function light(x,y,z){lamps.push([flip*x,y+floor,z])}
    function stash(x,z){loot.push([flip*x,z])}
    // Flat surfaces inlaid in the floor don't need six-sided boxes.
    function patch(x,z,w,d,y,col,gain=1){
      const k=solid.xyz.length/3;
      y+=floor;
      solid.xyz.push(x-w/2,y,z-d/2, x-w/2,y,z+d/2, x+w/2,y,z+d/2, x+w/2,y,z-d/2);
      color.setHex(col).multiplyScalar(gain);
      for(let n=0;n<4;n++){
        solid.normal.push(0,1,0);solid.rgb.push(color.r,color.g,color.b);solid.surf.push(fin,grain>=0?grain:0,Math.abs(Math.round(x*173+z*411))%251,Math.abs(Math.round(x*97-z*233))%241);
      }
      solid.indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    function tiles(x,z,n,m,size,a,b){
      use('stone');patch(x,z,n*size,m*size,.004,0x6f695f);
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){
        patch(x+(i-(n-1)/2)*size,z+(j-(m-1)/2)*size,size-.012,size-.012,.006,(i+j)%2?a:b,.93+.1*Math.sin(i*12.9+j*78.2));
      }
      use();
    }
    function carpet(x,z,w,d,col){
      const gold=0xc4a471;use('carpet');
      for(const [k,c] of [[0,0x43312b],[.04,gold],[.09,col],[.25,gold],[.3,col]]){
        patch(x,z,w-k,d-k,.011+.04*k,c);
      }
      for(let i=0;i<14;i++){
        const f=(i+.5)/14-.5;
        for(const s of [-1,1]){
          patch(x+f*(w-.2),z+s*(d/2-.086),.048,.04,.027,gold);
          patch(x+s*(w/2-.086),z+f*(d-.22),.04,.046,.027,gold);
          patch(x+f*w,z+s*(d/2+.033),.029,.073,.012,0xd6c6a9);
        }
      }
      box(x,.025,z,.48,.008,.48,gold,PI/4);
      box(x,.031,z,.36,.008,.36,cloth,PI/4);use();
    }
    function lamp(x,z,y,h){
      const width=h>.95?.45:.31;
      use('metal');drum(x,y+.026,z,width*.72,.052,iron);
      drum(x,y+h*.47,z,.037,h*.89,brass);
      shape(shade,x,y+h,z,width,width*.78,width,0xffcf88,0,true);
      drum(x,y+h+width*.42,z,.044,.06,brass);use();
      light(x,y+h,z);
    }
    // Winter oak boards laid in a staggered pattern.
    box(0,-.55,0,10.05,1.08,8.05,0x685748);
    use('wood',0);
    for(let i=0;i<42;i++){
      const z=(i-20.5)*.19;
      for(let j=0,left=-4.95;left<4.94;j++){
        const right=Math.min(4.95,left+(j?2.45:.7+(i*7%13)*.14));
        const w=right-left,x=(right+left)*.5;
        const gain=.88+.16*Math.sin(i*21.79+j*5.61+style)+.067*Math.cos(8*i-3*j);
        patch(x,z,w-.009,.183,0,style===3?0xa9784c:0xbd8e63,gain);
        if(w>.6)patch(x+.07,z+.036*Math.cos(i*j),w*.56,.008,.001,walnut,.8);
        left=right;
      }
    }
    tiles(-3.04,swap*2.04,9,9,.4,0xd8dbcf,0x8c9996);
    tiles(2.94,-1.96,10,10,.38,0xc9bca1,0xd8caae);

    use();
    // High walls are always on the far two sides of the isometric view.
    // The front door remains open at local +Z, independent of the yaw.
    function outsideWall(side,sign){
      const half=side?4:5,high=sign!==(side?eyeX:eyeZ),height=high?2.54:.45;
      use();const front=!side&&sign===1,end=side?4.92:3.92;
      function panel(u,y,depth,w,h,d,c,lit=false){
        if(side)box(sign*(end-depth),y,u,d,h,w,c,0,lit);
        else box(u,y,sign*(end-depth),w,h,d,c,0,lit);
      }
      for(const [a,b] of front?[[-half,-.91],[.91,half]]:[[-half,half]]){
        const x=(a+b)*.5,l=b-a;
        if(log){ // stacked logs, seen from inside
          use('wood',side?2:0);panel(x,height*.5,0,l,height,.12,0x5f4630);
          for(let y=.15,i=0;y<height;y+=.3,i++)if(side)shape(round,sign*(end-.05),y,x,.3,l,.27,wall,0,false,PI/2,0,.84+.24*Math.abs(Math.sin(i*2.7+sign)));
          else shape(round,x,y,sign*(end-.05),.3,l,.27,wall,0,false,0,PI/2,.84+.24*Math.abs(Math.sin(i*2.7+sign)));
        }else{use(high&&style%2===0?'paper':'plaster');panel(x,height*.5,0,l,height,.16,wall);}use(log?'wood':'plaster');
        panel(x,.081,.093,l,.15,.046,trim);
        panel(x,height+.024,0,l,.06,.215,high?trim:walnut);
        const barrier=high?block:wallBlock;
        if(side)barrier(sign*end,x,.16,l);else barrier(x,sign*end,l,.16);
        if(high&&!log){
          panel(x,.44,.085,l,.54,.026,style===3?0x926649:0xa69b85);
          panel(x,.744,.105,l,.07,.07,trim);
          for(let u=a+.22;u<b;u+=.34)panel(u,.444,.12,.038,.54,.052,trim);
        }
      }
      if(!high)return;
      for(const s of [-1,1]){
        const u=(side?2.16:3.06)*s,w=side?1.085:1.415;
        panel(u,1.49,.117,w+.17,1.52,.083,trim);
        panel(u,1.49,.168,w,1.38,.037,0x374d66,true);
        panel(u,1.49,.204,w,.047,.061,trim);
        panel(u,1.49,.205,.048,1.36,.062,trim);
        panel(u,.79,.19,w+.24,.081,.25,trim);
        panel(u,2.29,.251,w+.38,.049,.054,brass);
        for(let i=0;i<5;i++){
          panel(u,2.16-i*.065,.22,w-.027,.048,.045,0xd0c8b7);
          for(const k of [-1,1]){
            use('linen');panel(u+k*(w*.5-.146+i*.059),1.566,.25+.03*(i%2),.079,1.44,.06,cloth);use();
          }
        }
      }
      if(!side&&!front){
        panel(0,1.062,.105,1.22,2.13,.076,trim);
        use('wood',1);panel(0,1.032,.164,1.049,2.06,.062,walnut);use();
        panel(0,1.475,.203,.7,.679,.051,0x47576e,true);
        panel(0,1.475,.239,.047,.679,.046,trim);
        panel(0,1.475,.239,.7,.048,.046,trim);
        panel(.393,.996,.245,.08,.08,.1,brass);
      }
    }
    for(const s of [-1,1]){
      outsideWall(true,s);outsideWall(false,s);
      box(.917*s,.555,3.917,.115,1.11,.212,trim);
      box(.917*s,1.129,3.917,.145,.055,.23,walnut);
    }
    use('wood');box(0,.026,3.924,1.84,.048,.235,oak);use('carpet');
    patch(0,3.41,1.28,.678,.011,walnut);
    for(let i=0;i<7;i++)patch(0,3.14+i*.085,1.14,.026,.014,0xb69369);
    use();
    // Snow-covered stoop. The start of the stairs is almost level with the path.
    const porch=[3.98,9.233,2.508,6.712][style];
    box(0,-.32,4.58,porch,.509,1.27,walnut);
    box(0,-.046,4.58,porch+.065,.086,1.27,0xd0dce5);
    for(let i=0;i<3;i++){
      const t=.155+.128*i,z=5.81-i*.25;
      box(0,-floor+t*.5,z,1.925,t,.288,walnut);
      box(0,-floor+t+.019,z,1.955,.055,.3,snow);
    }
    for(const s of [-1,1]){
      const end=porch/2-.138;
      box(end*s,.415,5.044,.194,.83,.183,trim);
      box(end*s,.862,5.044,.244,.079,.234,snow);
      if(end>1.3){
        const x=(end+1.084)*.5,w=end-.99;
        for(let j=0;j<w/.227;j++)box((1.061+j*.227)*s,.367,5.067,.064,.742,.065,trim);
        box(x*s,.739,5.067,w,.092,.158,trim);
        box(x*s,.81,5.067,w+.05,.072,.16,snow);
        block(x*s,5.067,w,.163);
      }else block(end*s,5.044,.194,.183);
    }
    // Keep an open passage from the front door down to the kitchen.
    for(const [a,b] of [[-3.85,-1.69],[-.17,1.08],[2.62,3.85]]){
      const z=swap*(a+b)/2,d=b-a;
      wallBlock(-1.16,z,.152,d);
      use(log?'wood':'plaster');box(-1.16,.393,z,.147,.786,d,wall);
      use('wood');box(-1.16,.819,z,.184,.073,d+.015,walnut);use();
      box(-1.16,.079,z,.177,.14,d,trim);
      for(const end of [a,b]){
        if(Math.abs(end)>3.8)continue;
        box(-1.16,.501,end*swap,.18,1,.097,trim);
        box(-1.16,1.035,end*swap,.19,.078,.115,walnut);
      }
    }
    for(const [x,z,width] of [[-3.04,.245*swap,3.73],[3.47,.007,2.77]]){
      wallBlock(x,z,width,.145);
      use(log?'wood':'plaster');box(x,.365,z,width,.73,.147,wall);
      use('wood');box(x,.764,z,width+.02,.07,.174,walnut);use();
      box(x,.072,z,width,.138,.18,trim);
    }
    // Furniture is drawn from room-data.js in make(); its place and its
    // collision box stand here. thing(slot,x,y,z,yaw,width of the space,on top of)
    const things=[],thing=(...a)=>things.push(a);
    // Bedroom and bathroom trade ends of the house in styles 2 and 3.
    const bed=-3.426,head=swap>0?0:PI,gothic=style%3===0&&R&&R.has('gothicbed');
    carpet(bed,-1.16*swap,2.28,1.53,rug);
    block(bed,-2.61*swap,1.79,2.33,'Bett','cloth');
    if(gothic)thing('gothicbed',bed,0,-2.62*swap,head,1.7);
    else{
      use('wood');
      for(const s of [-1,1]){
        box(bed+s*.86,.27,-2.6*swap,.07,.2,2.16,walnut);
        for(const t of [-3.7,-1.5])drum(bed+s*.84,t<-2?.56:.36,t*swap,.09,t<-2?1.12:.72,walnut);
        shape(ball,bed+s*.84,1.14,-3.7*swap,.11,.11,.11,walnut);shape(ball,bed+s*.84,.74,-1.5*swap,.1,.1,.1,walnut);
      }
      box(bed,.72,-3.72*swap,1.62,.62,.055,oak,0,false,.05*swap);box(bed,1.05,-3.72*swap,1.7,.07,.075,walnut);
      box(bed,.42,-1.5*swap,1.62,.3,.05,oak);box(bed,.59,-1.5*swap,1.7,.06,.07,walnut);
      use('linen');
      soft(bed,.4,-2.6*swap,1.66,.3,2.1,porcelain);
      // Somebody got up in a hurry: the quilt is thrown back at one corner.
      shape(R?R.quilt:pillow,bed+.03,.585,-2.24*swap,1.86,.13,1.56,cloth,swap>0?0:PI);
      shape(R?R.quilt:pillow,bed-.32,.67,-2.86*swap,1.06,.11,.5,0xcfd2c6,swap>0?.35:PI-.35,false,.12*swap);
      for(const s of [-1,1])shape(R?R.stuffed:pillow,bed+s*.41,.67,-3.36*swap,.7,.19,.42,porcelain,s*.13,false,-.34*swap,s*.03);
      shape(R?R.stuffed:pillow,bed+.1,.78,-3.12*swap,.42,.16,.4,rug,.5,false,-.5*swap);
      use('velvet');shape(R?R.quilt:pillow,bed-.05,.65,-1.86*swap,1.78,.07,.5,rug,swap>0?.05:PI+.05);
      use();
    }
    block(-1.765,-3.35*swap,.623,.581,'Nachttisch','cloth');
    const stand=R&&R.has('nightstand')?R.bounds('nightstand')[4]*.95:0;
    if(stand)thing('nightstand',-1.765,0,-3.4*swap,head,0,.95);
    else box(-1.765,.31,-3.35*swap,.61,.62,.57,walnut);
    lamp(-1.8,-3.42*swap,stand||.62,.429);
    thing('bedside',-1.62,stand||.62,-3.27*swap,head+.4);
    block(-4.46,-.715*swap,.615,1.512,'Kommode','cloth');
    thing('dresser',-4.5,0,-.715*swap,PI/2,1.4);
    stash(-2.87,-.511*swap);

    const tub=-4.224;
    block(tub,2.347*swap,.919,2.24,undefined,undefined,0.6);
    if(R){
      // Cast iron tub: an oval shell with a rolled rim, hollow inside.
      const rim=[[0,.1],[.62,.1],[.8,.16],[.93,.4],[.97,.56],[1.0,.6],[1.0,.63],[.96,.645],[.91,.62],[.87,.52],[.78,.26],[.6,.17],[0,.155]];
      const shell=R.lathe(rim,32),a=shell.attributes.position,n=shell.attributes.normal;
      for(let i=0;i<a.count;i++){const f=Math.atan2(a.getZ(i),a.getX(i)),r=Math.hypot(a.getX(i),a.getZ(i)),k=r/Math.pow(Math.pow(Math.abs(Math.cos(f)),3.4)+Math.pow(Math.abs(Math.sin(f)),3.4),1/3.4);a.setX(i,Math.cos(f)*k);a.setZ(i,Math.sin(f)*k);}
      shell.computeVertexNormals();
      use('glaze');shape(shell,tub,0,2.347*swap,.455,1,1.1,porcelain);
      use('metal');for(const s of [-1,1])for(const t of [-1,1])shape(ball,tub+s*.3,.07,2.347*swap+t*.78,.12,.16,.12,brass);
      // A hand of old water left in it.
      use('glaze');const water=R.lathe([[0,0],[.84,0]],28);shape(water,tub,.33,2.347*swap,.42,-1,1.03,0x54706c);
    }else soft(tub,.29,2.347*swap,.935,.567,2.236,porcelain);
    use('metal');
    drum(tub-.12,.72,3.4*swap,.045,.26,steel);drum(tub+.12,.72,3.4*swap,.045,.26,steel);
    box(tub,.83,3.4*swap,.34,.05,.05,steel);box(tub,.82,3.29*swap,.05,.05,.24,steel);
    for(const s of [-1,1])shape(ball,tub+s*.17,.88,3.4*swap,.08,.05,.08,brass);
    // Towel over the rim.
    use('linen');box(tub+.44,.5,1.86*swap,.035,.36,.42,cloth);box(tub+.38,.665,1.86*swap,.16,.03,.42,cloth);
    block(-2.54,.781*swap,.615,.836,undefined,undefined,0.85);
    use('glaze');
    if(R){
      const foot=R.lathe([[0,0],[.19,0],[.2,.03],[.15,.09],[.13,.18],[.17,.27],[.235,.36],[.25,.405],[.245,.42],[.2,.42],[.17,.34],[.09,.24],[0,.22]],24);
      shape(foot,-2.54,0,.9*swap,.92,1,1.2,porcelain);
      const seat=R.lathe([[.15,.425],[.255,.425],[.262,.44],[.25,.455],[.155,.45],[.15,.425]],24);shape(seat,-2.54,0,.91*swap,.92,1,1.18,0xe4dccb);
      // Lid up against the cistern.
      const lid=R.lathe([[0,0],[.25,0],[.255,.015],[.24,.028],[0,.03]],24);shape(lid,-2.54,.69,.625*swap,.92,1,1.05,0xe4dccb,0,false,swap*(PI/2-.12));
    }else soft(-2.54,.33,.87*swap,.5,.5,.59,porcelain);
    box(-2.54,.25,.6*swap,.2,.4,.2,porcelain);
    box(-2.54,.62,.47*swap,.47,.4,.19,porcelain);box(-2.54,.835,.47*swap,.5,.045,.215,porcelain);
    use('metal');drum(-2.54,.866,.47*swap,.06,.02,steel);
    block(-2.537,3.437*swap,1.39,.678,'Badschrank','bath');
    use('wood',1);
    box(-2.537,.429,3.437*swap,1.36,.77,.6,cabinets);
    for(const s of [-1,1]){box(-2.537+s*.34,.45,(3.437-.31)*swap,.62,.62,.03,cabinets,0,false,0,0,1.12);use('metal');drum(-2.537+s*.08,.5,(3.437-.34)*swap,.035,.035,brass);use('wood',1);}
    use('stone');box(-2.537,.85,3.437*swap,1.417,.06,.701,porcelain);
    use('glaze');
    if(R)shape(R.lathe([[0,.02],[.16,.03],[.24,.09],[.275,.15],[.285,.15],[.285,.13],[.25,.06],[.17,0]],24),-2.54,.87,3.4*swap,1.1,.75,.85,porcelain);else soft(-2.54,.92,3.4*swap,.707,.069,.436,0x879a9d);
    use('metal');drum(-2.54,1.0,3.68*swap,.05,.24,steel);box(-2.54,1.1,3.6*swap,.05,.04,.2,steel);
    use();thing('bathstuff',-2.02,.88,3.5*swap,head);thing('bathstuff',-3.08,.88,3.56*swap,head+.5);
    thing('bathfloor',-2.02,0,.55*swap,head);
    use('carpet');patch(-2.892,2.42*swap,1.225,.663,.014,cloth);patch(-2.892,2.42*swap,1.1,.55,.017,cloth,1.2);use();

    // L-shaped kitchen around the stove.
    block(2.94,-3.411,3.73,.819,'Küchenschrank','kitchen');
    block(4.428,-1.618,.756,2.684,'Herdzeile','kitchen');
    use('glaze');
    if(R){shape(R.chamfer(.84,1.22,.74,.075),1.497,1.27,-3.43,1,1,1,0xc9d2d2);shape(R.chamfer(.84,.6,.74,.075),1.497,.345,-3.43,1,1,1,0xc9d2d2);use();box(1.497,.35,-3.45,.8,.68,.7,iron);box(1.497,.7,-3.45,.8,.3,.7,iron);use('glaze');}else soft(1.497,.974,-3.411,.858,1.915,.822,0xc9d2d2);
    use('metal');
    for(const [y,h] of [[1.12,.5],[.5,.2]]){box(1.15,y,-2.945,.035,h,.05,steel);for(const k of [-1,1])box(1.15,y+k*h*.46,-2.98,.035,.035,.06,steel);}
    use();
    box(1.6,1.3,-2.992,.2,.26,.012,porcelain,0,false,0,.05);box(1.62,1.4,-2.98,.05,.03,.02,0xaa4637);box(1.42,1.42,-2.992,.13,.1,.012,0xd9b34c,0,false,0,-.1);
    const stove=R&&R.has('stove'),worktop=0xb9a98c;
    use('wood',1);
    box(3.355,.459,-3.41,2.833,.85,.7,cabinets);
    const runs=stove?[[-2.42,1.27],[-.755,.87]]:[[-1.68,2.72]];
    for(const [z,l] of runs)box(4.433,.459,z,.7,.85,l,cabinets);
    use();for(const [x,z,w,d] of [[3.3,-3.12,2.8,.06],...runs.map(([z,l])=>[4.14,z,.06,l])])box(x,.05,z,w,.09,d,iron);
    use('stone');box(3.355,.925,-3.4,2.88,.055,.79,worktop);for(const [z,l] of runs)box(4.433,.925,z,.791,.055,l+(z<-2?.02:0),worktop);
    // Splashback of glazed tiles on whichever wall stands high.
    if(eyeZ>0){use('glaze');for(let i=0;i<9;i++)for(let j=0;j<2;j++)if(Math.abs(2.06+i*.3-3.06)>.72||j===0)box(2.06+i*.3,1.06+j*.2,-3.825,.285,.185,.02,(i+j)%3?porcelain:cloth,0,false,0,0,.9);}
    for(let i=0;i<4;i++){
      // One door was left open, one drawer pulled.
      const x=2.225+i*.562,open=i===(style+1)%4;
      use('wood',1);
      if(open)box(x-.24,.44,-2.86,.03,.6,.44,cabinets,-.12);else box(x,.44,-3.035,.51,.6,.035,cabinets,0,false,0,0,1.12);
      box(x,.82,open?-3.035:-3.035+(i===2?.13:0),.51,.13,.04,cabinets,0,false,0,0,1.12);if(!open&&i===2)box(x,.82,-3.0,.46,.1,.12,oak);
      use('metal');box(x,.835,open?-3.005:-3.005+(i===2?.13:0),.15,.022,.035,brass);if(!open)box(x+.2,.6,-3.005,.022,.13,.035,brass);
      if(open){use();for(let k=0;k<3;k++)drum(x-.12+k*.13,.3,-3.02,.1,.18,[cloth,porcelain,brass][k]);}
    }
    for(const [z,l] of runs)for(let i=0,n=Math.max(1,Math.round((l-(z<-2?.55:0))/.45));i<n;i++){
      const w=(l-(z<-2?.55:0))/n,c=z+l/2-w*(i+.5);use('wood',1);box(4.075,.44,c,.035,.6,w-.05,cabinets,0,false,0,0,1.12);box(4.075,.82,c,.04,.13,w-.05,cabinets,0,false,0,0,1.12);
      use('metal');box(4.045,.835,c,.035,.022,.14,brass);
    }
    // Sink: a basin let into the counter.
    use('metal');box(3.077,.957,-3.37,.82,.014,.5,steel);use('glaze');box(2.95,.966,-3.36,.44,.012,.38,0x3b4448);box(2.95,.972,-3.36,.36,.012,.3,0x565f63);use('metal');
    for(let i=0;i<5;i++)box(3.32,.968,-3.52+i*.075,.22,.012,.018,steel);
    drum(2.95,1.08,-3.64,.045,.26,steel);box(2.95,1.2,-3.55,.04,.04,.22,steel);for(const s of [-1,1])drum(2.95+s*.11,.99,-3.64,.05,.06,steel);
    if(stove)thing('stove',4.42,0,-1.49,-PI/2,0,1.1);
    else{box(4.436,.998,-1.497,.746,.052,.868,iron);}
    // Hood: a flared steel cap with its lamp on.
    use('metal');box(4.52,1.62,-1.49,.56,.07,.72,steel);box(4.6,1.73,-1.49,.4,.16,.5,steel);box(4.68,2.05,-1.49,.24,.5,.28,steel);
    box(4.36,1.575,-1.49,.09,.02,.4,0xffd793,0,true);
    light(4.035,1.436,-1.49);use();
    thing('pots',4.33,stove?.955:1.03,-1.36,-PI/2);
    thing('worktop',2.2,.953,-3.5,0);thing('worktop',3.86,.953,-3.5,-.2);thing('worktop',4.5,.953,-2.5,-PI/2);thing('worktop',4.5,.953,-.72,-PI/2-.15);
    stash(3.29,-2.439);
    // Breakfast nook or bar, according to the floor plan.
    if(style<2){
      const x=2.081,z=-1.145;
      block(x,z,2.05,1.02,undefined,undefined,0.85);
      if(R&&R.has('roundtable'))thing('roundtable',x,0,z,.4,0,.8);
      else{drum(x,.403,z,.153,.682,walnut);drum(x,.791,z,1.209,.109,oak);}
      thing('meal',x,R&&R.has('roundtable')?R.bounds('roundtable')[4]*.8:.85,z,.3);
      for(const s of [-1,1])put('chair',x+s*.9,0,z,-s*PI/2,1);
    }else{
      block(2.211,-.858,2.149,1.038,undefined,undefined,0.95);
      use('wood',1);box(2.21,.441,-.693,1.9,.86,.5,cabinets);
      for(let i=0;i<4;i++)box(1.5+i*.474,.45,-.955,.43,.72,.03,cabinets,0,false,0,0,1.12);
      use('worn',0);box(2.21,.914,-.772,2.142,.075,.808,oak);use();
      for(const x of [1.617,2.78])if(R&&R.has('barstool'))thing('barstool',x,0,-1.3,x*3);
      thing('meal',2.3,.953,-.76,.1);
    }

    // Living room. Layer small, saturated details above the low-value fabric.
    carpet(3.041,1.944,3.234,2.626,rug);
    const seat=style%2?2.667:3.014;
    // The seats are the user's models (home-data.js): which sofa and armchair a
    // home has is drawn in make(). The corner sofa needs its own plan.
    const corner=style===2,easy=[4.33,corner?1.9:2.12];
    if(corner){
      block(3.1,3.25,2.8,.82,'Sofa','cloth');block(2.13,2.4,.86,.9,undefined,undefined,0.85);put('sectional',3.1,0,2.8,PI);
      block(4.6,2.55,.36,.36,undefined,undefined,0.1);lamp(4.6,2.55,0,1.396);
      block(3.2,2.5,1.28,.68,undefined,undefined,0.5); // the narrow bit between corner sofa and table
    }else{
      block(seat,3.137,2.3,1.024,'Sofa','cloth');put('sofa',seat,0,3.16,PI);
      block(4.525,3.271,.422,.422,undefined,undefined,0.1);lamp(4.525,3.271,0,1.396);
    }
    block(easy[0],easy[1],.86,.86,undefined,undefined,0.95);put('easy',easy[0],0,easy[1],-PI/2-.22);
    put('sill',2.6,.95,-3.62,.2,.55);
    if(!corner&&style%2===0){block(1.36,3.46,.5,.5,undefined,undefined,0.4);put('palm',1.36,0,3.42,.7,.84);}
    else if(!corner)put('twigs',1.12,0,3.6,0);
    const coffee=corner?3.36:seat+.035;
    block(coffee,1.848,1.245,.644,undefined,undefined,0.5);
    thing('coffee',coffee,0,1.848,0,1.24);
    block(3.039,.407,1.819,.505,'Regal','shelf');
    const board=R&&R.has('lowboard')?R.bounds('lowboard')[4]*.74:.52;
    if(R&&R.has('lowboard'))thing('lowboard',3.04,0,.4,0,0,.74);else box(3.04,.27,.407,1.824,.51,.5,oak);
    // Old tubes in the older homes, a flat one in the others.
    if(style%3===0)thing('tv',2.86,board,.4,.08);
    else{
      use('metal');box(3.04,board+.02,.4,.6,.03,.26,iron);box(3.04,board+.09,.38,.1,.14,.06,iron);
      box(3.04,board+.52,.38,1.36,.8,.05,iron);use('glaze');box(3.04,board+.52,.41,1.3,.74,.012,0x0a0d11);use();
      box(3.62,board+.145,.41,.02,.012,.012,0xdd4a37,0,true);
    }
    for(let i=0;i<6;i++){const h=.17+i%3*.03;use('linen');box(3.66+i*.05,board+h/2,.4,.043,h,.15,[cloth,rug,trim,brass][i%4],0,false,0,i===5?.16:0);}use();
    stash(1.184,1.39);

    // Pictures on the two high walls, clear of windows and doors.
    if(R){
      const back=-eyeZ,side=-eyeX;
      thing('wall',-1.62*1,1.62,back*3.8,back<0?0:PI);thing('wall',1.66,1.66,back*3.8,back<0?0:PI);
      for(const z of [-.62,.5])if(!(side>0&&z<0))thing('wall',side*4.8,1.62,z,side>0?-PI/2:PI/2);
      if(side>0&&R.has('grandfather')){block(4.62,.5,.46,.6);thing('grandfather',4.62,0,.5,-PI/2,0,.92);}
    }
    // What was packed and never carried out: two places along the hall.
    for(const [x,z] of [[-.82,.46*swap],[-.82,-2.74*swap]]){block(x,z,.4,.44,undefined,undefined,0.6);thing('packed',x,0,z,PI/2);}
    thing('byDoor',-.78,0,3.42,PI/2);

    for(const [batch,material] of [[solid,matte],[glow,luminous],[walls,hidden]]){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(batch.xyz,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(batch.normal,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(batch.rgb,3));
      if(R&&material===matte)geo.setAttribute('surf',new T.Uint8BufferAttribute(batch.surf,4));
      geo.setIndex(batch.indices);
      geo.computeBoundingBox();geo.computeBoundingSphere();
      const mesh=new T.Mesh(geo,material);
      mesh.receiveShadow=material===matte;
      mesh.castShadow=material!==luminous;
      group.add(mesh);
    }
    return {mesh:group,blocks,loot,lamps,seats,things,swap,flip};
  }
  // Which model stands in a slot; homes with the same plan still differ.
  const CHOICE={sofa:['leather','couch','cozy'],easy:['wing','beige','lounge'],sill:['bouquet','pepper','aloe','twigs']};
  // The same for room-data.js: [model,scale,extra yaw] or several of them with
  // an offset [model,scale,yaw,x,y,z,tilt,roll]. `top` = on top of the first.
  const PICK={
    dresser:[[['commode',1],['photo',1.1,.2,.4,'top',.02],['vase',.7,0,-.36,'top',-.05],['alarm',.8,-.3,.12,'top',.1]],
      [['cabinet',1],['boombox',.85,.1,-.1,'top',0],['mirror',.8,0,.36,'top',-.18,-.22]],
      [['drawers',.8,0,0,0,.05],['ukulele',1,.6,.4,'top',.1,-PI/2],['hamper',1,.4,-.3,'top',0]],
      [['cabinet',1],['mantel',1.1,0,.1,'top',0],['hamper',1,.5,-.4,'top',.02]]],
    bedside:[[['alarm',.75]],[['photo',.9]],[['alarm',.75],['photo',.8,.2,-.05,0,-.2]]],
    bathstuff:[[['bleach',.8]],[['cleaner',.8]],[['bleach',.75],['cleaner',.75,1,.13,0,.05]],[['duck',.6]]],
    bathfloor:[[['plunger',1]],[['basket',1]],[['hamper',1.2]]],
    pots:[[['pot',1]],[['brasspot',.9]],[['pan',1.05,.8]],[['pot',1],['pan',.95,2.4,-.02,0,.3]]],
    worktop:[[['kettle',1]],[['microwave',.5]],[['food',1]],[['board',1],['pan',.7,1,.05,.03,0]],[['wine',.8]],[['basket',1]],[['microwave',.5]],[['food',.9]]],
    meal:[[['tea',.95]],[['tea',.8],['wine',.7,.7,.1,0,-.3]],[['food',.9,.4],['pan',.8,1,.3,0,.1]],[['wine',.8,.2]]],
    coffee:[[['coffee1',.95,PI/2],['tea',.62,.2,0,'top',0]],[['coffee2',.78],['laptop',.6,.3,0,'top',0]],[['coffee3',.8],['wine',.6,.5,0,'top',0]],[['coffee1',.95,PI/2],['laptop',.6,2.9,.2,'top',0]]],
    tv:[[['tv1',1.5]],[['tv2',1.8]]],
    wall:[[['frame1',1]],[['frame3',1.1]],[['frame3',1.2]],[['clock',1]],[['mirror',.95]],[['frame3',1.3]],[['frame1',.8]]],
    packed:[[['suitcase',.62,.1]],[['carton',1,.3],['carton',.8,.8,0,'top',0]],[['trashbag',.85,1]],[['toolbox',1,.2]],[['carton',1,-.2],['boombox',.6,.3,0,'top',0]],[['side',.85],['ukulele',1,.4,0,'top',0,-PI/2]]],
    byDoor:[[['boots',.8]],[['boots',.8],['trashbag',.6,1,.5,0,-.1]],[['suitcase',.5,.2]]]
  };
  function make(style=0,reversed=false,seed=0,log=false){
    const type=(style|0)&3,key=type+(reversed?4:0)+(log?8:0);
    if(!catalog.has(key))catalog.set(key,build(type,reversed,log));
    const {mesh:base,blocks,loot,lamps,seats,things,swap}=catalog.get(key),mesh=base.clone();
    let h=Math.imul(seed+17,0x9e3779b1);const dice=n=>{h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39)+0x6d2b79f5|0;return ((h^h>>>15)>>>0)%n;};
    const upset=seed%3===1; // one chair in three homes went over
    if(typeof Autos!=='undefined'&&Autos.on&&Autos.D.chair)seats.forEach(([slot,x,y,z,yaw=0,k=1],i)=>{
      const all=CHOICE[slot],m=Autos.solo(all?all[(seed+(slot==='sill'?i:slot==='easy'?(seed/3|0):0))%all.length]:slot);
      m.position.set(x,y+floor,z);m.rotation.y=yaw;m.scale.setScalar(k);
      if(slot==='chair'&&upset&&x>2.5){m.rotation.set(-PI/2+.05,2.2,0,'YXZ');m.position.set(x+.28,floor+.28,z+.62);}
      mesh.add(m);
    });
    // Everything from room-data.js as one mesh, built when the door opens.
    if(R&&R.browser)mesh.userData.furnish=()=>{
      const list=[],marks=[];
      for(const [slot,x,y,z,yaw=0,fit=0,k=1] of things){
        const options=PICK[slot],set=options?options[dice(options.length)]:[[slot,1]];let top=0;
        set.forEach(([name,s,turn=0,dx=0,dy=0,dz=0,tilt=0,roll=0],i)=>{
          if(!R.has(name))return;const b=R.bounds(name),c=Math.cos(yaw),n=Math.sin(yaw);
          let f=s*k;if(fit&&!i)f=slot==='gothicbed'?1.13:Math.min(s,fit/Math.max(b[3]-b[0],slot==='coffee'?0:b[5]-b[2]));
          if(!i)top=b[4]*f;const lift=dy==='top'?top:dy,wall=slot==='wall'?-(b[4]*f)/2:0,lying=Math.abs(tilt)>1?-b[2]*f:0;
          list.push([name,x+dx*c+dz*n,floor+y+lift+wall+lying,z-dx*n+dz*c,yaw+turn,f,tilt,roll,name==='wine'?0x7d6a60:0xffffff]);
        });
      }
      const y=floor+.03,mark=(k,x,z,size,yaw=dice(63)/10)=>marks.push([k,x,y+marks.length*.0006,z,size,yaw]);
      // Dirt walked in through the door, then whatever happened here.
      mark('dirt',.05,3.0,1.7);mark('leaves',.1,2.7,1.6);mark('dirt',.3,-.6,1.9);
      mark('papers',[.1,1.9,-.2][dice(3)],[1.2,.9,-2.2][dice(3)],1.1);if(dice(2))mark('papers',.6,-.9,.9);
      if(dice(3)===0)mark('glass',2.4,-2.5,.9);
      if(dice(5)<2){
        const x=[.2,.35,.1][dice(3)],z=[.4,-1.7,1.9][dice(3)];mark('pool',x,z,1.35);mark('drops',x+.5,z-.5,1);
        mark('drag',.1,z+1.35>3?z-1.25:z+1.25,1.7,PI/2);if(dice(2))mark('steps',.45,z+1,1.5,PI/2+.2);
      }else if(dice(3)===0)mark('drops',-3.0,1.75*swap,1);
      return [...R.set(list),...R.stains(marks)];
    };
    return {mesh,blocks:blocks.map(b=>b.slice()),loot:loot.map(b=>b.slice()),lamps:lamps.map(b=>b.slice())};
  }
  return {make};
})();
