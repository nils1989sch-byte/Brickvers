"""python3 marks.py  ->  game/assets/textures/marks.webp
Eight flat marks for floors and walls (4 x 2 cells of 256 px, alpha):
pool drag drops steps / papers glass dirt leaves. Drawn here, no source pictures."""
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy.ndimage import gaussian_filter,zoom,distance_transform_edt
N=512;R=np.random.default_rng(11);Y,X=np.mgrid[0:N,0:N]/N*2-1
def noise(*sizes):
    out=np.zeros((N,N))
    for k,w in sizes:out+=w*zoom(R.random((k+3,k+3)),N/(k),order=3)[:N,:N]
    return (out-out.mean())/out.std()
def blood(a,thick):
    """Dark dry rim, brighter thin film, nearly black where it stood deep."""
    d=np.clip(distance_transform_edt(a>.5)/26,0,1);g=noise((60,1),(140,.6))
    c=np.array([.17,.010,.008])[None,None]*(1-.62*d*thick)[...,None]*(1+.10*g)[...,None]
    rim=np.exp(-((distance_transform_edt(a>.5)-3)/3)**2);c*=(1-.45*rim)[...,None];return np.dstack([c,a*(.86+.1*d)])
def soft(m,w=.06):return np.clip(m/w+.5,0,1)
def drops(n,spread,size,cx=0,cy=0,push=(0,0)):
    im=Image.new('L',(N*2,N*2));d=ImageDraw.Draw(im)
    for _ in range(n):
        a=R.random()*6.283;r=abs(R.normal())*spread;x=(cx+np.cos(a)*r+push[0]*r);y=(cy+np.sin(a)*r+push[1]*r);s=size*R.random()**2.2+.004;l=s*(1+2.2*r*R.random())
        p=[((x+np.cos(a)*l*np.cos(t)-np.sin(a)*s*np.sin(t)+1)*N,(y+np.sin(a)*l*np.cos(t)+np.cos(a)*s*np.sin(t)+1)*N) for t in np.linspace(0,6.28,14)];d.polygon(p,fill=255)
    return np.asarray(im.resize((N,N),Image.LANCZOS))/255.
ang=np.arctan2(Y,X);rad=np.hypot(X,Y)
pool=np.maximum(soft(.52+.09*noise((3,1),(7,.5))+.05*np.sin(ang*3+1)-rad*1.02),drops(60,.42,.05))
n=noise((4,1));st=gaussian_filter(R.random((N,N)),(0.8,46));st=(st-st.mean())/st.std()
drag=np.maximum(soft(.30+.05*n-np.abs(Y+.1*np.sin(X*3))-.12*np.clip(X,-1,1)+.09*st*(1+X),.1)*np.clip((.93-np.abs(X))*6,0,1)*np.clip(.95-.55*(X+1)/2+.3*st,0,1),drops(26,.4,.03))
spray=drops(230,.36,.055,push=(.25,-.1))
im=Image.new('L',(N,N));d=ImageDraw.Draw(im)
for i in range(6):
    x=40+i*82;y=N/2+(44 if i%2 else -44)+R.normal()*8;f=int(255*(1-.13*i))
    d.ellipse([x-26,y-16,x+22,y+16],fill=f);d.ellipse([x+18,y-13,x+48,y+13],fill=f);d.rectangle([x+12,y-15,x+17,y+15],fill=0)
steps=np.asarray(im)/255.*np.clip(.75+.25*noise((40,1),(90,.7)),0,1)
def paint(n,draw):
    im=Image.new('RGBA',(N*2,N*2));
    for i in range(n):draw(im,i)
    a=np.asarray(im.resize((N,N),Image.LANCZOS)).astype(float)/255;a[...,:3]=a[...,:3]**2.2;return a
def paper(im,i):
    w,h=(170,230) if i%4 else (250,330);p=Image.new('RGBA',(w,h));q=ImageDraw.Draw(p);g=int(R.integers(196,236));q.rectangle([0,0,w,h],fill=(g,g-4,g-18,255))
    for k in range(int(h/15)-2):
        if R.random()<.88:q.line([16,20+k*15,16+(w-32)*(.45+.55*R.random()),20+k*15],fill=(92,92,98,255),width=4)
    if i%3==0:q.rectangle([16,18,w*.6,h*.32],fill=(118,112,104,255))
    if i%5==1:q.ellipse([w*.4,h*.5,w*.9,h*.8],fill=(120,84,54,120))
    f=np.asarray(p).astype(float);f[...,:3]*=np.clip(1+.10*np.sin(np.linspace(0,5,h)+i)[:,None,None]+.05*np.sin(np.linspace(0,9,w)+i)[None,:,None],0,1.1);p=Image.fromarray(f.clip(0,255).astype(np.uint8)).rotate(R.random()*360,expand=True,resample=Image.BICUBIC)
    x,y=(int(v) for v in R.random(2)*(2*N-np.array(p.size)));im.alpha_composite(p,(max(0,x),max(0,y)))
def shard(im,i):
    d=ImageDraw.Draw(im);r=abs(R.normal())*260;a=R.random()*6.283;x,y=N+np.cos(a)*r,N+np.sin(a)*r;s=8+46*R.random()**2;t=R.random()*6.28;g=int(150+90*R.random())
    d.polygon([(x+np.cos(t+k*2.1+R.random())*s*(.5+R.random()),y+np.sin(t+k*2.1+R.random())*s*(.5+R.random())) for k in range(3)],fill=(g-26,g-6,g,int(120+110*R.random())))
def leaf(im,i):
    d=ImageDraw.Draw(im);x,y=R.random(2)*1.8*N+.1*N;s=14+20*R.random();t=R.random()*6.28;c=[(96,66,38),(122,84,44),(70,54,36),(88,44,28)][i%4]
    d.polygon([(x+np.cos(t)*np.cos(k)*s-np.sin(t)*np.sin(k)*s*.45*(1+.3*np.sin(k*5)),y+np.sin(t)*np.cos(k)*s+np.cos(t)*np.sin(k)*s*.45*(1+.3*np.sin(k*5))) for k in np.linspace(0,6.28,16)],fill=c+(255,))
g=noise((5,1),(11,.7),(60,.5));da=np.clip(.36+.24*g-.34*rad**3,0,.62)*np.clip((1-rad)*5,0,1);dirt=np.dstack([np.full((N,N),.055),np.full((N,N),.045),np.full((N,N),.034),da])
cells=[blood(pool,1),blood(drag,.4),blood(spray,.5),blood(steps,.3),paint(15,paper),paint(150,shard),dirt,paint(95,leaf)]
out=np.zeros((N*2,N*4,4))
for i,c in enumerate(cells):
    c=c.copy();e=6;c[:e,:,3]=c[-e:,:,3]=0;c[:,:e,3]=c[:,-e:,3]=0;out[i//4*N:(i//4+1)*N,i%4*N:(i%4+1)*N]=c
out[...,:3]=np.clip(out[...,:3],0,1)**(1/2.2);im=Image.fromarray((out.clip(0,1)*255).astype(np.uint8),'RGBA').resize((1024,512),Image.LANCZOS)
o=Path(__file__).resolve().parents[2]/'game/assets/textures/marks.webp';im.save(o,'WEBP',quality=84,alpha_quality=80);print(o.stat().st_size//1024,'KB')
