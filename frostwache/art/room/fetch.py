"""python3 fetch.py <work folder>
Downloads the CC0 source material for the rooms: models (glTF, 1K) from Poly Haven
as listed in items.py, and the surfaces in surfaces.py (Poly Haven, ambientCG). Skips what is there already."""
import sys,io,zipfile,json,urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from items import ITEMS
from surfaces import SURFACES
out=Path(sys.argv[1]);A={'User-Agent':'asset-fetch/1.0'}
def get(u,tries=4):
    for i in range(tries):
        try:return urllib.request.urlopen(urllib.request.Request(u,headers=A),timeout=60).read()
        except Exception as e:
            if i==tries-1:raise
def save(u,f):
    if not f.exists():f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(get(u))
def model(n):
    d=out/'models'/n
    if (d/'ok').exists():return
    j=json.loads(get('https://api.polyhaven.com/files/'+n))['gltf']['1k']['gltf']
    save(j['url'],d/'model.gltf')
    for k,v in j['include'].items():
        p=(d/k).resolve();p.relative_to(d.resolve());save(v['url'],p)
    (d/'ok').write_text('')
def surface(n):
    d=out/'surfaces'/n.replace(':','_')
    if (d/'ok').exists():return
    if n.startswith('acg:'):
        a=n.split(':')[1];z=zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip')))
        for k,q in dict(col='Color',nor='NormalGL',rough='Roughness').items():d.mkdir(parents=True,exist_ok=True);(d/(k+'.jpg')).write_bytes(z.read(f'{a}_1K-JPG_{q}.jpg'))
        (d/'ok').write_text('');return
    j=json.loads(get('https://api.polyhaven.com/files/'+n))
    for k,names in dict(col=('Diffuse','diff','col1','col_1','diffuse','coll1','col_01'),nor=('nor_gl',),rough=('Rough','rough')).items():
        m=next((x for x in names if x in j),None)
        if m:save(j[m]['1k']['jpg']['url'],d/(k+'.jpg'))
        else:print(n,'without',k,list(j))
    (d/'ok').write_text('')
def safe(f,n):
    try:f(n)
    except Exception as e:print('failed',n,repr(e))
with ThreadPoolExecutor(8) as p:
    list(p.map(lambda n:safe(model,n),sorted({v['src'] for v in ITEMS.values()})));list(p.map(lambda n:safe(surface,n),sorted({v[0] for v in SURFACES.values()})))
