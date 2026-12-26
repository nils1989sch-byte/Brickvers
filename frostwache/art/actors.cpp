// Orthographic sprite atlas renderer. All dimensions in metres.
#include <cmath>
#include <algorithm>
#include <cstdio>
#include <cstring>
using namespace std;
struct V{
 float x,y,z;
 V operator+(V a) const {return {x+a.x,y+a.y,z+a.z};}
 V operator-(V a) const {return {x-a.x,y-a.y,z-a.z};}
 V operator*(float s)const{return {x*s,y*s,z*s};}
 float dot(V a)const{return x*a.x+y*a.y+z*a.z;}
 V cross(V a)const{return {y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
 float len()const{return sqrtf(dot(*this));}
 V unit()const{return *this*(1.f/max(.00001f,len()));}
 V turn(float a)const{return {x*cosf(a)-y*sinf(a),x*sinf(a)+y*cosf(a),z};}
};
const V X{1,0,0},Y{0,1,0},Z{0,0,1};
const int W=176,H=176,AA=2, w=W*AA,h=H*AA;
const float px=72*AA;
const int cx=W/2,cy=124;
struct Pixel{float d;V color;};
Pixel buf[h][w];
unsigned char img[H][W*32][4];
float ang,swing,fall,lean;int type;
V transform(V p){
 p=p.turn(ang);
 return {p.x,p.y*.57f-p.z*.822f,p.z*.57f+p.y*.822f};
}
unsigned hash1(unsigned n){n ^= n>>16;n *= 0x7feb352d;n^=n>>15;n*=0x846ca68b;return n^(n>>16);}
float noise(int x,int y){return (hash1(x*7365u+y)&65535)/65535.f-.5f;}
float sat(float v){return min(1.f,max(0.f,v));}
// Analytically intersect camera rays with oriented ellipsoids or hard-surface boxes
void shape(V p,V r,int color,V i=X,V j=Y,V k=Z,bool box=false,float rough=1){
 V m=transform(p);m.x=m.x*px+cx*AA;m.y=m.y*px+cy*AA;
 V a=transform(i),b=transform(j),c=transform(k);
 float dx=(abs(a.x*r.x)+abs(b.x*r.y)+abs(c.x*r.z))*px;
 float dy=(abs(a.y*r.x)+abs(b.y*r.y)+abs(c.y*r.z))*px;
 V ex={a.x/r.x,b.x/r.y,c.x/r.z},ey={a.y/r.x,b.y/r.y,c.y/r.z},ez={a.z/r.x,b.z/r.y,c.z/r.z};
 float ei=1.f/ez.dot(ez);
 for(int y=max(0,int(m.y-dy));y<min(h,int(m.y+dy)+1);y++){
  V row=ey*((y-m.y+.5f)/px);
  for(int x=max(0,int(m.x-dx));x<min(w,int(m.x+dx)+1);x++){
   V t=row+ex*((x-m.x+.5f)/px),n;
   float d;
   if(box){
    float near=1000,far=-1000;
    for(int q=0;q<3;q++){
     float z=(&ez.x)[q],v=(&t.x)[q]; if(abs(z)<.00001f)z=.00001f;
     float f=(copysignf(1,z)-v)/z;
     if(f<near){near=f;n={};(&n.x)[q]=copysignf(1,z);}
     far=max(far,(-copysignf(1,z)-v)/z);
    }
    if(far>=near)continue;
    d=near;
   } else{
    float l=-t.dot(ez)*ei,u=l*l+(1-t.dot(t))*ei;
    if(u<0)continue;
    d=l+sqrtf(u);n=t+ez*d;
   }
   auto &o=buf[y][x];if(m.z+d<=o.d)continue;
   V N=V{ex.dot(n),ey.dot(n),ez.dot(n)}.unit();
   float grain=noise(x,y)*.29f+noise(x/3,y/3)*.15f+noise(x/6,y/6)*.1f;
   float sun=max(0.f,N.dot({-.42f,-.89f,.15f}));
   float sky=max(0.f,N.dot({.5f,-.61f,.61f}));
   float rim=powf(max(0.f,N.dot({.82f,-.48f,-.24f})),3);
   float lum=(.43f+sun*.76f+sky*.46f+grain*rough);
   V albedo={float(color>>16),float((color>>8)&255),float(color&255)};
   float spec=powf(sat(N.dot({-.41f,-.64f,.65f})),13)*(.3f+rough*.16f);
   V light=V{albedo.x*(lum+sun*.2f),albedo.y*lum,albedo.z*(lum+.18f-sun*.22f)}+V{125,79,34}*rim+V{86,108,140}*spec;
   o={m.z+d,light};
  }
 }
}
void rod(V a,V b,float r,int col,float extra=.75f,bool box=false,float flat=1){
 V z=(b-a).unit(),x=z.cross(abs(z.y)<.98f?Y:X).unit(),y=z.cross(x);
 shape((a+b)*.5f,{r,r*flat,(b-a).len()*.5f+extra*r},col,x,y,z,box);
}
void draw(int typ,int pose,float dir){
 type=typ;ang=dir;bool hero=typ==0;
 float phase=pose*6.283185f/12,s=sinf(phase),t=cosf(phase);
 bool idle=pose==12,attack=pose==13,dead=pose==14,load=pose==15;
 if(pose>=12){s=idle?.36f:.63f;t=0;}
 float drop=hero?0:typ==3?.115f:typ==1?.04f:.08f;
 float bob=idle?0:.052f*abs(s);
 float base=.91f-bob-(attack?.105f:0);
 V hip={0,0,base};
 float tilt=hero?.135f:(.22f+drop*.9f+.075f*t+(attack?.24f:0));
 float yaw=hero?-.27f:-s*.39f;
 if(dead){hip={0,0,.135f};tilt=-1.52f;yaw=.06f;}
 V f=V{cosf(tilt),0,-sinf(tilt)}.turn(yaw),r=Y.turn(yaw),z=f.cross(r);
 auto at=[&](float a,float b,float c){return hip+f*a+r*b+z*c;};
 auto part=[&](float a,float b,float c,float u,float v,float l,int col,bool box=false){shape(at(a,b,c),{u,v,l},col,f,r,z,box);};
 int jackets[]={0x3c453d,0x64504a,0x384551,0x746e57,0x85352c,0x4a514f};
 int pants[]={0x34362f,0x272831,0x464443,0x344055,0x332e2b,0x303038};
 int skin=hero?0x201e1c:0x9b8c81;
 int coat=jackets[typ],leg=pants[typ],boot=0x171719;
 for(int k:{-1,1}){
  float step=(hero?.385f:.34f)*s*k,lift=max(0.f,-t*k);
  V a=hip+Y*(.109f*k);
  V b={step,.147f*k,.106f+lift*.235f},knee=(a+b)*.5f+V{.06f+lift*.22f,.024f*k,-.045f};
  if(dead){b={.78f-.1f*s*k,.23f*k,.1f};knee=(a+b)*.5f+V{0,.05f*k,.04f+.035f*k};}
  rod(a,knee,.116f,leg);rod(knee,b,.087f,leg,.8f);
  shape(knee,{.097f,.096f,.113f},hero?0x1d201f:leg);
  shape(b+V{.04f,0,-.041f},{.16f,.079f,.081f},boot);
  rod(b,b+(knee-b)*.34f,.086f,boot,.35f);
  for(int l=1;l<4;l++){V m=knee+(b-knee)*(.29f+l*.13f);shape(m,{.088f,.092f,.041f},leg);}
  if(hero){shape((a+knee)*.5f+Y*(.095f*k),{.085f,.054f,.096f},0x4b4c3a,X,Y,Z,true);}
 }
 part(0,0,.045f,.17f,.205f,.15f,leg);
 part(.01f,0,.32f,.187f,.262f,.35f,coat);
 part(0,0,.188f,.179f,.229f,.237f,coat);
 for(int l=0;l<4;l++)part(0,0,.08f+l*.047f,.178f,.23f-l*.003f,.075f,coat);
 part(0,0,.519f,.164f,.248f,.133f,coat);
 part(0,0,.621f,.113f,.124f,.13f,skin);
 if(hero){
  part(0,0,.086f,.188f,.232f,.054f,0x17191a);
  part(.115f,0,.4f,.093f,.192f,.183f,0x21241e,true);
  for(int l=-1;l<=1;l++)part(.212f,l*.103f,.31f,.033f,.045f,.103f,0x55503b,true);
  part(-.194f,0,.378f,.13f,.209f,.251f,0x20201a);
  part(-.222f,0,.375f,.116f,.174f,.198f,0x4c513b,true);
  part(-.328f,0,.364f,.06f,.146f,.136f,0x333629,true);
  part(-.367f,0,.414f,.035f,.138f,.043f,0x686750,true);
  for(int l:{-1,1}){
   part(-.196f,.212f*l,.352f,.075f,.052f,.13f,0x4b4a39,true);
   part(-.019f,.164f*l,.54f,.219f,.035f,.105f,0x25231e);
   part(-.239f,.103f*l,.55f,.13f,.021f,.06f,0x272823,true);
  }
  rod(at(-.21f,-.177f,.55f),at(-.24f,-.177f,.94f),.009f,0x171719);
  part(-.251f,0,.554f,.095f,.185f,.074f,0x646348);
  part(0,0,.62f,.183f,.209f,.078f,0xbd301b);
  part(-.038f,0,.654f,.16f,.19f,.065f,0x952511);
  rod(at(-.115f,.135f,.65f),at(-.4f,.172f,.419f),.052f,0xd53519,.32f);
 }else{
  part(-.02f,0,.567f,.166f,.208f,.092f,typ==2?0x242326:coat);
  part(.17f,0,.38f,.017f,.021f,.228f,0x342729);
  if(typ==3||typ==5)part(0,0,.23f,.186f,.235f,.033f,0xa59c79);
  for(int q=0;q<18;q++){
   float h1=noise(typ,q),h2=noise(q,typ);
   part(q%3==0?-.159f:.154f,h1*.28f,.42f+.375f*h2,.024f,.025f+h2*.027f,.032f+h1*.045f,0x501518);
  }
 }
 V head=at(.069f,hero?-.024f:0,.74f-drop*.36f);
 V F=hero?X:f,R=hero?Y:r,U=hero?Z:z;
 auto face=[&](float a,float b,float c,float l,float w,float h,int co){shape(head+F*a+R*b+U*c,{l,w,h},co,F,R,U);};
 face(0,0,0,.127f,.114f,.15f,skin);
 face(.045f,0,-.06f,.095f,.093f,.101f,skin);
 face(.127f,0,-.04f,.04f,.026f,.044f,skin);
 if(hero){
  face(0,0,.055f,.152f,.136f,.122f,0x191c1e);
  face(0,0,.028f,.16f,.145f,.046f,0x26282a);
  face(.119f,0,-.018f,.037f,.105f,.041f,0x16161b);
  face(.14f,0,-.01f,.022f,.088f,.02f,0x9d5420);
  for(int k:{-1,1})face(-.03f,k*.122f,-.01f,.051f,.042f,.077f,0x4b4a37);
 }else{
  face(.13f,0,-.098f,.025f,.057f,.044f,0x391819);
  for(int k:{-1,1}){
   face(.113f,k*.055f,-.014f,.024f,.036f,.026f,0x382527);
   face(.136f,k*.055f,-.012f,.011f,.018f,.012f,0xe36125);
   face(-.027f,k*.106f,-.021f,.024f,.023f,.04f,skin);
  }
  if(typ==2||typ==4||typ==5){
   int hair=typ==2?0x201b1a:typ==4?0x43332a:0x221e1f;
   face(-.025f,0,.06f,.141f,.124f,.105f,hair);face(-.069f,0,-.002f,.074f,.121f,.129f,hair);
   if(typ==4)face(-.108f,0,-.083f,.102f,.142f,.17f,hair);
  }else face(-.049f,.044f,.122f,.06f,.04f,.029f,0x5d2220);
 }
 V gun=hip+V{load?.32f:attack?.27f:.37f,.066f,load?.31f:.49f};
 for(int k:{-1,1}){
  V a=at(0,.239f*k,.508f),e,b;
  if(hero){
   e=hip+V{k>0?.149f:.313f,k>0?.371f:-.269f,load?.135f:.26f};
   b=gun+V{k>0?-.04f:.237f,0,k>0?-.066f:-.005f};
   if(load&&k<0)b=at(.24f,-.115f,.17f);
  }else{
   float reach=attack?1.f:clamp(.65f-.35f*s*k+.21f*(k>0?1:-1)*cosf(typ),.04f,1.f);
   e=a+V{.325f*reach,k*.098f,-.35f+.29f*reach};
   b=e+V{.255f*reach+.052f,k*(.043f*t-.064f),-.358f+.414f*reach+.081f*t};
   if(dead){e=a+V{.085f,k*.3f,.03f};b=e+V{-.186f*k,k*.187f,0};}
  }
  rod(a,e,.106f,coat);shape(a,{.114f,.103f,.105f},coat);
  rod(e,b,.085f,coat);shape(e,{.087f,.083f,.08f},coat);
  if(hero)rod(a+(e-a)*.36f,a+(e-a)*.55f,.108f,k==1?0xc4391b:0x232423,.13f);
  else rod(e+(b-e)*.68f,b,.072f,0x602924,.12f);
  shape(b,{.069f,.059f,.062f},skin);
  if(!hero)for(int q=-1;q<=1;q++)rod(b+Y*(q*.034f),b+V{.119f,q*.044f,-.047f+.02f*q},.016f,skin);
 }
 if(hero){
  auto gunpart=[&](float pos,float ht,float half,float width,float depth,int co){shape(gun+V{pos,0,ht},{half,width,depth},co,X,Y,Z,true);};
  gunpart(-.17f,-.006f,.13f,.029f,.056f,0x542a16);
  gunpart(.06f,.01f,.191f,.039f,.055f,0x17171a);
  gunpart(.277f,.012f,.093f,.04f,.049f,0x833914);
  gunpart(.447f,.019f,.116f,.024f,.022f,0x16171b);
  gunpart(.442f,.061f,.081f,.018f,.018f,0x2a2927);
  gunpart(.57f,.061f,.015f,.014f,.048f,0x171719);
  gunpart(.625f,.016f,.065f,.029f,.029f,0x17171b);
  gunpart(.012f,.095f,.056f,.032f,.037f,0x191919);
  rod(gun+V{.102f,0,0},gun+V{.162f,0,-.196f},.047f,0x302421,0,true,.58f);
 }
}
void finish(int col){
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
  V color={};int count=0;
  for(int jj=0;jj<AA;jj++)for(int ii=0;ii<AA;ii++){
   int u=x*AA+ii,v=y*AA+jj;
   auto &p=buf[v][u];if(p.d<-5)continue;
   float occ=0;
   for(int n=0;n<16;n++){
    float a=n*2.39f,R=3+n*1.23f;
    float d=buf[clamp(int(v+R*sinf(a)),0,h-1)][clamp(int(u+R*cosf(a)),0,w-1)].d-p.d;
    if(d>.018f&&d<.44f)occ+=.041f;
   }
   color=color+p.color*(1-occ)+V{2,4,8};count++;
  }
  auto out=img[y][col*W+x];
  if(count)for(int k=0;k<3;k++)out[k]=clamp((&color.x)[k]/count,0.f,255.f);
  out[3]=count*255/(AA*AA);
 }
}
int main(int argc,char**argv){
 int typ=atoi(argv[1]);int cols=typ==0?32:16;
 for(int pose=0;pose<(typ==0?16:15);pose++){
  for(int d=0;d<cols;d++){
   for(auto &row:buf)for(auto &p:row)p.d=-10;
   draw(typ,pose,d*6.283185f/cols);finish(d);
  }
  for(auto &row:img)fwrite(row,4,W*cols,stdout);
 }
}
