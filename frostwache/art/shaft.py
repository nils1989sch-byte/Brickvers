"""python3 art/shaft.py <work folder>  ->  game/assets/textures/shaft.webp
Surfaces of the service passages (chapter 3) from CC0 materials of Poly Haven.
One row of 512 px per layer, four columns: colour, normal x, normal y, roughness
(grey). Same order as SKIN in game/world/shaft-skin.js."""
import sys,json,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
# name: (asset, mean brightness, saturation)
LAYERS={
 'plaster':('worn_plaster_wall',.40,.75),
 'paint':('painted_concrete',.30,.62),
 'slab':('concrete_slab_wall',.38,.6),
 'tile':('long_white_tiles',.55,.8),
 'floor':('concrete_floor_damaged_01',.30,.7),
 'tiles':('worn_tile_floor',.27,.7),
 'steel':('rusty_metal_04',.27,.8),
 'grid':('rusty_metal_grid',.33,.75),
 'tread':('metal_plate',.24,.6),
 'yellow':('rusty_metal_03',.33,.85),
 'rubble':('rubble',.36,.6),
 'shell':('cracked_concrete_wall',.40,.6),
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
    if (d/'ao.jpg').exists():c=c*(.35+.65*f('ao','L')[...,None])
    g=c@[[.3],[.59],[.11]];c=g*(1-sat)+c*sat;c*=mean/c.mean()
    m=f('nor');e=lambda a:np.repeat(a[...,None],3,-1)
    rows.append(np.hstack([c,e(m[...,0]),e(m[...,1]),e(f('rough','L'))]))
o=Path(__file__).resolve().parents[1]/'game/assets/textures/shaft.webp'
im=Image.fromarray((np.vstack(rows).clip(0,1)*255).round().astype(np.uint8));im.save(o,'WEBP',quality=70,method=6);im.resize((1024,3072)).save(W/'shaft-look.jpg');print(im.size,o.stat().st_size)
