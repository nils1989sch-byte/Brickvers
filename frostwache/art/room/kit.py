"""python3 kit.py <work folder> bake [names...]   one small mesh with its own picture per item
python3 kit.py <work folder> pack              game/world/room-data.js (two atlases)
python3 kit.py <work folder> shaft             game/world/shaft-data.js (kit 2, chapter 3)
Colour x ambient occlusion goes to RGB, roughness to alpha (0.25..1).
Needs numpy scipy pillow xatlas trimesh fast-simplification."""
import sys,os,io,json,base64,re
from pathlib import Path
import numpy as np
from PIL import Image
import trimesh,xatlas,fast_simplification as fs
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
from items import ITEMS
W=Path(sys.argv[1]);OUT=W/'baked';OUT.mkdir(exist_ok=True)
def arr(im):return np.asarray(im.convert('RGB')).astype(np.float32) if im is not None else None
def pick(t,uv):
    H,B=t.shape[:2];return t[((uv[:,1]%1)*H).astype(int)%H,((uv[:,0]%1)*B).astype(int)%B]
def source(name,I,N):
    """Dense coloured points and the plain triangles of the original."""
    sc=trimesh.load(W/'models'/I['src']/'model.gltf',process=False,force='scene');P=[];F=[];pts=[];o=0
    geo=[(g,sc.graph.get(n)[0]) for n in sc.graph.nodes_geometry for g in [sc.geometry[sc.graph.get(n)[1]]] if not I['part'] or re.search(I['part'],n)]
    # Panes of glass would hide the picture, the dial or the bottle's label.
    clear=lambda g:not I['raw'] and (getattr(g.visual.material,'alphaMode',None)=='BLEND' or 'glass' in str(getattr(g.visual.material,'name','')).lower())
    if any(not clear(g) for g,_ in geo):geo=[q for q in geo if not clear(q[0])]
    area=[trimesh.transformations is not None and g.copy().apply_transform(m).area for g,m in geo];tot=sum(area)
    rng=np.random.default_rng(3)
    for (g,m),a in zip(geo,area):
        g=g.copy();g.apply_transform(m);p=np.asarray(g.vertices,float);f=np.asarray(g.faces);P.append(p);F.append(f+o);o+=len(p)
        n=max(4000,int(N*a/tot));w=g.area_faces;t=rng.choice(len(f),n,p=w/w.sum());r=rng.random((n,2));z=r.sum(1)>1;r[z]=1-r[z];b=np.stack([1-r.sum(1),r[:,0],r[:,1]],1)
        q=(p[f[t]]*b[...,None]).sum(1);mat=g.visual.material;uv=(np.asarray(g.visual.uv)[f[t]]*b[...,None]).sum(1);uv[:,1]=1-uv[:,1]
        fac=np.array(mat.baseColorFactor if mat.baseColorFactor is not None else [255]*4,float)[:3];fac=fac/255 if fac.max()>1 else fac
        c=pick(arr(mat.baseColorTexture),uv) if mat.baseColorTexture is not None else np.full((n,3),255.)
        tex=mat.baseColorTexture;keep=np.asarray(tex.convert('RGBA'))[...,3:] if tex is not None and getattr(mat,'alphaMode',None) in('BLEND','MASK') else None
        c=c*fac;mr=arr(mat.metallicRoughnessTexture);rough=np.full(n,170.);metal=np.zeros(n)
        if mr is not None:v=pick(mr,uv);c=c*(.35+.65*v[:,:1]/255);rough=v[:,1];metal=v[:,2]
        ok=pick(keep,uv)[:,0]>110 if keep is not None else np.ones(n,bool) # hair: only the strands
        pts.append(np.column_stack([q,g.face_normals[t],c,rough,metal])[ok])
    return np.vstack(P),np.vstack(F),np.vstack(pts)
def bake(name):
    I=ITEMS[name];P,F,S=source(name,I,900000)
    lo,hi=P.min(0),P.max(0);k=I['size']/(hi[1]-lo[1]) if I['size'] else 1;mid=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*(not I['raw']);P=(P-mid)*k;S[:,:3]=(S[:,:3]-mid)*k
    _,i,inv=np.unique(np.round(P*20000).astype(np.int64),axis=0,return_index=True,return_inverse=True);P=P[i];F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
    # Loose sheets and rivets resist the simplifier: weld ever coarser until it fits.
    P0,F0=P,F
    for grid in (0,1500,900,600,400,250,150,90):
        P,F=P0,F0
        if grid:
            g=(hi-lo).max()*k/grid;_,i,inv=np.unique(np.round(P/g).astype(np.int64),axis=0,return_index=True,return_inverse=True);P=P[i];F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];F=F[np.unique(np.sort(F,1),axis=0,return_index=True)[1]]
        if len(F)>I['tris']:
            P,F=fs.simplify(P.astype(np.float32),F.astype(np.int32),target_count=I['tris'],agg=6);P=P.astype(float);F=F.astype(np.int64)
        if len(F)<=I['tris']*1.3:break
    tree=cKDTree(S[:,:3]);nrm=S[:,3:6];n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);ln=np.linalg.norm(n,axis=1);F=F[ln>1e-10];n=n[ln>1e-10]
    # Corner normals: split at edges sharper than 40 degrees, smooth below.
    fnn=n/np.linalg.norm(n,axis=1)[:,None];by=[[] for _ in P]
    for t,f in enumerate(F):
        for v in f:by[v].append(t)
    VP=[];VN=[];VF=np.zeros_like(F);seen={}
    for t,f in enumerate(F):
        for c,v in enumerate(f):
            a=by[v];s=[u for u in a if fnn[u]@fnn[t]>.76];m=n[s].sum(0);m/=np.linalg.norm(m)+1e-12;key=(v,*np.round(m*20).astype(int))
            if key not in seen:seen[key]=len(VP);VP.append(P[v]);VN.append(m)
            VF[t,c]=seen[key]
    P=np.array(VP);VN=np.array(VN);F=VF;size=I['px']
    at=xatlas.Atlas();at.add_mesh(P.astype(np.float32),F.astype(np.uint32),VN.astype(np.float32));co=xatlas.ChartOptions();co.max_cost=8;pk=xatlas.PackOptions();pk.resolution=size;pk.padding=2;pk.bilinear=True;at.generate(co,pk);vm,T,UV=at[0]
    UV=UV.astype(float)*np.array([at.width,at.height])/max(at.width,at.height);T=T.astype(np.int64);PV,NV=P[vm],VN[vm];tx=UV*size
    pos=np.zeros((size,size,3));nn=np.zeros_like(pos);mask=np.zeros((size,size),bool)
    for t in T:
        a,b,c=tx[t];x0,y0=np.maximum(np.floor(tx[t].min(0)-1),0).astype(int);x1,y1=np.minimum(np.ceil(tx[t].max(0)+1),size).astype(int);det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(det)<1e-9 or x1<=x0 or y1<=y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);u=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/det;v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/det
        e=.9/np.sqrt(abs(det));m=(u>=-e)&(v>=-e)&(u+v<=1+e);m&=((u>=0)&(v>=0)&(u+v<=1))|~mask[y0:y1,x0:x1]
        if not m.any():continue
        w=np.stack([1-u-v,u,v],-1)[m];yy,xx=np.nonzero(m);pos[yy+y0,xx+x0]=w@PV[t];nn[yy+y0,xx+x0]=w@NV[t];mask[yy+y0,xx+x0]=True
    yy,xx=np.nonzero(mask);Q=pos[yy,xx];N=nn[yy,xx];N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
    # A step outwards, so the outermost of several thin layers wins.
    d,k=tree.query(Q+N*min(.002,.004*(hi-lo).max()),k=6,workers=-1);w=(np.maximum(0,(nrm[k]*N[:,None]).sum(2)-.1)+1e-3)/(d*d+2e-7);C=(S[k,6:11]*w[...,None]).sum(1)/w.sum(1)[:,None]
    # Bare metal has no mirror image to show in the game: give it back some grey.
    met=C[:,4:5]/255;C[:,:3]=C[:,:3]*(1-.42*met)+met*8
    img=np.zeros((size,size,4));img[yy,xx,:3]=C[:,:3];img[yy,xx,3]=C[:,3]*(1-.25*met[:,0]);ix=distance_transform_edt(~mask,return_distances=False,return_indices=True);img=img[ix[0],ix[1]];img[...,3]=img[...,3].clip(64,255)
    np.savez_compressed(OUT/(name+'.npz'),p=PV,n=NV,uv=UV,i=T,img=img.clip(0,255).astype(np.uint8))
    print(name,'tris',len(T),'verts',len(PV),'fill %.2f'%mask.mean(),'size',(PV.max(0)-PV.min(0)).round(2).tolist(),flush=True)
def pack(kits=(0,1),target='room-data.js',var='ROOM_DATA'):
    b64=lambda a:base64.b64encode(a.tobytes()).decode();items={};pics=[]
    for at,kit in enumerate(kits):
        S=2048;names=sorted([n for n in ITEMS if ITEMS[n]['kit']==kit],key=lambda n:-ITEMS[n]['px']);sheet=np.zeros((S,S,4),np.uint8);free=np.ones((S//32,S//32),bool);used=0
        for n in names:
            d=np.load(OUT/(n+'.npz'));px=ITEMS[n]['px'];m=-(-px//32);spot=next(((r,c) for r in range(S//32-m+1) for c in range(S//32-m+1) if free[r:r+m,c:c+m].all()),None)
            if spot is None:raise SystemExit(f'atlas {kit} full at {n}')
            r,c=spot;free[r:r+m,c:c+m]=False;used+=m*m;y,x=r*32,c*32;sheet[y:y+px,x:x+px]=d['img'];P=d['p'];s=30000/np.abs(P).max();uv=(d['uv']*px+[x,y])/S
            items[n]=dict(k=at,s=round(float(s),3),b=np.concatenate([P.min(0),P.max(0)]).round(3).tolist(),p=b64(np.round(P*s).astype('<i2')),n=b64(np.round(d['n']*127).astype('i1')),u=b64(np.round(uv*65535).clip(0,65535).astype('<u2')),i=b64(d['i'].astype('<u2')))
        print('atlas',kit,'filled %.0f%%'%(used/free.size*100));f=io.BytesIO();Image.fromarray(sheet,'RGBA').save(f,'WEBP',quality=80,alpha_quality=45,method=6,exact=True);pics.append('data:image/webp;base64,'+base64.b64encode(f.getvalue()).decode());print(len(f.getvalue())//1024,'KB');Image.fromarray(sheet[...,:3]).save(W/f'atlas{kit}.png')
    o=Path(__file__).resolve().parents[2]/'game/world'/target;o.write_text('// Generated by art/room/kit.py from CC0 models of Poly Haven. Do not edit.\nvar '+var+'='+json.dumps(dict(items=items,pics=pics),separators=(',',':'))+';\n');print(o,o.stat().st_size//1024,'KB')
if sys.argv[2]=='pack':pack()
elif sys.argv[2]=='shaft':pack((2,),'shaft-data.js','SHAFT_DATA')
else:
    from multiprocessing import Pool
    names=sys.argv[3:] or [n for n in ITEMS if not (OUT/(n+'.npz')).exists()]
    with Pool(4) as p:
        for r in p.imap_unordered(bake,names):pass
