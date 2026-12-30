"""Turns the user's Meshy zombies (no skeletons, any upright pose) into game models.

python3 prep.py <folder with .glb files> <work folder> [names...]   one .json each
python3 prep.py pack <work folder>              writes game/world/zombie-data.js

MODELS lists the joints of every figure in its own pose, in metres after
scaling to `h`. Each bone is turned, stretched and moved onto the joint of
Actors.person(), which also straightens a figure caught in mid-stride. Three
levels of detail with their own atlas. Needs scikit-image and the packages
listed in ../autos/prep.py.
"""
import sys,io,json,base64,glob
from pathlib import Path
import numpy as np
from PIL import Image
HERE=Path(__file__).resolve();sys.path.insert(0,str(HERE.parents[1]/'autos'))
import prep as A
sys.path.insert(0,str(HERE.parents[1]/'skin'));import bake as R
from scipy.spatial import cKDTree
from scipy import ndimage as nd
from skimage import measure
s=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# Symmetric figures: neck height, then (x,y) of shoulder, elbow, wrist, hip,
# knee, ankle. pit: armpit x,y and how fast arm and trunk part below it.
# part: x range within a file that holds several figures. out: arm offset.
MODELS={
 'walker':dict(file='Hollow_Walker',h=1.76,neck=1.5,j=((.2,1.41),(.45,1.41),(.7,1.41),(.11,.9),(.155,.49),(.19,.1)),pit=(.2,1.2,3)),
 'flannel':dict(file='Tattered_Clothes',h=1.77,neck=1.545,j=((.18,1.41),(.42,1.31),(.66,1.2),(.097,.9),(.135,.45),(.165,.115)),pit=(.22,1.24,1.5)),
 'leather':dict(file='Risen_Wastelander',h=1.78,neck=1.52,j=((.168,1.39),(.34,1.22),(.48,1.02),(.094,.875),(.165,.45),(.2,.115)),pit=(.21,1.18,.43)),
 'prisoner':dict(file='Undead_Prisoner',h=1.76,neck=1.525,j=((.176,1.39),(.36,1.19),(.57,1.),(.097,.89),(.14,.46),(.18,.14)),pit=(.2,1.19,.8)),
 'teen':dict(file='Dead_Trio',part=(-2,-.36),h=1.7,neck=1.49,j=((.17,1.38),(.28,1.1),(.375,.87),(.1,.88),(.14,.5),(.15,.1)),pit=(.195,1.19,.17)),
 'heavy':dict(file='Dead_Trio',part=(-.36,.295),h=1.7,neck=1.44,j=((.24,1.34),(.36,1.09),(.44,.9),(.15,.86),(.19,.45),(.2,.1)),pit=(.24,1.18,.26),out=.075),
 'tank':dict(file='Dead_Trio',part=(.295,2),h=1.78,neck=1.49,j=((.21,1.38),(.35,1.14),(.4,.93),(.11,.88),(.15,.5),(.165,.12)),pit=(.2,1.2,.32)),
 # Caught in mid-stride with the arms out: full 3D joints, -x side first.
 'officer':dict(file='Police_Officer',h=1.78,neck=(.05,1.46,-.05),crown=(-.04,1.73,-.02),pelvis=(.136,.92,-.155),
  side=(((-.064,1.36,-.127),(-.17,1.23,.015),(-.337,1.17,.27),(.037,.9,-.14),(.037,.5,-.02),(0,.11,-.04)),
        ((.32,1.41,-.04),(.37,1.36,.146),(.35,1.32,.42),(.235,.9,-.17),(.27,.52,-.165),(.34,.165,-.415)))),
 'infantry':dict(file='Undead_Infantryman',h=1.78,neck=1.44,j=((.2,1.35),(.37,1.12),(.5,.92),(.1,.88),(.155,.47),(.185,.12)),pit=(.225,1.2,.5)),
 'camo':dict(file='CamoMaleZombie',h=1.8,neck=1.48,j=((.2,1.39),(.35,1.14),(.44,.95),(.1,.9),(.165,.53),(.2,.12)),pit=(.21,1.22,.38)),
 # The two giants keep their own build: rig = heights of ankle, knee, hip, wrist, elbow, shoulder, neck.
 'hazmat':dict(file='Biohazard_Behemoth',low=.5,fat=.04,h=1.84,neck=(.1,1.42,.08),crown=(.13,1.74,.2),pelvis=(.03,.66,-.12),rig=(.1,.4,.66,.88,1.13,1.42,1.45),out=.2,
  side=(((-.27,1.45,-.02),(-.62,1.18,.2),(-.66,1.0,.48),(-.27,.64,-.08),(-.42,.4,.09),(-.47,.12,.08)),
        ((.42,1.42,-.14),(.62,1.1,-.32),(.71,.84,-.12),(.32,.62,-.2),(.42,.4,-.38),(.47,.12,-.52)))),
 'colossus':dict(file='Blight_Colossus',low=.48,fat=.05,h=1.9,neck=(.13,1.45,.06),crown=(.17,1.74,.17),pelvis=(.08,.9,-.02),rig=(.1,.5,.9,.78,1.1,1.42,1.48),out=.12,
  side=(((-.25,1.42,.12),(-.45,1.1,.28),(-.48,.78,.36),(-.08,.88,.02),(-.2,.5,.0),(-.3,.12,.03)),
        ((.36,1.42,-.24),(.47,1.13,-.38),(.55,.88,-.28),(.22,.88,-.08),(.3,.5,-.16),(.34,.12,-.24)))),
 # The player: arms posed around the gun of Actors.person(0), boots with their own bones.
 'hero':dict(file='Charakter',h=1.76,neck=1.5,j=((.2,1.39),(.36,1.19),(.52,1.0),(.1,.88),(.17,.46),(.215,.13)),pit=(.215,1.27,.56),hero=True),
}
RIG=(.1,.48,.9,.9,1.15,1.4,1.5)
OFF=('hazmat','colossus') # ready, but left out of the game (the user finds them out of place)
REF=1.76
unit=lambda v:v/np.linalg.norm(v)
def turn(a,b):
    """Shortest rotation from direction a to b."""
    a,b=unit(a),unit(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def bone(a0,a1,b0,b1,stretch=True):
    """Affine map taking the segment a0-a1 onto b0-b1."""
    a0,a1,b0,b1=map(np.asarray,(a0,a1,b0,b1));R=turn(a1-a0,b1-b0);d=unit(a1-a0);k=np.linalg.norm(b1-b0)/np.linalg.norm(a1-a0) if stretch else 1
    return R@(np.eye(3)+(k-1)*np.outer(d,d)),R,a0.astype(float),b0.astype(float)
def skeleton(m,P):
    k=m['h']/REF
    if 'side' in m:sd=[[np.array(q)*1. for q in x] for x in m['side']];neck,pel,crown=(np.array(m[q])*1. for q in('neck','pelvis','crown'))
    else:
        mid=lambda x,y:np.array([x,y,(lambda q:(np.quantile(q,.05)+np.quantile(q,.95))/2)(P[(np.hypot(P[:,0]-x,P[:,1]-y)<.045)][:,2])])
        sd=[[mid(q*x,y) for x,y in m['j']] for q in(-1,1)];tz=(sd[0][3][2]+sd[1][3][2])/2;neck=np.array([0,m['neck'],tz]);pel=np.array([0,.9,tz]);crown=neck+[0,.2,0]
    return sd,neck,pel,crown
# 0 hip 1 torso 2 head 3/4 upper arm -x/+x 5/6 forearm 7/8 thigh 9/10 shin
def weights(P,m,J):
    sd,neck,pel,crown=J;W=np.zeros((len(P),11));arm=np.zeros(len(P))
    cut=lambda q,a,b,w:s(-w,w,(P-q)@unit(unit(q-a)+unit(b-q)))
    for q,(S,E,H,*_) in enumerate(sd):
        if 'pit' in m:
            ax,ay,sl=m['pit'];x,y=P[:,0]*(2*q-1),P[:,1];top=S[1]+.08
            edge=np.where(y<ay,ax+(ay-y)*sl,ax+(np.abs(S[0])-.03-ax)*np.clip((y-ay)/(top-ay),0,1));wd=np.where(y<ay,np.clip(.05-(ay-y)*.4,.012,1),.05);a=s(-wd,wd,x-edge)*(y>.5)
        else:
            tip=H+unit(H-E)*.1+np.array([0,-.08,0]);d=np.full(len(P),9.)
            for u,v in((S,E),(E,H),(H,tip)):t=np.clip((P-u)@(v-u)/((v-u)@(v-u)),0,1);d=np.minimum(d,np.linalg.norm(P-u-t[:,None]*(v-u),axis=1))
            far=.1*s(0,.25,(P-E)@unit(H-E));a=s(-.03,.07,(P-S)@unit(E-S))*(1-s(.095+far+m.get('fat',0),.125+far+m.get('fat',0),d))*(P[:,1]>m.get('low',1.02))
        if 'rig' in m: # hands beside wide hips: what lies nearer to the thigh stays there
            L,K=sd[q][3:5];t=np.clip((P-L)@(K-L)/((K-L)@(K-L)),-.35,1);leg=np.linalg.norm(P-L-t[:,None]*(K-L),axis=1);a=a*np.where(P[:,1]<L[1]+.2,1-s(.68,.82,d/np.maximum(leg,1e-6)),1)
        f=cut(E,S,H,.055);a=a*(1-arm);W[:,3+q]=a*(1-f);W[:,5+q]=a*f;arm+=a
    rest=1-arm;up=unit(neck-pel);head=s(-.05,.05,(P-neck)@unit(up+unit(crown-neck)))*rest;h=(P-pel)@up;tors=s(0,.16,h)*(rest-head)
    leg=(1-s(-.13,.04,h))*rest;mx=(sd[0][3]+sd[1][3])/2;w=sd[1][3]-sd[0][3]
    if 'pit' in m:r=s(-.03,.03,P[:,0])
    else:
        d=[]
        for _,_,_,H,K,F in sd:
            e=np.full(len(P),9.)
            for u,v in((H,K),(K,F),(F,F+[0,-.08,.1])):t=np.clip((P-u)@(v-u)/((v-u)@(v-u)),0,1);e=np.minimum(e,np.linalg.norm(P-u-t[:,None]*(v-u),axis=1))
            d.append(e)
        r=s(-.03,.03,d[0]-d[1])
    for q,(_,_,_,H,K,F) in enumerate(sd):
        f=cut(K,H,F,.07);g=leg*(r if q else 1-r);W[:,7+q]=g*(1-f);W[:,9+q]=g*f
    W[:,2]=head;W[:,1]=tors;W[:,0]=np.maximum(0,rest-head-tors-leg)
    if m.get('hero'):
        k=1-s(.1,.19,P[:,1]);W=np.hstack([W,W[:,9:]*k[:,None]]);W[:,9:11]*=1-k[:,None]
    o=np.argsort(-W,1)[:,:2];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);return o,w
def straighten(P,N,o,w,m,J):
    """Rest pose of the rig: upright, arms and legs hanging."""
    sd,neck,pel,crown=J;c=pel*[1,0,1];T=[None]*13;A0,K0,H0,W0,E0,S0,N0=m.get('rig',RIG);half=lambda q:abs((q-c)[0])
    T[1]=bone(pel,neck,(0,H0,0),(0,N0,.01));T[0]=T[1];T[2]=bone(neck,crown,(0,N0,.01),(0,N0+.2,.03),False)
    wide=np.linalg.norm(sd[1][0]-sd[0][0])/2;hips=np.linalg.norm(sd[1][3]-sd[0][3])/2
    for q,(S,E,H,L,K,F) in enumerate(sd):
        g=2*q-1;x=max(wide,.18)+m.get('out',0)*.3;u=np.array([g*x,S0,0]);e=np.array([g*(x+.045+m.get('out',0)),E0,0]);h=np.array([e[0]+g*.02,W0,.02])
        T[3+q]=bone(S,E,u,e);T[5+q]=bone(E,H,e,h)
        lx=(hips+.11)/2;a=np.array([g*lx,H0,0]);k=np.array([g*(lx+.012),K0,.005]);f=np.array([g*(lx+.02),A0,-.01])
        if m.get('hero'):
            u=np.array([g*.2,1.395,0]);e,h=(np.array(v) for v in(((-.29,1.16,-.02),(-.1,1.27,.2)) if q==0 else ((.2,1.18,.17),(-.055,1.295,.47))))
            T[3+q]=bone(S,E,u,e);T[5+q]=bone(E,H,e,h);a,k,f=np.array([g*.11,.91,0]),np.array([g*.11,.494,0]),np.array([g*.11,.121,0]);T[11+q]=bone(F,F-[0,.1,0],f,f-[0,.1,0])
        T[7+q]=bone(L,K,a,k);T[9+q]=bone(K,F,k,f)
    V=np.zeros_like(P);M=np.zeros_like(N)
    for j in range(2):
        for b in range(13):
            z=o[:,j]==b
            if not z.any():continue
            A_,R,p,t=T[b];V[z]+=w[z,j,None]*((P[z]-p)@A_.T+t);M[z]+=w[z,j,None]*(N[z]@R.T)
    V[:,1]-=np.quantile(V[:,1],.004);return V,M/np.maximum(np.linalg.norm(M,axis=1),1e-9)[:,None]
def shell(g,sp):
    """One closed skin: the scan has inner layers the simplifier cannot collapse."""
    lo=sp.min(0)-6*g;ix=np.round((sp-lo)/g).astype(int);V=np.zeros(ix.max(0)+7,bool);V[tuple(ix.T)]=True
    V=nd.binary_erosion(nd.binary_fill_holes(nd.binary_dilation(V)),iterations=1)
    v,f,_,_=measure.marching_cubes(nd.gaussian_filter(V.astype(float),.7),.42);return v*g+lo,f[:,::-1].astype(np.int64)
b64=lambda a:base64.b64encode(a.tobytes()).decode()
def main(name,src,out):
    m=MODELS[name];f=[g for g in glob.glob(src+'/**/*.glb',recursive=True) if m['file'] in g][0];P,UV,F,tex=A.load(f)
    if 'part' in m:a,b=m['part'];x=P[F].mean(1)[:,0];F=F[(x>a)&(x<b)];u,F=np.unique(F,return_inverse=True);F=F.reshape(-1,3);P,UV=P[u],UV[u]
    lo,hi=P.min(0),P.max(0);P=(P-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*REF/(hi[1]-lo[1]);relief=R.source(f,P,UV,F)
    n,area=A.fn(P,F);M=1500000;t=A.rng.choice(len(F),M,p=area/area.sum());r=A.rng.random((M,2));z=r.sum(1)>1;r[z]=1-r[z]
    w=np.stack([1-r.sum(1),r[:,0],r[:,1]],1);T=F[t];sp=(P[T]*w[...,None]).sum(1);su=(UV[T]*w[...,None]).sum(1);H,W=tex.shape[:2]
    sc=tex[(su[:,1]%1*H).astype(int).clip(0,H-1),(su[:,0]%1*W).astype(int).clip(0,W-1)]/255.
    # Same brightness for all: at night a black jacket would be a hole in the picture.
    lum=np.median(sc.mean(1));g=float(np.clip(np.log(.33)/np.log(max(lum,.01)),.7,1));sc=255*sc**g
    J=skeleton(m,sp);src_=(cKDTree(sp),sc,n[t]);P,F=A.weld(P,F);lods=[]
    if len(F)>200000:P,F=A.simp(P,F,120000)
    for tris,size in(((14000,2048),) if m.get('hero') else ((4200,768),(1500,384),(420,192)) if 'rig' in m else ((3600,768),(1300,384),(420,192))):
        q,f=P,F
        if tris<2000:q,f=shell(.012 if tris>1000 else .016,sp)
        q,f=A.simp(q,f,tris)
        if len(f)>tris*1.25:q,f=A.simp(*shell(.009,sp),tris)
        PV,NV,U,I,img,fill,_=A.bake(q,f,src_,size,None,'z')
        if tris>2000:Path(out,('hero' if m.get('hero') else 'z-'+name)+'.webp').write_bytes(R.picture(R.maps(PV,NV,U,I,relief,1024 if m.get('hero') else 512),80 if m.get('hero') else 74))
        o,w=weights(PV,m,J);PV,NV=straighten(PV,NV,o,w,m,J)
        buf=io.BytesIO();Image.fromarray(img[...,:3]).save(buf,'WEBP',quality=84,method=6)
        lods.append(dict(p=b64(np.round(PV*8000).astype('<i2')),n=b64(np.round(NV*127).astype('i1')),u=b64(np.round(U*65535).clip(0,65535).astype('<u2')),i=b64(I.astype('<u2')),
          b=b64(o.astype('u1')),w=b64(np.round(w[:,0]*255).astype('u1')),tex='data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()))
        print(name,tris,'→',len(I),'tris',len(PV),'verts',len(buf.getvalue())//1024,'KB atlas %.0f%% gamma %.2f'%(fill*100,g),PV.min(0).round(2),PV.max(0).round(2),flush=True)
    Path(out,name+'.json').write_text(json.dumps(dict(name=name,h=round(m['h']/REF,3),lods=lods,**({'rig':m['rig']} if 'rig' in m else {})),separators=(',',':')))
if __name__=='__main__':
    if sys.argv[1]=='pack':
        d=[json.loads(Path(sys.argv[2],n+'.json').read_text()) for n in MODELS if n!='hero' and n not in OFF];hero=Path(sys.argv[2],'hero.json').read_text();o=HERE.parents[2]/'game/world/zombie-data.js'
        o.write_text('// Generated by art/zombie/prep.py from the Meshy models of the user. Do not edit.\nvar ZOMBIE_DATA='+json.dumps(d,separators=(',',':'))+';\nvar HERO_DATA='+hero+';\n');print(o.stat().st_size//1024,'KB')
    else:
        for n in sys.argv[3:] or MODELS:main(n,*sys.argv[1:3])
