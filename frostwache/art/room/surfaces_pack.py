"""python3 surfaces_pack.py <work folder>  ->  game/assets/textures/rooms.webp
One row of 512 px per surface, four grey columns: colour detail (mean .5),
normal x, normal y, roughness. Grey on purpose: no chroma loss in the normals."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from surfaces import SURFACES
W=Path(sys.argv[1]);N=512;rows=[]
for n,(src,*_) in SURFACES.items():
    f=lambda k,m='RGB':np.asarray(Image.open(W/'surfaces'/src.replace(':','_')/(k+'.jpg')).convert(m).resize((N,N),Image.LANCZOS)).astype(float)/255
    c=(f('col')**2.2)@[.3,.59,.11];c=c/np.maximum(gaussian_filter(c,N/3,mode='wrap'),1e-3)*.5
    s=c.std();c=.5+(c-.5)*min(1.6,.16/max(s,1e-3)) if s<.16 else .5+(c-.5)*.16/s
    m=f('nor');r=f('rough','L')
    if src.endswith(':turn'):c=np.rot90(c);r=np.rot90(r);m=np.rot90(m);m=np.dstack([1-m[...,1],m[...,0],m[...,2]])
    rows.append(np.hstack([c,m[...,0],m[...,1],r]).clip(0,1));print(n,'contrast %.2f'%s,'rough %.2f'%r.mean())
o=Path(__file__).resolve().parents[2]/'game/assets/textures/rooms.webp';im=Image.fromarray((np.vstack(rows)*255).round().astype(np.uint8));im.convert('RGB').save(o,'WEBP',quality=72,method=6);print(im.size,o.stat().st_size//1024,'KB');im.resize((1024,512*6)).crop((0,0,256,3072)).save(W/'surf.png')
