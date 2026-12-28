/* Oak County survey. Coordinates are metres east/south of Pinebrook. */
(() => {
  'use strict';
  const SIZE=WORLD.size, OX=WORLD.fx, OZ=WORLD.fz, EX=OX+SIZE, EZ=OZ+SIZE, TAU=2*Math.PI;
  const dark='#09141f', amber='#ffb659', gold='#ffda65', blue='#49acff';
  function disk(c,x,y,r,fill,line=null,w=1){
    c.beginPath();c.arc(x,y,r,0,TAU);
    if(fill){c.fillStyle=fill;c.fill();}
    if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke();}
  }
  function text(c,label,x,y,size,color,weight=700,outline=4){
    c.font=weight+' '+size+'px Arial, sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    if(outline){c.strokeStyle='#071522d9';c.lineWidth=outline;c.lineJoin='round';c.strokeText(label,x,y);}
    c.fillStyle=color;c.fillText(label,x,y);
  }
  function pathLine(c,pts,width,col){
    c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.strokeStyle=col;c.lineWidth=width;c.stroke();
  }
  function diamond(c,x,y,r,fill,line,w){
    c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke();}
  }
  // Sample the actual snow-free height field once. Bilinear interpolation
  // supplies local slope for shaded relief and uniform-width index contours.
  function relief(c){
    const step=4,n=SIZE/step+1,grid=new Float32Array(n*n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)
      grid[j*n+i]=baseY(i*step+OX,j*step+OZ);
    const img=c.createImageData(SIZE,SIZE),pixels=img.data;
    let seed=1199;
    for(let j=0;j<SIZE;j++){
      const row=Math.floor(j/step)*n, t=(j%step)/step;
      for(let i=0;i<SIZE;i++){
        const a=row+Math.floor(i/step),u=(i%step)/step;
        const h0=grid[a],h1=grid[a+1],h2=grid[a+n],h3=grid[a+n+1];
        const dy=h2-h0+u*(h3-h1-h2+h0),dx=h1-h0+t*(h3-h2-h1+h0);
        const h=h0+u*(h1-h0)+t*dy,level=Math.round(h/1.5);
        const slope=Math.sqrt(dx*dx+dy*dy)/step;
        const contour=slope<.008?0:Math.max(0,1-Math.abs(h-level*1.5)/(slope*1.12));
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const shade=Math.min(18,h*.93)+(dx+dy)*4+((seed>>>25)/128-.5)*5;
        const idx=(j*SIZE+i)*4,line=contour*(level%4===0?36:20);
        pixels[idx]=22+shade*.85+line*.82;
        pixels[idx+1]=41+shade+line;
        pixels[idx+2]=56+shade+line;
        pixels[idx+3]=255;
      }
    }
    c.putImageData(img,0,0);
  }
  function drawTerrain(county){
    const sheet=document.createElement('canvas');sheet.width=sheet.height=SIZE;
    const c=sheet.getContext('2d',{alpha:false});
    relief(c);
    c.translate(-OX,-OZ);
    for(const block of county.blocks.values())for(const f of block.flora){
      if(!isTree(f.type))continue;
      disk(c,f.x,f.z,f.s*5.5,'#0b292963');
      disk(c,f.x-.5,f.z-.5,f.s*2.35,'#52786767');
    }
    // Trace river banks and coastline from the same functions as the world.
    const left=[],right=[],beach=[];
    for(let z=OZ;z<=EZ;z+=2){
      left.push(river(z)-widthRiver(z),z);
      right.push(river(z)+widthRiver(z),z);
      beach.push(east(z),z);
    }
    for(const edge of [left,right,beach]){
      pathLine(c,edge,15,'#36545e');pathLine(c,edge,8,'#467280');
      pathLine(c,edge,3.8,'#74bfd0');
    }
    c.beginPath();
    for(let j=0;j<left.length;j+=2)c.lineTo(left[j],left[j+1]);
    for(let j=right.length-2;j>=0;j-=2)c.lineTo(right[j],right[j+1]);
    c.closePath();c.fillStyle='#17576f';c.fill();
    c.beginPath();
    for(let j=0;j<beach.length;j+=2)c.lineTo(beach[j],beach[j+1]);
    c.lineTo(EX,EZ);c.lineTo(EX,OZ);c.closePath();
    const sea=c.createLinearGradient(501,0,EX,0);
    sea.addColorStop(0,'#1c6580');sea.addColorStop(1,'#0b344b');
    c.fillStyle=sea;c.fill();
    for(let j=1;j<=6;j++){
      const off=beach.map((v,k)=>k%2?v:v+j*j*2.5);
      pathLine(c,off,1.3,'#83deef3b');
    }
    for(const edge of [left,right,beach])pathLine(c,edge,1.3,'#8bd5de');
    { // Moose Lake with its island, and the old railway.
     const ring=(cx,cz,d)=>{const q=[];for(let k=0;k<=48;k++){const a=k*TAU/48;let r=4;while(r<140&&d(cx+Math.cos(a)*r,cz+Math.sin(a)*r))r+=1.5;q.push(cx+Math.cos(a)*r,cz+Math.sin(a)*r);}return q;};
     const shore=ring(LAKE.x,LAKE.z-20,(x,z)=>lakeDist(x,z)<0||Math.hypot(x-LAKE.ix,z-LAKE.iz)<LAKE.ir+1);
     c.beginPath();for(let k=0;k<shore.length;k+=2)c[k?'lineTo':'moveTo'](shore[k],shore[k+1]);c.fillStyle='#3d7286';c.fill();
     pathLine(c,shore,1.6,'#8bd5de');disk(c,LAKE.ix,LAKE.iz,LAKE.ir,'#2c4a45','#8bd5de');
     const rail=RAIL.filter(p=>p.x>WORLD.x0&&p.z>WORLD.z0).flatMap(p=>[p.x,p.z]);
     pathLine(c,rail,3.4,'#0a1a2c');c.setLineDash([4,4]);pathLine(c,rail,2.6,'#93a3ad');c.setLineDash([]);
    }
    // Road casings first so intersections remain open.
    const chain=r=>r.path.flat(),wide=r=>r.cls===1?2.3:r.cls===2?.55:r.cls===3?.62:1;
    for(const a of Roads.areas)if(a.hw>10){c.fillStyle='#526575';c.fillRect(a.x-a.hw,a.z-a.hd,2*a.hw,2*a.hd);}
    for(const [w,col] of [[13,'#0a1a2c'],[10.5,'#78929d'],[8.3,'#526575']])
      for(const r of Roads.list)if(r.cls!==2)pathLine(c,chain(r),w*wide(r),r.cls===1&&col==='#526575'?'#6c5a48':col);
    c.setLineDash([6,7]);
    for(const r of Roads.list)pathLine(c,chain(r),r.cls===2?2.4:.98,r.cls===1||r.cls===3?'#ffc46a':r.cls===2?'#9fb3a7':'#a4b7c8b3');
    c.setLineDash([]);
    for(const {z,hw} of bridges)for(const s of [-1,1]){
      const x=river(z);
      pathLine(c,[x-22,z+s*hw,x+22,z+s*hw],1.75,'#dfebee');
    }
    for(const [x,z,w,d,barn] of county.homes){
      c.fillStyle='#0a1a29';c.fillRect(x-w/2-1,z-d/2-1,w+2,d+2);
      c.fillStyle=barn?'#ceb590':'#a5bac6';c.fillRect(x-w/2,z-d/2,w,d);
      c.fillStyle=barn?'#8f7658':'#778997';
      if(barn){c.fillRect(x,z-d/2,w/2,d);disk(c,x+10,z-3,2.4,'#a2afb4',dark);}
      else c.fillRect(x-w/2,z,w,d/2);
    }
    c.fillStyle='#020d18aa';
    c.fillRect(OX,OZ,SIZE,WORLD.z0-OZ);c.fillRect(OX,WORLD.z1,SIZE,EZ-WORLD.z1);
    c.fillRect(OX,WORLD.z0,WORLD.x0-OX,WORLD.z1-WORLD.z0);
    c.setLineDash([7,8]);
    pathLine(c,[east(WORLD.z0),WORLD.z0,WORLD.x0,WORLD.z0,WORLD.x0,WORLD.z1,east(WORLD.z1),WORLD.z1],2.2,'#bbd6e19a');
    return sheet;
  }
  function labels(c){
    const unit=1024/SIZE;
    c.save();c.lineWidth=1;c.strokeStyle='#b1dcf027';
    c.beginPath();
    for(let i=1;i<10;i++){
      const x=Math.round(i*200*unit-512)+.5;
      c.moveTo(-512,x);c.lineTo(512,x);c.moveTo(x,-512);c.lineTo(x,512);
    }
    c.stroke();
    for(let i=0;i<10;i++){
      const offset=(i*200+100)*unit-512;
      text(c,String.fromCharCode(65+i),offset,-501.8,13,'#a7c3d5',600,0);
      text(c,''+(i+1),-502,offset,13,'#a7c3d5',600,0);
    }
    for(const [label,x,z,size,angle,col] of [
      ['NORTH RIDGE',-300,-440,17,0,'#b1d0c8'],
      ['SILVER PINES',-250,560,17,0,'#b1d0c8'],
      ['OAK COUNTY',-235,-70,16,0,'#edf2e8'],
      ['WEST COUNTY',-900,190,17,0,'#b1d0c8'],
      ['PINEBROOK',0,-112,18,0,'#f3f9ff'],
      ['EAST VALLEY',300,-380,15,0,'#cad9df'],
      ['ELK RIVER',210,150,13,Math.PI/2,'#83dff5'],
      ['CAPE HAVEN',508,-140,15,-Math.PI/2,'#ecf6fa'],
      ['OCEAN BEACH',528,150,12,-Math.PI/2,'#8cd8ec'],
      ['INTERSTATE 95',-985,-120,14,-Math.PI/2+.06,'#ffc46a'],
      ['ROUTE 9',-120,780,12,0,'#d5dfe6']
    ]){
      c.save();c.translate((x-OX)*unit-512,(z-OZ)*unit-512);c.rotate(angle);
      if('letterSpacing' in c)c.letterSpacing=label==='PINEBROOK'?'1px':'1.8px';
      text(c,label,0,0,size,col,700,5);c.restore();
    }
    // North arrow and metric reference.
    c.translate(-450,-440);
    disk(c,0,0,29,'#081622e8','#bbe4f274',1.25);
    text(c,'N',0,-11,15,'#dcf8ff');
    c.beginPath();c.moveTo(0,-2);c.lineTo(8,15);c.lineTo(0,11);c.lineTo(-8,15);c.closePath();c.fillStyle='#86e8fa';c.fill();
    c.restore();
    const x=-486,y=478;
    c.fillStyle='#0a1723bc';c.fillRect(x-9,y-29,200*unit+18,44);
    text(c,'200 m',x+unit*100,y-13,15,'#d7e5ef');
    pathLine(c,[x,y-4,x,y,x+200*unit,y,x+200*unit,y-4],2,'#edf8ff');
    pathLine(c,[x+unit*100,y-4,x+unit*100,y],2,'#edf8ff');
  }
  function dial(c,yaw){
    const fade=c.createRadialGradient(0,0,95,0,0,178);
    fade.addColorStop(0,'#08162600');fade.addColorStop(1,'#031022cc');
    disk(c,0,0,178,fade,'#c7e4ea9f',2);
    disk(c,0,0,151,null,'#c4e6f147',1.6);
    for(const r of [50,100])disk(c,0,0,r,null,'#a3dae434',1.5);
    c.save();c.rotate(yaw);
    for(let j=0;j<48;j++){
      if(j%12!==0)pathLine(c,[0,-171,0,j%3===0?-160:-166],j%3===0?2.3:1.55,j%3===0?'#d8e7edb5':'#c3d2e080');
      c.rotate(TAU/48);
    }
    c.restore();
    for(let j=0;j<4;j++){
      const a=yaw+j*Math.PI/2;
      text(c,'NOSW'[j],160*Math.sin(a),-160*Math.cos(a)+1,j===0?25:20,j===0?'#82f3ff':'#e2edf2',700,4);
    }
  }
  class CountyMap{
    // Fractions of the county sheet to world metres (clicks on the map).
    toWorld(u,v){return {x:OX+u*SIZE,z:OZ+v*SIZE};}
    constructor(county){
      this.county=county;this.sheet=null;this.overview=null;
    }
    // fleet: parked vehicles that can be entered, drawn as small squares.
    // horde: {x,z,count} of a marching horde (Horde.marker()), or null.
    draw(canvas,player,car,enemies,azimuth=0,large=false,target=null,fleet=[],horde=null,seen=null){
      if(!this.sheet)this.sheet=drawTerrain(this.county);
      const c=canvas.getContext('2d'),side=large?1024:360,half=side/2;
      const yaw=large?0:azimuth,s=Math.sin(yaw),co=Math.cos(yaw);
      const k=large?side/SIZE:150/64;
      const ox=large?OX+SIZE/2:player.x,oz=large?OZ+SIZE/2:player.z;
      const project=(p)=>{
        const x=(p.x-ox)*k,z=(p.z-oz)*k;
        return [co*x-s*z,s*x+co*z];
      };
      c.save();c.setTransform(canvas.width/side,0,0,canvas.height/side,0,0);
      c.clearRect(0,0,side,side);c.translate(half,half);
      c.lineJoin='round';
      if(large){
        if(!this.overview){
          const tile=this.overview=document.createElement('canvas');
          tile.width=tile.height=side;
          const g=tile.getContext('2d');g.drawImage(this.sheet,0,0,side,side);
          g.translate(half,half);labels(g);
        }
        c.drawImage(this.overview,-half,-half);
      }else{
        disk(c,0,0,179,dark);
        c.save();c.clip();c.rotate(yaw);c.scale(k,k);
        c.drawImage(this.sheet,OX-ox,OZ-oz);
        c.restore();
        dial(c,yaw);
      }
      const [px,py]=project(player);
      let tx,ty;
      if(target){
        [tx,ty]=project(target);
        const d=Math.hypot(tx-px,ty-py);
        if(!large&&d>136){tx*=136/d;ty*=136/d;}
        c.save();c.setLineDash([7,6]);
        pathLine(c,[px,py,tx,ty],2.2,'#ffd768bf');c.restore();
      }
      if(!large){
        c.save();c.rotate(yaw-(player.yaw||0));
        const grad=c.createLinearGradient(0,0,0,128);
        grad.addColorStop(0,'#6be4ed66');grad.addColorStop(1,'#72d5ff06');
        c.beginPath();c.moveTo(0,0);c.arc(0,0,128,Math.PI/2-.54,Math.PI/2+.54);c.closePath();
        c.fillStyle=grad;c.fill();c.restore();
      }
      // Consolidate neighbouring supply icons at county scale.
      const shown=[];
      for(const item of this.county.items){
        if(item.collected||item.home&&item.home!==this.county.openHouse)continue;
        const [x,y]=project(item);
        if(!large&&x*x+y*y>143*143)continue;
        if(large){
          if(shown.some(pt=>(pt[0]-x)**2+(pt[1]-y)**2<18**2))continue;
          shown.push([x,y]);
        }
        diamond(c,x,y,large?5.3:6.7,amber,dark,large?1.6:2);
      }
      // Landmarks: a name once seen (or spotted from the lookout), else a hint.
      // The bunker and the crash site are not hinted at.
      if(large)for(const [name,px0,pz0] of places){
        const known=!seen||seen.includes(name),[x,y]=project({x:px0,z:pz0});
        if(!known&&['Hunter Woods','Crash Site'].includes(name))continue;
        disk(c,x,y,known?6:12,known?'#ff8a4a':'#071522cc',known?dark:'#8fb4c6',2);
        text(c,known?name.toUpperCase():'?',x,known?y-19:y+1,known?15:16,known?'#ffd9a8':'#c9e2ee');
      }
      // Horde members as small dots, so forty of them read as one mass.
      for(const e of enemies){
        if(e.hp<=0)continue;
        const [x,y]=project(e);
        if(!large&&x*x+y*y>146*146)continue;
        if(e.horde){disk(c,x,y,large?2.6:4.6,'#ff5148');continue;}
        disk(c,x,y,large?7.5:12,'#ff553837');
        disk(c,x,y,large?4.7:7.8,'#ff5148','#350e17',large?1.5:2.1);
      }
      if(horde){
        let [x,y]=project(horde);const d=Math.hypot(x,y),pulse=.5+.5*Math.sin(performance.now()/180);
        if(!large&&d>128){
          // Off the radar: a red arc on the rim towards the horde.
          const a=Math.atan2(y,x);
          c.beginPath();c.arc(0,0,166,a-.32,a+.32);c.lineWidth=10;c.strokeStyle='rgba(255,70,55,'+(.45+.45*pulse)+')';c.stroke();
          c.beginPath();c.moveTo(Math.cos(a)*150,Math.sin(a)*150);
          c.lineTo(Math.cos(a-.09)*136,Math.sin(a-.09)*136);c.lineTo(Math.cos(a+.09)*136,Math.sin(a+.09)*136);
          c.closePath();c.fillStyle='#ff5148';c.fill();
        }else{
          disk(c,x,y,(large?16:24)+pulse*6,null,'rgba(255,70,55,'+(.4+.4*pulse)+')',large?2.5:3.5);
        }
      }
      for(const v of fleet){
        const [x,y]=project(v);
        if(!large&&x*x+y*y>140*140)continue;
        const r=large?3.4:5.2;
        c.fillStyle=dark;c.fillRect(x-r-1.6,y-r-1.6,2*r+3.2,2*r+3.2);
        c.fillStyle='#8fb4d6';c.fillRect(x-r,y-r,2*r,2*r);
      }
      if(car){
        let [x,y]=project(car),d=Math.hypot(x-px,y-py);
        if(large||d<147){
          if(d<26&&d>.1){
            x=px+(x-px)*26/d;y=py+(y-py)*26/d;
            pathLine(c,[x,y,px,py],2.5,blue);
          }
          if(d>.1){
            disk(c,x,y,large?13:14,blue,dark,2.5);
            c.fillStyle=dark;c.fillRect(x-8,y-1,16,6);
            c.beginPath();c.moveTo(x-7,y);c.lineTo(x-5,y-6);c.lineTo(x+5,y-6);c.lineTo(x+7,y);c.fill();
            c.fillStyle=blue;c.fillRect(x-4,y-4,8,3);
            c.fillStyle=dark;for(const sign of [-1,1])c.fillRect(x+sign*5-1.6,y+4,3.2,3);
          }else disk(c,px,py,large?19:22,blue,dark,2.5);
        }
      }
      if(target){
        diamond(c,tx,ty,large?14:15,gold,dark,3);
        diamond(c,tx,ty,large?7:8,dark);disk(c,tx,ty,2.45,gold);
      }
      c.save();c.translate(px,py);c.rotate(yaw-(player.yaw||0));
      if(large)c.scale(.86,.86);
      disk(c,0,0,19,'#52dce732');
      c.beginPath();c.moveTo(0,21);c.lineTo(-13,-12);c.lineTo(0,-6);c.lineTo(13,-12);c.closePath();
      c.fillStyle='#adf6ff';c.fill();c.lineWidth=3.3;c.strokeStyle=dark;c.stroke();
      c.restore();c.restore();
    }
  }
  window.CountyMap=CountyMap;
})();
