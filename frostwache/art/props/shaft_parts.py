"""python3 shaft_parts.py <work folder> [preview.png]
Machines of chapter 3 that no free library has: the ventilator (housing and
rotor), the steel door, the hand wheel, the switch lever, made-up beds. Modelled
in bpy, painted with the photographed metals and cloth of Poly Haven (CC0) in
<work>/surfaces. Writes models/shaft_<name>; art/room/kit.py bakes them.
Moving parts have their origin on the axis they turn about.
Axes: x as in the game, up +z, the game's z is -y."""
import bpy,bmesh,sys,math,random
from pathlib import Path
from mathutils import Matrix,Vector
OUT=Path(sys.argv[1]).resolve();TAU=math.tau;rad=math.radians;random.seed(4)
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
mats={}
def mat(name,src,tint=(1,1,1)):
    if name in mats:return mats[name]
    m=mats[name]=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;p=n.nodes['Principled BSDF'];d=OUT/'surfaces'/src
    f=OUT/'surfaces'/('tint_'+name+'.png');im=bpy.data.images.load(str(d/'col.jpg'))
    import numpy as np
    a=np.empty(len(im.pixels),np.float32);im.pixels.foreach_get(a);a=a.reshape(-1,4);a[:,:3]*=tint;im.pixels.foreach_set(a.clip(0,1).ravel());im.filepath_raw=str(f);im.file_format='PNG';im.save()
    t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(f));n.links.new(t.outputs[0],p.inputs['Base Color']);p.inputs['Roughness'].default_value=.62;return m
def steel():return mat('steel','rusty_metal_04',(1.15,1.18,1.2))
def dark():return mat('dark','metal_plate',(.5,.5,.52))
def yellow():return mat('yellow','rusty_metal_03',(1.1,1.05,1))
def green():return mat('green','rusty_metal_04',(.62,.86,.74))
def red():return mat('red','rusty_metal_04',(1.25,.24,.17))
def obj(bm,m,scale=.9,smooth=True):
    """Finished mesh with box-projected texture (scale = metres per picture)."""
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);uv=bm.loops.layers.uv.new('u');off=(random.random(),random.random())
    for f in bm.faces:
        f.smooth=smooth;n=f.normal;a=max(range(3),key=lambda i:abs(n[i]))
        for l in f.loops:c=l.vert.co;q=[c[i] for i in range(3) if i!=a];l[uv].uv=(q[0]/scale+off[0],q[1]/scale+off[1])
    me=bpy.data.meshes.new('p');bm.to_mesh(me);bm.free();me.materials.append(m);o=bpy.data.objects.new('p',me);bpy.context.collection.objects.link(o)
    if smooth:
        try:me.set_sharp_from_angle(angle=rad(38))
        except Exception:pass
    PARTS.append(o);return o
def box(m,c,s,rot=None,bevel=.008,**k):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.transform(bm,matrix=Matrix.Diagonal((*s,1)),verts=bm.verts)
    if bevel:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bevel,min(s)*.3),segments=1,affect='EDGES')
    bmesh.ops.transform(bm,matrix=Matrix.Translation(c)@(rot or Matrix()),verts=bm.verts);return obj(bm,m,**k)
def turned(m,profile,n=40,axis='X',at=(0,0,0),arc=(0,TAU),**k):
    """Body of revolution: [(along, radius)...]."""
    bm=bmesh.new();full=arc[1]-arc[0]>TAU-.01;rows=[]
    for i in range(n if full else n+1):
        a=arc[0]+(arc[1]-arc[0])*i/n;rows.append([bm.verts.new((x,r*math.sin(a),r*math.cos(a)) if axis=='X' else (r*math.cos(a),x,r*math.sin(a)) if axis=='Y' else (r*math.cos(a),r*math.sin(a),x)) for x,r in profile])
    for i in range(n):
        A,B=rows[i],rows[(i+1)%len(rows)]
        for j in range(len(profile)-1):bm.faces.new((A[j],A[j+1],B[j+1],B[j]))
    if not full:bm.faces.new(rows[0]);bm.faces.new(rows[-1][::-1])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bmesh.ops.transform(bm,matrix=Matrix.Translation(at),verts=bm.verts);return obj(bm,m,**k)
def bolt(c,axis,r=.022,h=.02,m=None):
    return turned(m or dark(),[(0,r),(h,r),(h,0)],6,axis,c,smooth=False)
def save(name):
    for o in bpy.context.selected_objects:o.select_set(False)
    for o in PARTS:o.select_set(True)
    d=OUT/'models'/('shaft_'+name);d.mkdir(parents=True,exist_ok=True);bpy.ops.export_scene.gltf(filepath=str(d/'model.gltf'),export_format='GLTF_SEPARATE',use_selection=True,export_yup=True,export_animations=False);(d/'ok').write_text('')
    DONE.append((name,list(PARTS)));PARTS.clear()
PARTS=[];DONE=[]
# ---------- Rotor: seven twisted blades with a curved section ----------
R0,R1=.36,1.70
for b in range(7):
    A=Matrix.Rotation(b/7*TAU,4,'X')
    def section(t):
        r=R0+(R1-R0)*t;chord=(.42+.30*math.sin(min(1,t*1.25)*math.pi*.5))*(1-.16*t*t);tw=rad(54-30*t);sweep=.10*t*t;out=[]
        for side in (1,-1):
            for i in range(9):
                s=i/8 if side>0 else 1-i/8;x=(s-.42)*chord;th=.030*math.sqrt(max(0,s))*(1-s)*2.2+.004;cam=.075*chord*4*s*(1-s);y=cam+side*th
                out.append(Vector((x*math.sin(tw)+y*math.cos(tw),x*math.cos(tw)-y*math.sin(tw)+sweep,r)))
        return out
    for lo,hi,m in ((0,.90,steel()),(.90,1,yellow())):
        bm=bmesh.new();n=8 if lo==0 else 1;rows=[[bm.verts.new(A@p) for p in section(lo+(hi-lo)*i/n)] for i in range(n+1)]
        for i in range(n):
            for j in range(18):
                k=(j+1)%18;bm.faces.new((rows[i][j],rows[i][k],rows[i+1][k],rows[i+1][j]))
        bm.faces.new(rows[0]);bm.faces.new(rows[-1][::-1]);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4);obj(bm,m,1.1)
    # Foot of the blade with its clamp.
    bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=14,radius1=.105,radius2=.075,depth=.22);bmesh.ops.transform(bm,matrix=A@Matrix.Translation((0,0,.40)),verts=bm.verts);obj(bm,dark())
    for s in (-1,1):bolt(A@Vector((.21,s*.0+.0,.24)) if s>0 else A@Vector((.21,.07,.28)),'X',.024,.022,steel())
turned(dark(),[(-.24,0),(-.24,.30),(-.20,.345),(.17,.345),(.21,.32),(.21,.17)],36)
turned(yellow(),[(.21,.175),(.29,.165),(.36,.12),(.39,.05),(.395,0)],28)
save('rotor')
# ---------- Housing: rolled ring with flanges, stripes, bolts ----------
N=16
for i in range(N):
    turned(yellow() if i%2 else mat('black','metal_plate',(.22,.22,.23)),[(.20,1.76),(.255,1.79),(.255,2.07),(.215,2.07),(.215,1.86),(.20,1.76)],4,arc=(i/N*TAU,(i+1)/N*TAU),scale=1.2)
turned(steel(),[(-.24,1.765),(.21,1.765),(.21,1.85),(-.24,1.85),(-.24,1.765)],64,scale=1.4)
turned(dark(),[(-.26,1.75),(-.26,2.04),(-.21,2.04),(-.21,1.75)],64,scale=1.2)
for x in (-.06,.08):turned(dark(),[(x-.02,1.85),(x-.02,1.92),(x+.02,1.92),(x+.02,1.85)],64)
for i in range(32):a=(i+.5)/32*TAU;bolt((.255,1.98*math.sin(a),1.98*math.cos(a)),'X',.028,.026)
save('housing')
# ---------- Steel door, hinge at the origin, leaf towards -x, front +z(game)=-y ----------
W,H,D=1.78,2.36,.10;cx=-W/2-.01
box(green(),(cx,0,H/2),(W,D,H),bevel=.012,scale=1.7)
for x,w in ((-.08,.13),(-W+.06,.13)):box(green(),(x,-D/2-.022,H/2),(w,.05,H-.04),scale=1.5)
for z in (.08,.80,1.58,H-.08):box(green(),(cx,-D/2-.022,z),(W-.27,.05,.12),scale=1.5)
for x in (-.08,-W+.06):
    for i in range(12):bolt((x,-D/2-.047,.1+i*.196),'Y',.017,-.014,steel())
for z in (.08,.80,1.58,H-.08):
    for i in range(7):bolt((-.25-i*.215,-D/2-.047,z),'Y',.017,-.014,steel())
for z in (.32,1.18,2.04):turned(dark(),[(z-.12,0),(z-.12,.05),(z+.12,.05),(z+.12,0)],16,'Z',(.0,-D/2-.01,0));box(dark(),(-.17,-D/2-.055,z),(.34,.03,.10))
turned(dark(),[(-D/2-.17,0),(-D/2-.17,.05),(-D/2-.05,.05),(-D/2-.05,.13),(-D/2,.13)],24,'Y',(cx,0,1.19))
bm=bmesh.new()
def torus(bm,c,R,r,axis,n=28,k=8):
    rows=[]
    for i in range(n):
        a=i/n*TAU;q=[]
        for j in range(k):
            b=j/k*TAU;l=R+r*math.cos(b);q.append(bm.verts.new(Vector(c)+(Vector((l*math.cos(a),r*math.sin(b),l*math.sin(a))) if axis=='Y' else Vector((r*math.sin(b),l*math.cos(a),l*math.sin(a))))))
        rows.append(q)
    for i in range(n):
        for j in range(k):bm.faces.new((rows[i][j],rows[i][(j+1)%k],rows[(i+1)%n][(j+1)%k],rows[(i+1)%n][j]))
torus(bm,(cx,-D/2-.15,1.19),.21,.018,'Y');obj(bm,red())
for i in range(3):box(red(),(cx,-D/2-.15,1.19),(.42,.022,.03),Matrix.Rotation(i*TAU/6,4,'Y'),.004)
for z in (.55,1.19,1.83):box(steel(),(-W+.02,-D/2-.075,z),(.22,.045,.07))
box(steel(),(-W+.30,-D/2-.075,1.19),(.62,.03,.045))
box(mat('plate','rusty_metal_03',(1.1,1.05,1)),(-.62,-D/2-.03,1.92),(.42,.012,.2),scale=.6)
save('door')
# ---------- Hand wheel, facing +z of the game ----------
bm=bmesh.new();torus(bm,(0,0,0),.245,.021,'Y',32,8);obj(bm,red(),.5)
for i in range(5):
    a=i/5*TAU
    for s,(p,q,y0,y1) in enumerate(((.03,.14,.05,.02),(.13,.24,.02,0))):
        d=Vector((math.cos(a),0,math.sin(a)));A,B=d*p+Vector((0,y0,0)),d*q+Vector((0,y1,0));m=(A+B)/2;box(red(),m,((B-A).length+.02,.022,.034),(B-A).to_track_quat('X','Z').to_matrix().to_4x4(),.006,scale=.5)
turned(red(),[(-.03,0),(-.03,.05),(.09,.055),(.09,0)],18,'Y',scale=.5);bolt((0,-.03,0),'Y',.026,-.03,steel());save('wheel')
# ---------- Knife switch: base, and the lever turning about x ----------
box(mat('board','metal_plate',(.42,.42,.44)),(0,.03,.02),(.44,.06,.86),bevel=.015,scale=.8)
for x in (-.12,0,.12):
    for z in (.30,-.30):box(steel(),(x,-.02,z),(.05,.05,.10),scale=.5);bolt((x,-.045,z),'Y',.014,-.012)
    box(steel(),(x,-.025,0),(.07,.06,.09),scale=.5)
for x in (-.18,.18):
    for z in (.38,-.36):bolt((x,0,z),'Y',.02,-.016,steel())
save('switch')
for x in (-.12,0,.12):box(steel(),(x,0,.17),(.014,.045,.36),bevel=.003,scale=.4)
box(dark(),(0,0,.34),(.32,.04,.05),scale=.4);box(steel(),(0,-.005,.43),(.035,.03,.18),scale=.4);turned(red(),[(-.14,0),(-.14,.026),(-.10,.034),(.10,.034),(.14,.026),(.14,0)],14,at=(0,-.005,.53),scale=.4)
turned(dark(),[(-.17,0),(-.17,.022),(.17,.022),(.17,0)],10);save('lever')
# ---------- Beds as they were left ----------
def lay(name,tint,side):
    linen=mat('linen','wool_boucle_plain' if (OUT/'surfaces/wool_boucle_plain').exists() else 'cotton_jersey',(1.25,1.2,1.05))
    bm=bmesh.new();bmesh.ops.create_grid(bm,x_segments=30,y_segments=14,size=.5);bmesh.ops.transform(bm,matrix=Matrix.Diagonal((1.88,.82,1,1)),verts=bm.verts);r=bmesh.ops.extrude_face_region(bm,geom=bm.faces[:]);bmesh.ops.translate(bm,vec=(0,0,.13),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)])
    for v in bm.verts:
        if v.co.z>.06:v.co.z+=.012*math.sin(v.co.x*9+side)*math.cos(v.co.y*8)-.035*max(0,(abs(v.co.x)-.84)/.1)-.03*max(0,(abs(v.co.y)-.34)/.07)
    mt=obj(bm,mat('ticking','cotton_jersey',(.85,.8,.68)),.5)
    bm=bmesh.new();bmesh.ops.create_grid(bm,x_segments=16,y_segments=22,size=.5)
    top=[(v,v.co.copy()) for v in bm.verts];r=bmesh.ops.extrude_face_region(bm,geom=bm.faces[:]);low={v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)}
    for v in bm.verts:
        x,y=v.co.x*2,v.co.y*2;t=max(0,(1-x**4)*(1-y**4))**.45;d=.03*math.exp(-((x*1.5)**2+(y*1.3)**2));h=.065*t-d*(v not in low)+.008*math.sin(x*7+y*4)*t;v.co=Vector((x*.19*(1-.06*y*y),y*.30*(1-.08*x*x),(-h if v in low else h*1.25)))
    bmesh.ops.transform(bm,matrix=Matrix.Translation((.68,.02*side,.205))@Matrix.Rotation(.12*side,4,'Z'),verts=bm.verts);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4);pl=obj(bm,linen,.45)
    col=[]
    for o in (mt,pl):o.modifiers.new('c','COLLISION');o.collision.thickness_outer=.006;o.collision.cloth_friction=18
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=64,y_subdivisions=60,size=1);c=bpy.context.object;c.scale=(1.42,1.34,1);c.location=(-.24,.05*side,.33);c.rotation_euler=(0,0,.09*side);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for v in c.data.vertices:
        # turned back at the head end
        t=max(0,(v.co.x-.18)/.3)*max(0,min(1,.5+side*v.co.y*1.4));v.co.x-=t*.34;v.co.z+=.09*math.sin(min(1,t)*math.pi*.5)+.02*math.sin(v.co.x*11+v.co.y*7)
    bpy.ops.mesh.primitive_plane_add(size=4,location=(0,0,-.47));fl=bpy.context.object;fl.modifiers.new('c','COLLISION')
    q=c.modifiers.new('cloth','CLOTH');s=q.settings;s.quality=6;s.mass=.3;s.tension_stiffness=s.compression_stiffness=12;s.shear_stiffness=5;s.bending_stiffness=.4;s.air_damping=2;q.collision_settings.use_self_collision=True;q.collision_settings.self_distance_min=.006;q.collision_settings.distance_min=.007;q.point_cache.frame_end=48
    for f in range(1,49):bpy.context.scene.frame_set(f)
    bpy.context.view_layer.objects.active=c;bpy.ops.object.select_all(action='DESELECT');c.select_set(True);bpy.ops.object.modifier_apply(modifier='cloth');c.modifiers.new('s','SOLIDIFY').thickness=.012;bpy.ops.object.modifier_apply(modifier='s')
    for d in c.data.uv_layers.active.data:d.uv=(d.uv[0]*2.2,d.uv[1]*2.1)
    c.data.materials.append(mat('cover%d'%side,'wool_boucle',tint));
    for p in c.data.polygons:p.use_smooth=True
    PARTS.append(c);bpy.data.objects.remove(fl)
    for o in (mt,pl):o.modifiers.clear()
    save(name);bpy.context.scene.frame_set(1)
lay('bedding1',(1.5,.62,.5),1);lay('bedding2',(.62,.86,1.15),-1)
if len(sys.argv)>2:
    sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=16;sc.render.resolution_x,sc.render.resolution_y=1500,620;sc.render.filepath=str(Path(sys.argv[2]).resolve())
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.3,.32,.36,1)
    at=dict(rotor=(-4.5,0,0),housing=(-4.5,0,0),door=(-.4,0,-1.2),wheel=(.6,0,.9),switch=(.6,0,-.3),lever=(.6,-.05,-.3),bedding1=(2.6,0,.7),bedding2=(2.6,0,-1.1))
    for n,L in DONE:
        for o in L:
            M=Matrix.Translation(at[n])@(Matrix.Rotation(rad(-55),4,'Z') if n in('rotor','housing') else Matrix());o.matrix_world=M@o.matrix_world
    for l,e in (((-3,-7,6),900),((6,-4,2),250)):
        d=bpy.data.lights.new('l','AREA');d.energy=e;d.size=2;q=bpy.data.objects.new('l',d);q.location=l;q.rotation_euler=(-Vector(l)).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(q)
    d=bpy.data.cameras.new('c');d.type='ORTHO';d.ortho_scale=10.6;k=bpy.data.objects.new('c',d);k.location=(-.9,-9,3.2);k.rotation_euler=(Vector((-.9,0,0))-k.location).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(k);sc.camera=k;bpy.ops.render.render(write_still=True)
