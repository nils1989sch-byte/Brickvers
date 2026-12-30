"""Turns the large Meshy GLB vehicles into small game models.

python3 prep.py <folder with .glb files> <output folder> [names...]

Per vehicle: metres and +z forward, wheels cut out as a part of their own,
hidden interior removed, quadric simplification, a fresh UV atlas (xatlas) and
the colour baked over from the original, a paint mask in alpha, a height map
for the snow load. pack.py then writes game/world/autos-data.js.
Needs numpy scipy pillow xatlas embreex trimesh fast-simplification.
"""
import sys,os,json,struct,io,glob
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
import trimesh,xatlas,fast_simplification as fs
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.spatial import cKDTree
rng=np.random.default_rng(4)

# hl/hw/h: half length, half body width without mirrors, height in metres.
# wheels: cut wheels for driving. hood: z range that pops up. tris: body budget.
MODELS={
 'pickup': dict(file='truck_Doors',hl=2.62,hw=1.04,tris=4600,wheels=2,r=.5,paint=((62,76,78),46)),
 'classic':dict(file='Classic_Mercedes',hl=2.44,hw=.95,tris=4200,wheels=2,paint='white'),
 'merc':   dict(file='W220',hl=2.46,hw=.95,tris=4200,wheels=2,paint=((22,22,46),30)),
 'scarlet':dict(file='Scarlet',hl=2.36,hw=.95,tris=4000,wheels=2,paint='red'),
 'wagon':  dict(file='hellcat',hl=2.44,hw=.95,tris=4200,wheels=2,paint=None),
 'police': dict(file='AI_Car_',hl=2.5,hw=.96,tris=4600,wheels=2,paint=None),
 'suv':    dict(file='Rescue_Cruiser',hl=2.5,hw=1.02,tris=5200,wheels=2,r=.46,paint='orange'),
 'van':    dict(file='Box_Truck',hl=3.2,hw=1.15,tris=4200,wheels=2,paint='white'),
 'bus':    dict(file='City_Bus',hl=5.4,hw=1.28,tris=5000,wheels=2,r=.47,paint=None),
 'semi':   dict(file='Semi_Truck',hl=7.6,hw=1.27,tris=5600,wheels=0,paint='white'),
 'trailer':dict(file='Graffiti',hl=6.0,hw=1.27,tris=3200,wheels=0,paint=None),
 'ambulance':dict(file='Ambulance_Rescue',hl=3.2,hw=1.16,tris=4400,wheels=2,paint=None),
 # Too big for the car file: pack.py writes these with the ambulance to wrecks-data.js.
 'loco':   dict(file='Diesel_Locomotive',hl=8.5,hw=1.46,tris=5200,wheels=0,paint=None,size=1536),
 'coach':  dict(file='Crimson_Rails',hl=7.85,hw=1.46,tris=5000,wheels=0,paint=None,size=1536),
 'tanker': dict(file='Petroleum_Tanker',hl=5.8,hw=1.46,tris=4000,wheels=0,paint=None),
 'railcar':dict(file='Rustbound',hl=10.4,hw=1.46,tris=5600,wheels=0,paint=None,size=1536),
 # Airliner: fuselage 4.2 m across, so a person could sit in it. Keeps its proportions.
 'plane':  dict(file='Wreckage_Of_The_Sky',hl=21,hw=20,tris=11000,wheels=0,paint=None,size=2048,true=True),
 # Gear (gear-data.js): army and plough vehicles, camp and rubbish, the two guns.
 # true: keep proportions, hw only frames the height map. turn=False: +z of the
 # file already is the front.
 'army':   dict(file='Canvas_Convoy',hl=3.7,hw=1.25,tris=5200,wheels=3,paint=None),
 'humvee': dict(file='Desert_Ironclad',hl=2.45,hw=1.12,tris=5200,wheels=2,paint=None,h=2.0),
 'plough': dict(file='Modern_Pickup',hl=2.8,hw=1.18,tris=5200,wheels=2,paint=None,true=True,fix=dict(front=1.23,r=.45)),
 'dumpster':dict(file='6dc0aa15',hl=.92,hw=1.3,tris=3000,wheels=0,paint=None,true=True,turn=False,size=768),
 'bag':    dict(file='sac_poubelle',hl=.24,hw=.29,tris=500,wheels=0,paint=None,true=True,turn=False,size=256),
 'bin':    dict(file='Galvanized',hl=.28,hw=.29,tris=900,wheels=0,paint=None,true=True,turn=False,size=512),
 'dome':   dict(file='basic_tent',hl=1.95,hw=1.95,tris=1600,wheels=0,paint=None,true=True,turn=False,size=768),
 'tent':   dict(file='2_Man_Tent',hl=1.4,hw=1.26,tris=1500,wheels=0,paint=None,true=True,turn=False,size=768),
 'camp':   dict(file='Camping_Tent',hl=1.26,hw=1.5,tris=4200,wheels=0,paint=None,true=True,turn=False,size=768),
 'frag':   dict(file='Mk2',hl=.055,hw=.05,tris=900,wheels=0,paint=None,true=True,turn=False,size=256),
 'molotov':dict(file='molotov',hl=.045,hw=.06,tris=900,wheels=0,paint=None,true=True,turn=False,size=256),
 'rifle':  dict(file='tactical_rifle',hl=.46,hw=.04,tris=2600,wheels=0,paint=None,true=True,size=512),
 'axe':    dict(file='fire_axe',hl=.45,hw=.05,tris=1800,wheels=0,paint=None,true=True,size=512),
 # Side arm and ammunition of the story (ammo-data.js).
 'pistol': dict(file='9_mill',hl=.105,hw=.02,tris=1500,wheels=0,paint=None,true=True,size=512),
 'ammobox':dict(file='Ammunition_Box',hl=.11,hw=.065,tris=1400,wheels=0,paint=None,true=True,turn=False,size=384),
 'shells': dict(file='Shotgun_Box',hl=.06,hw=.1,tris=1400,wheels=0,paint=None,true=True,turn=False,size=384),
 'shotgun':dict(file='tactical_shotgun',hl=.5,hw=.03,tris=1800,wheels=0,paint=None,true=True,size=512),
 # Furniture, plants and shop fittings for homes and the mall (home-data.js); +z is the front.
 'leather':dict(file='Brown_Leather_Sofa',hl=0.449,hw=1.1,tris=2600,wheels=0,paint=None,true=True,turn=False,size=768),
 'couch':dict(file='Apartment_Couch',hl=0.45,hw=1.075,tris=3000,wheels=0,paint=None,true=True,turn=False,size=768),
 'sectional':dict(file='Gray_L_Shaped',hl=0.851,hw=1.4,tris=3400,wheels=0,paint=None,true=True,turn=False,size=768),
 'cozy':dict(file='Cozy_Neutral_Sofa',hl=0.529,hw=1.1,tris=2800,wheels=0,paint=None,true=True,turn=False,size=768),
 'wing':dict(file='Sunny_Wingback',hl=0.44,hw=0.43,tris=1500,wheels=0,paint=None,true=True,turn=False,size=512),
 'beige':dict(file='Cozy_Beige_Armchair',hl=0.355,hw=0.523,tris=1300,wheels=0,paint=None,true=True,turn=False,size=512),
 'lounge':dict(file='Lounge_Chair_Light',hl=0.427,hw=0.377,tris=1400,wheels=0,paint=None,true=True,turn=False,size=512),
 'chair':dict(file='Curved_Taupe',hl=0.294,hw=0.276,tris=1000,wheels=0,paint=None,true=True,turn=False,size=384),
 'checkout':dict(file='Checkout_Lane',hl=0.694,hw=1.3,tris=4200,wheels=0,paint=None,true=True,turn=False,size=768),
 'cart':dict(file='Shopping_Cart',hl=0.3,hw=0.5,tris=5000,wheels=0,paint=None,true=True,turn=False,size=384),
 'ticket':dict(file='Ticket_Vending',hl=0.484,hw=0.354,tris=1400,wheels=0,paint=None,true=True,turn=False,size=512),
 'palm':dict(file='dead_potted_palm',hl=0.454,hw=0.472,tris=4500,wheels=0,paint=None,true=True,turn=False,size=512),
 'pepper':dict(file='Wilted_Pepper',hl=0.234,hw=0.32,tris=3600,wheels=0,paint=None,true=True,turn=False,size=512),
 'aloe':dict(file='Potted_Desert_Rose',hl=0.258,hw=0.266,tris=2200,wheels=0,paint=None,true=True,turn=False,size=512),
 'twigs':dict(file='Chestnut_Branches',hl=0.179,hw=0.475,tris=2600,wheels=0,paint=None,true=True,turn=False,size=384),
 'bouquet':dict(file='Gilded_Dried',hl=0.13,hw=0.35,tris=4200,wheels=0,paint=None,true=True,turn=False,size=512),
}
def load(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);o=20+n+8
    p=j['meshes'][0]['primitives'][0]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];c={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
        t={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]
        s=o+v.get('byteOffset',0)+a.get('byteOffset',0);w=c*t().itemsize;st=v.get('byteStride',w)
        if st==w:return np.frombuffer(b,t,a['count']*c,s).reshape(-1,c)
        return np.lib.stride_tricks.as_strided(np.frombuffer(b,np.uint8,a['count']*st-(st-w),s),(a['count'],w),(st,1)).copy().view(t)
    m=j['materials'][0]['pbrMetallicRoughness'];im=j['images'][j['textures'][m['baseColorTexture']['index']]['source']];v=j['bufferViews'][im['bufferView']]
    tex=np.asarray(Image.open(io.BytesIO(b[o+v.get('byteOffset',0):o+v.get('byteOffset',0)+v['byteLength']])).convert('RGB'))
    return acc(p['attributes']['POSITION']).astype(float),acc(p['attributes']['TEXCOORD_0']).astype(float),acc(p['indices']).reshape(-1,3).astype(np.int64),tex
def weld(P,F):
    k=np.round(P*20000).astype(np.int64);_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True)
    F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];return P[i],F
def cut(P,F,m):
    F=F[m];u,inv=np.unique(F,return_inverse=True);return P[u],inv.reshape(-1,3)
def simp(P,F,n):
    if len(F)<=n:return P,F
    a,b=fs.simplify(P.astype(np.float32),F.astype(np.int32),target_count=int(n),agg=4);return a.astype(float),b.astype(np.int64)
def fn(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);l=np.linalg.norm(n,axis=1);return n/np.maximum(l,1e-12)[:,None],l/2
def visible(P,F):
    """Triangles some isometric view (35 deg, any heading, some tilt) can see."""
    m=trimesh.Trimesh(P,F,process=False);R=RayMeshIntersector(m);n,_=fn(P,F);T=P[F];ok=np.zeros(len(F),bool)
    for el in (24,35,50):
        for az in range(0,360,20):
            e,a=np.radians(el),np.radians(az+el);d=np.array([np.cos(e)*np.sin(a),np.sin(e),np.cos(e)*np.cos(a)])
            for w in ((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)):
                q=np.where(~ok&(n@d>.02))[0]
                if not len(q):break
                o=(T[q]*np.array(w)[None,:,None]).sum(1)+n[q]*.004+d*.002
                ok[q[~R.intersects_any(o,np.tile(d,(len(q),1)))]]=True
    return ok
def wheels(P,hw):
    """Axle z, radius and lateral span from the contact patches."""
    out=[];d=.05
    lo=P[P[:,1]<d]
    for side in (1,-1):
        q=np.sort(lo[lo[:,0]*side>hw*.4][:,2]);cuts=np.where(np.diff(q)>.4)[0]
        for g in np.split(q,cuts+1):
            if len(g)<8:continue
            w=(g[-1]-g[0])/2;out.append([side,(g[-1]+g[0])/2,(w*w+d*d)/(2*d)])
    return out
def bake(P,F,src,size,paint,name):
    """New atlas and texture for a low mesh, sampled from the source points."""
    n,area=fn(P,F);tree,col,nrm=src
    vn=np.zeros_like(P)
    _,k=tree.query(P,k=24);loc=nrm[k]
    acc=np.zeros_like(P);
    for c in range(3):np.add.at(acc,F[:,c],n*area[:,None])
    acc/=np.maximum(np.linalg.norm(acc,axis=1),1e-9)[:,None]
    w=np.maximum(0,(loc*acc[:,None]).sum(2))**2+1e-4;vn=(loc*w[...,None]).sum(1);vn/=np.maximum(np.linalg.norm(vn,axis=1),1e-9)[:,None]
    at=xatlas.Atlas();at.add_mesh(P.astype(np.float32),F.astype(np.uint32),vn.astype(np.float32))
    c=xatlas.ChartOptions();c.max_cost=8;c.normal_seam_weight=1.5;pk=xatlas.PackOptions();pk.resolution=size;pk.padding=3;pk.bilinear=True
    at.generate(c,pk);vm,I,UV=at[0];
    UV=UV.astype(float)*np.array([at.width,at.height])/max(at.width,at.height)
    I=I.astype(np.int64);S=size;tx=UV*S;pos=np.zeros((S,S,3));nn=np.zeros((S,S,3));mask=np.zeros((S,S),bool)
    PV,NV=P[vm],vn[vm]
    for t in I:
        a,b,c3=tx[t];x0,y0=np.floor(np.minimum(np.minimum(a,b),c3)-1).astype(int);x1,y1=np.ceil(np.maximum(np.maximum(a,b),c3)+1).astype(int)
        x0=max(x0,0);y0=max(y0,0);x1=min(x1,S);y1=min(y1,S)
        det=(b[0]-a[0])*(c3[1]-a[1])-(c3[0]-a[0])*(b[1]-a[1])
        if abs(det)<1e-9 or x1<=x0 or y1<=y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5)
        u=((X-a[0])*(c3[1]-a[1])-(c3[0]-a[0])*(Y-a[1]))/det;v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/det
        e=.9/np.sqrt(abs(det));m=(u>=-e)&(v>=-e)&(u+v<=1+e)
        inside=(u>=0)&(v>=0)&(u+v<=1);m&=inside|~mask[y0:y1,x0:x1]
        if not m.any():continue
        w=np.stack([1-u-v,u,v],-1)[m];yy,xx=np.nonzero(m);pos[yy+y0,xx+x0]=w@PV[t];q=w@NV[t];nn[yy+y0,xx+x0]=q;mask[yy+y0,xx+x0]=True
    yy,xx=np.nonzero(mask);Q=pos[yy,xx];N=nn[yy,xx];N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
    d,k=tree.query(Q,k=6,workers=-1);w=np.maximum(0,(nrm[k]*N[:,None]).sum(2)-.15)+1e-3;w*=1/(d*d+4e-6);C=(col[k]*w[...,None]).sum(1)/w.sum(1)[:,None]
    img=np.zeros((S,S,3));img[yy,xx]=C;a=np.zeros((S,S))
    if paint is not None:a[yy,xx]=mask_of(C,Q,paint)
    # Bleed colours into the gutter for mip levels.
    from scipy.ndimage import distance_transform_edt
    ix=distance_transform_edt(~mask,return_distances=False,return_indices=True);img=img[ix[0],ix[1]];a=a[ix[0],ix[1]]
    rgba=np.dstack([img,255-a*127]).clip(0,255).astype(np.uint8)
    return PV,NV,UV,I,rgba,mask.mean(),vm
def mask_of(C,Q,paint):
    mx,mn=C.max(1),C.min(1);sat=(mx-mn)/np.maximum(mx,1);s=lambda a,b,x:np.clip((x-a)/(b-a),0,1)
    if paint=='white':return s(120,165,mx)*(1-s(.12,.22,sat))
    if paint=='red':
        return s(.55,.75,sat)*s(60,110,C[:,0])*(C[:,1]<C[:,0]*.45)
    if paint=='orange':
        return s(.55,.72,sat)*s(90,150,C[:,0])*(C[:,1]>C[:,0]*.25)*(C[:,1]<C[:,0]*.7)
    ref,r=paint;ref=np.array(ref,float);l=C.mean(1)/ref.mean();d=np.linalg.norm(C/np.maximum(l,.35)[:,None]-ref,axis=1)
    return (1-s(r*.35,r*.75,d))*s(.4,.7,l)*(1-s(2.4,3.2,l))
def main(name,src,out):
    M=MODELS[name];f=[g for g in glob.glob(src+'/**/*.glb',recursive=True) if M['file'] in g][0]
    P,UV,F,tex=load(f);P=np.stack([P[:,2],P[:,1],-P[:,0]],1) if M.get('turn',True) else P.copy();L=P[:,2].max()-P[:,2].min();k=2*M['hl']/L;P*=k
    P[:,1]-=P[:,1].min();P[:,2]-=(P[:,2].max()+P[:,2].min())/2;P[:,0]-=(P[:,0].max()+P[:,0].min())/2
    # Body width without mirrors: 98 % of the points at belt height or below.
    lowx=np.abs(P[P[:,1]<P[:,1].max()*.42][:,0]);bw=np.quantile(lowx,.985);P[:,0]*=1 if M.get('true') else M['hw']/bw
    h=float(P[:,1].max());more=[]
    # Colour source: dense points over the original surface.
    n,area=fn(P,F);N=2600000;t=rng.choice(len(F),N,p=area/area.sum());r=rng.random((N,2));z=r.sum(1)>1;r[z]=1-r[z]
    w=np.stack([1-r.sum(1),r[:,0],r[:,1]],1);T=F[t];sp=(P[T]*w[...,None]).sum(1);su=(UV[T]*w[...,None]).sum(1)
    H,W=tex.shape[:2];sc=tex[np.clip((su[:,1]%1*H).astype(int),0,H-1),np.clip((su[:,0]%1*W).astype(int),0,W-1)].astype(float)
    source=(cKDTree(sp),sc,n[t])
    P,F=weld(P,F)
    ax=[];wheel=None
    if M['wheels']:
        for s,z,r in wheels(P,M['hw']):ax.append((s,z,r))
        print(name,'wheels',[(s,round(z,2),round(r,3)) for s,z,r in ax],'h',round(h,2))
        rear=min(a[1] for a in ax);front=max(a[1] for a in ax);rr=float(np.median([a[2] for a in ax if a[1]<0]))
        M.update(M.get('fix',{}));rr=M.get('r',rr);rear=M.get('rear',rear);front=M.get('front',front)
        if M['wheels']>2: # second rear axle
            zs=sorted(a[1] for a in ax if a[1]<0);mid=float(np.mean([z for z in zs if z-zs[0]>.6]));more=[mid];rear=float(np.mean([z for z in zs if z-zs[0]<=.6]))
        c=P[F].mean(1);inn=M['hw']*.52
        def zone(z,rad):return (np.hypot(c[:,1]-rr,c[:,2]-z)<rad)&(np.abs(c[:,0])>inn)&(np.abs(c[:,0])<M['hw']+.06)
        # The tyre stands behind the arch lip: above the hub only what is not the outer skin.
        wh=zone(rear,rr*1.03)&(c[:,0]>0);cutz=zone(rear,rr*1.03)|zone(front,rr*1.06)
        for z in more:cutz|=zone(z,rr*1.03)
        cutz&=~((c[:,1]>rr)&(np.abs(c[:,0])<M['hw']*.72));wheel=cut(P,F,wh);P,F=cut(P,F,~cutz)
    P,F=simp(P,F,120000 if M.get('true') else 60000)
    # Large flat faces of a light model may be half hidden: keep them all.
    if len(F)>20000:P,F=cut(P,F,visible(P,F))
    P,F=simp(P,F,M['tris'])
    if wheel is not None:
        wp,wf=simp(*wheel,30000);wp,wf=cut(wp,wf,visible(wp,wf)|(fn(wp,wf)[0][:,0]>.3));wp,wf=simp(wp,wf,420);F=np.vstack([F,wf+len(P)]);nb=len(P);P=np.vstack([P,wp])
    PV,NV,U,I,img,fill,vm=bake(P,F,source,M.get('size',1024),M['paint'],name)
    # Snow load: highest surface under a grid.
    R=RayMeshIntersector(trimesh.Trimesh(P,F,process=False));gx=np.linspace(-1,1,15)*M['hw'];gz=np.linspace(-1,1,41)*M['hl']*.99
    G=np.stack(np.meshgrid(gz,gx,indexing='ij'),-1).reshape(-1,2);o=np.stack([G[:,1],np.full(len(G),h+1),G[:,0]],1)
    loc,ri,_=R.intersects_location(o,np.tile([0,-1,0],(len(o),1)),multiple_hits=False);top=np.zeros(len(G));top[ri]=loc[:,1]
    np.savez_compressed(f'{out}/{name}.npz',p=PV,n=NV,uv=U,i=I,top=top.reshape(41,15),h=M.get('h',h),more=more,hl=M['hl'],hw=M['hw'],nb=nb if wheel is not None else len(P),
      wheel=np.array([rr,front,rear]) if wheel is not None else np.zeros(0),vm=vm)
    Image.fromarray(img,'RGBA').save(f'{out}/{name}.png')
    print(name,'tris',len(I),'verts',len(PV),'atlas %.0f%%'%(fill*100),flush=True)
if __name__=='__main__':
    src,out=sys.argv[1:3];os.makedirs(out,exist_ok=True)
    for n in sys.argv[3:] or MODELS:main(n,src,out)
