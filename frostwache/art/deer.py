"""Packs the two deer of OpenGameArt (CC0, made for "Wonderful World of Kelgar")
into game/world/deer-data.js and game/assets/textures/deer.webp.

  https://opengameart.org/content/deer-female    doe.blend
  https://opengameart.org/content/old-deer-male  deer1.blend

Usage: python3 art/deer.py doe.blend deer1.blend      (needs `pip install bpy`)
Per animal: positions, normals, uv, four bones per vertex, and the skin matrices
of a few clips (3x4, 16 bit). wild.js does the skinning on the CPU."""
import sys,json,base64,os
import bpy
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage
from mathutils import Matrix
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','game')
# name: file, shoulder scale, clips {ours:(theirs,step)}, atlas cells {image or material: (x,y,size)}
SIZE=1024
JOBS=[('doe',sys.argv[1],1.58,('Run','Eat','Look','Stand')),('buck',sys.argv[2],2.25,('Run','Eat','Look','Stand'))]
CELL={'doe':{'body':(0,0,512),'head':(512,0,512)},'buck':{'body':(0,512,512),'head':(512,512,256),'antlers':(768,512,256),'eye':(512,512,256)}}
atlas=np.zeros((SIZE,SIZE,3),np.float32)
out={}
C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))  # z up, facing -y  ->  y up, facing +z
b64=lambda a:base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
# The files are older than Blender's node materials: the pictures are found by name.
PICT={'doe':{'body':'doe-body','head':'doe-head'},'buck':{'body':'body','head':'head','antlers':'deer-antlers.png','eye':'Head'}}
def pixels(im):
    a=np.array(im.pixels[:],np.float32).reshape(im.size[1],im.size[0],-1)[::-1,:,:3];return a
for name,path,tall,_ in JOBS:
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(path),use_scripts=False)
    sc=bpy.context.scene
    meshes=[o for o in bpy.data.objects if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)]
    arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');bones=[b.name for b in arm.data.bones]
    acts={a.name:a for a in bpy.data.actions};print(sorted((n,int(a.frame_range[1])) for n,a in acts.items()))
    # ---- geometry
    arm.data.pose_position='REST';bpy.context.view_layer.update()
    index={},[];seen=index[0];V=index[1];I=[];used={}
    for o in meshes:
        me=o.data;me.calc_loop_triangles();uv=me.uv_layers.active.data;W=o.matrix_world;Nw=W.to_3x3().inverted().transposed()
        groups={g.index:g.name for g in o.vertex_groups}
        for t in me.loop_triangles:
            slot=o.material_slots[t.material_index].material if o.material_slots else None
            key=(slot.name if slot else o.name).lower();key='antlers' if 'antler' in key or 'horn' in key else 'eye' if 'eye' in key else 'head' if 'head' in key else 'body'
            if key not in CELL[name]:key='head'
            used[key]=bpy.data.images[PICT[name][key]]
            cx,cy,cs=CELL[name][key];tri=[]
            for li in t.loops:
                vi=me.loops[li].vertex_index;p=C@(W@me.vertices[vi].co);n=(C.to_3x3()@(Nw@me.corner_normals[li].vector)).normalized()
                u,v=uv[li].uv;u=min(1,max(0,u%1 if abs(u%1)>1e-6 or u<=0 else 1));v=min(1,max(0,v%1 if abs(v%1)>1e-6 or v<=0 else 1))
                pad=1.5/cs;u=pad+u*(1-2*pad);v=pad+v*(1-2*pad)
                U=((cx+u*cs)/SIZE,1-(cy+(1-v)*cs)/SIZE)
                g=sorted(((x.weight,bones.index(groups[x.group])) for x in me.vertices[vi].groups if groups.get(x.group) in bones),reverse=True)[:4]
                s=sum(q[0] for q in g) or 1;g=[(q[0]/s,q[1]) for q in g]+[(0,0)]*(4-len(g))
                k=(o.name,vi,round(U[0],4),round(U[1],4),*(round(q,1) for q in n))
                if k not in seen:seen[k]=len(V);V.append((*p,*n,*U,*(q[1] for q in g),*(q[0] for q in g)))
                tri.append(seen[k])
            I+=tri
    V=np.array(V,np.float64);foot=V[:,1].min();mid=(V[:,2].max()+V[:,2].min())/2
    body=V[:,1].max() if name=='doe' else None
    top=V[:,1].max()-foot;k=tall/top
    print(name,'verts',len(V),'tris',len(I)//3,'height',top,'z',V[:,2].min(),V[:,2].max(),'x',V[:,0].min(),V[:,0].max())
    S=Matrix.Scale(k,4)@Matrix.Translation((0,-foot,-mid));P=(V[:,:3]-[0,foot,mid])*k
    # ---- clips
    arm.data.pose_position='POSE';arm.animation_data_create()
    find=lambda *w:next((acts[n] for q in w for n in sorted(acts) if n.startswith(q)),None)
    clips={}
    for ours,a,step in (('run',find('Run'),1),('eat',find('Eat'),4),('look',find('LookAround.001','LookAround'),4),('stand',find('Stand'),1)):
        if not a:print('no',ours);continue
        arm.animation_data.action=a
        if getattr(a,'slots',None):arm.animation_data.action_slot=a.slots[0]
        end=int(a.frame_range[1]);frames=[]
        for f in range(0,max(1,end if ours!='stand' else 1),step):
            sc.frame_set(f);A=S@C@arm.matrix_world;B=A.inverted()
            frames.append([[*(A@arm.pose.bones[b].matrix@arm.data.bones[b].matrix_local.inverted()@B)][r][c] for b in bones for r in range(3) for c in range(4)])
        clips[ours]={'n':len(frames),'fps':24/step,'m':np.array(frames)}
        F=clips[ours]['m'].reshape(len(frames),len(bones),3,4);w=V[:,12:16];bi=V[:,8:12].astype(int)
        q=np.einsum('fvbij,vj->fvbi',F[:,bi],np.c_[P,np.ones(len(P))]);q=np.einsum('fvbi,vb->fvi',q,w)
        print(ours,a.name,len(frames),'y',q[...,1].min(1).round(2)[:16],q[...,1].max().round(2),'z mid',q[...,2].mean(1).round(2)[:16])
    # ---- textures: a winter coat, greyer than the red of summer
    for key,im in used.items():
        cx,cy,cs=CELL[name][key];a=Image.fromarray((pixels(im).clip(0,1)*255).astype(np.uint8)).resize((cs,cs),Image.LANCZOS);a=np.asarray(a,np.float32)/255
        l=(a@[.3,.59,.11])[...,None]
        if key!='antlers':a=(l*.74+a*.26)*np.array([1.0,.95,.87])*(1.0 if name=='doe' else 1.6)
        else:a=(l*.6+a*.4)*np.array([1.02,.96,.84])
        atlas[cy:cy+cs,cx:cx+cs]=a
        a.shape and print(key,im.name,a.mean((0,1)).round(3))
    lim=float(np.abs(P).max())
    q=lambda a,s:np.round(a*s).astype(np.int16)
    M=max(float(np.abs(c['m']).max()) for c in clips.values())
    out[name]={'k':lim,'bones':len(bones),'p':b64(q(P/lim,32767)),'n':b64(np.round(V[:,3:6]*127).astype(np.int8)),'uv':b64(np.round(V[:,6:8]*65535).astype(np.uint16)),
      'b':b64(V[:,8:12].astype(np.uint8)),'w':b64(np.round(V[:,12:16]*255).astype(np.uint8)),'i':b64(np.array(I,np.uint16)),'m':M,
      'clips':{c:{'n':d['n'],'fps':d['fps'],'d':b64(q(d['m']/M,32767))} for c,d in clips.items()}}
# Carry the colour past the borders of the islands, or mip levels show dark seams.
ink=Image.new('L',(SIZE,SIZE));pen=ImageDraw.Draw(ink)
for d in out.values():
    uv=np.frombuffer(base64.b64decode(d['uv']),np.uint16).reshape(-1,2)/65535*SIZE
    for t in np.frombuffer(base64.b64decode(d['i']),np.uint16).reshape(-1,3):pen.polygon([(uv[i,0],SIZE-uv[i,1]) for i in t],fill=255)
ink=ndimage.binary_erosion(np.asarray(ink)>0,iterations=1)
_,(yy,xx)=ndimage.distance_transform_edt(~ink,return_indices=True);atlas=atlas[yy,xx]
Image.fromarray((atlas.clip(0,1)*255).astype(np.uint8)).save(ROOT+'/assets/textures/deer.webp',quality=84,method=6)
open(ROOT+'/world/deer-data.js','w').write("'use strict';\n// Made by art/deer.py from two CC0 models of OpenGameArt (see textures/LICENSE.txt).\nvar DEER_DATA="+json.dumps(out,separators=(',',':'))+';\n')
print(os.path.getsize(ROOT+'/world/deer-data.js'),os.path.getsize(ROOT+'/assets/textures/deer.webp'))
