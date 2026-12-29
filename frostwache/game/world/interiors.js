/* Floor-level cutaways. Distances are local to the corresponding house, before
   its rotation in the county. Furniture and collision footprints are authored
   together. Changing the viewing side does not change the playable floor plan. */
const Interiors=(()=>{
  'use strict';
  const T=THREE, PI=Math.PI, floor=.55;
  const catalog=new Map();
  const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.87});
  const luminous=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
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
  const collection=()=>({xyz:[],rgb:[],normal:[],indices:[]});

  function build(style,reversed){
    const group=new T.Group(),blocks=[],loot=[],lamps=[],seats=[];
    const put=(...a)=>seats.push(a); // [slot,x,y,z,yaw,scale]
    const flip=style&1?-1:1,swap=style>1?-1:1;
    const eyeZ=reversed?-1:1,eyeX=eyeZ*flip;
    group.scale.x=flip;
    const wall=[0xc9c5aa,0xe3ceaf,0xb7c7bd,0xccc0ae][style];
    const trim=[0xefe9d2,0xf4e8d2,0xdfdcca,0xc8ae8a][style];
    const cloth=[0x577d81,0xa05d44,0x7d865d,0x425f7c][style];
    const rug=[0x803635,0x395b6f,0x994a38,0x803f36][style];
    const cabinets=[0xb7bfad,0xdedacc,0x779080,0xb08359][style];
    const solid=collection(),glow=collection(),walls=collection();
    const matrix=new T.Matrix4(),normalMatrix=new T.Matrix3(),q=new T.Quaternion(),rot=new T.Euler();
    const p=new T.Vector3(),scale=new T.Vector3(),color=new T.Color();
    // Two batches per cutaway regardless of the amount of small decoration.
    function shape(geo,x,y,z,w,h,d,col,yaw=0,lit=false,tilt=0,roll=0,gain=1){
      const b=lit===hidden?walls:lit?glow:solid,base=b.xyz.length/3,attr=geo.attributes;
      matrix.compose(p.set(x,y+floor,z),q.setFromEuler(rot.set(tilt,yaw,roll,'YXZ')),scale.set(w,h,d));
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
    }
    const box=(...a)=>shape(cube,...a),soft=(...a)=>shape(pillow,...a);
    const drum=(x,y,z,d,h,c)=>shape(round,x,y,z,d,h,d,c);
    function block(x,z,w,d,name,kind){blocks.push([flip*x,z,w*.5,d*.5,name,kind])} // name: can be searched (loot.js)
    function wallBlock(x,z,w,d){
      block(x,z,w,d);
      box(x,1.27,z,w,2.54,d,wall,0,hidden);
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
        solid.normal.push(0,1,0);solid.rgb.push(color.r,color.g,color.b);
      }
      solid.indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    function tiles(x,z,n,m,size,a,b){
      patch(x,z,n*size,m*size,.004,0x857f74);
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){
        patch(x+(i-(n-1)/2)*size,z+(j-(m-1)/2)*size,size-.012,size-.012,.006,(i+j)%2?a:b);
      }
    }
    function carpet(x,z,w,d,col){
      const gold=0xc4a471;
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
      box(x,.031,z,.36,.008,.36,cloth,PI/4);
    }
    function lamp(x,z,y,h){
      const width=h>.95?.45:.31;
      drum(x,y+.026,z,width*.72,.052,iron);
      drum(x,y+h*.47,z,.037,h*.89,brass);
      shape(shade,x,y+h,z,width,width*.78,width,0xffcf88,0,true);
      drum(x,y+h+width*.42,z,.044,.06,brass);
      light(x,y+h,z);
    }
    // Winter oak boards laid in a staggered pattern.
    box(0,-.55,0,10.05,1.08,8.05,0x685748);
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

    // High walls are always on the far two sides of the isometric view.
    // The front door remains open at local +Z, independent of the yaw.
    function outsideWall(side,sign){
      const half=side?4:5,high=sign!==(side?eyeX:eyeZ),height=high?2.54:.45;
      const front=!side&&sign===1,end=side?4.92:3.92;
      function panel(u,y,depth,w,h,d,c,lit=false){
        if(side)box(sign*(end-depth),y,u,d,h,w,c,0,lit);
        else box(u,y,sign*(end-depth),w,h,d,c,0,lit);
      }
      for(const [a,b] of front?[[-half,-.91],[.91,half]]:[[-half,half]]){
        const x=(a+b)*.5,l=b-a;
        panel(x,height*.5,0,l,height,.16,wall);
        panel(x,.081,.093,l,.15,.046,trim);
        panel(x,height+.024,0,l,.06,.215,high?trim:walnut);
        const barrier=high?block:wallBlock;
        if(side)barrier(sign*end,x,.16,l);else barrier(x,sign*end,l,.16);
        if(high){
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
            panel(u+k*(w*.5-.146+i*.059),1.566,.25+.037*(i%2),.079,1.44,.05,i%2?cloth:0x9c9b8e);
          }
        }
      }
      if(!side&&!front){
        panel(0,1.062,.105,1.22,2.13,.076,trim);
        panel(0,1.032,.164,1.049,2.06,.062,walnut);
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
    box(0,.026,3.924,1.84,.048,.235,oak);
    patch(0,3.41,1.28,.678,.011,walnut);
    for(let i=0;i<7;i++)patch(0,3.14+i*.085,1.14,.026,.014,0xb69369);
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
      box(-1.16,.393,z,.147,.786,d,wall);
      box(-1.16,.819,z,.184,.073,d+.015,walnut);
      box(-1.16,.079,z,.177,.14,d,trim);
      for(const end of [a,b]){
        if(Math.abs(end)>3.8)continue;
        box(-1.16,.501,end*swap,.18,1,.097,trim);
        box(-1.16,1.035,end*swap,.19,.078,.115,walnut);
      }
    }
    for(const [x,z,width] of [[-3.04,.245*swap,3.73],[3.47,.007,2.77]]){
      wallBlock(x,z,width,.145);
      box(x,.365,z,width,.73,.147,wall);
      box(x,.764,z,width+.02,.07,.174,walnut);
      box(x,.072,z,width,.138,.18,trim);
    }
    // Bedroom and bathroom trade ends of the house in styles 2 and 3.
    const bed=-3.426;
    carpet(bed,-1.16*swap,2.28,1.53,rug);
    block(bed,-2.61*swap,1.79,2.33,'Bett','cloth');
    box(bed,.264,-2.62*swap,1.8,.397,2.22,walnut);
    box(bed,.608,-3.734*swap,1.86,1.021,.12,oak);
    soft(bed,.527,-2.568*swap,1.716,.239,2.097,porcelain);
    soft(bed,.648,-2.298*swap,1.782,.135,1.664,cloth);
    soft(bed,.727,-3.028*swap,1.787,.11,.235,0xb9c6c0);
    for(const s of [-1,1]){
      soft(bed+s*.406,.744,-3.403*swap,.728,.199,.403,porcelain,s*.096);
      box(bed,.725,(-1.778+s*.145)*swap,1.771,.014,.038,trim);
    }
    soft(bed,.738,-1.763*swap,1.788,.089,.51,rug);
    for(let i=0;i<5;i++)box(bed,.786,(-1.765+(i-2)*.079)*swap,1.721,.012,.017,trim);
    block(-1.765,-3.35*swap,.623,.581,'Nachttisch','cloth');
    box(-1.765,.287,-3.35*swap,.61,.574,.57,walnut);
    box(-1.765,.61,-3.35*swap,.667,.074,.631,oak);
    for(let i=0;i<2;i++){
      box(-1.765,.178+i*.256,-3.054*swap,.532,.211,.047,oak);
      box(-1.765,.178+i*.256,-3.025*swap,.097,.03,.046,brass);
    }
    lamp(-1.765,-3.35*swap,.65,.429);
    block(-4.46,-.715*swap,.615,1.512,'Kommode','cloth');
    box(-4.46,.53,-.715*swap,.608,.92,1.506,walnut);
    box(-4.46,1.011,-.715*swap,.667,.061,1.529,oak);
    for(let i=0;i<3;i++){
      box(-4.14,.233+i*.294,-.715*swap,.072,.258,1.43,oak);
      for(const s of [-1,1])box(-4.088,.233+i*.294,-.715*swap+s*.39,.062,.032,.17,brass);
    }
    for(let i=0;i<3;i++)box(-4.47,1.071+i*.059,-1.09*swap,.39,.058,.24,[cloth,porcelain,rug][i],.047*i);
    stash(-2.87,-.511*swap);

    const tub=-4.224;
    block(tub,2.347*swap,.919,2.24);
    soft(tub,.29,2.347*swap,.935,.567,2.236,porcelain);
    soft(tub,.575,2.347*swap,.767,.067,2.027,0x899f9c);
    soft(tub,.609,2.347*swap,.666,.049,1.845,0xaec4ba);
    drum(tub,.642,3.081*swap,.108,.022,iron);
    for(const s of [-1,1])drum(tub+s*.199,.647,3.343*swap,.065,.132,steel);
    box(tub,.753,3.291*swap,.062,.069,.256,steel);
    drum(tub,.68,3.371*swap,.067,.199,steel);
    block(-2.54,.781*swap,.615,.836);
    soft(-2.54,.231,.813*swap,.483,.446,.559,porcelain);
    soft(-2.54,.469,.874*swap,.541,.102,.592,porcelain);
    soft(-2.54,.557,.501*swap,.531,.53,.206,porcelain);
    box(-2.54,.845,.501*swap,.574,.057,.229,porcelain);
    block(-2.537,3.437*swap,1.39,.678,'Badschrank','bath');
    box(-2.537,.429,3.437*swap,1.372,.805,.649,cabinets);
    box(-2.537,.87,3.437*swap,1.417,.085,.701,porcelain);
    soft(-2.54,.92,3.4*swap,.707,.069,.436,0x879a9d);
    drum(-2.54,1.003,3.661*swap,.054,.22,steel);
    box(-2.54,1.118,3.58*swap,.067,.043,.201,steel);
    for(let i=0;i<3;i++)drum(-2.09+.084*i,.989,3.55*swap,.066,.15,[cloth,brass,porcelain][i]);
    patch(-2.892,2.42*swap,1.225,.663,.014,cloth);

    // L-shaped kitchen. Appliance handles, a note on the icebox and crockery
    // are intentionally high-contrast so they still read at a distance.
    block(2.94,-3.411,3.73,.819,'Küchenschrank','kitchen');
    block(4.428,-1.618,.756,2.684,'Herdzeile','kitchen');
    soft(1.497,.974,-3.411,.858,1.915,.822,0xb8c3c4);
    box(1.497,1.329,-2.988,.833,.046,.048,iron);
    for(const y of [.903,1.573])box(1.153,y,-2.931,.052,.429,.083,steel);
    box(1.546,1.084,-2.978,.284,.337,.036,porcelain);
    box(1.557,1.239,-2.953,.092,.057,.022,0xaa4637);
    box(3.355,.459,-3.41,2.833,.904,.728,cabinets);
    box(3.355,.937,-3.41,2.88,.085,.79,0xd4c4a8);
    box(4.433,.459,-1.68,.721,.904,2.72,cabinets);
    box(4.433,.937,-1.68,.791,.085,2.727,0xd4c4a8);
    for(let i=0;i<5;i++){
      const x=2.225+i*.562,z=-2.759+i*.54;
      box(x,.486,-3.034,.499,.742,.039,0xc8bfa9);
      box(x,.477,-3.011,.437,.676,.025,cabinets);
      box(x,.747,-2.97,.167,.036,.044,brass);
      box(4.064,.486,z,.039,.742,.498,0xc8bfa9);
      box(4.038,.477,z,.025,.676,.432,cabinets);
      box(4.011,.747,z,.052,.036,.162,brass);
    }
    soft(3.077,.989,-3.355,.861,.035,.525,steel);
    soft(3.077,1.01,-3.355,.737,.027,.421,0x515e63);
    drum(3.08,1.132,-3.682,.057,.328,steel);
    box(3.08,1.289,-3.542,.061,.063,.323,steel);
    box(4.436,.998,-1.497,.746,.052,.868,iron);
    for(const s of [-1,1])for(const t of [-1,1])drum(4.436+s*.169,1.031,-1.49+t*.189,.258,.019,steel);
    drum(4.278,1.147,-1.333,.282,.23,0x6d3831);
    drum(4.278,1.28,-1.333,.295,.042,steel);
    drum(4.278,1.331,-1.333,.079,.062,iron);
    box(4.434,1.57,-1.5,.721,.153,.943,steel);
    box(4.142,1.493,-1.5,.13,.057,.658,0xffd793,0,true);
    box(4.619,1.317,-1.5,.159,.521,.864,steel);
    light(4.035,1.436,-1.5);
    for(let i=0;i<3;i++){
      const x=3.741+i*.18;
      drum(x,1.117,-3.498,.159,.269,[0xc3916d,0xc6cead,0x804332][i]);
      drum(x,1.265,-3.498,.17,.037,walnut);
    }
    stash(3.29,-2.439);
    // Breakfast nook or bar, according to the floor plan.
    if(style<2){
      const x=2.081,z=-1.145;
      block(x,z,2.05,1.02);
      drum(x,.068,z,.64,.12,walnut);
      drum(x,.403,z,.153,.682,walnut);
      drum(x,.791,z,1.209,.109,oak);
      for(const s of [-1,1]){
        drum(x+.328*s,.855,z,.323,.023,porcelain);
        drum(x+.311*s,.925,z-.311*s,.135,.16,rug);
      }
      drum(x,.956,z,.131,.232,0x788880);
      for(const s of [-1,1])put('chair',x+s*.9,0,z,-s*PI/2);
    }else{
      block(2.211,-.858,2.149,1.038);
      box(2.21,.441,-.693,1.924,.879,.573,cabinets);
      box(2.21,.914,-.772,2.142,.092,.808,oak);
      for(const x of [1.617,2.78]){
        drum(x,.347,-1.335,.072,.675,steel);
        drum(x,.678,-1.335,.445,.087,cloth);
        drum(x,1.025,-.881,.154,.138,porcelain);
      }
      box(2.164,.986,-.761,.54,.041,.356,walnut,.13);
      for(let i=0;i<3;i++)shape(ball,2.04+.117*i,1.067,-.764,.126,.118,.123,i===2?0xb0924e:0xa34736);
    }

    // Living room. Layer small, saturated details above the low-value fabric.
    carpet(3.041,1.944,3.234,2.626,rug);
    const seat=style%2?2.667:3.014;
    // The seats are the user's models (home-data.js): which sofa and armchair a
    // home has is drawn in make(). The corner sofa needs its own plan.
    const corner=style===2,easy=[4.33,corner?1.9:2.12];
    if(corner){
      block(3.1,3.25,2.8,.82,'Sofa','cloth');block(2.13,2.4,.86,.9);put('sectional',3.1,0,2.8,PI);
      block(4.6,2.55,.36,.36);lamp(4.6,2.55,0,1.396);
      block(3.2,2.5,1.28,.68); // the narrow bit between corner sofa and table
    }else{
      block(seat,3.137,2.3,1.024,'Sofa','cloth');put('sofa',seat,0,3.16,PI);
      block(4.525,3.271,.422,.422);lamp(4.525,3.271,0,1.396);
    }
    block(easy[0],easy[1],.86,.86);put('easy',easy[0],0,easy[1],-PI/2-.22);
    put('sill',-4.46,1.04,-.36*swap,.6,.62);put('sill',2.206,.98,-3.42,.2,.62);
    if(!corner&&style%2===0){block(1.36,3.46,.5,.5);put('palm',1.36,0,3.42,.7,.84);}
    else if(!corner)put('twigs',1.12,0,3.6,0);
    const coffee=corner?3.36:seat+.035;
    block(coffee,1.848,1.245,.644);
    for(const x of [-.526,.526])for(const z of [-.238,.238])box(coffee+x,.242,1.848+z,.074,.459,.077,walnut);
    soft(coffee,.497,1.848,1.299,.087,.676,oak);
    box(coffee-.226,.553,1.862,.415,.012,.288,porcelain,.129);
    for(let i=0;i<4;i++)box(coffee-.226,.564,1.78+i*.044,.342,.006,i===0?.025:.009,iron,.129);
    drum(coffee+.276,.633,1.777,.158,.178,cabinets);
    drum(coffee+.276,.721,1.777,.114,.009,walnut);
    block(3.039,.407,1.819,.505,'Regal','shelf');
    box(3.04,.27,.407,1.824,.51,.5,oak);
    box(3.04,.268,.669,1.676,.373,.03,iron);
    for(let i=0;i<8;i++){
      const h=.173+i%3*.037;
      box(2.325+i*.071,.081+h*.5,.701,.063,h,.077,[cloth,rug,trim,brass][i%4]);
    }
    box(3.417,.136,.696,.738,.08,.105,steel);
    box(3.04,.554,.408,.534,.057,.331,iron);
    box(3.04,.72,.408,.088,.339,.084,iron);
    box(3.04,1.037,.408,1.439,.831,.096,iron);
    box(3.04,1.037,.463,1.367,.753,.016,style===2?0x314866:0x172334,0,true);
    box(3.662,.659,.489,.033,.021,.022,0xdd4a37,0,true);
    stash(1.184,1.39);

    for(const [batch,material] of [[solid,matte],[glow,luminous],[walls,hidden]]){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(batch.xyz,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(batch.normal,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(batch.rgb,3));
      geo.setIndex(batch.indices);
      geo.computeBoundingBox();geo.computeBoundingSphere();
      const mesh=new T.Mesh(geo,material);
      mesh.receiveShadow=material===matte;
      mesh.castShadow=material!==luminous;
      group.add(mesh);
    }
    return {mesh:group,blocks,loot,lamps,seats};
  }
  // Which model stands in a slot; homes with the same plan still differ.
  const CHOICE={sofa:['leather','couch','cozy'],easy:['wing','beige','lounge'],sill:['bouquet','pepper','aloe','twigs']};
  function make(style=0,reversed=false,seed=0){
    const type=(style|0)&3,key=type+(reversed?4:0);
    if(!catalog.has(key))catalog.set(key,build(type,reversed));
    const {mesh:base,blocks,loot,lamps,seats}=catalog.get(key),mesh=base.clone();
    if(typeof Autos!=='undefined'&&Autos.on&&Autos.D.chair)seats.forEach(([slot,x,y,z,yaw=0,k=1],i)=>{
      const all=CHOICE[slot],m=Autos.solo(all?all[(seed+(slot==='sill'?i:slot==='easy'?(seed/3|0):0))%all.length]:slot);
      m.position.set(x,y+floor,z);m.rotation.y=yaw;m.scale.setScalar(k);mesh.add(m);
    });
    return {mesh,blocks:blocks.map(b=>b.slice()),loot:loot.map(b=>b.slice()),lamps:lamps.map(b=>b.slice())};
  }
  return {make};
})();
