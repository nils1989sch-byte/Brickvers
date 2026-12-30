"""python3 art/facades.py <work folder>  ->  game/assets/textures/facades.webp
House fronts from CC0 materials of Poly Haven. One row of 512 px per layer, four
columns: colour, then normal x, normal y and roughness as grey pictures (no
chroma loss in the normals). 'tint' layers are divided by their mean colour: the
house brings its own paint. Same order as LAYERS in materials.js."""
import sys,json,io,urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
# name: (asset, tint, contrast, saturation)
LAYERS={
 'paint':('blue_painted_planks',1,.42,.55),
 'shake':('roof_slates_02',0,1,.9),
 'brick':('red_bricks_04',0,1,.62),
 'pale':('whitewashed_brick',0,1,1),
 'stucco':('white_stucco',1,1.3,1),
 'worn':('damaged_plaster',0,1,.9),
 'stone':('rustic_stone_wall_02',0,1,.6),
 'planks':('weathered_plank_siding',0,1,.8),
}
W=Path(sys.argv[1]);N=512;A={'User-Agent':'asset-fetch/1.0'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=A),timeout=60).read()
def fetch(n):
    d=W/n;d.mkdir(parents=True,exist_ok=True);j=json.loads(get('https://api.polyhaven.com/files/'+n))
    for k,names in dict(col=('Diffuse','diff','col1','col_1','coll1','col_01'),nor=('nor_gl',),rough=('Rough','rough'),ao=('AO','ao')).items():
        m=next((x for x in names if x in j),None)
        if m and not (d/(k+'.jpg')).exists():(d/(k+'.jpg')).write_bytes(get(j[m]['1k']['jpg']['url']))
        if not m:print(n,'without',k,list(j))
with ThreadPoolExecutor(8) as p:list(p.map(fetch,[v[0] for v in LAYERS.values()]))
rows=[]
for n,(src,tint,contrast,sat) in LAYERS.items():
    f=lambda k,m='RGB':np.asarray(Image.open(W/src/(k+'.jpg')).convert(m).resize((N,N),Image.LANCZOS)).astype(float)/255
    c=f('col');ao=f('ao','L')[...,None] if (W/src/'ao.jpg').exists() else 1
    c=c*(.45+.55*ao)
    c=c@[[.3],[.59],[.11]]*(1-sat)+c*sat
    if n=='brick':b=np.stack([gaussian_filter(c[...,k],N/9,mode='wrap') for k in range(3)],-1);c=c/b*(b.mean((0,1))*.6+b*.4)*1.12 # even out the dark corners
    if tint:
        l=c**2.2;g=l@[.3,.59,.11];mean=np.stack([gaussian_filter(l[...,k],N/2,mode='wrap') for k in range(3)],-1)
        l=l/np.maximum(mean,1e-3)*.5;c=(.5+(l-.5)*contrast).clip(0,1)   # linear, mean .5
    m=f('nor')
    if n=='shake':m=np.dstack([1-m[...,1],m[...,0],m[...,2]]) # its normals are turned
    r=f('rough','L');g=lambda a:np.repeat(a[...,None],3,-1)
    rows.append(np.hstack([c,g(m[...,0]),g(m[...,1]),g(r)]));print(n,src,'mean',c.mean((0,1)).round(2),'rough %.2f'%r.mean())
o=Path(__file__).resolve().parents[1]/'game/assets/textures/facades.webp'
im=Image.fromarray((np.vstack(rows).clip(0,1)*255).round().astype(np.uint8));im.save(o,'WEBP',quality=74,method=6);print(im.size,o.stat().st_size)
