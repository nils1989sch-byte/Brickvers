"""python3 family.py <folder with models/> [preview.png]
Claire, Ben and Lucy as they lie in the last room of chapter 3: figures of
MakeHuman (MPFB add-on and its system assets, both CC0 for what they make),
posed, the blanket laid over the children by a cloth simulation. Writes
models/family_mother and models/family_kids as glTF; art/room/kit.py bakes them.
Needs bpy with MPFB installed and the system assets in its data folder.
Blender axes: head towards +y, up +z; in the game y becomes -z."""
import bpy,sys,math,os
from pathlib import Path
from mathutils import Matrix,Vector,Euler
import addon_utils;addon_utils.extensions_refresh()
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services import HumanService,TargetService,LocationService
OUT=Path(sys.argv[1]).resolve();DATA=Path(LocationService.get_user_data());rad=math.radians
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
WOOL=OUT/'surfaces/wool_boucle/col.jpg'
def picture(o,tex,tint=(1,1,1),alpha=False):
    m=bpy.data.materials.new(o.name);m.use_nodes=True;n=m.node_tree;p=n.nodes['Principled BSDF'];p.inputs['Roughness'].default_value=.9
    im=bpy.data.images.load(str(tex));
    if tint!=(1,1,1):
        import numpy as np
        a=np.array(im.pixels[:]).reshape(-1,4);im=im.copy() if False else im;a[:,:3]*=tint;im.pixels[:]=a.ravel().tolist();f=OUT/('tint_'+o.name.replace('.','_')+'.png');im.filepath_raw=str(f);im.file_format='PNG';im.save()
    t=n.nodes.new('ShaderNodeTexImage');t.image=im;n.links.new(t.outputs[0],p.inputs['Base Color'])
    if alpha:n.links.new(t.outputs[1],p.inputs['Alpha'])
    o.data.materials.clear();o.data.materials.append(m)
def find(kind,name):return next((DATA/kind/name).glob('*.mhclo'))
def skin(kind,name):return next(f for f in sorted((DATA/kind/name).glob('*.png')) if 'diffuse' in f.name or len(list((DATA/kind/name).glob('*.png')))==1)
def person(name,gender,age,height,clothes,hair,face,tints={}):
    info=TargetService.get_default_macro_info_dict();info.update(gender=gender,age=age,height=height,weight=.45);info['race']=dict(caucasian=1.,african=0.,asian=0.)
    body=HumanService.create_human(scale=.1,macro_detail_dict=info);body.name=name
    rig=HumanService.add_builtin_rig(body,'mixamo');parts=[(body,skin('skins',face),(1,1,1),False)]
    for c in clothes:parts.append((HumanService.add_mhclo_asset(str(find('clothes',c)),body,asset_type='Clothes',subdiv_levels=0,material_type='NONE'),skin('clothes',c),tints.get(c,(1,1,1)),False))
    parts.append((HumanService.add_mhclo_asset(str(find('hair',hair)),body,asset_type='Hair',subdiv_levels=0,material_type='NONE'),skin('hair',hair),tints.get(hair,(1,1,1)),True))
    return rig,parts
def turn(rig,bone,axis,deg):
    """Turns a bone about a world axis of the standing figure (facing -y)."""
    b=rig.pose.bones[next(k for k in rig.pose.bones.keys() if k.split(':')[-1]==bone)];bpy.context.view_layer.update();m=b.matrix.copy();p=m.translation.copy()
    b.matrix=Matrix.Translation(p)@Matrix.Rotation(rad(deg),4,axis)@Matrix.Translation(-p)@m;bpy.context.view_layer.update()
def freeze(rig,parts,place):
    """Pose to plain meshes, laid down with `place`, touching the floor."""
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();out=[]
    for o,tex,tint,al in parts:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));me.transform(place@o.matrix_world);q=bpy.data.objects.new('f_'+o.name,me);bpy.context.collection.objects.link(q);picture(q,tex,tint,al);out.append(q)
    low=min(v.co.z for q in out for v in q.data.vertices)
    for q in out:q.data.transform(Matrix.Translation((0,0,-low-.012)))
    for o,*_ in parts:bpy.data.objects.remove(o)
    bpy.data.objects.remove(rig);return out
def lay(roll,x,y,yaw=0):return Matrix.Translation((x,y,0))@Matrix.Rotation(rad(yaw),4,'Z')@Matrix.Rotation(rad(roll),4,'Y')@Matrix.Rotation(rad(-90),4,'X')
def curl(rig,knee,hip,back=0,head=0):
    for s in ('Left','Right'):
        k=1 if s=='Left' else .82;turn(rig,s+'UpLeg','X',-hip*k);turn(rig,s+'Leg','X',knee*k)
    for b in ('Spine','Spine1','Spine2'):turn(rig,b,'X',back/3)
    turn(rig,'Neck','X',head*.5);turn(rig,'Head','X',head*.5)
def arms(rig,fore,elbow):
    for s,z in (('Left',1),('Right',-1)):turn(rig,s+'Arm','Y',48*z);turn(rig,s+'Arm','X',-fore);turn(rig,s+'ForeArm','X',-elbow)
# ---------- the children, on their sides, turned to their mother ----------
r,p=person('Ben',1.,.19,.5,['male_casualsuit03','shoes06'],'short02','young_caucasian_male');curl(r,38,26,22,20);arms(r,50,85);ben=freeze(r,p,lay(-78,-.30,-.84,4))
r,p=person('Lucy',0.,.13,.5,['male_casualsuit02','shoes02'],'braid01','young_caucasian_female',{'male_casualsuit02':(1.,.55,.5),'braid01':(1.5,1.2,.9)});curl(r,55,42,26,24);arms(r,55,90);lucy=freeze(r,p,lay(-74,.24,-.58,-5))
kids=ben+lucy
size=lambda L:[round(max(v.co[a] for q in L for v in q.data.vertices)-min(v.co[a] for q in L for v in q.data.vertices),2) for a in range(3)]
print('ben',size(ben),'lucy',size(lucy))
# One closed hull for the cloth to fall on.
bpy.ops.object.select_all(action='DESELECT');dup=[]
for q in kids:
    if 'hair' in q.name.lower() or 'short' in q.name or 'braid' in q.name:continue
    c=q.copy();c.data=q.data.copy();bpy.context.collection.objects.link(c);dup.append(c);c.select_set(True)
bpy.context.view_layer.objects.active=dup[0];bpy.ops.object.join();hull=bpy.context.object;hull.data.materials.clear()
m=hull.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=.018;bpy.ops.object.modifier_apply(modifier='r');hull.modifiers.new('c','COLLISION');hull.collision.thickness_outer=.008;hull.collision.cloth_friction=22
bpy.ops.mesh.primitive_plane_add(size=6);floor=bpy.context.object;floor.modifiers.new('c','COLLISION');floor.collision.thickness_outer=.008;floor.collision.cloth_friction=30
top=min(max(v.co.y for q in ben for v in q.data.vertices),max(v.co.y for q in lucy for v in q.data.vertices))-.2
L,W=1.36,1.62;bpy.ops.mesh.primitive_grid_add(x_subdivisions=92,y_subdivisions=74,size=1);cloth=bpy.context.object;cloth.scale=(W,L,1);cloth.rotation_euler=(0,0,rad(5));cloth.location=(-.1,top+.05-L/2,.47);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for v in cloth.data.vertices:v.co.z+=.012*math.sin(v.co.x*9+v.co.y*4)+.01*math.sin(v.co.y*13-v.co.x*5)
c=cloth.modifiers.new('cloth','CLOTH');s=c.settings;s.quality=8;s.mass=.35;s.tension_stiffness=12;s.compression_stiffness=12;s.shear_stiffness=5;s.bending_stiffness=.35;s.air_damping=2;c.collision_settings.use_self_collision=True;c.collision_settings.self_distance_min=.006;c.collision_settings.distance_min=.008;c.collision_settings.collision_quality=4;c.point_cache.frame_end=70
for f in range(1,71):bpy.context.scene.frame_set(f)
bpy.context.view_layer.objects.active=cloth;bpy.ops.object.select_all(action='DESELECT');cloth.select_set(True);bpy.ops.object.modifier_apply(modifier='cloth');cloth.modifiers.new('s','SOLIDIFY').thickness=.012;bpy.ops.object.modifier_apply(modifier='s')
uv=cloth.data.uv_layers.active.data
for d in uv:d.uv=(d.uv[0]*W/.62,d.uv[1]*L/.62)
picture(cloth,WOOL,(.62,.50,.46));cloth.name='blanket'
bpy.data.objects.remove(hull);bpy.data.objects.remove(floor);print('blanket',size([cloth]))
# ---------- their mother, an arm across them ----------
r,p=person('Claire',0.,.56,.5,['male_casualsuit05','shoes01'],'long01','middleage_caucasian_female',{'male_casualsuit05':(.8,.8,.8),'shoes01':(.45,.42,.4),'long01':(.8,.7,.6)})
curl(r,58,34,14,46)
# She lies on her left side: that arm under her head, the other over the children.
turn(r,'LeftArm','Y',48);turn(r,'LeftArm','X',-158);turn(r,'LeftArm','Y',20);turn(r,'LeftForeArm','X',-34);turn(r,'RightArm','Y',-48);turn(r,'RightArm','X',-76);turn(r,'RightArm','Z',16);turn(r,'RightForeArm','X',-8);turn(r,'RightForeArm','Z',14)
turn(r,'RightUpLeg','Y',-15);turn(r,'LeftUpLeg','Y',-2);turn(r,'RightLeg','Y',-8);turn(r,'Neck','Y',10);turn(r,'Head','Y',10)
claire=freeze(r,p,lay(97,-1.06,-.84,-4));print('claire',size(claire))
def export(name,objs):
    d=OUT/'models'/name;d.mkdir(parents=True,exist_ok=True);bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(d/'model.gltf'),export_format='GLTF_SEPARATE',use_selection=True,export_yup=True,export_animations=False);(d/'ok').write_text('')
export('family_mother',claire);export('family_kids',kids+[cloth])
if len(sys.argv)>2:
    sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=20;sc.render.resolution_x=900;sc.render.resolution_y=640;sc.render.filepath=str(Path(sys.argv[2]).resolve())
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.35,.4,1)
    bpy.ops.mesh.primitive_plane_add(size=8);bpy.ops.object.light_add(type='AREA',location=(-2,1,3));bpy.context.object.data.energy=140;bpy.context.object.data.size=1.5;bpy.context.object.rotation_euler=(Vector((0,0,0))-bpy.context.object.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(location=(4,-4.6,4.4));k=bpy.context.object;k.data.type='ORTHO';k.data.ortho_scale=2.9;k.rotation_euler=(Vector((-.35,-.2,.1))-k.location).to_track_quat('-Z','Y').to_euler();sc.camera=k;bpy.ops.render.render(write_still=True)
