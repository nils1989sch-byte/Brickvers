"""Bakes the relief of the user's Meshy originals onto the finished game models.

python3 bake.py <folder with .glb files> <work folder> [names...]   one .webp per model
python3 bake.py pack <work folder>             writes game/world/skin-data.js

The shapes and atlases of the game stay as they are: they are read back from
autos-data.js and its siblings, each texel looks up the original surface next to
it. One picture per model holds four grey maps: normal x and y (top), roughness
and metalness (below, half size). skin.js puts them together again.
prep.py of the zombies calls source() and maps() itself.
"""
import sys,io,json,base64,glob,re,struct
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
HERE=Path(__file__).resolve();ROOT=HERE.parents[2];sys.path.insert(0,str(HERE.parents[1]/'autos'))
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
# Size of the maps: things seen close (inventory) get more.
SIZE={'rifle':1024,'shotgun':1024,'axe':768,'frag':256,'molotov':256,'plane':1024,'loco':1024,'coach':1024,'railcar':1024,
 'pickup':1024,'suv':1024,'police':1024,'classic':1024,'merc':1024,'scarlet':1024,'wagon':1024,'plough':1024,'humvee':1024,'army':1024}
# Size and quality in the game file. A pixel of the picture is about 18 mm of
# the world, so only what the inventory shows large gets a large map.
FINAL={'hero':(1024,72),'rifle':(1024,66),'shotgun':(768,66),'axe':(512,70),'plane':(768,60),'coach':(768,60),'railcar':(768,60),'loco':(768,60),**{n:(640,62) for n in('pickup','suv','police','classic','merc','scarlet','wagon','plough','humvee')}}
def pictures(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);o=28+n;m=j['materials'][0];pb=m['pbrMetallicRoughness']
    def pic(t):
        if not t:return None
        v=j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']];s=o+v.get('byteOffset',0)
        return np.asarray(Image.open(io.BytesIO(b[s:s+v['byteLength']])).convert('RGB'))
    return pic(m.get('normalTexture')),pic(pb.get('metallicRoughnessTexture')),pb.get('roughnessFactor',1),pb.get('metallicFactor',1)
def at(tex,uv):
    H,W=tex.shape[:2];return tex[(uv[:,1]%1*H).astype(int).clip(0,H-1),(uv[:,0]%1*W).astype(int).clip(0,W-1)]
def source(f,P,UV,F,count=2200000,seed=4):
    """Points over the original: position, true normal, roughness, metalness.
    P: positions already in the space of the game model."""
    rng=np.random.default_rng(seed);T=P[F];e1,e2=T[:,1]-T[:,0],T[:,2]-T[:,0];fn=np.cross(e1,e2);area=np.linalg.norm(fn,axis=1)
    k=np.round(P*20000).astype(np.int64);_,inv=np.unique(k,axis=0,return_inverse=True);inv=inv.reshape(-1);vn=np.zeros((inv.max()+1,3))
    for c in range(3):np.add.at(vn,inv[F[:,c]],fn)
    vn=unit(vn)[inv]
    t=rng.choice(len(F),count,p=area/area.sum());r=rng.random((count,2));z=r.sum(1)>1;r[z]=1-r[z];w=np.stack([1-r.sum(1),r[:,0],r[:,1]],1)
    sp=(P[F[t]]*w[...,None]).sum(1);uv=(UV[F[t]]*w[...,None]).sum(1);n=(vn[F[t]]*w[...,None]).sum(1);g=unit(fn[t])
    # A hard edge keeps its face, a curve its smooth normal.
    n=unit(np.where(((unit(n)*g).sum(1)>.8)[:,None],n,g));nor,mr,rf,mf=pictures(f)
    if nor is not None:
        U=UV[F[t]];d1,d2=U[:,1]-U[:,0],U[:,2]-U[:,0];det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1];det=np.where(np.abs(det)<1e-14,1e-14,det)[:,None]
        tu=(e1[t]*d2[:,1:]-e2[t]*d1[:,1:])/det;tv=(e2[t]*d1[:,:1]-e1[t]*d2[:,:1])/det
        tu=unit(tu-n*(tu*n).sum(1,keepdims=True));tv=unit(tv-n*(tv*n).sum(1,keepdims=True));m=at(nor,uv)/127.5-1
        n=unit(tu*m[:,:1]-tv*m[:,1:2]+n*np.maximum(m[:,2:],.05)) # green points up the picture
    q=at(mr,uv)/255. if mr is not None else np.full((count,3),.0)+[0,.8,0]
    return cKDTree(sp),n,q[:,1]*rf,q[:,2]*mf,g
def maps(P,N,UV,I,src,size):
    """The four maps for a low mesh with its atlas, in the frame three.js derives from the uv."""
    tree,sn,sr,sm,sg=src;S=size;tx=UV*S;pos=np.zeros((S,S,3));nn=np.zeros((S,S,3));mask=np.zeros((S,S),bool);tri=np.zeros((S,S),int)
    for q,t in enumerate(I):
        a,b,c=tx[t];x0,y0=np.floor(np.minimum(np.minimum(a,b),c)-1).astype(int).clip(0);x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)+1).astype(int).clip(0,S)
        det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(det)<1e-9 or x1<=x0 or y1<=y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);u=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/det;v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/det
        e=.9/np.sqrt(abs(det));m=(u>=-e)&(v>=-e)&(u+v<=1+e);m&=((u>=0)&(v>=0)&(u+v<=1))|~mask[y0:y1,x0:x1]
        if not m.any():continue
        w=np.stack([1-u-v,u,v],-1)[m];yy,xx=np.nonzero(m);yy+=y0;xx+=x0;pos[yy,xx]=w@P[t];nn[yy,xx]=w@N[t];tri[yy,xx]=q;mask[yy,xx]=True
    yy,xx=np.nonzero(mask);Q=pos[yy,xx];n=unit(nn[yy,xx]);d,k=tree.query(Q,k=5,workers=2);w=np.maximum(0,(sg[k]*n[:,None]).sum(2)-.1)+1e-4;w*=1/(d*d+2e-6);w/=w.sum(1,keepdims=True)
    D=unit((sn[k]*w[...,None]).sum(1));R=(sr[k]*w).sum(1);M=(sm[k]*w).sum(1)
    t=I[tri[yy,xx]];e1,e2=P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]];d1,d2=UV[t[:,1]]-UV[t[:,0]],UV[t[:,2]]-UV[t[:,0]]
    f=np.cross(e1,e2);ff=np.maximum((f*f).sum(1,keepdims=True),1e-20)
    grad=lambda a,b:(np.cross(e2,f)*a[:,None]+np.cross(f,e1)*b[:,None])/ff # gradient of a value over the triangle
    gu,gv=grad(d1[:,0],d2[:,0]),grad(d1[:,1],d2[:,1])
    gu-=n*(gu*n).sum(1,keepdims=True);gv-=n*(gv*n).sum(1,keepdims=True);s=np.sqrt(np.maximum((gu*gu).sum(1),(gv*gv).sum(1)))[:,None]+1e-12;gu/=s;gv/=s
    A=np.stack([gu,gv,n],2);A+=np.eye(3)*1e-5;m=unit(np.linalg.solve(A,D[...,None])[...,0]);flat=m[:,2]<.2;m[flat]=unit(np.where(flat[:,None],m*[1,1,0]+[0,0,.35],m))[flat]
    out=np.zeros((S,S,4));out[...,:2]=.5;out[yy,xx]=np.stack([m[:,0]*.5+.5,m[:,1]*.5+.5,R,M],1)
    ix=distance_transform_edt(~mask,return_distances=False,return_indices=True);return out[ix[0],ix[1]]
def picture(o,q=82):
    S=len(o);g=lambda a:Image.fromarray((a*255).round().clip(0,255).astype(np.uint8));c=Image.new('L',(2*S,S+S//2),128)
    c.paste(g(o[...,0]),(0,0));c.paste(g(o[...,1]),(S,0));c.paste(g(o[...,2]).resize((S//2,S//2),Image.BOX),(0,S));c.paste(g(o[...,3]).resize((S//2,S//2),Image.BOX),(S//2,S))
    b=io.BytesIO();c.convert('RGB').save(b,'WEBP',quality=q,method=6);return b.getvalue()
def autos():
    D={}
    for n in('autos','wrecks','gear','melee','home'):
        s=(ROOT/f'game/world/{n}-data.js').read_text();a=s.index('{"');D.update(json.JSONDecoder().raw_decode(s[a:])[0])
    return D
def place(P,M):
    """The same steps as main() of autos/prep.py before it cuts anything."""
    P=np.stack([P[:,2],P[:,1],-P[:,0]],1) if M.get('turn',True) else P.copy();P*=2*M['hl']/(P[:,2].max()-P[:,2].min());P[:,1]-=P[:,1].min()
    P[:,2]-=(P[:,2].max()+P[:,2].min())/2;P[:,0]-=(P[:,0].max()+P[:,0].min())/2;x=np.abs(P[P[:,1]<P[:,1].max()*.42][:,0]);P[:,0]*=1 if M.get('true') else M['hw']/np.quantile(x,.985);return P
def main(name,src,out,D):
    import prep as A
    M=A.MODELS[name];f=[g for g in glob.glob(src+'/**/*.glb',recursive=True) if M['file'] in g][0];P,UV,F,_=A.load(f);P=place(P,M)
    d=D[name];g=lambda k,t,c:np.frombuffer(base64.b64decode(d[k]),t).reshape(-1,c)
    p,n,u,i=g('p','<i2',3)/d['scale'] if 'scale' in d else g('p','<i2',3)/3000,unit(g('n','i1',3)/127.),g('u','<u2',2)/65535.,g('i','<u2',3).astype(int)
    s=source(f,P,UV,F);far=np.median(s[0].query(p)[0]);w=Image.open(io.BytesIO(base64.b64decode(d['tex'].split(',')[1]))).size[0]
    o=maps(p,n,u,i,s,SIZE.get(name,min(512,w)));b=picture(o);Path(out,name+'.webp').write_bytes(b)
    print(name,'median distance %.4f'%far,'rough %.2f metal %.2f'%(o[...,2].mean(),o[...,3].mean()),len(b)//1024,'KB',flush=True)
if __name__=='__main__':
    if sys.argv[1]=='pack':
        d={}
        for f in sorted(Path(sys.argv[2]).glob('*.webp')):
            n=f.stem;S=FINAL.get(n,(512,66) if SIZE.get(n)==1024 else (0,66));im=Image.open(f).convert('RGB');w=S[0] or min(im.width//2,384 if n[:2]!='z-' else 512)
            b=io.BytesIO();im.resize((2*w,w*3//2),Image.LANCZOS).save(b,'WEBP',quality=S[1],method=6);d[n]='data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode();print(n,w,len(d[n])//1024,end=' KB, ')
        o=ROOT/'game/world/skin-data.js'
        o.write_text('// Generated by art/relief/bake.py from the Meshy models of the user. Do not edit.\nvar SKIN_DATA='+json.dumps(d,separators=(',',':'))+';\n');print(len(d),'models',o.stat().st_size//1024,'KB')
    else:
        D=autos()
        for n in sys.argv[3:] or D:main(n,*sys.argv[1:3],D)
