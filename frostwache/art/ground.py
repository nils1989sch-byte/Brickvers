"""python3 art/ground.py <work folder>  ->  game/assets/textures/ground.webp
Rock, road, snow, soil, concrete and wood of the outdoors from CC0 materials of
Poly Haven and ambientCG (cg:). One row of 512 px per layer, five columns: colour, then normal x,
normal y, roughness and height as grey pictures. Colours are toned to a cold
winter; same order as GROUND in materials.js."""
import sys,json,urllib.request
from pathlib import Path
import io,zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
# name: (asset, mean brightness, saturation, tint)
LAYERS={
 'cliff':('marble_cliff_03',.40,.22,(.97,1,1.04)),
 'stone':('rock_face_03',.42,.22,(.98,1,1.03)),
 'asphalt':('asphalt_02',.5,.25,(1,1,1)),
 'worn':('worn_asphalt',.5,.3,(1,1,1)),
 'snow':('snow_02',.5,0,(1,1,1)),
 'gravel':('rocky_trail',.40,.45,(1,1,1)),
 'rust':('rusty_metal_04',.36,.9,(1,1,1)),
 'concrete':('dirty_concrete',.5,.14,(.98,1,1.03)),
 'wood':('rough_wood',.5,.4,(1,1,1)),
 'steel':('container_side',.5,0,(1,1,1)),
 'paint':('green_metal_rust',.5,0,(1,1,1)),
 'iron':('metal_plate_02',.5,.15,(1,1,1)),
 'ice':('cg:Ice003',.4,.75,(.95,1,1.05)),
}
W=Path(sys.argv[1]);N=512;A={'User-Agent':'asset-fetch/1.0'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=A),timeout=60).read()
def fetch(n):
    d=W/n.replace(':','_');d.mkdir(parents=True,exist_ok=True)
    if n.startswith('cg:'):
        if not (d/'disp.jpg').exists():
            z=zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={n[3:]}_1K-JPG.zip')))
            for k,q in dict(col='Color',nor='NormalGL',rough='Roughness',disp='Displacement').items():(d/(k+'.jpg')).write_bytes(z.read(f'{n[3:]}_1K-JPG_{q}.jpg'))
        return
    j=json.loads(get('https://api.polyhaven.com/files/'+n))
    for k,names in dict(col=('Diffuse','diff','col1','col_1','coll1','col_01'),nor=('nor_gl',),rough=('Rough','rough'),ao=('AO','ao'),disp=('Displacement','disp')).items():
        m=next((x for x in names if x in j),None)
        if m and not (d/(k+'.jpg')).exists():(d/(k+'.jpg')).write_bytes(get(j[m]['1k']['jpg']['url']))
        if not m:print(n,'without',k,list(j))
with ThreadPoolExecutor(8) as p:list(p.map(fetch,[v[0] for v in LAYERS.values()]))
rows=[]
for n,(src,mean,sat,tint) in LAYERS.items():
    src=src.replace(':','_')
    f=lambda k,m='RGB':np.asarray(Image.open(W/src/(k+'.jpg')).convert(m).resize((N,N),Image.LANCZOS)).astype(float)/255
    c=f('col');ao=f('ao','L')[...,None] if (W/src/'ao.jpg').exists() else 1
    c=c*(.35+.65*ao);grey=c@[[.3],[.59],[.11]];c=(grey*(1-sat)+c*sat)*np.array(tint)
    # Even out large blotches so that repeats do not show, then set the brightness.
    b=gaussian_filter((c@[.3,.59,.11]),N/5,mode='wrap')[...,None];c=c/np.maximum(b,.02)*(.65*b.mean()+.35*b);c*=mean/c.mean()
    h=f('disp','L') if (W/src/'disp.jpg').exists() else f('col','L');lo,hi=np.percentile(h,[1,99]);h=((h-lo)/max(hi-lo,1e-3)).clip(0,1)
    m=f('nor');r=f('rough','L');g=lambda a:np.repeat(a[...,None],3,-1)
    rows.append(np.hstack([c,g(m[...,0]),g(m[...,1]),g(r),g(h)]));print(n,src,'mean',c.mean((0,1)).round(2),'rough %.2f'%r.mean(),'relief %.2f'%m[...,:2].std())
o=Path(__file__).resolve().parents[1]/'game/assets/textures/ground.webp'
im=Image.fromarray((np.vstack(rows).clip(0,1)*255).round().astype(np.uint8));im.save(o,'WEBP',quality=62,method=6);print(im.size,o.stat().st_size)
im.resize((1280,int(im.height/2))).save(W/'sheet.jpg')
