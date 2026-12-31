"""python3 art/unreal/export.py <folder with .glb files> <out> figures|props|cars [names...]
Models for the Unreal version, from the user's original GLBs (Meshy).
figures  all in one A-pose on one skeleton with the bone names of Unreal's
         mannequin; joints and weights are those of art/zombie/prep.py
props    weapons, throwables, boxes;  cars  wheels as parts of their own
FBX in centimetres. Figures look along +Y, vehicles and weapons along +X in
Unreal. Textures _D (colour), _N (normal, DirectX), _ORM (occlusion white,
roughness, metal). Needs bpy and the packages of art/autos/prep.py."""
import sys,json,struct,io,glob
from pathlib import Path
import numpy as np
from PIL import Image
HERE=Path(__file__).resolve();sys.path.insert(0,str(HERE.parents[1]/'autos'));import prep as A
AUTOS=A.MODELS;rng=np.random.default_rng(7)
sys.path.insert(0,str(HERE.parents[1]/'zombie'))
import importlib.util
q=importlib.util.spec_from_file_location('zprep',HERE.parents[1]/'zombie/prep.py');Z=importlib.util.module_from_spec(q);q.loader.exec_module(Z)
import bpy,bmesh
from mathutils import Vector
unit=Z.unit
def textures(f,d,name,size):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);o=20+n+8;m=j['materials'][0];p=m.get('pbrMetallicRoughness',{})
    def pic(t):
        im=j['images'][j['textures'][t['index']]['source']];v=j['bufferViews'][im['bufferView']];s=o+v.get('byteOffset',0);return Image.open(io.BytesIO(b[s:s+v['byteLength']])).convert('RGB')
    out={}
    def put(k,im,s,q):
        if max(im.size)>s:im=im.resize((s,s),Image.LANCZOS)
        g=d/f'T_{name}_{k}.jpg';im.save(g,quality=q,subsampling=0 if k=='N' else 2);out[k]=g
    put('D',pic(p['baseColorTexture']),size,90)
    if 'normalTexture' in m:a=np.array(pic(m['normalTexture']));a[...,1]=255-a[...,1];put('N',Image.fromarray(a),size,90)
    if 'metallicRoughnessTexture' in p:a=np.array(pic(p['metallicRoughnessTexture']));a[...,0]=255;put('ORM',Image.fromarray(a),size//2,88)
    return out
def mesh(name,P,UV,F,tris,tex):
    """P already in the axes of Blender, centimetres."""
    k=np.round(P*200).astype(np.int64);_,ix,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);G=inv.reshape(-1)[F];ok=(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2]);G=G[ok];F=F[ok];used,G=np.unique(G,return_inverse=True);G=G.reshape(-1,3);ix=ix[used]
    me=bpy.data.meshes.new(name);me.from_pydata(P[ix].tolist(),[],G.tolist());u=me.uv_layers.new(name='UV');uv=UV.copy();uv[:,1]=1-uv[:,1]
    L=np.empty(len(me.loops),np.int64);me.loops.foreach_get('vertex_index',L)
    if len(L)!=G.size:raise SystemExit('faces lost')
    u.data.foreach_set('uv',uv[F.ravel()].astype(np.float32).ravel());me.validate()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    m=bpy.data.materials.new('M_'+name);m.use_nodes=True;n=m.node_tree;t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(tex['D']));n.links.new(t.outputs[0],n.nodes['Principled BSDF'].inputs['Base Color']);me.materials.append(m)
    if len(G)>tris:
        q=o.modifiers.new('d','DECIMATE');q.ratio=tris/len(G);q.use_collapse_triangulate=True;bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.modifier_apply(modifier='d');o.select_set(False)
    for p in o.data.polygons:p.use_smooth=True
    return o
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene.unit_settings;s.system='METRIC';s.scale_length=.01
def save(f,objs,**k):
    for o in bpy.context.scene.objects:o.select_set(o in objs)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.export_scene.fbx(filepath=str(f),use_selection=True,add_leaf_bones=False,mesh_smooth_type='FACE',path_mode='RELATIVE',bake_anim=False,use_armature_deform_only=False,primary_bone_axis='Y',secondary_bone_axis='X',**k)
find=lambda src,k:[g for g in sorted(glob.glob(src+'/**/*.glb',recursive=True)) if k in g][0]
# ---------- figures ----------
S0,N0,H0,K0,A0=1.41,1.50,.92,.49,.10;D=np.array([np.sin(np.radians(45)),-np.cos(np.radians(45)),0]);SH,HIP,ARM=.185,.105,.255
def joints():
    J=dict(root=(0,0,0),pelvis=(0,.97,0),spine_01=(0,1.05,.005),spine_02=(0,1.17,.005),spine_03=(0,1.30,0),neck_01=(0,N0,.01),head=(0,N0+.09,.02),head_end=(0,1.76,.02))
    for g,s in((1,'l'),(-1,'r')):
        d=D*[g,1,1];u=np.array([g*SH,S0,0]);e=u+d*ARM;h=e+d*ARM+[0,0,.02]
        J.update({'clavicle_'+s:(g*.03,1.42,.01),'upperarm_'+s:u,'lowerarm_'+s:e,'hand_'+s:h,'hand_end_'+s:h+d*.09,'thigh_'+s:(g*HIP,H0,0),'calf_'+s:(g*(HIP+.01),K0,.005),'foot_'+s:(g*(HIP+.015),A0,-.02),'ball_'+s:(g*(HIP+.02),.03,.10),'ball_end_'+s:(g*(HIP+.02),.03,.17)})
    return {k:np.array(v,float) for k,v in J.items()}
CHAIN={'pelvis':('root','spine_01'),'spine_01':('pelvis','spine_02'),'spine_02':('spine_01','spine_03'),'spine_03':('spine_02','neck_01'),'neck_01':('spine_03','head'),'head':('neck_01','head_end')}
for s in 'lr':CHAIN.update({'clavicle_'+s:('spine_03','upperarm_'+s),'upperarm_'+s:('clavicle_'+s,'lowerarm_'+s),'lowerarm_'+s:('upperarm_'+s,'hand_'+s),'hand_'+s:('lowerarm_'+s,'hand_end_'+s),'thigh_'+s:('pelvis','calf_'+s),'calf_'+s:('thigh_'+s,'foot_'+s),'foot_'+s:('calf_'+s,'ball_'+s),'ball_'+s:('foot_'+s,'ball_end_'+s)})
def apose(P,W,m,J,G):
    sd,neck,pel,crown=J;T={};B=Z.bone
    T[1]=B(pel,neck,(0,.92,0),G['neck_01']);T[0]=T[1];T[2]=B(neck,crown,G['neck_01'],G['neck_01']+[0,.2,.02],False)
    for q,(S,E,H,L,K,F) in enumerate(sd):
        s='rl'[q];T[3+q]=B(S,E,G['upperarm_'+s],G['lowerarm_'+s]);T[5+q]=B(E,H,G['lowerarm_'+s],G['hand_'+s])
        T[7+q]=B(L,K,G['thigh_'+s],G['calf_'+s]);T[9+q]=B(K,F,G['calf_'+s],G['foot_'+s]);f=G['foot_'+s]
        T[11+q]=B(F,F-[0,.1,0],f,f-[0,.1,0]) # soles stay level
    V=np.zeros_like(P)
    for b,(M,R,p,t) in T.items():
        w=W[:,b,None]
        if w.any():V+=w*((P-p)@M.T+t)
    V[:,1]-=np.quantile(V[:,1],.004);return V
def split(V,W,G):
    """The 13 broad parts of the game onto the bones of the mannequin."""
    s=Z.s;R={};y=V[:,1]
    def add(b,w):R[b]=R.get(b,0)+w
    t=W[:,0]+W[:,1];a,b,c=s(.98,1.10,y),s(1.11,1.23,y),s(1.24,1.36,y);add('pelvis',t*(1-a));add('spine_01',t*a*(1-b));add('spine_02',t*b*(1-c));top=t*c
    cl=s(.06,.14,np.abs(V[:,0]))*s(1.33,1.40,y)*.6
    for g,k in((1,'l'),(-1,'r')):add('clavicle_'+k,top*cl*(V[:,0]*g>0))
    add('spine_03',top*(1-cl));h=s(N0+.04,N0+.12,y);add('neck_01',W[:,2]*(1-h));add('head',W[:,2]*h)
    for q,k in enumerate('rl'):
        add('upperarm_'+k,W[:,3+q]);o,e=G['hand_'+k],G['lowerarm_'+k];h=s(-.03,.03,(V-o)@unit(o-e));add('lowerarm_'+k,W[:,5+q]*(1-h));add('hand_'+k,W[:,5+q]*h);add('thigh_'+k,W[:,7+q])
        f=1-s(.07,.14,y);sh=W[:,9+q];foot=sh*f+W[:,11+q];b=s(.07,.13,V[:,2]);add('calf_'+k,sh*(1-f));add('foot_'+k,foot*(1-b));add('ball_'+k,foot*b)
    return R
to=lambda V:np.stack([V[:,0],-V[:,2],V[:,1]],1)*100
def figure(name,src,out,tris=30000):
    m=Z.MODELS[name];hero=m.get('hero');f=find(src,m['file']);P,UV,F,_=A.load(f);start();d=out/'Figuren'/name;d.mkdir(parents=True,exist_ok=True);tex=textures(f,d,name,2048)
    if 'part' in m:a,b=m['part'];x=P[F].mean(1)[:,0];F=F[(x>a)&(x<b)];u,F=np.unique(F,return_inverse=True);F=F.reshape(-1,3);P,UV=P[u],UV[u]
    lo,hi=P.min(0),P.max(0);P=(P-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*Z.REF/(hi[1]-lo[1])
    J=Z.skeleton(m,P[rng.choice(len(P),min(len(P),400000),replace=False)]);G=joints()
    o=mesh('SK_'+name,to(P),UV,F,40000 if hero else tris,tex)
    n=len(o.data.vertices);q=np.empty(n*3);o.data.vertices.foreach_get('co',q);q=q.reshape(-1,3)/100;V=np.stack([q[:,0],q[:,2],-q[:,1]],1)
    oi,w=Z.weights(V,m,J);W=np.zeros((n,13));np.put_along_axis(W,oi,w,1);N=apose(V,W,m,J,G);o.data.vertices.foreach_set('co',to(N).astype(np.float32).ravel());o.data.update()
    # one skeleton for all
    ad=bpy.data.armatures.new('Armature');ao=bpy.data.objects.new('Armature',ad);bpy.context.collection.objects.link(ao);bpy.context.view_layer.objects.active=ao;bpy.ops.object.mode_set(mode='EDIT')
    gv=lambda k:Vector(to(G[k][None])[0].tolist());r=ad.edit_bones.new('root');r.head=(0,0,0);r.tail=(0,0,20);r.use_deform=False
    for b,(p,c) in CHAIN.items():e=ad.edit_bones.new(b);e.head=gv(b);e.tail=gv(c);e.parent=ad.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    R=split(N,W,G);sm=sum(R.values());sm=np.maximum(sm,1e-9)
    for b,w in R.items():
        g=o.vertex_groups.new(name=b);w=np.round(w/sm*50)/50
        for v in np.unique(w[w>0]):g.add(np.nonzero(w==v)[0].tolist(),float(v),'REPLACE')
    q=o.modifiers.new('Armature','ARMATURE');q.object=ao;o.parent=ao
    save(d/f'SK_{name}.fbx',[ao,o],object_types={'ARMATURE','MESH'})
    print(name,'tris',len(o.data.polygons),'weights min %.2f'%sm.min(),'height',round(float(N[:,1].max()),2),'KB',sum(x.stat().st_size for x in d.iterdir())//1024,flush=True)
    if PREVIEW:bpy.ops.wm.save_as_mainfile(filepath=str(PREVIEW/(name+'.blend')))
# ---------- things and vehicles ----------
fwd=lambda P:np.stack([P[:,2],P[:,0],P[:,1]],1)*100 # +z of the game becomes +X
def thing(name,src,out,kind):
    M=dict(AUTOS[name]);
    if name=='frag':M['hl']=.03 # the game shows it larger than life
    f=find(src,M['file']);P,UV,F,_=A.load(f);start();d=out/('Fahrzeuge' if kind=='cars' else 'Waffen')/name;d.mkdir(parents=True,exist_ok=True);tex=textures(f,d,name,4096 if kind=='cars' else 2048)
    P=np.stack([P[:,2],P[:,1],-P[:,0]],1) if M.get('turn',True) else P.copy();P*=2*M['hl']/(P[:,2].max()-P[:,2].min());P[:,1]-=P[:,1].min()
    for i in(0,2):P[:,i]-=(P[:,i].max()+P[:,i].min())/2
    if kind!='cars':
        o=mesh('SM_'+name,fwd(P),UV,F,dict(ammobox=12000,shells=12000,frag=12000,molotov=12000,pistol=150000).get(name,30000),tex);save(d/f'SM_{name}.fbx',[o],object_types={'MESH'});print(name,'tris',len(o.data.polygons),'size cm',[round(x,1) for x in o.dimensions],flush=True);return
    ax=A.wheels(P,M['hw']) if M['wheels'] else [];parts=[];c=P[F].mean(1);left=np.ones(len(F),bool);info={}
    if ax:
        rr=float(np.median([a[2] for a in ax if a[1]<0]));M.update(M.get('fix',{}));rr=M.get('r',rr);zs=sorted(a[1] for a in ax);axles=[M.get('rear',zs[0]),M.get('front',zs[-1])]
        if M['wheels']>2:axles.insert(1,float(np.mean([z for z in zs if z<0 and z-zs[0]>.6])))
        inn=M['hw']*.52
        for k,z in enumerate(axles):
            for g,s in((1,'L'),(-1,'R')):
                q=(np.hypot(c[:,1]-rr,c[:,2]-z)<rr*1.04)&(c[:,0]*g>inn)&(c[:,0]*g<M['hw']+.06)&~((c[:,1]>rr)&(c[:,0]*g<M['hw']*.72))&left
                if q.sum()<50:continue
                x=float(np.median(c[q][:,0]));left&=~q;n=['H','M','V'][k if len(axles)>2 else k*2]+s;parts.append((n,q,np.array([x,rr,z])));info['Wheel_'+n]=[round(v*100,1) for v in (z,-x,rr)]
    body=mesh('SM_'+name,fwd(P),UV,F[left],140000,tex);objs=[body]
    for n,q,o0 in parts:w=mesh('Wheel_'+n,fwd(P-o0),UV,F[q],5000,tex);w.location=fwd(o0[None])[0].tolist();w.parent=body;objs.append(w)
    save(d/f'SM_{name}.fbx',objs,object_types={'MESH'});(d/'raeder.json').write_text(json.dumps(dict(einheit='cm, Unreal-Achsen: X vorn, Y rechts, Z oben',radius=round(rr*100,1) if ax else 0,raeder=info),indent=1))
    print(name,'body',len(body.data.polygons),'wheels',info,'size cm',[round(x) for x in body.dimensions],flush=True)
    if PREVIEW:bpy.ops.wm.save_as_mainfile(filepath=str(PREVIEW/(name+'.blend')))
if __name__=='__main__':
    src,out,kind=sys.argv[1],Path(sys.argv[2]).resolve(),sys.argv[3];PREVIEW=out.parent/'blend';PREVIEW.mkdir(parents=True,exist_ok=True)
    for n in sys.argv[4:]:figure(n,src,out) if kind=='figures' else thing(n,src,out,kind)
