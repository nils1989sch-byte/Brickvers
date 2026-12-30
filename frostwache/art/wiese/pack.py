"""Packs the plants grown by export.mjs into wiese/plants-data.js.
   python3 art/wiese/pack.py <raw folder>"""
import base64,io,json,sys,glob,os
import numpy as np
from PIL import Image
R=sys.argv[1];OUT=os.path.join(os.path.dirname(__file__),'../../wiese/plants-data.js')
b64=lambda a:base64.b64encode(a.tobytes()).decode()
def webp(im,q):
    f=io.BytesIO();im.save(f,'WEBP',quality=q,method=6,exact=True,alpha_quality=80);return 'data:image/webp;base64,'+base64.b64encode(f.getvalue()).decode()
def tex(id,k,m):
    o={}
    for n,q in (('a',84),('n',80)):
        if n not in m:continue
        w,h,c,_=m[n];a=np.fromfile(f'{R}/{id}.{k}.{n}.rgba',np.uint8).reshape(h,w,c)
        if n=='n':a=a[:,:,:3]
        im=Image.fromarray(a.copy())
        if n=='n' and w>256:im=im.resize((w//2,h//2),Image.LANCZOS)
        o[n]=webp(im,q)
    if 'ns' in m:o['ns']=m['ns'][1]
    return o
D={}
for f in sorted(glob.glob(R+'/*.json')):
    id=os.path.basename(f)[:-5];m=json.load(open(f))
    if id.startswith(('meadow','prairie')):continue
    out={'name':m.get('species',id),'full':m.get('full'),'lods':[],'tex':{k:tex(id,k,v) for k,v in m['maps'].items()}}
    if id=='dead':
        for q in m['lods']:q.pop('leaf',None)  # bare wood
    for l,parts in enumerate(m['lods']):
        q={}
        for k,p in parts.items():
            r=lambda n,t=np.float32:np.fromfile(f'{R}/{id}.{k}{l}.{n}',t)
            pos=r('position').reshape(-1,3);ix=r('index',np.uint32);use=np.unique(ix);re=np.zeros(len(pos),np.uint32);re[use]=np.arange(len(use));ix=re[ix]
            pos=pos[use];nor=r('normal').reshape(-1,3)[use];uv=r('uv').reshape(-1,2)[use];c=r('color').reshape(len(re),-1)[use][:,:3] if 'color' in p['f'] else np.ones_like(pos)
            lo,hi=pos.min(0),pos.max(0);ul,uh=uv.min(0),uv.max(0);cm=max(1.,float(c.max()))
            u16=lambda a,l,h:np.round((a-l)/np.maximum(h-l,1e-6)*65535).astype(np.uint16)
            q[k]={'n':len(pos),'lo':lo.tolist(),'hi':hi.tolist(),'ul':ul.tolist(),'uh':uh.tolist(),'cm':cm,'p':b64(u16(pos,lo,hi)),'no':b64(np.round(np.clip(nor,-1,1)*127).astype(np.int8)),'u':b64(u16(uv,ul,uh)),'c':b64(np.round(c/cm*255).clip(0,255).astype(np.uint8)),'i':b64(ix.astype(np.uint16 if len(pos)<65536 else np.uint32)),'w':int(len(pos)>=65536)}
        out['lods'].append(q)
    D[id]=out
g=lambda n:Image.fromarray(np.fromfile(f'{R}/ground.{n}.rgba',np.uint8).reshape(512,512,4)[:,:,:3].copy())
D['ground']={'tex':{'wood':{'a':webp(g('albedo'),84),'n':webp(g('normal'),80)}},'lods':[]}
open(OUT,'w').write('// Grown with TreeGen Studio (MIT, (c) 2026 SamG-Coder and contributors) by art/wiese.\nvar PLANTS_DATA='+json.dumps(D,separators=(',',':'))+';\n')
print(len(D),os.path.getsize(OUT)//1024,'KB');print(', '.join(f'{k} {len(json.dumps(v))//1024}' for k,v in D.items()))
