// Combustion in a box, seen the way the game's camera sees it.
//   gcc -O3 -march=native -ffast-math -fopenmp sim.c -lm -o sim
//   ./sim flame|pool|blast <out.raw>
// A reaction value Y is 1 in fresh flame and runs down to 0; it drives heat,
// buoyancy and (for the blast) expansion. Semi-Lagrangian flow with MacCormack
// scalars, vorticity confinement and a red-black pressure solve, the recipe
// real-time tools such as Fire Pro use on the GPU. Written: float32 frames,
// heat plane, then soot plane.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
static int NX,NY,NZ;static size_t N;
#define I(x,y,z) ((size_t)(x)+NX*((size_t)(y)+(size_t)NY*(z)))
#define FOR(x,y,z,b) _Pragma("omp parallel for schedule(static)") for(int z=b;z<NZ-b;z++)for(int y=b;y<NY-b;y++)for(int x=b;x<NX-b;x++)
typedef float*F;static F nf(void){return calloc(N,4);}
static float cl(float v,float a,float b){return v<a?a:v>b?b:v;}
static float at(const F f,float x,float y,float z,float*lo,float*hi){
 x=cl(x,.0f,NX-1.001f);y=cl(y,.0f,NY-1.001f);z=cl(z,.0f,NZ-1.001f);int i=x,j=y,k=z;x-=i;y-=j;z-=k;
 const float*p=f+I(i,j,k);size_t a=NX,b=(size_t)NX*NY;float c[8]={p[0],p[1],p[a],p[a+1],p[b],p[b+1],p[b+a],p[b+a+1]};
 if(lo){*lo=*hi=c[0];for(int n=1;n<8;n++){if(c[n]<*lo)*lo=c[n];if(c[n]>*hi)*hi=c[n];}}
 float e=c[0]+(c[1]-c[0])*x,g=c[2]+(c[3]-c[2])*x,h=c[4]+(c[5]-c[4])*x,l=c[6]+(c[7]-c[6])*x;e+=(g-e)*y;h+=(l-h)*y;return e+(h-e)*z;}
static float hash(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;return ((h^(h>>16))&0xffffff)/16777216.f;}
static float vn(float x,float y,float z){int i=floorf(x),j=floorf(y),k=floorf(z);x-=i;y-=j;z-=k;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);
#define L(a,b,t) ((a)+((b)-(a))*(t))
 return L(L(L(hash(i,j,k),hash(i+1,j,k),x),L(hash(i,j+1,k),hash(i+1,j+1,k),x),y),L(L(hash(i,j,k+1),hash(i+1,j,k+1),x),L(hash(i,j+1,k+1),hash(i+1,j+1,k+1),x),y),z);}
static F U,V,W,U2,V2,W2,Y,Yt,S,St,P,D,A,B;
static void advect(F q,F out,F tmp,float dt,int sharp){
 FOR(x,y,z,0){size_t i=I(x,y,z);tmp[i]=at(q,x-dt*U[i],y-dt*V[i],z-dt*W[i],0,0);}
 if(!sharp){memcpy(out,tmp,N*4);return;}
 FOR(x,y,z,0){size_t i=I(x,y,z);float lo,hi;at(q,x-dt*U[i],y-dt*V[i],z-dt*W[i],&lo,&hi);float back=at(tmp,x+dt*U[i],y+dt*V[i],z+dt*W[i],0,0);out[i]=cl(tmp[i]+.5f*(q[i]-back),lo,hi);}
}
int main(int c,char**v){
 int blast=!strcmp(v[1],"blast"),pool=!strcmp(v[1],"pool");
 NX=blast?144:pool?128:112;NY=blast?144:168;NZ=NX;N=(size_t)NX*NY*NZ;
 F*all[]={&U,&V,&W,&U2,&V2,&W2,&Y,&Yt,&S,&St,&P,&D,&A,&B};for(int i=0;i<14;i++)*all[i]=nf();
 const int q=c>3,FR=blast?32:q?12:80,WARM=blast?0:q?24:60,SUB=blast?3:2; // picture frames, run-in, steps a frame
 const float dt=1.f/(30*SUB)*NX; // seconds times cells per unit: velocities are in box widths a second
 const float h=1.f/(30*SUB),cx=NX/2.f,cz=NZ/2.f;
 const int OW=128,OH=blast?128:192;F heat=calloc(OW*OH,4),soot=calloc(OW*OH,4);
 FILE*o=fopen(v[2],"wb");
 for(int f=0;f<WARM+FR;f++){
  for(int s=0;s<SUB;s++){
   float t=(f*SUB+s)*h;
   // Sources
   if(blast){if(f==0&&s==0)FOR(x,y,z,1){float X=(x-cx)/NX,Q=(y-.17f*NY)/NX,Z=(z-cz)/NX;float n=vn(X*11+5,Q*11+3,Z*11)*.6f+vn(X*25,Q*25,Z*25+9)*.4f,r=sqrtf(X*X+Q*Q+Z*Z)/(.07f+.085f*n);if(r<1){size_t i=I(x,y,z);Y[i]=1;S[i]=.35f;}}}
   else FOR(x,y,z,1){if(y>9)continue;float X=(x-cx)/NX,Z=(z-cz)/NX,r=sqrtf(X*X+Z*Z),R=pool?.3f:.15f;
     float n=vn(X*(pool?9:12)+7,t*2.3f,Z*(pool?9:12)+3)*.62f+vn(X*22,t*4.1f,Z*22+5)*.38f;
     float k=(1-powf(r/R,3))*(n-(pool?.40f:.34f))*7;if(r<R&&k>0){size_t i=I(x,y,z);k=cl(k,0,1);if(k>Y[i])Y[i]=k;V[i]+=(.25f-V[i])*.25f*k;}}
   // Forces: buoyancy, swirl, a restless wind
   FOR(x,y,z,1){size_t i=I(x,y,z);
    float dx=.5f*NX,wx=(W[i+NX]-W[i-NX]-V[i+(size_t)NX*NY]+V[i-(size_t)NX*NY])*dx,wy=(U[i+(size_t)NX*NY]-U[i-(size_t)NX*NY]-W[i+1]+W[i-1])*dx,wz=(V[i+1]-V[i-1]-U[i+NX]+U[i-NX])*dx;
    D[i]=sqrtf(wx*wx+wy*wy+wz*wz);U2[i]=wx;V2[i]=wy;W2[i]=wz;}
   const float conf=blast?.5f:.4f,up=blast?10.f:12.5f;
   // Swirl seen over four cells: confinement on single cells only makes grain.
   FOR(x,y,z,3){size_t i=I(x,y,z),b=(size_t)NX*NY;
    float gx=D[i+2]+D[i+1]-D[i-1]-D[i-2],gy=D[i+2*NX]+D[i+NX]-D[i-NX]-D[i-2*NX],gz=D[i+2*b]+D[i+b]-D[i-b]-D[i-2*b],l=1/(sqrtf(gx*gx+gy*gy+gz*gz)+2.f);gx*=l;gy*=l;gz*=l;
    float e=conf*h,wx=(U2[i-2]+U2[i+2]+U2[i-2*NX]+U2[i+2*NX]+U2[i-2*b]+U2[i+2*b])/6,wy=(V2[i-2]+V2[i+2]+V2[i-2*NX]+V2[i+2*NX]+V2[i-2*b]+V2[i+2*b])/6,wz=(W2[i-2]+W2[i+2]+W2[i-2*NX]+W2[i+2*NX]+W2[i-2*b]+W2[i+2*b])/6;
    U[i]+=e*(gy*wz-gz*wy);W[i]+=e*(gx*wy-gy*wx);float T=powf(Y[i],.7f);V[i]+=e*(gz*wx-gx*wz)+h*(up*T+(blast?1.2f:.4f)*S[i]);
    // Eddies of three sizes that ride along with the gas.
    if(T>.01f)for(int o=0;o<3;o++){float q=(o==0?.05f:o==1?.105f:.21f)*(112.f/NX),k=h*T*(blast?(o==0?60:o==1?70:55)*expf(-t*3.2f):(o==0?9:o==1?13:12)),a=x*q+o*17,c1=y*q-t*(blast?1.f:3.2f+2*o),d=z*q+o*31;
     U[i]+=k*(vn(a,c1,d)-.5f);V[i]+=.7f*k*(vn(a+31,c1+7,d)-.5f);W[i]+=k*(vn(a+53,c1,d+19)-.5f);}}
   FOR(x,y,z,1){size_t i=I(x,y,z);
    float dr=1-h*(blast?1.5f:.35f);U[i]*=dr;V[i]*=dr;W[i]*=dr;}
   // Filter away the finest checkerboard, which a collocated grid cannot see.
   {F q[3]={U,V,W},p2[3]={U2,V2,W2};for(int n=0;n<3;n++){F a=q[n],b0=p2[n];FOR(x,y,z,1){size_t i=I(x,y,z),b=(size_t)NX*NY;b0[i]=.7f*a[i]+.05f*(a[i-1]+a[i+1]+a[i-NX]+a[i+NX]+a[i-b]+a[i+b]);}
    FOR(x,y,z,1){size_t i=I(x,y,z);a[i]=b0[i];}}}
   // Pressure; the blast makes gas while it burns fresh
   FOR(x,y,z,1){size_t i=I(x,y,z),b=(size_t)NX*NY;float g=blast?(Y[i]>.02f?38.f*expf(-t*12)*Y[i]:0):(Y[i]>.7f?1.1f*Y[i]:0);D[i]=(U[i+1]-U[i-1]+V[i+NX]-V[i-NX]+W[i+b]-W[i-b])*.5f-g/NX;}
   for(int it=0;it<34;it++)for(int col=0;col<2;col++){
    #pragma omp parallel for schedule(static)
    for(int z=1;z<NZ-1;z++)for(int y=1;y<NY-1;y++)for(int x=1+((y+z+col)&1);x<NX-1;x+=2){size_t i=I(x,y,z),b=(size_t)NX*NY;
     float dn=y==1?P[i]:P[i-NX],r=(P[i-1]+P[i+1]+dn+P[i+NX]+P[i-b]+P[i+b]-D[i])/6;P[i]+=1.72f*(r-P[i]);}}
   FOR(x,y,z,1){size_t i=I(x,y,z),b=(size_t)NX*NY;U[i]-=.5f*(P[i+1]-P[i-1]);V[i]-=.5f*(P[i+NX]-(y==1?P[i]:P[i-NX]));W[i]-=.5f*(P[i+b]-P[i-b]);if(y<=1&&V[i]<0)V[i]=0;}
   // Transport
   advect(U,U2,A,dt,1);advect(V,V2,A,dt,1);advect(W,W2,A,dt,1);advect(Y,Yt,A,dt,1);advect(S,St,B,dt,0);
   F q;
   #define SW(a,b) q=a;a=b;b=q;
   SW(U,U2)SW(V,V2)SW(W,W2)SW(Y,Yt)SW(S,St)
   FOR(x,y,z,0){size_t i=I(x,y,z);float y0=Y[i],life=blast?.95f:pool?.5f:.56f;Y[i]=cl(y0-h/life*(.55f+.9f*(1-y0)),0,1);
    S[i]=cl(S[i]*(1-h*(blast?.55f:1.6f))+(y0>.02f&&y0<.5f?h*(blast?3.6f:.6f):0),0,2);
    int e=x<NX-1-x?x:NX-1-x,g=z<NZ-1-z?z:NZ-1-z,k=NY-1-y;if(g<e)e=g;if(k<e)e=k;if(e<6){float m=e/6.f;Y[i]*=.8f+.2f*m;S[i]*=.8f+.2f*m;}}
  }
  if(f<WARM)continue;
  // Parallel rays, 35.26 degrees down, yaw 45: front to back.
  const float ce=.8165f,se=.57735f,rt=.70710678f,scale=blast?1.14f:pool?.78f:.6f;
  #pragma omp parallel for schedule(dynamic,4)
  for(int j=0;j<OH;j++)for(int i=0;i<OW;i++){
   float sx=(i+.5f)/OW-.5f,sy=((OH-1-j)+.5f)/OW-(blast?.42f:.2f);sx*=scale*NX;sy*=scale*NX; // sy=0: ground under the source
   float E=0,O=0,tr=1;
   for(float s=-1.4f*NX;s<1.4f*NX;s+=.8f){
    // eye direction (1,1,1)/3^.5; right (1,0,-1)/2^.5; up (-1,2,-1)/6^.5
    float px=cx+sx*rt-sy*.408248f-s*.57735f,py=(blast?.17f*NY:1)+sy*.816497f-s*.57735f,pz=cz-sx*rt-sy*.408248f-s*.57735f;
    if(px<1||pz<1||py<0||px>NX-2||pz>NZ-2||py>NY-2)continue;
    float y0=at(Y,px,py,pz,0,0),sm=at(S,px,py,pz,0,0);
    float em=y0>.015f?powf(cl(y0*(blast?1.15f:1.05f),0,1),blast?2.1f:1.5f)*(blast?1:1-.8f*cl((y0-.62f)*3,0,1)):0;
    E+=tr*em*.8f;float ab=sm*(blast?.055f:.006f)*.8f;O+=tr*ab;tr*=1-cl(ab,0,1);
   }
   heat[j*OW+i]=E/NX*(blast?10:14);soot[j*OW+i]=O;}
  fwrite(heat,4,OW*OH,o);fwrite(soot,4,OW*OH,o);
  if(f%16==0){float m=0;for(int i=0;i<OW*OH;i++)if(heat[i]>m)m=heat[i];fprintf(stderr,"%s %d %.2f\n",v[1],f,m);}
 }
 fclose(o);return 0;}
