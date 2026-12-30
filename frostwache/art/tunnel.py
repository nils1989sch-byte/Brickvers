"""python3 art/tunnel.py <work folder>  ->  game/assets/textures/tunnel.webp
Walls and road of the tunnel (chapter 2) from CC0 materials of Poly Haven. One
row of 512 px per layer, four columns: colour, then normal x, normal y and
roughness as grey pictures. Same order as SKIN in game/world/tunnel.js."""
import sys,json,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
# name: (asset, mean brightness, saturation)
LAYERS={
 'tile':('long_white_tiles',.62,.7),
 'wet':('wet_mossy_concrete_wall',.36,.6),
 'worn':('worn_mossy_plasterwall',.42,.4),
 'road':('worn_asphalt',.34,.25),
}
W=Path(sys.argv[1]);N=512;A={'User-Agent':'asset-fetch/1.0'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=A),timeout=60).read()
rows=[]
for n,(src,mean,sat) in LAYERS.items():
    d=W/src;d.mkdir(parents=True,exist_ok=True);j=None
    for k,names in dict(col=('Diffuse','diff','col1','col_1','coll1','col_01'),nor=('nor_gl',),rough=('Rough','rough'),ao=('AO','ao')).items():
        f=d/(k+'.jpg')
        if f.exists():continue
        j=j or json.loads(get('https://api.polyhaven.com/files/'+src))
        m=next((x for x in names if x in j),None)
        if m:f.write_bytes(get(j[m]['1k']['jpg']['url']))
    f=lambda k,m='RGB':np.asarray(Image.open(d/(k+'.jpg')).convert(m).resize((N,N),Image.LANCZOS)).astype(float)/255
    c=f('col')
    if (d/'ao.jpg').exists():c=c*(.4+.6*f('ao','L')[...,None])
    g=c@[[.3],[.59],[.11]];c=g*(1-sat)+c*sat;c*=mean/c.mean()
    m=f('nor');e=lambda a:np.repeat(a[...,None],3,-1)
    rows.append(np.hstack([c,e(m[...,0]),e(m[...,1]),e(f('rough','L'))]))
o=Path(__file__).resolve().parents[1]/'game/assets/textures/tunnel.webp'
im=Image.fromarray((np.vstack(rows).clip(0,1)*255).round().astype(np.uint8));im.save(o,'WEBP',quality=68,method=6);print(im.size,o.stat().st_size)
