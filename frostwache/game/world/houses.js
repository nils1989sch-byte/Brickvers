/* Winter neighbourhood scenery. Distances are in metres, +Z is the front.
   Build the opaque and self-lit surfaces once per design, then share them. */
(() => {
  'use strict';
  const T=THREE, PI=Math.PI, C=new T.Color(), cache=new Map();
  const solidMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide});
  const litMat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide,map:windowAtlas()});
  // Nobody is home: dark panes with a hint of the curtains, in which only the
  // sky, the street lamps and the torch are mirrored. Street lamps keep litMat.
  const deadMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:litMat.map,color:0x1b222b,roughness:.2,metalness:.1});
  let trim=0xf6ebd6;
  const snow=0xf5fbff, ice=0xcadbea, iron=0x34404b, wood=0x684338;
  const glow=0xffc674;
  // A single, mipmapped glass atlas for the whole county. Pixel rows are
  // bottom-up. The last square is white for bare bulbs and porch lights.
  function windowAtlas(){
    const tile=64,n=tile*4,data=new Uint8ClampedArray(n*n*4);
    data.fill(255);
    const sat=t=>Math.max(0,Math.min(1,t));
    for(let id=0;id<15;id++){
      const unlit=id>=12,barn=id>=8&&id<12;
      const cx=id%2?.33:.7,cy=.35+.11*(id%4);
      const temperature=[.95,1.1,.85,1][id%4];
      for(let j=0;j<tile;j++)for(let i=0;i<tile;i++){
        const k=4*((id%4)*tile+i+n*((id>>2)*tile+j));
        // Two pixels of padding keep neighbouring panes out of the samples.
        const x=sat((i-2)/59),y=sat((j-2)/59);
        const grit=Math.sin(i*173.32+j*37.18+id*57.31)*.5+
                   Math.cos(i*23.21-j*75.45)*.5;
        const edge=Math.min(x,y,1-x,1-y),rim=.81+.19*sat(edge*13);
        const distance=(x-cx)**2+(y-cy)**2;
        const sky=.35+.53*y+.17*Math.sin(13*x-6*y+id)+grit*.04;
        if(unlit){
          const ref=rim*(.57+sky+Math.exp(-distance*65)*.38);
          data[k]=13*ref;data[k+1]=22*ref;data[k+2]=36*ref;
          continue;
        }
        // Warm light fades into the corners and glows through uneven folds.
        const lamp=Math.exp(-distance*4.4);
        const base=(.78+.41*lamp+.12*Math.exp(-distance*65)-.12*y)*rim;
        let fabric=1;
        if(!barn){
          const xx=x<.5?x:1-x;
          const width=.083+(id%3)*.039+.24*(y-.31)**2+(x<.5?.036:0);
          const fold=.65+.11*Math.cos(101*xx+1.9*y)+.07*Math.sin(48*xx-4*y);
          fabric=fold+(1-fold)*sat(55*(xx-width));
          // Slatted shades are partially lowered in some rooms.
          if(id===1||id===5||id===7){
            const shade=sat((y-.85+id*.058)*65);
            fabric*=1-shade*(.26+.2*Math.cos(y*92+.04*x));
          }
          if(id===0||id===4||id===6){
            // Silhouettes of objects on the inside sill.
            const wx=id===4?x:1-x;
            if((wx<.34&&y<.156)||(wx<.45&&y<.085))fabric*=.43;
            if(Math.abs(wx-.3)<.03&&y<.29)fabric*=.51;
          }
        }else{
          fabric=.91+.047*Math.sin(32*x+id)+.02*Math.cos(137*x-4*y);
          if(id===10&&y<.31&&x>.64)fabric*=.5;
        }
        const light=base*fabric;
        const glass=sky*8+grit*6;
        data[k]=271*light+glass;
        data[k+1]=186*light*temperature+21*lamp*fabric+glass;
        data[k+2]=97*light*temperature+39*lamp*fabric+glass;
      }
    }
    const tex=new T.DataTexture(new Uint8Array(data.buffer),n,n);
    tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
    return tex;
  }
  let haloMat;
  function halo(){
    if(!haloMat){
      const size=64, rgba=new Uint8Array(size*size*4);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const d=Math.hypot(x-31.5,y-31.5)/32;
        rgba.set([255,255,255,Math.round(235*Math.max(0,1-d)**3)],(y*size+x)*4);
      }
      const map=new T.DataTexture(rgba,size,size);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
      haloMat=new T.SpriteMaterial({map,color:0xffa43e,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
    }
    return new T.Sprite(haloMat);
  }
  const bucket=()=>({p:[],c:[],i:[],f:[]});
  // Cladding of a face, layers of facades.webp in materials.js (0: plain).
  const CLAD={plain:0,paint:1,shake:2,brick:3,pale:4,stucco:5,worn:6,stone:7,planks:8,metal:9,logs:2};
  class Builder{
    constructor(){
      this.base=bucket();this.lit=bucket();this.lit.uv=[];this.group=new T.Group();
      this.x=this.z=this.angle=0;this.cs=1;this.sn=0;this.clad=0;
    }
    // Local +Z points outward, allowing the same features on all four walls.
    local(x,z,a,fn){
      const {x:ox,z:oz,angle,cs,sn}=this;
      this.x=ox+x*cs+z*sn;this.z=oz+z*cs-x*sn;
      this.angle+=a;this.cs=Math.cos(this.angle);this.sn=Math.sin(this.angle);
      fn();Object.assign(this,{x:ox,z:oz,angle,cs,sn});
    }
    face(col,points,lit=false,shade=1,pane=null){
      const b=lit?this.lit:this.base,k=b.p.length/3;
      C.setHex(col).multiplyScalar(shade);
      for(const [x,y,z] of points){
        b.p.push(this.x+x*this.cs+z*this.sn,y,this.z+z*this.cs-x*this.sn);
        b.c.push(C.r,C.g,C.b);b.f.push(this.clad);
        if(lit){
          const id=pane??15,j=b.p.length/3-k-1;
          const u=j===0||j===3 ? .04 : .96, v=j<2 ? .04 : .96;
          b.uv.push((id%4+u)*.25,((id>>2)+v)*.25);
        }
      }
      for(let i=1;i<points.length-1;i++)b.i.push(k,k+i,k+i+1);
    }
    box(x,y,z,w,h,d,col,ang=0,lit=false){
      const c=Math.cos(ang),s=Math.sin(ang);
      const pt=(i,j,k)=>[x+w*i*.5,y+(h*j*c-d*k*s)*.5,z+(h*j*s+d*k*c)*.5];
      const a=pt(-1,-1,1),b=pt(1,-1,1),e=pt(1,1,1),f=pt(-1,1,1);
      const g=pt(-1,-1,-1),h1=pt(1,-1,-1),j=pt(1,1,-1),k=pt(-1,1,-1);
      this.face(col,[a,b,e,f],lit);
      this.face(col,[h1,g,k,j],lit);
      this.face(col,[b,h1,j,e],lit);
      this.face(col,[g,a,f,k],lit);
      this.face(col,[f,e,j,k],lit);
      this.face(col,[g,h1,b,a],lit,lit?1:.72);
    }
    // A diagonal board in the local XY plane.
    beam(x1,y1,x2,y2,z,w,d,col){
      const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy),u=dy*w/(2*len),v=-dx*w/(2*len);
      const a=[x1+u,y1+v,z+d/2],b=[x2+u,y2+v,z+d/2],e=[x2-u,y2-v,z+d/2],f=[x1-u,y1-v,z+d/2];
      const back=([x,y])=>[x,y,z-d/2];
      this.face(col,[a,b,e,f]);this.face(col,[back(f),back(e),back(b),back(a)]);
      for(const [p,q] of [[a,b],[b,e],[e,f],[f,a]])this.face(col,[q,p,back(p),back(q)]);
    }
    drum(x,y,z,r0,r1,h,col,n=12,cap=true){
      const pt=(i,r,v)=>[x+r*Math.cos(i*2*PI/n),v,z+r*Math.sin(i*2*PI/n)];
      const lid=[];
      for(let i=0;i<n;i++){
        const a=pt(i,r0,y),b=pt(i+1,r0,y),c=pt(i+1,r1,y+h),d=pt(i,r1,y+h);
        this.face(col,r1<.000001?[b,a,d]:[b,a,d,c]);lid.unshift(d);
      }
      if(cap&&r1>=.000001)this.face(col,lid);
    }
    light(x,y,z,size){
      const sprite=halo();sprite.scale.set(size,size,1);
      sprite.position.set(this.x+this.cs*x+this.sn*z,y,this.z+this.cs*z-this.sn*x);
      this.group.add(sprite);
    }
    finish(power){
      for(const [b,mat] of [[this.base,solidMat],[this.lit,power?litMat:deadMat]]){
        if(!b.i.length)continue;
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
        geo.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
        if(mat===solidMat)geo.setAttribute('face',new T.Uint8BufferAttribute(b.f,1));
        if(b.uv)geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
        geo.setIndex(b.i);geo.computeVertexNormals();geo.computeBoundingSphere();
        const mesh=new T.Mesh(geo,mat);
        mesh.castShadow=mesh.receiveShadow=mat===solidMat;
        this.group.add(mesh);
      }
      return this.group;
    }
  }
  // materials.js loads after this file: add the snow layer and the siding,
  // brick and shingle detail on first use (before county.js wraps the shaders).
  let dressed=false;
  function model(key,build){
    if(!dressed&&typeof Materials!=='undefined'){dressed=true;Materials.snowify(solidMat,{detail:'house'});}
    if(!cache.has(key)){
      const b=new Builder();build(b);
      const g=b.finish(key==='street-lamp');g.name=key;cache.set(key,g);
    }
    return cache.get(key).clone();
  }
  function glass(b,x,y,z,w,h,lit,accent,shutters=false){
    b.box(x,y,z+.04,w+.21,h+.22,.13,trim);
    b.box(x,y,z+.12,w+.045,h+.045,.07,0x423e38);
    const l=x-w/2,r=x+w/2,bot=y-h/2,top=y+h/2;
    const key=Math.floor(179*Math.abs(Math.sin(x*5.7+y*13+b.angle*1.41+accent%73)));
    const pane=!lit?12+key%3:accent===wood?8+key%4:key%8;
    b.face(0xffffff,[[l,bot,z+.161],[r,bot,z+.161],[r,top,z+.161],[l,top,z+.161]],true,1,pane);
    b.box(x,y,z+.183,.046,h,.05,trim);
    b.box(x,y,z+.19,w,.052,.045,trim);
    b.box(x,bot-.091,z+.128,w+.3,.107,.28,trim);
    b.box(x,bot-.004,z+.189,w+.27,.075,.19,snow);
    if(shutters)for(const s of [-1,1]){
      const xx=x+s*(.29+w/2);
      b.box(xx,y,z+.054,.31,h+.17,.075,accent);
      for(const sign of [-1,1])b.box(xx,y+sign*h*.345,z+.1,.315,.066,.055,accent);
    }
  }
  function slope(b,width,z1,y1,z2,y2,fascia=iron){
    const ang=Math.atan2(y1-y2,z2-z1),len=Math.hypot(y2-y1,z2-z1);
    const cy=(y1+y2)/2,cz=(z1+z2)/2,ca=Math.cos(ang),sa=Math.sin(ang);
    b.box(0,cy,cz,width,.21,len,fascia,ang);
    // Shared vertices give the snow a smooth, wind-sculpted silhouette.
    // Narrow outer rows turn down over the fascia at the eaves.
    const nx=Math.ceil(width/.82)+2,nz=Math.ceil(len/.9)+2;
    const geom=b.base,start=geom.p.length/3,edge=[];
    const along=(i,n,d)=>i===0?-d*.5-.035:i===n?d*.5+.035:((i-1)/(n-2)-.5)*(d-.29);
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const x=along(i,nx,width),t=along(j,nz,len);
      const rim=i===0||i===nx||j===0||j===nz;
      const wave=Math.sin(x*1.56+cy)*Math.cos(t*2.35+cz)+.54*Math.sin(x*3.39-t*4.12);
      const h=rim ? .065+.012*wave : .131+.033*wave+.024*Math.cos(x*.68+t*1.1);
      const y=cy+.19+h*ca-t*sa,z=cz+h*sa+t*ca;
      geom.p.push(b.x+b.cs*x+b.sn*z,y,b.z+b.cs*z-b.sn*x);
      C.setHex(snow).multiplyScalar((rim ? .83 : .97)+.045*wave);
      geom.c.push(C.r,C.g,C.b);geom.f.push(0);
      if(i<nx&&j<nz){
        const k=start+i+j*(nx+1),q=k+nx+1;
        geom.i.push(k,q,k+1,q,q+1,k+1);
      }
      if(rim){
        const k=j===0?i:i===nx?nx+j:j===nz?2*nx+nz-i:2*(nx+nz)-j;
        const xx=Math.max(-width*.5,Math.min(width*.5,x));
        const tt=Math.max(-len*.5,Math.min(len*.5,t));
        edge[k]=[[x,y,z],[xx,cy+.074*ca-tt*sa,cz+.074*sa+tt*ca]];
      }
    }
    for(let k=0;k<edge.length;k++){
      const [a,c]=edge[k],[d,e]=edge[(k+1)%edge.length];
      b.face(ice,[d,e,c,a]);
    }
  }
  // Wall of one material: the faces built by fn carry it.
  function clad(b,name,fn){const o=b.clad;b.clad=CLAD[name];fn();b.clad=o;}
  function gable(b,length,depth,eave,rise,col,over=.28,skin='plain'){
    const run=depth/2,peak=eave+rise;clad(b,skin,()=>{
    for(const s of [-1,1]){
      b.face(col,[[s*length/2,eave-.02,-run],[s*length/2,eave-.02,run],[s*length/2,peak,0]]);
    }});
    const a=run+over, low=eave-rise*over/run;
    slope(b,length+2*over,-a,low,0,peak);
    slope(b,length+2*over,0,peak,a,low);
    b.box(0,peak+.193,0,length+over*2+.04,.155,.275,snow);
    for(const sign of [-1,1]){
      b.box(0,low-.105,a*sign,length+2*over,.17,.12,trim);
      b.box(0,low+.101,a*sign,length+2*over+.035,.124,.144,ice);
      // Short clusters of meltwater under the eaves; leave doors clear.
      if(length>5)for(const edge of [-1,1])for(let i=0;i<8;i++){
        const x=edge*(length*.5-.184*i+.116),zz=(a+.086)*sign;
        const tip=low-.16-.255*(.5+.5*Math.sin(i*9.619+edge+peak));
        b.face(ice,[[x-.041,low+.115,zz],[x,tip,zz],[x+.038,low+.115,zz]]);
      }
    }
  }
  function chimney(b,x,z,top){
    clad(b,'brick',()=>b.box(x,top-1.42,z,.84,2.84,.74,0xffffff));
    b.box(x,top,z,1.02,.16,.9,0x64382d);
    b.box(x,top+.128,z,1.03,.14,.94,snow);
    for(const s of [-1,1])b.box(x+s*.196,top+.23,z,.24,.14,.32,0x392d2c);
  }
  // Snow the wind has piled against a wall: from u0 to u1 along local x, foot
  // of the wall at z. Shared vertices keep it round.
  function drift(b,u0,u1,z,h,k){
    const n=Math.max(4,Math.ceil((u1-u0)/.45)),m=9,g=b.base,at=g.p.length/3;
    for(let i=0;i<=n;i++){
      const u=u0+(u1-u0)*i/n,e=Math.min(1,Math.min(i,n-i)/4.2),q=e*e*(3-2*e);
      const hi=h*1.2*q*(.76+.24*Math.sin(u*.93+k*2.1)+.08*Math.sin(u*2.3+k)),w=.9+(1.5+.45*Math.sin(u*.8+k*3.3))*q;
      for(let j=0;j<=m;j++){
        const t=j/m,y=j===m?-.12:Math.max(0,hi)*Math.pow(1-t,2.3)*(1+.09*Math.sin(u*2.7+t*4+k))+.05*(1-t);
        const x=u,zz=z-.02+w*t;
        g.p.push(b.x+b.cs*x+b.sn*zz,y,b.z+b.cs*zz-b.sn*x);
        C.setHex(snow).multiplyScalar(.93+.05*Math.sin(u*2.3+t*4));g.c.push(C.r,C.g,C.b);g.f.push(0);
        if(i<n&&j<m){const a=at+i*(m+1)+j,c=a+m+1;g.i.push(a,a+1,c,c,a+1,c+1);}
      }
    }
  }
  function porch(b,width,z,support,accent){
    b.box(0,.224,z+.585,width,.448,1.29,wood);
    b.box(0,.464,z+.585,width+.12,.095,1.36,ice);
    for(let i=0;i<3;i++){
      const y=.105+.129*i;
      b.box(0,y/2,z+1.80-.25*i,1.93,y,.31,0x655b52);
      b.box(0,y+.031,z+1.80-.25*i,1.95,.069,.31,snow);
    }
    const end=width/2-.157;
    for(const s of [-1,1]){
      for(const xx of width>6?[end,1.28]:[end]){
        b.box(s*xx,(support+.48)*.5,z+1.03,.166,support-.48,.175,trim);
        b.box(s*xx,.801,z+1.03,.27,.68,.26,accent);
        b.box(s*xx,1.148,z+1.03,.301,.096,.313,trim);
        b.box(s*xx,support-.16,z+1.03,.27,.174,.26,trim);
      }
      if(end>1.3){
        const span=end-1.038,mid=s*(end+1.038)/2;
        for(let i=0;i<=Math.ceil(span/.26);i++){
          const x=s*(1.038+span*i/Math.ceil(span/.26));
          b.box(x,.895,z+1.067,.06,.795,.061,trim);
        }
        b.box(mid,1.28,z+1.067,span+.11,.099,.156,trim);
        b.box(mid,1.361,z+1.067,span+.118,.077,.166,snow);
      }
    }
    b.box(0,support-.033,z+1.059,width+.12,.174,.194,trim);
    slope(b,width+.37,z-.085,support+.62,z+1.4,support+.047,accent);
    b.box(0,support-.07,z+1.407,width+.4,.184,.128,trim);
  }
  function door(b,z,col){
    b.box(0,1.56,z+.044,1.34,2.25,.134,trim);
    b.box(0,1.56,z+.132,1.115,2.119,.081,col);
    b.box(0,2,z+.192,.735,.636,.03,glow,0,true);
    b.box(0,2,z+.211,.039,.65,.023,trim);
    b.box(0,2,z+.213,.732,.038,.023,trim);
    b.box(.392,1.456,z+.213,.083,.091,.099,0xecc78a);
    b.box(.86,2.179,z+.113,.23,.391,.181,iron);
    b.box(.86,2.179,z+.223,.159,.229,.108,0xffde8a,0,true);
    b.light(.86,2.179,z+.337,1.7);
  }
  function flag(b,x,z,y){
    b.box(x,y-.7,z,.047,1.58,.045,0x715741);
    for(let i=0;i<13;i++){
      const t=y-i*.043;
      b.face(i%2?trim:0xbc3033,[[x,t-.043,z],[x+.879,t-.156,z+.202],[x+.879,t-.113,z+.202],[x,t,z]]);
    }
    b.face(0x263e6a,[[x,y-.302,z+.012],[x+.38,y-.35,z+.1],[x+.38,y-.048,z+.1],[x,y,z+.012]]);
    for(let j=0;j<3;j++)for(let i=0;i<4;i++){
      const px=x+.05+.085*i,py=y-.064-j*.09-.011*i,pz=z+.03+.02*i;
      b.face(trim,[[px-.019,py-.013,pz],[px+.019,py-.013,pz],[px,py+.02,pz]]);
    }
  }
  // Maine siding palettes: wall, shutters and posts, front door.
  // Palette 0 keeps the original colour of each floor plan.
  const palettes=[null,
    [0xe6e3d8,0x27322d,0x8a2a24],[0x8c3a32,0xe5dcc8,0x2e3a33],[0x5f7389,0x2a303e,0xb38a33],
    [0xd6c07f,0x3b495b,0x37506b],[0x8b7b69,0x4e302a,0x6d2a26],[0x4f6a56,0xe2d8c2,0x9c3828],
    [0xa7aba9,0x772c2b,0x263548]];
  const bulbColors=[0xff3b2f,0x35e06a,0x3d7bff,0xffb43a,0xff5fd2];
  // One holiday bulb: an unlit socket and a self-lit, slightly HDR glass bead.
  function bulb(b,x,y,z,col){
    b.box(x,y+.035,z,.045,.04,.045,0x1d2a22);
    b.face(col,[[x-.032,y-.06,z+.026],[x+.032,y-.06,z+.026],[x+.032,y+.02,z+.026],[x-.032,y+.02,z+.026]],true,1.9);
    b.face(col,[[x+.032,y-.06,z+.026],[x+.032,y-.06,z-.026],[x+.032,y+.02,z-.026],[x+.032,y+.02,z+.026]],true,1.5);
    b.face(col,[[x-.032,y-.06,z-.026],[x-.032,y-.06,z+.026],[x-.032,y+.02,z+.026],[x-.032,y+.02,z-.026]],true,1.5);
    b.face(col,[[x-.032,y-.06,z+.026],[x-.032,y-.06,z-.026],[x+.032,y-.06,z-.026],[x+.032,y-.06,z+.026]],true,1.7);
  }
  // A light string sagging between hooks along local X.
  function lightString(b,x0,x1,y,z,scheme,step=.31){
    const n=Math.max(2,Math.round((x1-x0)/step)),hook=Math.max(1,Math.round(1.24/step));
    for(let i=0;i<=n;i++){
      const x=x0+(x1-x0)*i/n,t=(i%hook)/hook,sag=.085*4*t*(1-t);
      if(i<n){
        const xn=x0+(x1-x0)*(i+1)/n,tn=((i+1)%hook)/hook,sn=.085*4*tn*(1-tn)*((i+1)%hook?1:0);
        b.beam(x,y-sag,xn,y-sn,z,.018,.018,0x1d2a22);
      }
      const col=scheme===1?bulbColors[(i*3+Math.floor(i/5))%bulbColors.length]:scheme===2?0xffcf86:(i%3?0xdcecff:0x5d8dff);
      bulb(b,x,y-sag-.03,z+.01,col);
    }
  }
  function wreath(b,y,z){
    for(let i=0;i<14;i++){
      const a=i*PI/7,r=.235;
      b.box(Math.cos(a)*r,y+Math.sin(a)*r,z,.15,.15,.07,i%2?0x24462c:0x2f5a37,a);
      if(i%3===0)b.box(Math.cos(a)*r*1.05,y+Math.sin(a)*r*1.05+.05,z+.03,.07,.035,.05,snow);
      if(i%4===1)b.face(0xd2232a,[[Math.cos(a)*r-.025,y+Math.sin(a)*r-.025,z+.04],[Math.cos(a)*r+.025,y+Math.sin(a)*r-.025,z+.04],[Math.cos(a)*r+.025,y+Math.sin(a)*r+.025,z+.04],[Math.cos(a)*r-.025,y+Math.sin(a)*r+.025,z+.04]]);
    }
    b.box(0,y-.25,z+.04,.16,.1,.04,0xc21d26);
    for(const s of [-1,1])b.beam(0,y-.27,s*.07,y-.43,z+.045,.05,.03,0xc21d26);
  }
  // Local position of the chimney crown for smoke.
  function chimneyTop(variant=0){
    const v=((variant|0)%4+4)%4,high=v===1||v===3,eave=high?6.24:3.64,rise=[3.09,2.27,2.52,2.85][v];
    return [v===1?4.37:-4.15,eave+rise+1.2,-.93];
  }
  const mixHex=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getHex();
  function house(variant=0,look=0){
    const v=((variant|0)%4+4)%4,pal=palettes[(look|0)%palettes.length],deco=Math.floor((look|0)/palettes.length)%4;
    return model('house-'+v+'-'+look,b=>{
      const wall=pal?pal[0]:[0x71899a,0xe2d6be,0x829181,0xb6936c][v];
      const accent=pal?pal[1]:[0x384e62,0x85423c,0x37534f,0x543b32][v];
      const high=v===1||v===3, eave=high?6.24:3.64,rise=[3.09,2.27,2.52,2.85][v];
      const kind=(look|0)%palettes.length,skin=kind?[,'stucco','brick','paint','paint','shake','paint','pale'][kind]:['paint','stucco','paint','shake'][v];
      const own=skin==='brick'||skin==='pale'||skin==='shake'; // layers with a colour of their own
      const tint=own?(skin==='shake'?mixHex(wall,0xffffff,.55):0xffffff):wall;
      // Some tall homes stand on a ground floor of brick or stone.
      const foot=high&&skin==='paint'?(kind===3?'stone':'brick'):skin,split=foot===skin?0:3.32;
      clad(b,'stone',()=>b.box(0,.305,0,10.05,.64,8.06,0xffffff));
      if(split){clad(b,foot,()=>b.box(0,(split+.5)*.5,0,10,split-.5,8,0xffffff));clad(b,skin,()=>b.box(0,(eave+split)*.5,0,10,eave-split,8,tint));}
      else clad(b,skin,()=>b.box(0,(eave+.5)*.5,0,10,eave-.5,8,tint));
      for(let i=0;i<4;i++){
        const side=i%2, wid=side?8:10, z=side?5:4;
        b.local(0,0,i*PI/2,()=>{
          if(split)b.box(0,split,z+.05,wid+.1,.17,.16,trim);
          // Boards end in white posts, masonry in quoins.
          if(skin==='paint'||skin==='shake')for(const s of [-1,1])b.box(s*(wid/2-.094),(eave+Math.max(.475,split))/2,z+.033,.177,eave-Math.max(.475,split),.077,trim);
          if(foot!=='paint'&&foot!=='shake')for(const s of [-1,1])for(let y=.86,q=0;y<(split||eave)-.2;y+=.36,q++)
            b.box(s*(wid/2-(q%2?.13:.2)),y,z+.02,q%2?.26:.4,.31,.07,foot==='stucco'?0xc9bda6:foot==='pale'?0xf1ebdf:0xb9ad98);
          // Snow piled up between the doors and the corners.
          if(side)drift(b,-4.4,4.4,z,(i===1)===(v%2===0)?1.05:.62,i+v+kind);
          else if(i===2)for(const s of [-1,1])drift(b,s>0?1.3:-5.3,s>0?5.3:-1.3,z,.86,s+v+kind);
          else{const p=[3.98,9.233,2.508,6.712][v]/2+.25;for(const s of [-1,1])if(5.2-p>1&&!(v===2&&s>0))drift(b,s>0?p:-5.2,s>0?5.2:-p,z,.6,s*2+v+kind);}
          b.box(0,eave-.168,z+.044,wid,.223,.126,trim);
          b.box(0,.56,z+.024,wid,.136,.099,trim);
          for(const s of [-1,1]){
            if(v===2&&i===0&&s===1)continue;
            const wx=s*(side?2.16:3.06);
            glass(b,wx,1.92,z,side?1.085:1.415,1.399,((i*3+s+v+5)%4!==0),accent,!side);
            if(high)glass(b,wx,4.745,z,1.146,1.295,(v+s+i)%3!==0,accent,!side);
          }
          if(!side&&high)glass(b,0,4.745,z,.978,1.295,i===0,accent);
          if(side){
            if(high){
              b.box(0,eave+.795,z+.047,1.051,.586,.096,accent);
              for(let k=0;k<4;k++)b.box(0,eave+.593+k*.141,z+.126,1.098,.041,.087,trim);
            }else glass(b,0,eave+.825,z,.911,1.021,i===1,accent);
          }
          if(i===2){door(b,z,accent);b.box(0,.263,z+.401,1.91,.488,.855,ice);}
        });
      }
      gable(b,10,8,eave,rise,tint,.355,skin);
      chimney(b,v===1?4.37:-4.15,-.93,eave+rise+.991);
      if(v===0||v===3)for(const s of [-1,1]){
        const x=s*2.559, yy=eave+rise*.368;
        clad(b,skin,()=>b.box(x,yy+.532,2.194,1.703,1.615,1.742,tint));
        b.local(x,2.194,PI/2,()=>gable(b,1.742,1.703,yy+1.338,.695,tint,.15,skin));
        glass(b,x,yy+.721,3.064,.884,.905,s>0,accent);
      }
      if(v===2){
        clad(b,skin,()=>b.box(2.94,1.983,3.55,3.373,3.266,2.5,tint));
        b.local(2.94,3.213,PI/2,()=>gable(b,3.174,3.373,3.613,1.47,tint,.25,skin));
        glass(b,2.94,1.922,4.8,1.775,1.395,true,accent,true);
        b.box(2.94,3.965,4.822,.673,.337,.089,accent);
      }
      door(b,4,pal?pal[2]:v===0?0x9c3828:accent);
      const porchWidth=[3.98,9.233,2.508,6.712][v];
      porch(b,porchWidth,4,2.931,accent);
      if(deco){
        // Holiday decorations: a wreath, then light strings along the
        // front eave and the porch roof. Scheme 3 hangs only cool lights.
        wreath(b,2.02,4.25);
        const low=eave-rise*.355/4;
        lightString(b,-5.2,5.2,low-.19,4.44,deco===3?3:deco);
        if(deco!==3)lightString(b,-porchWidth/2-.1,porchWidth/2+.1,2.931-.2,5.49,deco,.27);
      }
      if(v!==2)flag(b,v===1?-4.46:v===3?-1.28:-1.86,5.2,2.61);
      for(let j=0;j<3;j++){
        const x=[-4.107,3.985,-3.18][j],z=v===2&&x>0?5.27:4.65;
        if(v===1||v===3&&j===2)continue;
        const r=.495+(j%2)*.12;
        b.drum(x,0,z,r*.82,r,.49,0x334a40,9,false);
        b.drum(x,.47,z,r+.046,r*.65,.22,snow,9);
      }
    });
  }
  // Log hut with the floor plan of house 0: round logs crossing at the corners,
  // a steep roof far over the walls, a stone chimney outside, firewood.
  function cabin(){
    return model('cabin',b=>{
      const white=trim;trim=0x8d765c;
      const log=0x6e5139,dark=0x54402f,cut=0xb08d62,eave=3.3,rise=3.35,rnd=i=>{const s=Math.sin(i*91.7+3.1)*4375.5;return s-Math.floor(s);};
      clad(b,'stone',()=>b.box(0,.27,0,10.3,.56,8.3,0xffffff));
      b.box(0,(eave+.45)/2,0,9.96,eave-.45,7.96,0x3d3027);
      // A log along local x: ten sides, its cut ends lighter.
      const trunk=(x0,x1,y,z,r,col,ends=true)=>{
        const n=10,p=(x,i)=>[x,y+r*Math.cos(i/n*2*PI),z+r*Math.sin(i/n*2*PI)],L=[],R=[];
        for(let i=0;i<n;i++){b.face(col,[p(x0,i+1),p(x1,i+1),p(x1,i),p(x0,i)]);L.push(p(x0,i));R.unshift(p(x1,i));}
        if(ends){b.face(cut,L);b.face(cut,R);}
      };
      for(let i=0;i<4;i++){
        const side=i%2,half=side?4:5,z=side?5:4;
        b.local(0,0,i*PI/2,()=>{
          for(let k=0,y=.7+(side?.155:0);y<eave+.05;y+=.31,k++){
            const col=mixHex(log,k%3?dark:0x8a6a4c,.15+.5*rnd(i*31+k)),r=.172+.014*rnd(k*7+i);
            const gaps=!side&&i===0||i===2?[[-.72,.72]]:[];
            let from=-half-.38;for(const [g0,g1] of gaps)if(y<2.75){trunk(from,g0,y,z,r,col);from=g1;}
            trunk(from,half+.38,y,z,r,col);
          }
          if(side)drift(b,-4.3,4.3,z+.12,i===1?.62:1.05,i*2.3);
          else if(i===2)for(const s of [-1,1])drift(b,s>0?1.3:-5.3,s>0?5.3:-1.3,z+.12,.9,s+4);
          for(const s of [-1,1]){
            if(side&&i===3&&s>0)continue; // the chimney stands here
            const wx=s*(side?2.16:3.06),w=side?1.02:1.3;
            b.box(wx,1.95,z+.12,w+.34,1.5,.2,dark);
            glass(b,wx,1.95,z+.16,w,1.18,false,0x4a5a46,!side);
          }
          if(i===2){door(b,z+.12,0x5a3a26);b.box(0,.263,z+.45,1.91,.488,.855,ice);}
        });
      }
      // Gable ends of upright boards with a small window; purlins stick out.
      gable(b,10,8,eave,rise,0xb39b80,.82,'planks');
      for(const s of [-1,1])b.local(0,0,s*PI/2,()=>{
        for(let k=-9;k<=9;k++){const x=k*.42,h=rise*(1-Math.abs(x)/4);if(h>.3)b.box(x,eave+h/2-.05,5.02,.055,h,.05,dark);}
        if(s>0)glass(b,0,eave+1.1,5.02,.8,.8,false,dark);
        for(const [x,y] of [[-3.7,eave+.12],[-1.9,eave+1.6],[1.9,eave+1.6],[3.7,eave+.12],[0,eave+rise-.2]])b.local(x,5.35,PI/2,()=>trunk(-.45,.45,y,0,.12,log));
      });
      // Chimney of field stones against the west gable.
      clad(b,'stone',()=>{b.box(-5.5,1.6,-.6,1.05,3.2,1.75,0xffffff);b.box(-5.45,3.6,-.6,.95,1,1.3,0xffffff);b.box(-5.45,5.4,-.6,.82,3.6,.92,0xffffff);});
      b.box(-5.45,7.2,-.6,1,.14,1.1,0x7d766c);b.box(-5.45,7.31,-.6,.98,.1,1.06,snow);b.box(-5.45,7.42,-.6,.4,.2,.45,0x2b2724);
      door(b,4.12,0x6b2f22);
      porch(b,3.98,4,2.931,0x5d4633);
      // Stag's skull over the door, snowshoes and a lantern beside it.
      b.box(0,2.83,4.25,.16,.26,.12,0xd9d0bc);for(const s of [-1,1]){b.beam(s*.06,2.9,s*.36,3.12,4.27,.035,.035,0xc9bda2);b.beam(s*.36,3.12,s*.44,3.4,4.27,.03,.03,0xc9bda2);b.beam(s*.22,3.02,s*.2,3.3,4.27,.028,.028,0xc9bda2);}
      for(const s of [0,1])b.local(-1.36+s*.3,4.3,0,()=>{b.beam(-.1,1,-.13,1.9,0,.03,.04,0x9a7446);b.beam(.1,1,.13,1.9,0,.03,.04,0x9a7446);b.beam(-.13,1.9,.13,1.9,0,.04,.04,0x9a7446);b.beam(-.1,1,.1,1,0,.04,.04,0x9a7446);for(let k=0;k<4;k++)b.beam(-.11,1.15+k*.2,.11,1.15+k*.2,0,.02,.02,0xcbb58c);});
      // Firewood along the east wall under the eaves, in rounds and halves.
      b.local(5.55,-.4,PI/2,()=>{
        for(const s of [-1,1])b.box(s*2.08,.78,.45,.09,1.5,.8,dark);
        b.box(0,.08,.45,4.2,.1,.8,dark);
        for(let r=0;r<8;r++)for(let k=0;k<22;k++){
          const q=.082+.02*rnd(r*37+k),x=-1.93+k*.184+(r%2)*.08,y=.21+r*.155,c=mixHex(0x8a6a48,0x5d4633,rnd(k*5+r*11)),n=7;if(x>1.98)continue;
          const ring=[],z=.8+.1*rnd(k*3+r*17);for(let i=0;i<n;i++)ring.push([x+q*Math.cos(i/n*2*PI),y+q*Math.sin(i/n*2*PI),z]);
          b.face(mixHex(cut,0x8f6d47,rnd(r*13+k*7)),ring);
          for(let i=0;i<n;i++){const [ax,ay]=ring[i],[bx,by]=ring[(i+1)%n];b.face(c,[[ax,ay,z],[ax,ay,.1],[bx,by,.1],[bx,by,z]]);}
        }
        b.box(0,1.5,.47,4.3,.1,.95,snow,.06);
      });
      // Chopping block with the axe's notch, split pieces around it.
      b.drum(-3.4,0,7.6,.32,.3,.46,0x6b5038,11);b.drum(-3.4,.46,7.6,.29,.27,.03,cut,11);
      for(let k=0;k<6;k++)b.local(-3.4+Math.cos(k*1.9)*.75,7.6+Math.sin(k*1.9)*.62,k*1.3,()=>b.box(0,.09,0,.42,.14,.15,k%2?cut:0x8a6a48,.3));
      trim=white;
    });
  }
  function barn(){
    return model('barn',b=>{
      const red=0x9c362f,shadow=0x672622;
      clad(b,'stone',()=>b.box(0,.222,0,12.12,.445,15.1,0xffffff));
      clad(b,'paint',()=>b.box(0,2.38,0,12,4.27,15,red));
      // Gambrel end walls, sliding carriage doors, and a hayloft.
      for(const s of [-1,1]){
        b.local(0,7.5*s,s===1?0:PI,()=>{
          b.face(red,[[-6,4.5,0],[6,4.5,0],[3.93,8.35,0],[0,9.829,0],[-3.93,8.35,0]]);
          for(let i=-16;i<=16;i++){
            const x=i*.35, a=Math.abs(x);
            const top=a<3.93?9.806-a*.377:8.31-(a-3.93)*1.86;
            b.face(shadow,[[x,.37,.017],[x+.035,.37,.017],[x+.035,top,.017],[x,top,.017]]);
          }
          for(const k of [-1,1]){
            b.box(k*5.91,2.46,.068,.206,4.29,.155,trim);
            b.beam(k*6,4.565,k*3.93,8.35,.116,.212,.155,trim);
            b.beam(k*3.93,8.35,0,9.829,.115,.213,.155,trim);
            b.box(k*1.254,2.165,.123,2.502,4.21,.154,shadow);
            b.box(k*1.254,2.165,.207,2.255,3.985,.078,red);
            for(const sign of [-1,1]){
              const x=k*1.254;
              b.box(x+sign*1.149,2.165,.279,.155,4.064,.113,trim);
              b.box(x,2.165+sign*1.946,.279,2.333,.157,.111,trim);
              b.beam(x-1.11,2.165+sign*1.936,x+1.11,2.165-sign*1.936,.274,.18,.134,trim);
            }
            b.box(k*.294,1.77,.388,.096,.406,.115,iron);
            glass(b,k*4.235,2.54,0,1.236,1.486,s===1,wood);
          }
          b.box(0,4.43,.178,10.52,.184,.221,trim);
          b.box(0,4.581,.195,10.5,.157,.235,snow);
          b.box(0,6.48,.083,2.476,2.39,.162,trim);
          b.box(0,6.48,.19,2.098,2.081,.084,shadow);
          for(const k of [-1,1])b.beam(-1,6.48+k,1,6.48-k,.255,.19,.114,trim);
          b.box(0,5.239,.224,2.658,.147,.46,snow);
          b.box(0,4.942,.409,.473,.167,.415,iron);
          b.box(0,4.815,.409,.329,.128,.267,glow,0,true);
          b.light(0,4.774,.54,2.25);
          glass(b,0,8.493,0,.948,.717,true,wood);
        });
        b.local(6*s,0,PI*s/2,()=>{
          for(let i=-20;i<=20;i++)b.box(.35*i,2.438,.016,.047,4.088,.065,0xb64436);
          for(let i=-2;i<=2;i++)glass(b,i*2.85,2.72,.035,1.412,1.367,i%2===0,wood);
          b.box(0,4.29,.073,15.21,.206,.175,trim);
          b.box(0,.477,.051,15.168,.181,.146,trim);
        });
      }
      b.local(0,0,PI/2,()=>{
        const profile=[[-6.34,3.897],[-3.93,8.35],[0,9.829],[3.93,8.35],[6.34,3.897]];
        for(let i=1;i<profile.length;i++)slope(b,15.86,...profile[i-1],...profile[i]);
        b.box(0,10.023,0,15.916,.194,.382,snow);
      });
      b.box(0,10.434,0,1.82,1.756,1.82,trim);
      for(let i=0;i<4;i++)b.local(0,0,i*PI/2,()=>{
        b.box(0,10.68,.928,1.401,.777,.076,shadow);
        for(let j=0;j<4;j++)b.box(0,10.41+j*.173,.983,1.4,.077,.037,trim);
      });
      b.local(0,0,PI/4,()=>{
        b.drum(0,11.284,0,1.73,.125,1.057,iron,4);
        b.drum(0,11.48,0,1.724,.132,1.051,snow,4);
      });
      b.drum(0,12.41,0,.05,.05,1.041,iron,8);
      b.box(0,13.19,0,1.015,.057,.063,iron);
      b.face(iron,[[.217,13.19,0],[.566,13.002,0],[.566,13.379,0]]);
    });
  }
  function silo(){
    return model('silo',b=>{
      b.drum(0,0,0,2.04,2.04,.59,0x888788,24);
      b.drum(0,.45,0,1.96,1.96,11.6,0xa6a7a4,24);
      for(let i=0;i<18;i++)b.drum(0,.57+.668*i,0,1.994,1.994,.075,0x67696a,24,false);
      b.drum(0,11.935,0,2.102,2.054,.253,iron,24);
      for(let i=0;i<7;i++){
        const a=i*PI/14,c=(i+1)*PI/14;
        b.drum(0,12.18+1.78*Math.sin(a),0,2.102*Math.cos(a),2.102*Math.cos(c),1.78*(Math.sin(c)-Math.sin(a)),snow,24,false);
      }
      b.drum(0,13.86,0,.428,.428,.535,iron,12);
      b.drum(0,14.375,0,.527,.12,.246,snow);
      b.box(0,1.36,1.965,1.176,2.481,.22,iron);
      b.box(0,1.35,2.09,.963,2.26,.115,0x5d696f);
      b.box(0,2.612,2.062,1.433,.118,.673,snow);
      b.local(0,0,.915,()=>{
        for(const s of [-1,1])b.box(s*.278,6.364,2.059,.063,12.444,.074,iron);
        for(let i=0;i<34;i++)b.box(0,.34+i*.362,2.046,.598,.045,.069,iron);
      });
    });
  }
  function mailbox(){
    return model('mailbox',b=>{
      b.box(0,.626,0,.125,1.251,.128,wood);
      b.box(0,1.041,.149,.143,.087,.687,wood);
      b.local(0,0,PI/2,()=>b.beam(0,.686,-.327,1.039,0,.091,.101,wood));
      b.box(0,1.229,.203,.342,.274,.575,0x27405a);
      b.box(0,1.385,.203,.311,.118,.574,0x27405a);
      b.box(0,1.461,.203,.361,.114,.613,snow);
      b.box(0,1.249,.493,.26,.201,.026,iron);
      b.box(.193,1.425,.306,.045,.397,.043,0xc5271c);
      b.box(.193,1.588,.236,.047,.105,.177,0xdc3922);
      b.drum(0,0,0,.325,.103,.154,snow,7);
    });
  }
  function fence(length=4){
    const l=Math.max(.2,Number(length));
    return model('fence-'+l,b=>{
      const count=Math.max(1,Math.round(l/2.5));
      for(let i=0;i<=count;i++){
        const x=(l-.143)*(i/count-.5);
        b.box(x,.639,0,.143,1.278,.14,0x72594b);
        b.box(x,1.299,0,.188,.107,.188,snow);
      }
      for(const y of [.435,.979]){
        b.box(0,y,.051,l,.156,.085,0x917563);
        b.box(0,y+.105,.051,l,.069,.112,snow);
      }
    });
  }
  function streetLamp(){
    return model('street-lamp',b=>{
      const iron=0x7d868c;b.clad=CLAD.metal;
      // Foot plate with bolts, the hatch for the wiring, clamps, the photocell.
      b.box(0,.03,0,.62,.06,.62,0x5f666b);for(const s of [-1,1])for(const t of [-1,1])b.drum(s*.24,.05,t*.24,.035,.035,.09,0x4c5358,6);
      b.box(0,1.12,.125,.13,.34,.03,0x6d767c);b.box(0,1.12,.142,.02,.05,.02,0x33383c);
      for(const y of [2.6,5.62])b.drum(0,y,0,y<3?.112:.088,y<3?.112:.088,.07,0x596066,10);
      b.drum(0,6.86,1.45,.06,.05,.11,0x3c4247,8);b.box(0,6.6,1.2,.16,.12,.12,0x596066);
      b.drum(0,0,0,.254,.198,.727,iron,10);
      b.drum(0,.71,0,.128,.071,5.395,iron,10);
      b.drum(0,.733,0,.226,.221,.095,0x6a6860,10);
      b.drum(0,5.87,0,.111,.111,.296,0x5a5a55,10);
      b.local(0,0,-PI/2,()=>{
        b.beam(0,6.096,1.384,6.67,0,.102,.116,iron);
        b.beam(0,5.68,.841,6.446,0,.058,.075,iron);
        b.beam(0,6.168,1.39,6.742,0,.051,.131,snow);
      });
      b.box(0,6.664,1.682,.436,.152,.94,iron);
      b.box(0,6.791,1.682,.439,.124,.945,snow);
      b.box(0,6.542,1.703,.36,.15,.741,0xffd393,0,true);
      b.light(0,6.461,1.724,4.93);
    });
  }
  // Plain wall block for the shops (places.js), with snow at its foot.
  function block(w,h,d,skin,col,gaps=[]){
    return model(['block',w,h,d,skin,col].join('-'),b=>{
      clad(b,skin,()=>b.box(0,h/2,0,w,h,d,col));
      b.local(0,0,0,()=>{for(const s of [-1,1])b.local(0,0,s*PI/2,()=>drift(b,-d/2-.2,d/2+.2,w/2,.9,s+w));b.local(0,0,PI,()=>drift(b,-w/2-.2,w/2+.2,d/2,.8,h));});
    });
  }
  window.Buildings={solidMat,litMat,deadMat,cabin,block,house,barn,silo,mailbox,fence,streetLamp,chimneyTop,palettes:palettes.length};
})();
