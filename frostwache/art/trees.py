"""Atlas for the firs (game/assets/textures/fir.webp) from the CC0 scans
"Fir Tree 01" and "Pine Tree 01" by Poly Haven.

python3 trees.py <folder with fir_tree_01_*.jpg>
Quarters: 0 0 bough of a fir, 1 0 narrow bough of a spruce, 0 1 snow pad
(centre opaque white, also used by untextured parts), 1 1 bark.
Boughs grow from the left edge (stem) to the right.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage as nd
src=Path(sys.argv[1]);C=Image.open(src/'fir_tree_01_twig_diff.jpg').convert('RGB');A=Image.open(src/'fir_tree_01_twig_alpha.jpg').convert('L');S=C.size[0]
rgba=C.copy();rgba.putalpha(A);rng=np.random.default_rng(7)
# Sprites grow upwards in the scan (share of the sheet: x0,y0,x1,y1).
def sprite(b):
    s=rgba.crop([int(v*S) for v in b]);a=np.asarray(s.getchannel('A'))>60;L,n=nd.label(nd.binary_dilation(a,iterations=3))
    k=1+np.argmax(np.bincount(L.ravel())[1:]);s.putalpha(Image.fromarray(np.where(L==k,np.asarray(s.getchannel('A')),0).astype(np.uint8)));return s.crop(s.getchannel('A').point(lambda v:255*(v>90)).getbbox())
big=[sprite(b) for b in((.31,.38,.64,.79),(.65,.44,.99,.835),(.66,.02,.99,.38),(.12,.02,.44,.33))]
SS=1024
def bough(wide,n,seed):
    r=np.random.default_rng(seed);im=Image.new('RGBA',(SS,SS));items=[]
    for i in range(n):
        u=(i+.5)/n;reach=wide*(np.sin(min(1,u*1.55+.16)*np.pi/2)*(1-u)**.62+.1)
        for sg in(-1,1):items.append((u*.86*SS,sg,reach*SS*r.uniform(.82,1.12),r.uniform(38,62)*(1-.35*u),r.integers(4)))
    items=[items[i] for i in r.permutation(len(items))]
    for x,sg,l,ang,k in items:
        s=big[k];q=max(.05,l*1.18/s.height);s=s.resize((max(8,int(s.width*q*.92)),max(8,int(s.height*q))),Image.LANCZOS)
        shade=r.uniform(.72,1.12);a=s.getchannel('A');s=Image.merge('RGB',[c.point(lambda v:min(255,int(v*shade))) for c in s.convert('RGB').split()]);s.putalpha(a)
        # Pivot at the lower end of the sprite.
        W=2*max(s.size);p=Image.new('RGBA',(W,W));p.paste(s,(W//2-s.width//2,W//2-s.height));p=p.rotate(-90+sg*ang,Image.BICUBIC)
        im.alpha_composite(p,(int(max(0,x-W/2)),int(max(0,SS/2-W/2)))) if x>=W/2 and SS/2>=W/2 else im.alpha_composite(p.crop((int(max(0,W/2-x)),int(max(0,W/2-SS/2)),W,W)),(int(max(0,x-W/2)),int(max(0,SS/2-W/2))))
    s=big[0];q=.3*SS/s.height;s=s.resize((int(s.width*q),int(s.height*q)),Image.LANCZOS).rotate(-90,expand=True);im.alpha_composite(s,(SS-s.width-6,SS//2-s.height//2))
    a=np.asarray(im).astype(float);yy,xx=np.mgrid[0:SS,0:SS];stem=(np.abs(yy-SS/2)<9*(1-xx/SS)+2)&(xx<SS*.9);a[stem]=[74,56,40,255];return a
def fill(a): # colour under the holes, so mip levels stay green
    m=a[...,3]>120;ix=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);c=a[...,:3][ix[0],ix[1]]
    c=np.where(m[...,None],c,nd.gaussian_filter(c,(6,6,0)));return np.dstack([c,a[...,3]])
Q=512;out=np.zeros((2*Q,2*Q,4))
for i,(w,n,s) in enumerate(((.47,9,3),(.36,11,5))):
    a=fill(bough(w,n,s));a[...,:3]*=[.8,.86,.84];out[:Q,i*Q:(i+1)*Q]=np.asarray(Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA').resize((Q,Q),Image.LANCZOS))
# Snow pad: a lobed tongue, dense in the middle, crumbling at the rim.
yy,xx=np.mgrid[0:Q,0:Q]/Q;n1=nd.gaussian_filter(rng.random((Q,Q)),13);n2=nd.gaussian_filter(rng.random((Q,Q)),4);n1=(n1-n1.mean())/n1.std();n2=(n2-n2.mean())/n2.std()
half=.43*np.sin(np.clip(xx*1.5+.12,0,1)*np.pi/2)*np.clip(1.02-xx,0,1)**.5
fing=.05*np.sin(xx*46+3*np.sign(yy-.5))
d=half+fing*(half>.08)-np.abs(yy-.5);a=np.clip(.5+(d+.022*n1+.012*n2)*22,0,1)*(xx>.02)*(xx<.985)
out[Q:,:Q,:3]=255;out[Q:,:Q,3]=a*255
b=np.asarray(Image.open(src/'fir_tree_01_bark_diff.jpg').convert('RGB').resize((Q,Q),Image.LANCZOS)).astype(float);b=b/b.mean()*150;b=b.mean(2,keepdims=True)*.65+b*.35;out[Q:,Q:,:3]=((b-150)*1.5+165).clip(20,255);out[Q:,Q:,3]=255
o=Path(__file__).resolve().parents[1]/'game/assets/textures/fir.webp';im=Image.fromarray(out.clip(0,255).astype(np.uint8),'RGBA');im.save(o,quality=84,method=6,alpha_quality=85,exact=True);print(o.stat().st_size//1024,'KB')
bg=Image.new('RGBA',im.size,(90,110,140,255));bg.alpha_composite(im);bg.convert('RGB').save(src/'atlas.png')
