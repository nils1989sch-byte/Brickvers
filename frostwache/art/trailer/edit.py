import os,json,glob,sys,subprocess
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
S=os.environ['S']+'/tr/';CUT=json.load(open(S+'cut.json'));FPS=24;W,H,FH=1920,1080,804;Y=(H-FH)//2
only=float(sys.argv[2]) if len(sys.argv)>2 else None # one still at this second
R=np.random.default_rng(3);END=CUT[-1][1]+CUT[-1][2]
TEXT={'karte1':'ALLE SIND WEG.','karte2':'SIE SIND NOCH DA.','karte3':'DU AUCH.'}
def words(t,size,gap):
    f=ImageFont.truetype(S+'barlow.ttf',size)
    try:f.set_variation_by_axes([600])
    except Exception:pass
    w=sum(f.getlength(c)+gap for c in t)-gap;im=Image.new('L',(int(w)+80,size*2),0);d=ImageDraw.Draw(im);x=40
    for c in t:d.text((x,size*.35),c,font=f,fill=255);x+=f.getlength(c)+gap
    return im
WORD={k:words(v,62,15) for k,v in TEXT.items()};PLACE=words('MAINE, USA',34,11)
_l=Image.open(S+'logo.webp').convert('RGBA');logo=Image.new('RGB',_l.size);logo.paste(_l,(0,0),_l);logo=logo.convert('L')
def lay(a,im,cx,cy,k,alpha):
    im=im.resize((max(1,round(im.width*k)),max(1,round(im.height*k))),Image.LANCZOS) if k!=1 else im
    m=np.asarray(im,np.float32)/255*alpha;x,y=int(cx-im.width/2),int(cy-im.height/2)
    a[y:y+m.shape[0],x:x+m.shape[1]]+=(236-a[y:y+m.shape[0],x:x+m.shape[1]])*m[...,None]
def smooth(x):x=min(1,max(0,x));return x*x*(3-2*x)
gx,gy=np.meshgrid(np.linspace(-1,1,W),np.linspace(-1,1,FH));VIG=(1-.30*np.clip((gx**2*.8+gy**2*.55),0,1.4)**1.5)[...,None].astype(np.float32)
GR=[R.normal(0,2.1,(FH,W,1)).astype(np.float32) for _ in range(9)]
n=170;fx,fy,fz,fs=R.random(n),R.random(n),R.random(n),R.random(n)
def flakes(a,t,al):
    im=Image.new('L',(W,H),0);d=ImageDraw.Draw(im)
    for i in range(n):
        z=.35+fz[i]*.9;y=(fy[i]+t*(.035+.05*z))%1.05*H;x=(fx[i]+t*.022*z+.012*np.sin(t*.9+fs[i]*6))%1*W;r=.8+2.0*z*z*fs[i]+.4
        d.ellipse((x-r,y-r,x+r,y+r),fill=int((50+120*fs[i])*min(1,z)))
    a+=(np.asarray(im.filter(ImageFilter.GaussianBlur(.9)),np.float32)*al)[...,None]*np.array([.88,.95,1.05],np.float32)
def frame(i):
    t=i/FPS;n,s,d=[c for c in CUT if c[1]<=t+1e-6][-1];q=t-s;a=np.zeros((H,W,3),np.float32)
    d0=S+'f_'+n
    if os.path.isdir(d0):
        k=min(int(round(q*FPS)),len(glob.glob(d0+'/*.jpg'))-1);p=np.asarray(Image.open(f'{d0}/{k:04d}.jpg').convert('RGB'),np.float32)/255
        g={'allein':1.34,'stau':1.2,'zug':1.2,'nacht':1.08}.get(n,1.0)           # night shots a touch up
        p=p**(1/g);p=p+(p*p*(3-2*p)-p)*.24                       # gentle S curve
        l=p.mean(2,keepdims=True);p=l+(p-l)*(1.05 if n in ('zeit','gold','feuer','haus','sprung','lamp') else .86)
        f=1
        if n=='lamp':f=smooth(q/1.3)
        if n=='zeit':f=1-smooth((q-d+.45)/.42)
        if n=='stau':f=smooth(q/.8)
        if n=='allein':f=smooth(q/1.4)
        p=p*255*VIG*f+GR[i%9]*(.4+.6*f)
        a[Y:Y+FH]=p
    if n=='lamp':lay(a,PLACE,W/2,Y+FH-92,1,.92*smooth((q-1.3)/.7)*(1-smooth((q-4.1)/.6)))
    if n in WORD:lay(a,WORD[n],W/2,H/2,1+.022*q,smooth((q-.12)/.22)*(1-smooth((q-d+.3)/.28)))
    if n=='titel':
        fl=smooth(q/.10);k=.62*(1+.10*np.exp(-q*5)+.012*q);out=1-smooth((q-d+1.3)/1.2)
        glow=logo.resize((round(logo.width*k),round(logo.height*k))).filter(ImageFilter.GaussianBlur(38))
        big=Image.new('L',(glow.width+240,min(H,glow.height+240)),0);big.paste(glow,(120,(big.height-glow.height)//2));big=big.filter(ImageFilter.GaussianBlur(30))
        g=np.asarray(big,np.float32)/255;x0,y0=(W-big.width)//2,(H-big.height)//2
        a[y0:y0+big.height,x0:x0+big.width]+=g[...,None]*np.array([20,34,58],np.float32)*(1+4*np.exp(-q*4))*fl*out
        lay(a,logo,W/2,H/2,k,fl*out);flakes(a,q+3,smooth(q/1.5)*out)
    return np.clip(a,0,255).astype(np.uint8)
if only is not None:Image.fromarray(frame(int(only*FPS))).save(sys.argv[1])
else:
    a,b=int(os.environ.get('A','0')),int(os.environ.get('B',str(round(END*FPS))))
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv',sys.argv[1]],stdin=subprocess.PIPE)
    for i in range(a,b):p.stdin.write(frame(i).tobytes())
    p.stdin.close();print(p.wait(),b-a)
