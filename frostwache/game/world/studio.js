'use strict';
// The studio's name before the title: BitCap. White drops on black that behave
// like something alive: one grows, parts, looks around with two eyes, jumps,
// dives and pushes the letters up; then it becomes the head of the capybara.
// Studio.play() → promise, once per visit; any key, click or button skips it.
// Studio.draw(ctx,w,h,t) paints one moment (seconds), Studio.LONG the length.
const Studio=(()=>{
 // Traced from the logo of the user, in a square of 1250.
 const D={"earL":"M453.1 345.0C458.6 333.3 464.8 321.5 467.7 317.2C475.4 305.9 487.2 297.7 502.0 293.4C510.2 291.1 509.9 292.2 505.3 280.4C488.9 238.8 461.1 226.6 434.1 249.1C404.5 273.8 397.3 298.2 413.4 319.2C421.0 329.2 445.9 350.4 450.0 350.4C450.3 350.4 451.8 348.0 453.1 345.0Z",
  "earR":"M801.9 346.6C817.7 336.0 833.5 319.6 837.7 309.3C845.0 291.4 837.1 271.6 814.8 251.8C803.4 241.7 795.7 238.1 785.5 238.1C765.9 238.2 751.6 252.0 739.4 282.4C735.9 291.4 735.9 291.3 739.5 292.3C758.0 297.4 766.8 302.8 776.3 314.7C779.5 318.7 785.0 329.2 791.1 342.7C793.9 348.9 794.7 350.4 795.6 350.4C795.9 350.4 798.8 348.7 801.9 346.6Z",
  "head":"M735.4 649.5C743.1 647.9 746.6 646.1 754.7 639.6C763.7 632.3 777.7 620.9 786.4 613.8C790.1 610.8 795.7 606.2 798.9 603.6C802.1 601.0 807.6 596.5 811.1 593.6C820.8 585.7 826.1 581.4 833.2 575.7C842.1 568.5 844.9 564.4 845.7 557.1C845.9 555.1 845.9 540.7 845.8 525.1L845.5 496.7L842.2 489.7C840.4 485.8 834.9 474.4 830.1 464.3C825.2 454.1 818.8 440.8 815.9 434.6C812.9 428.4 805.8 413.5 799.9 401.5C794.1 389.4 787.3 375.2 784.7 369.8C764.1 326.4 764.8 327.8 760.5 323.2C751.5 313.6 736.0 307.8 707.0 303.3C683.6 299.7 672.9 299.0 633.2 298.7C579.4 298.3 557.8 299.8 526.3 306.0C503.8 310.5 495.8 313.6 488.0 320.8C481.6 326.6 480.8 328.2 467.9 355.1C465.1 360.9 461.3 368.8 459.4 372.8C457.5 376.8 454.9 382.3 453.6 385.0C447.9 396.9 445.7 401.4 437.6 418.2C432.9 427.9 426.8 440.5 424.0 446.1C421.3 451.7 417.8 459.1 416.2 462.5C414.6 465.9 410.5 474.4 407.2 481.2C398.3 499.5 399.2 494.2 399.3 529.7C399.5 559.7 399.5 560.0 400.6 562.7C402.1 566.3 404.8 569.8 408.2 572.5C411.8 575.4 431.1 591.2 449.6 606.2C452.2 608.4 457.7 612.8 461.8 616.2C465.9 619.5 471.8 624.4 475.0 627.0C496.8 645.2 501.6 648.2 511.6 649.9C517.5 650.9 730.6 650.5 735.4 649.5Z",
  "muzzle":"M557.8 625.0C536.9 623.3 524.3 612.4 521.8 593.9C520.9 587.4 521.5 525.3 522.5 514.0C523.9 498.9 526.9 483.0 530.0 474.8C538.1 453.2 554.6 440.0 576.4 437.6C591.1 436.0 655.7 436.0 668.9 437.6C695.9 440.9 712.5 458.4 719.0 490.1C720.1 495.5 720.6 498.9 722.2 513.1C723.2 522.1 723.5 590.4 722.5 596.0C719.5 613.5 707.2 623.4 686.6 625.0C679.5 625.6 564.6 625.5 557.8 625.0Z",
  "eyeL":"M475.7 459.5C471.1 458.1 471.0 457.7 471.0 433.2C471.0 409.4 471.0 409.5 474.5 407.6C476.9 406.3 487.9 406.3 490.4 407.6C494.3 409.6 494.2 408.7 494.3 432.5C494.5 456.1 494.4 456.5 491.2 458.5C489.4 459.6 478.3 460.3 475.7 459.5Z",
  "eyeR":"M759.6 459.6C751.6 458.9 751.9 459.9 751.7 434.1C751.5 405.8 751.1 406.7 763.4 406.7C775.5 406.7 775.1 405.6 774.9 434.0L774.8 456.0L773.2 457.6C770.9 459.9 768.5 460.3 759.6 459.6Z",
  "nose":"M626.1 602.3C628.5 601.5 630.6 599.6 631.9 597.3C632.6 596.0 632.8 592.2 633.0 560.7L633.2 525.6L635.2 524.3C636.3 523.5 642.8 519.9 649.7 516.1C671.1 504.2 673.7 502.7 675.0 500.3C680.1 491.5 672.0 480.9 662.8 484.1C661.8 484.5 657.2 486.9 652.6 489.5C632.1 501.1 623.4 505.9 622.7 505.9C622.0 505.9 599.6 493.8 592.0 489.2C583.2 484.0 580.6 483.1 576.7 484.0C568.7 485.7 565.8 496.8 572.0 502.5C572.8 503.2 580.8 507.9 589.9 512.9C610.7 524.3 610.5 524.2 611.6 525.4C612.5 526.3 612.5 527.6 612.5 561.0C612.5 594.1 612.6 595.7 613.5 597.5C615.9 602.2 620.9 604.1 626.1 602.3Z",
  "dot":"M657.5 736.9C671.7 733.9 679.8 723.1 679.8 707.3C679.8 689.4 668.1 678.4 649.1 678.3C629.5 678.3 617.2 690.8 618.2 709.7C618.9 723.0 625.7 732.4 637.2 736.2C641.9 737.7 651.9 738.0 657.5 736.9Z",
  "B":"M577.7 847.6C598.2 842.9 609.8 827.4 609.7 804.9C609.6 785.4 598.5 769.8 580.8 764.2C577.8 763.3 577.5 762.5 579.7 761.5C590.4 757.1 599.1 745.6 601.3 732.8C605.7 707.8 591.4 687.8 564.7 681.9L559.0 680.6L490.8 680.5L422.6 680.3L421.1 681.8L419.7 683.2L419.7 764.2L419.7 845.2L420.9 846.6L422.1 848.0L484.8 848.3C561.9 848.7 573.3 848.6 577.7 847.6ZM482.5 814.5C481.1 814.0 481.0 813.2 481.0 799.6C481.0 786.7 481.0 786.0 481.9 785.5C483.3 784.8 526.7 784.8 531.5 785.5C540.4 786.9 544.9 791.7 545.0 799.9C545.0 806.6 541.4 811.6 535.1 813.8C532.5 814.6 484.4 815.3 482.5 814.5ZM481.8 747.0C480.7 746.2 480.3 724.2 481.4 723.1C482.2 722.3 525.5 722.3 528.6 723.1C534.3 724.7 538.0 729.4 537.9 735.1C537.9 741.7 534.0 745.9 526.7 747.1C521.9 747.9 482.9 747.8 481.8 747.0Z",
  "t":"M817.6 858.1C818.3 857.5 819.1 856.1 819.4 855.0C820.0 852.6 819.4 823.5 818.8 822.2C817.6 819.9 816.4 819.8 797.8 819.9C776.5 820.0 775.4 819.8 772.5 814.4C771.5 812.6 771.2 786.0 772.1 785.4C772.5 785.2 782.6 785.0 794.6 785.0L816.5 785.0L817.8 783.6C819.2 782.3 819.2 782.1 819.6 774.5C820.1 763.2 819.4 742.7 818.5 741.3C817.3 739.4 816.7 739.4 794.0 739.1L771.8 738.9L771.5 715.7C771.3 690.8 771.3 691.0 768.7 689.8C766.6 688.9 717.0 689.1 715.2 690.0C712.5 691.5 712.5 691.2 712.2 716.0L712.0 738.9L702.0 739.1C687.0 739.5 688.2 737.4 688.4 762.5L688.5 782.1L690.2 783.5L691.8 785.0L701.4 785.0C706.7 785.0 711.2 785.2 711.5 785.4C711.9 785.6 712.2 791.0 712.4 803.2C712.8 832.2 716.7 842.5 730.9 851.5C741.8 858.5 746.1 859.1 785.6 859.2L816.3 859.3L817.6 858.1Z",
  "i":"M675.0 857.8L676.6 856.3L676.7 804.1C676.9 745.1 677.1 749.1 673.1 747.7C669.7 746.6 625.1 747.1 623.3 748.3C620.4 750.2 620.5 747.9 620.6 804.5L620.8 856.3L622.4 857.8L624.0 859.3L648.7 859.3L673.3 859.3L675.0 857.8Z",
  "C":"M533.6 1030.5C535.7 1028.4 535.7 1029.5 533.3 1017.0C531.4 1006.7 529.7 995.6 529.0 989.4C528.7 987.0 528.4 985.9 527.5 985.0L526.4 983.9L490.1 983.9C468.1 983.9 452.1 983.6 449.5 983.3C436.3 981.7 428.7 975.3 426.3 963.8C425.2 958.3 425.6 935.2 426.8 930.8C429.6 920.8 436.0 914.7 446.4 912.2C449.4 911.5 455.1 911.4 493.9 911.1C542.7 910.8 540.2 911.0 541.1 907.7C541.9 905.1 541.6 867.0 540.8 865.6C539.2 862.6 541.6 862.7 485.9 862.7C433.3 862.8 427.3 862.9 418.2 864.8C392.5 870.0 373.6 889.0 367.8 915.5C365.0 928.2 365.1 970.7 367.9 984.8C373.0 1011.0 392.7 1028.3 421.4 1031.9C422.2 1032.0 447.4 1032.1 477.4 1032.1L531.9 1032.2L533.6 1030.5Z",
  "p":"M769.0 1070.9C771.3 1069.1 771.3 1069.4 771.5 1049.4L771.8 1030.5L799.9 1030.2C828.6 1029.9 829.9 1029.8 838.0 1027.7C859.5 1022.2 875.1 1006.0 879.8 984.4C881.1 978.4 881.7 950.7 880.7 942.3C877.5 914.8 859.2 896.3 831.3 892.4C826.6 891.8 817.7 891.6 770.8 891.6L715.8 891.6L714.5 892.8C713.7 893.4 713.0 894.8 712.7 895.9C712.5 897.0 712.3 934.1 712.2 982.7C712.2 1074.0 712.1 1069.6 714.6 1071.0C715.9 1071.8 768.1 1071.7 769.0 1070.9ZM770.9 983.3C769.7 982.6 769.5 939.5 770.7 938.5C772.2 937.4 806.1 938.0 809.2 939.3C818.1 943.0 822.1 949.5 822.1 960.7C822.1 974.4 815.6 981.8 802.1 983.3C796.3 984.0 772.1 984.0 770.9 983.3Z",
  "a":"M699.1 1031.2C701.9 1029.5 701.8 1030.2 701.6 983.4C701.4 935.9 701.5 937.9 698.2 927.5C692.5 910.0 678.8 898.2 658.8 893.8L652.7 892.5L607.7 892.3C558.2 892.1 560.6 891.9 559.0 895.1C557.7 897.6 557.9 930.7 559.2 932.9C560.7 935.4 561.9 935.5 584.4 935.3C635.4 934.9 639.2 935.4 641.5 943.0C642.6 946.7 644.7 946.5 613.9 946.5C577.4 946.5 571.8 947.1 561.5 952.2C546.7 959.5 540.0 971.6 540.0 991.1C540.1 1009.9 545.5 1021.4 557.5 1027.5C566.5 1032.2 564.2 1032.1 635.7 1032.1C696.2 1032.2 697.6 1032.2 699.1 1031.2ZM616.8 999.3C605.5 999.1 602.5 998.9 601.1 998.3C591.7 994.0 593.8 980.6 604.1 978.4C606.8 977.8 640.7 977.6 642.2 978.2C642.8 978.4 642.9 979.7 642.9 987.6C642.9 998.1 642.5 999.3 638.6 999.3C637.5 999.3 635.3 999.4 633.7 999.5C632.1 999.6 624.5 999.5 616.8 999.3Z"};
 const LONG=6.5,PI=Math.PI,cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mx=(a,b,k)=>a+(b-a)*k,seg=(t,a,b)=>cl((t-a)/(b-a));
 const io=k=>k*k*(3-2*k),out=k=>1-(1-k)**3,back=(k,s=1.9)=>k<=0?0:k>=1?1:1+(s+1)*(k-1)**3+s*(k-1)**2;
 const ring=(t,a,f=19,d=6.5)=>t<a?0:Math.exp(-d*(t-a))*Math.sin(f*(t-a)); // a wobble that dies away
 let shape=null;
 // ---------- Distance fields ----------
 function outline(d){ // the path as one polygon
  const n=d.match(/[MLC]|-?[\d.]+/g),P=[];let c='',i=0,x=0,y=0;
  while(i<n.length){if(/[MLC]/.test(n[i]))c=n[i++];
   if(c==='C'){const q=n.slice(i,i+6).map(Number);i+=6;for(let k=1;k<=8;k++){const t=k/8,u=1-t;P.push([u*u*u*x+3*u*u*t*q[0]+3*u*t*t*q[2]+t*t*t*q[4],u*u*u*y+3*u*u*t*q[1]+3*u*t*t*q[3]+t*t*t*q[5]]);}x=q[4];y=q[5];}
   else{x=+n[i++];y=+n[i++];P.push([x,y]);}}
  return P;
 }
 function field(d,pad=70,c=8){
  const P=outline(d),X=P.map(p=>p[0]),Y=P.map(p=>p[1]),x0=Math.min(...X)-pad,y0=Math.min(...Y)-pad,w=Math.ceil((Math.max(...X)+pad-x0)/c)+1,h=Math.ceil((Math.max(...Y)+pad-y0)/c)+1,F=new Float32Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=x0+i*c,y=y0+j*c;let m=1e9,inside=false;
   for(let a=0,b=P.length-1;a<P.length;b=a++){const [ax,ay]=P[a],[bx,by]=P[b],ex=bx-ax,ey=by-ay,l=ex*ex+ey*ey,k=l?cl(((x-ax)*ex+(y-ay)*ey)/l):0;m=Math.min(m,(ax+ex*k-x)**2+(ay+ey*k-y)**2);if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;}
   F[j*w+i]=(inside?-1:1)*Math.sqrt(m);}
  return (x,y)=>{const u=(x-x0)/c,v=(y-y0)/c,a=cl(u,0,w-1.001),b=cl(v,0,h-1.001),i=a|0,j=b|0,f=a-i,g=b-j,o=j*w+i;
   return mx(mx(F[o],F[o+1],f),mx(F[o+w],F[o+w+1],f),g)+Math.hypot(u-a,v-b)*c;};
 }
 function ready(){
  if(shape)return shape;const path={};for(const k in D)path[k]=new Path2D(D[k]);
  return shape={path,head:field(D.head),earL:field(D.earL),earR:field(D.earR)};
 }
 const drop=(x,y,rx,ry=rx,a=0)=>{const c=Math.cos(a),s=Math.sin(a);rx=Math.max(rx,1.5);ry=Math.max(ry,1.5);
  return (px,py)=>{px-=x;py-=y;const u=(px*c+py*s)/rx,v=(-px*s+py*c)/ry,k=Math.hypot(u,v),q=Math.hypot(u/rx,v/ry);return q<1e-6?-Math.min(rx,ry):k*(k-1)/q;};};
 // The eyes of the logo: upright, with round corners.
 const slit=(x,y,w,h,a=0)=>{const c=Math.cos(a),s=Math.sin(a),r=Math.min(w,h)*.5;
  return (px,py)=>{px-=x;py-=y;const u=Math.abs(px*c+py*s)-w+r,v=Math.abs(-px*s+py*c)-h+r;return Math.hypot(Math.max(u,0),Math.max(v,0))+Math.min(Math.max(u,v),0)-r;};};
 const melt=(a,b,k)=>{if(k<=.5)return Math.min(a,b);const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25;};
 // The outline of everything that has run together: marching squares.
 const X0=250,Y0=150,C=6,W=126,H=162,V=new Float32Array(W*H);
 function fluid(g,f){
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const v=f(X0+i*C,Y0+j*C);V[j*W+i]=v===0?1e-4:v;}
  const next=new Map(),at=e=>{const o=e>>1,i=o%W,j=(o-i)/W,q=e&1?o+W:o+1,k=V[o]/(V[o]-V[q]);return e&1?[X0+i*C,Y0+(j+k)*C]:[X0+(i+k)*C,Y0+j*C];};
  for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){
   const o=j*W+i,a=V[o]<0,b=V[o+1]<0,c=V[o+W+1]<0,d=V[o+W]<0;if(a===b&&b===c&&c===d)continue;
   const top=o*2,right=(o+1)*2+1,low=(o+W)*2,left=o*2+1,cross=[];
   // Going round the cell clockwise: out of the drop at one edge, in at another.
   for(const [e,p,q] of [[top,a,b],[right,b,c],[low,c,d],[left,d,a]])if(p!==q)cross.push([e,p]);
   for(let k=0;k<cross.length;k++)if(cross[k][1])next.set(cross[k][0],cross[(k+cross.length-1)%cross.length][0]);
  }
  g.beginPath();
  while(next.size){const s=next.keys().next().value,P=[];let e=s;while(next.has(e)){P.push(at(e));const n=next.get(e);next.delete(e);e=n;}
   if(P.length<3)continue;const m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];g.moveTo(...m(P[P.length-1],P[0]));for(let i=0;i<P.length;i++)g.quadraticCurveTo(...P[i],...m(P[i],P[(i+1)%P.length]));g.closePath();}
  g.fill();
 }
 // ---------- The little play ----------
 const LAND=3.3,HIT=[770,1000],HEAD=3.78;
 // A drop on its way: long in the direction it flies.
 const flight=(pos,u,r,gain)=>{const [x,y]=pos(u),[a,b]=pos(u+.01),vx=a-x,vy=b-y,s=1+Math.min(.62,Math.hypot(vx,vy)*gain);return drop(x,y,r*s,r/s**.8,Math.atan2(vy,vx));};
 function drops(t){ // [list of drops, how far they run together]
  if(t<.95){const g=back(seg(t,.1,.34),3)*13+45*back(seg(t,.42,.85),2.2),w=.10*Math.sin(t*21)*seg(t,.5,.7);return [[drop(625,560+6*Math.sin(t*9),g*(1+w),g*(1-w),.5)],0];}
  if(t<2.72){ // two of them, round each other, then eyes
   const s=back(seg(t,.95,1.25),1.4),a=-1.15+(2*PI+1.15)*io(seg(t,1,1.88)),R=mx(58,39,cl(s)),look=io(seg(t,2.12,2.3))-io(seg(t,2.46,2.6)),
    duck=io(seg(t,2.54,2.68)),shut=t<2.12?seg(t,1.94,2)*(1-seg(t,2.03,2.1)):0,big=1+.38*look,eye=io(seg(t,1.68,1.9))*(1-io(seg(t,2.56,2.7))),spin=Math.sin(PI*seg(t,1,1.88))*.24;
   return [[0,1].map(k=>{const c=k?1:-1,gap=(47+9*look+40*eye)*s,x=625-82*look+Math.cos(a)*gap*c,y=560-26*look+34*duck+Math.sin(a)*gap*c+(k?-9:5)*look*(1-eye);
    const o=drop(x,y,R*big*(1-spin)*(1+.2*duck+.25*shut),R*big*(1+spin+.1*look)*(1-.42*duck)*(1-.9*shut),spin?a:0);if(!eye)return o;
    const q=slit(x,y,23*big*(1+.25*shut),54*big*(1-.93*shut)*(1-.3*duck),a);return (u,v)=>mx(o(u,v),q(u,v),eye);}),34*(1-seg(t,1.5,1.9))];
  }
  if(t<LAND){ // the leap
   const pos=u=>[mx(625,HIT[0],u**.8),594-1244*u+1650*u*u];
   return [[0,1].map(k=>{const u=cl(seg(t,2.72+.05*(1-k),LAND)),far=47*(1-io(seg(u,.35,.95)));return flight(w=>{const [x,y]=pos(w);return [x+(k?far:-far),y];},u,mx(39,45,u),.02);}),46];
  }
  if(t<HEAD){ // off the ground again and up to where the head will be
   const u=seg(t,LAND+.05,HEAD+.12),flat=1-seg(t,LAND,LAND+.09);
   if(flat>0)return [[drop(HIT[0],HIT[1]+16,58*(1+.7*flat),58*(1-.62*flat))],0];
   return [[flight(w=>[mx(HIT[0],624,io(cl(w))),1000-1330*w+800*w*w],u,58,.018)],0];
  }
  return null;
 }
 function head(t,S){ // the drop swells into the head; ears and dot come out of it
  const m=io(seg(t,HEAD,HEAD+.3)),q=1+.13*ring(t,HEAD+.18),r=mx(58,150,out(seg(t,HEAD,HEAD+.24))),y=mx(452,475,m),ball=drop(624,y,r*(2-q),r*q);
  const e=[HEAD+.2,HEAD+.27].map(a=>back(seg(t,a,a+.34),2.6)),f=seg(t,HEAD+.3,HEAD+.52),land=HEAD+.52;
  const dy=-118*(1-f*f)-24*Math.sin(PI*seg(t,land,land+.2)),sq=.32*Math.max(0,1-Math.abs(t-land)/.07),dot=drop(648.5,708+dy+10*sq,31*(1+sq),31*(1-sq)*(1+.18*Math.sin(PI*f)));
  const goo=30*(1-seg(t,HEAD+.4,HEAD+.62)),cx=623,by=650;
  return (px,py)=>{
   const hx=cx+(px-cx)/(2-q),hy=by+(py-by)/q;let d=m<=0?ball(px,py):mx(ball(px,py),S.head(hx,hy),m);
   if(e[0]>0)d=melt(d,S.earL(px-120*(1-e[0]),py-130*(1-e[0])),goo);if(e[1]>0)d=melt(d,S.earR(px+120*(1-e[1]),py-130*(1-e[1])),goo);
   return f>0?melt(d,dot(px,py),goo*.7):d;};
 }
 const pop=[['p',797,1032,0],['a',621,1032,.06],['C',454,1032,.12],['t',753,859,.12],['i',649,859,.17],['B',515,848,.22]];
 function draw(g,w,h,t){
  const S=ready(),p=S.path,k=Math.min(h*.66/848,w*.74/517);
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.fillStyle='#000';g.fillRect(0,0,w,h);
  g.setTransform(k,0,0,k,w/2-624*k,h/2-650*k);g.fillStyle='#fff';
  const put=(q,x,y,sx,sy,rot=0,gap=false)=>{if(sx<=0||sy<=0)return;g.save();g.translate(x,y);if(rot)g.rotate(rot);g.scale(sx,sy);g.translate(-x,-y);if(gap){g.strokeStyle='#000';g.lineWidth=13;g.lineJoin='round';g.stroke(q);}g.fill(q,'evenodd');g.restore();};
  // Letters shoot up where he hit the ground and push each other aside.
  for(const [n,x,y,late] of pop){const a=LAND+.02+late,e=back(seg(t,a,a+.3),2.4);if(e<=0)continue;
   let sy=e*(1+.07*ring(t,a+.28)),sx=mx(.55,1,cl(e))*(1-.05*ring(t,a+.28));if(n==='i'){const b=.16*ring(t,HEAD+.52,26,9);sy*=1-b;sx*=1+b*.5;}
   g.save();g.translate((HIT[0]-x)*.5*(1-out(seg(t,a,a+.3))),0);put(p[n],x,y,sx,sy,0,t<HEAD);g.restore();}
  const solid=HEAD+.98;
  if(t<HEAD){const [l,goo]=drops(t);if(t>.1)fluid(g,l.length>1?(x,y)=>melt(l[0](x,y),l[1](x,y),goo):l[0]);}
  else if(t<solid)fluid(g,head(t,S));
  else{const tw=.16*ring(t,5.42,30,8);put(p.head,0,0,1,1);put(p.earL,470,330,1,1,-tw);put(p.earR,778,330,1,1);put(p.dot,0,0,1,1);}
  // The face opens: snout, nose, eyes; one blink.
  g.fillStyle='#000';const z=HEAD+.4,s=back(seg(t,z,z+.28),2),n=back(seg(t,z+.14,z+.4),2.4),o=back(seg(t,z+.24,z+.46),2.2)*(1-.92*Math.sin(PI*seg(t,5.12,5.3)));
  put(p.muzzle,622,612,s,s);for(const [q,x] of [[p.eyeL,482.7],[p.eyeR,763.3]])put(q,x,433,1,o);
  g.fillStyle='#fff';put(p.nose,623,512,n,n);
  const dark=seg(t,LONG-.45,LONG);if(dark>0){g.setTransform(1,0,0,1,0,0);g.globalAlpha=io(dark);g.fillStyle='#000';g.fillRect(0,0,w,h);g.globalAlpha=1;}
 }
 // ---------- On the screen ----------
 const seen='stillhere.studio',buttons=()=>[...(navigator.getGamepads?.()||[])].some(p=>p?.buttons.some(b=>b.pressed));
 function play(){
  try{if(sessionStorage.getItem(seen))return Promise.resolve();sessionStorage.setItem(seen,'1');}catch{}
  const c=document.createElement('canvas'),g=c.getContext?.('2d');if(!g||typeof Path2D==='undefined')return Promise.resolve();
  c.id='studio';c.setAttribute('role','img');c.setAttribute('aria-label','BitCap');document.body.append(c);
  return new Promise(done=>{
   const calm=globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
   let t=calm?LONG-2:0,last=0,held=buttons();
   const skip=e=>{e?.preventDefault();e?.stopImmediatePropagation();t=Math.max(t,LONG-.3);},types=['keydown','pointerdown'];
   for(const n of types)addEventListener(n,skip,{capture:true});
   const step=now=>{
    try{
     // A hitch does not swallow part of the play.
     t+=last?Math.min(.05,(now-last)/1000):0;last=now;
     const b=buttons();if(b&&!held)skip();held=b;
     const k=Math.min(devicePixelRatio||1,2),w=Math.round(innerWidth*k),h=Math.round(innerHeight*k);if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
     if(t<LONG||b){draw(g,w,h,Math.min(t,LONG));requestAnimationFrame(step);return;}
    }catch(e){console.error(e);}
    for(const n of types)removeEventListener(n,skip,{capture:true});c.remove();done();
   };
   requestAnimationFrame(step);
  });
 }
 return {play,draw,LONG,D};
})();
