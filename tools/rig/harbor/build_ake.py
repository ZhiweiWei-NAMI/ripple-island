"""Procedurally author the original editable 阿壳 Blender rig and fixed-camera artwork.
blender -b -t 6 --python tools/rig/harbor/build_ake.py -- --root .
"""
import argparse
import json
import math as m
import sys
from pathlib import Path
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Quaternion, Vector

p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--frames-dir',type=Path)
p.add_argument('--preview',action='store_true')
p.add_argument('--size',type=int,default=192)
p.add_argument('--samples',type=int,default=46)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
root=a.root.resolve()
frames=(a.frames_dir or root/'build/ake-frames').resolve()
frames.mkdir(parents=True,exist_ok=True)
out=root/'assets/source/harbor'
out.mkdir(parents=True,exist_ok=True)
V=Vector
rad=m.radians
Z=V((0,0,1))
X=V((1,0,0))
Y=V((0,1,0))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Ripple | Ake, the umbrella mender'
sc.render.engine='CYCLES'
sc.cycles.samples=a.samples
sc.cycles.use_adaptive_sampling=True
sc.cycles.use_denoising=False
sc.cycles.seed=311
sc.cycles.max_bounces=5
sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=a.size
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.fps=10
sc.frame_start,sc.frame_end=1,30
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=.33
W=bpy.data.worlds.new('Salt-blue ambient')
sc.world=W;W.use_nodes=True
W.node_tree.nodes['Background'].inputs[0].default_value=(.64,.78,.88,1)
W.node_tree.nodes['Background'].inputs[1].default_value=.25

def coll(name):
    c=bpy.data.collections.new(name)
    sc.collection.children.link(c)
    return c

rigc=coll('01 · Ake edit/pose')
meshc=coll('02 · Bound paper body')
gear=coll('03 · Bound tools and stitches')
stage=coll('04 · Fixed bake camera and lamps')
data=bpy.data.armatures.new('Ake | articulated hermit crab')
rig=bpy.data.objects.new('Ake — select to pose',data)
rigc.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
rig.show_in_front=True
bpy.ops.object.mode_set(mode='EDIT')
rest={}
parents={}
def bone(n,h,t,par=None,d=True):
    o=data.edit_bones.new(n);o.head=h;o.tail=t
    if par:o.parent=data.edit_bones[par]
    o.use_deform=d
    rest[n]=(V(h),V(t))
    parents[n]=par
    return o
bone('root.GROUND',(0,0,0),(0,0,.24),d=False)
bone('body',(0,-.20,.56),(0,-.21,.96),'root.GROUND')
bone('head.PEEK',(0,-.32,.83),(0,-.57,1.14),'body')
bone('shell',(0,.10,.91),(0,.45,1.33),'body')
bone('apron.hinge',(0,-.53,.83),(0,-.62,.36),'body')
bone('tool.pouch',(.52,-.11,.49),(.57,-.25,.36),'body')
for tag,s in (('L',-1),('R',1)):
    bone(f'eye.{tag}',(.19*s,-.55,1.11),(.23*s,-.68,1.42),'head.PEEK')
    bone(f'lid.{tag}',(.23*s,-.70,1.41),(.23*s,-.77,1.41),f'eye.{tag}')
    shoulder=(.37*s,-.38,.76); elbow=(.67*s,-.63,.53)
    wrist=(.61*s,-1.04,.59); point=(.53*s,-1.24,.61)
    bone(f'upper_claw.{tag}',shoulder,elbow,'body')
    bone(f'fore_claw.{tag}',elbow,wrist,f'upper_claw.{tag}')
    bone(f'claw.{tag}',wrist,point,f'fore_claw.{tag}')
    bone(f'finger.{tag}',(.57*s,-1.16,.59),(.48*s,-1.36,.59),f'claw.{tag}')
    bone(f'mount.claw.{tag}',(.50*s,-1.34,.61),(.50*s,-1.42,.61),f'claw.{tag}',False)
    for i in range(3):
        y=-.22+i*.31
        h=(s*(.38-.02*i),y,.48);k=(s*(.62+.01*i),y+.09,.37);t=(s*(.69+.025*i),y+.17,.025)
        bone(f'leg{i+1}.thigh.{tag}',h,k,'body')
        bone(f'leg{i+1}.shin.{tag}',k,t,f'leg{i+1}.thigh.{tag}')
        bone(f'anchor.sole.{i+1}.{tag}',t,(t[0],t[1]-.12,t[2]),f'leg{i+1}.shin.{tag}',False)
bone('needle',( -.52,-1.28,.62),(-.60,-1.57,.69),'claw.L')
bpy.ops.object.mode_set(mode='OBJECT')
PB=rig.pose.bones
for b in PB:b.rotation_mode='QUATERNION'
for n in ['Ground & body','Expressive face','Claws & tools','Walking legs']:
    data.collections.new(n)
for b in data.bones:
    group='Ground & body'
    if b.name.startswith(('eye.','lid.','head.')):group='Expressive face'
    if b.name.startswith(('upper_claw.','fore_claw.','claw.','finger.','tool.','needle','mount.')):group='Claws & tools'
    if b.name.startswith(('leg','anchor.sole')):group='Walking legs'
    data.collections[group].assign(b)
    b.color.palette={'Ground & body':'THEME04','Expressive face':'THEME03','Claws & tools':'THEME02','Walking legs':'THEME05'}[group]

def hexlin(h):
    q=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in q)
def mat(key,hex,tex=.10,rough=.79,metal=0):
    c=hexlin(hex)
    ma=bpy.data.materials.new(key);ma.diffuse_color=(*c,1)
    ma.use_nodes=True
    nd=ma.node_tree.nodes; lk=ma.node_tree.links
    bs=nd.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Base Color'].default_value=(*c,1)
    if tex:
        noise=nd.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=33
        noise.inputs['Detail'].default_value=2.0
        noise.inputs['Roughness'].default_value=.73
        cr=nd.new('ShaderNodeValToRGB')
        cr.color_ramp.elements[0].position=.15
        cr.color_ramp.elements[1].position=.86
        cr.color_ramp.elements[0].color=(*(v*(1-tex) for v in c),1)
        cr.color_ramp.elements[1].color=(*(min(1,v*(1+tex)) for v in c),1)
        lk.new(noise.outputs['Fac'],cr.inputs['Fac']);lk.new(cr.outputs[0],bs.inputs['Base Color'])
        bu=nd.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.14;bu.inputs['Distance'].default_value=.024
        lk.new(noise.outputs['Fac'],bu.inputs['Height']);lk.new(bu.outputs[0],bs.inputs['Normal'])
    return ma
M={}
def col(key,h,tex=.10,rough=.79,metal=0):
    M[key]=mat(key,h,tex,rough,metal)
    return M[key]
for k,h in {'body':'c46d43','bodyLight':'d77d50','face':'d97c50','cheek':'b86042','coralMid':'d67a50','claw':'c87645','clawInner':'a54e32','leg':'b96741','joint':'d88a60','foot':'8f4b3d','sock':'b88668',
 'shellTop':'d0ac88','shellShade':'b48963','shellMud':'c9a98c','shellEdge':'e4c49d','shellMouth':'936143','eyeOrange':'cd7449','pupil':'30241d','eyeWarm':'ffe5b6','white':'fff3dc','mouth':'743b2d',
 'shirt':'7c6563','apron':'af9276','apronPaper':'cab396','apronLight':'ddc2a1','thread':'eee1bb','threadShadow':'95684b','needle':'ad8c64','pouch':'845636','bobbin':'ccac72','bobbinRed':'a2503c'}.items():
    col(k,h,.13 if k.startswith(('shell','apron')) else .09)
col('needleMetal','bdb9a4',0,.32,.65)

def organize(ob,c):
    for src in list(ob.users_collection):
        src.objects.unlink(ob)
    c.objects.link(ob)

def attach(ob,bid):
    # Rigid segments are intentionally skinned at weight 1 so visible paper folds stay sharp.
    # Mesh retains deformation weights in the editable .blend; object names are not controls.
    vg=ob.vertex_groups.new(name=bid)
    vg.add(list(range(len(ob.data.vertices))),1.0,'REPLACE')
    ar=ob.modifiers.new('Ake bone skin','ARMATURE');ar.object=rig
    ob.parent=rig
    return ob

def apply_transform(ob):
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)

def uv(name,xyz,scale,material,bid,segments=20,rings=10,smooth=True,rotation=None,c=meshc):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,location=xyz)
    ob=bpy.context.object;ob.name=name;ob.scale=scale
    if rotation:ob.rotation_mode='QUATERNION';ob.rotation_quaternion=rotation
    apply_transform(ob)
    organize(ob,c);ob.data.materials.append(M[material])
    for f in ob.data.polygons:f.use_smooth=smooth
    attach(ob,bid)
    return ob

def linkshape(name,x,z,sized,mat,bid,c=meshc):
    ep=V(x);en=V(z);v=en-ep
    return uv(name,(ep+en)/2,(sized[0],sized[1],v.length/2+sized[2]),mat,bid,
              16,8,True,v.to_track_quat('Z','Y'),c)

def mesh(name,verts,faces,mat,bid,c=meshc,sm=False):
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    ob=bpy.data.objects.new(name,me);c.objects.link(ob)
    if isinstance(mat,str):mat=[mat]
    for k in mat:me.materials.append(M[k])
    for f in me.polygons:f.use_smooth=sm
    return attach(ob,bid)

def cord(name,pts,width,mat,bid,c=meshc):
    cr=bpy.data.curves.new(name,'CURVE')
    cr.dimensions='3D';cr.resolution_u=10;cr.bevel_resolution=2;cr.bevel_depth=width
    spl=cr.splines.new('BEZIER');spl.bezier_points.add(len(pts)-1)
    for x,pt in zip(spl.bezier_points,pts):
        x.co=pt;x.handle_left_type='AUTO';x.handle_right_type='AUTO'
    ob=bpy.data.objects.new(name,cr);c.objects.link(ob)
    cr.materials.append(M[mat])
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.convert(target='MESH')
    return attach(bpy.context.object,bid)

# The rounded spiral shell is modeled, not baked as artwork.
ring_defs=[(-.112,0.0,1.003,.595,.561),(-.027,0.0,1.045,.604,.609),(.10,.012,1.083,.648,.680),
           (.25,.035,1.09,.663,.721),(.34,.055,1.099,.645,.709),(.375,.066,1.108,.636,.695),
           (.46,.088,1.119,.619,.671),(.59,.126,1.128,.552,.619),(.62,.134,1.135,.537,.600),
           (.70,.16,1.16,.487,.562),(.82,.19,1.166,.396,.472),(.846,.196,1.17,.374,.446),
           (.94,.22,1.18,.293,.366),(1.032,.231,1.20,.199,.255),(1.050,.235,1.21,.178,.228),
           (1.108,.235,1.222,.109,.134),(1.138,.230,1.232,.039,.061),(1.146,.225,1.235,.010,.012)]
def shellpoint(r,theta):
    y,cx,cz,rx,rz=r
    facet=1+.017*m.sin(theta*7+.3)+.014*m.sin(theta*3)
    return (cx+m.cos(theta)*rx*facet, y+.017*m.sin(theta*2+.35),cz+m.sin(theta)*rz*facet)
n=38
ve=[shellpoint(r,j*2*m.pi/n) for r in ring_defs for j in range(n)]
fa=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)
    for i in range(len(ring_defs)-1) for j in range(n)]
fa.append(tuple(range((len(ring_defs)-1)*n,len(ring_defs)*n)))
shell=mesh('Shell • 17 sculpted growth rings',ve,fa,
           ['shellTop','shellShade','shellMud','shellEdge'],'shell',sm=True)
for i,f in enumerate(shell.data.polygons):
    band=i//n
    f.material_index=1 if band in (4,8,11,14) else (3 if band in (0,5,9,12) else (2 if band>11 else 0))
# Inner opening and thick bevel band, not coplanar with the face.
uv('Shell mouth • warm inset velum',(0,-.029,1.002),(.575,.139,.542),'shellMouth','shell')
cord('Shell lip • folded cream paper',
     [shellpoint(ring_defs[0],j*2*m.pi/18) for j in range(19)],.025,'shellEdge','shell')
# A reddish tapered body emerges from the shell lip, with a pressed-fabric apron.
uv('Thorax',(0,-.36,.76),(.541,.434,.502),'body','body')
uv('Head',(0,-.545,.981),(.418,.293,.341),'face','head.PEEK')
uv('Belly',(0,-.53,.50),(.41,.24,.35),'shirt','body')
for s in (-1,1):
    uv(f'Cheek blush {s}',(.270*s,-.763,.973),(.085,.021,.040),'cheek','head.PEEK')
    strap=[(.311*s,-.519,1.075),(.271*s,-.725,.909),(.177*s,-.776,.739)]
    cord(f'Apron strap {s}',strap,.035,'apronPaper','body')
# Curved apron with rolled cord edge, seam and front pocket.
face_ap=[(-.31,-.76,.805),(-.14,-.827,.819),(.14,-.827,.826),(.31,-.76,.795),
         (-.34,-.72,.353),(-.17,-.807,.291),(.17,-.807,.299),(.32,-.73,.363)]
ob=mesh('Apron • cream cloth with edge pieces',face_ap,[(0,4,5,1),(1,5,6,2),(2,6,7,3)],
        ['apron','apronPaper'],'apron.hinge',sm=True)
for i,f in enumerate(ob.data.polygons):f.material_index=int(i==1)
s=ob.modifiers.new('Rolled paper thickness','SOLIDIFY');s.thickness=.026
b=ob.modifiers.new('Soft fold border','BEVEL');b.width=.019;b.segments=3
cord('Curved apron hem',[face_ap[i] for i in (0,4,5,6,7,3)],.019,'apronLight','apron.hinge')
pocket=[(-.185,-.835,.646),(0,-.869,.614),(.185,-.836,.649),(.149,-.858,.452),(-.147,-.854,.451)]
ob=mesh('Apron pouch',pocket,[(0,1,2,3,4)],'apronLight','apron.hinge')
s=ob.modifiers.new('Little pouch thickness','SOLIDIFY');s.thickness=.025
cord('Apron pouch inner shadow',[(-.179,-.842,.646),(0,-.878,.611),(.179,-.841,.647)],.012,'threadShadow','apron.hinge')
for k in range(5):
    x=(k-2)*.061
    linkshape(f'Apron stitch {k}',(x,-.860,.457),(x+.025,-.864,.452),(.006,.006,.002),'thread','apron.hinge')

# Eyes are organic but small at game scale, with independent stalk and lid.
for t,s in (('L',-1),('R',1)):
    x,y,z=rest[f'eye.{t}'][1]
    linkshape(f'Eye stalk .{t}',rest[f'eye.{t}'][0],(x,y,z),(.061,.055,.027),'eyeOrange',f'eye.{t}')
    uv(f'Round eyelid fold .{t}',(x,y,z),(.104,.089,.080),'eyeOrange',f'eye.{t}')
    uv(f'Eye • unbleached paper .{t}',(x,y-.057,z-.003),(.072,.048,.062),'eyeWarm',f'eye.{t}')
    uv(f'Iris .{t}',(x-.012,y-.095,z+.003),(.047,.021,.043),'pupil',f'eye.{t}')
    uv(f'Eye glint .{t}',(x-.028,y-.114,z+.020),(.015,.008,.014),'white',f'eye.{t}')
    uv(f'Blink lid .{t}',(x,y-.109,z+.035),(.077,.019,.013),'eyeOrange',f'lid.{t}')
cord('Paper smile',[(-.102,-.817,.908),(0,-.846,.886),(.107,-.813,.919)],.016,'mouth','head.PEEK')
uv('Paper nose',(0,-.826,.974),(.063,.052,.044),'bodyLight','head.PEEK')
# Curved limbs with genuine independent shoulders, elbows, wrists and closing crab fingers.
for t,s in (('L',-1),('R',1)):
    sh,el=rest[f'upper_claw.{t}']; _,wr=rest[f'fore_claw.{t}']
    linkshape(f'Brachium {t}',sh,el,(.125,.122,.038),'coralMid',f'upper_claw.{t}')
    uv(f'Claw elbow cuff {t}',el,(.132,.108,.104),'joint',f'fore_claw.{t}')
    linkshape(f'Forelimb {t}',el,wr,(.093,.105,.034),'clawInner',f'fore_claw.{t}')
    uv(f'Palm {t}',(.57*s,-1.112,.608),(.192 if t=='L' else .235,.207 if t=='L' else .242,.104 if t=='L' else .132),'claw',f'claw.{t}')
    linkshape(f'Pincer top {t}',(.47*s,-1.19,.628),(.30*s,-1.407,.643),(.108,.087,.033),
              'claw',f'claw.{t}')
    tip=rest[f'finger.{t}'][1];fp=rest[f'finger.{t}'][0]
    linkshape(f'Mobile pincer {t}',fp,tip,(.086,.075,.035),'clawInner',f'finger.{t}')
    for i in range(3):
        hn,kn=rest[f'leg{i+1}.thigh.{t}'];en=rest[f'leg{i+1}.shin.{t}'][1]
        linkshape(f'Leg {i+1} / thigh {t}',hn,kn,(.087,.092,.035),'leg',f'leg{i+1}.thigh.{t}')
        uv(f'Leg {i+1} / knee {t}',kn,(.084,.082,.080),'coralMid',f'leg{i+1}.shin.{t}')
        linkshape(f'Leg {i+1} / shin {t}',kn,en,(.073,.068,.014),'leg',f'leg{i+1}.shin.{t}')
        uv(f'Leg {i+1} / foot {t}',(en.x,en.y-.019,.033),(.084,.090,.041),'foot',f'leg{i+1}.shin.{t}')
# Real, detachable needle follows a separate bone. The loose line hangs forward.
h,t=rest['needle']
linkshape('Long amber sewing needle',h,t,(.013,.013,.004),'needleMetal','needle',gear)
cord('Thread • short visible needle tail',
     [tuple(t),(-.642,-1.637,.648),(-.617,-1.695,.550),(-.680,-1.724,.467)],
     .009,'thread','needle',gear)
# Small spool-bag gives story without requiring a screen-space annotation.
uv('Belt-mounted paper notions case',(.50,-.27,.505),(.126,.171,.150),'pouch','tool.pouch',c=gear)
for i,(x,y,z) in enumerate([(.525,-.345,.631),(.535,-.213,.657)]):
    linkshape(f'Spool with wound yarn {i}',(x,y,z-.052),(x,y,z+.052),(.058,.058,.009),
              ['bobbinRed','bobbin'][i],'tool.pouch',gear)
    for a0 in (-.055,.056):
        uv(f'Spool rim {i} {a0}',(x,y,z+a0),(.066,.067,.017),'apronPaper','tool.pouch',c=gear)

# Same orthographic axis and elevation as the courier rig: -Y facing is S.
ca=bpy.data.cameras.new('Fixed 2.5D / true yaw')
cam=bpy.data.objects.new('Camera • locked actor bake',ca);stage.objects.link(cam)
cam.location=(0,-7,5.55)
cam.rotation_euler=(V((0,0,1.01))-cam.location).to_track_quat('-Z','Y').to_euler()
ca.type='ORTHO';ca.ortho_scale=3.60;sc.camera=cam
def lamp(n,xyz,target,color,power,size):
    d=bpy.data.lights.new(n,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(n,d);stage.objects.link(o);o.location=xyz
    o.rotation_euler=(V(target)-o.location).to_track_quat('-Z','Y').to_euler()
lamp('Warm key',(-3.7,-4.4,6.4),(0,0,1),(1,.883,.723),435,3.5)
lamp('Sea fill',(3.3,-2.6,3.2),(0,0,1),(.71,.86,1),112,3.8)
lamp('Paper–rim edge',(1.9,3.1,5.3),(0,0,1),(1,.899,.72),254,3.0)

def local_rotation(angle,axis):
    return Quaternion(axis,rad(angle)).to_matrix().to_4x4()

def rotate_about(pt,rotation):
    return Matrix.Translation(pt)@rotation@Matrix.Translation(-pt)

def pose_world(n,D):
    # Setting the pose matrix produces regular editable transform F-curves for every joint.
    PB[n].matrix=D@data.bones[n].matrix_local
    bpy.context.view_layer.update()

def aim(n,start,end):
    h,t=rest[n]
    old=t-h;new=end-start
    q=old.rotation_difference(new)
    return Matrix.Translation(start)@q.to_matrix().to_4x4()@Matrix.Translation(-h)

def chain(h,goal,t1,t2,bias):
    dst=goal-h; dist=max(.001,dst.length)
    v=dst.normalized()
    distance=min(t1+t2-.002,max(abs(t1-t2)+.002,dist))
    w=bias-v*v.dot(bias)
    if w.length<.001:w=Z-v*v.dot(Z)
    w.normalize()
    c=(t1*t1-t2*t2+distance*distance)/(2*distance)
    d=m.sqrt(max(0,t1*t1-c*c))
    return h+v*c+w*d,h+v*distance

# Each key's listed values are authored pose dials from inspection; not 3D measurements.
# Relative units: outside height, closer height, outside claw open, head peeks forward, blink.
# A read-through at every 10 Hz source frame is additional to these editorial stage markers.
K={
 0:(.00,.00, 4,.00,0), 2:(.00,.024, 4,.01,0), 4:(.015,.030, 4,.02,0), 6:(.012,.010, 4,.01,0),
 7:(.03,.008, 6,.00,0), 8:(.06,.019, 7,.006,.2), 9:(.14,.071, 9,.019,.9),10:(.25,.146,12,.030,.24),
 11:(.46,.200,15,.045,0),12:(.62,.230,18,.057,0),13:(.65,.258,18,.073,0),
 14:(.67,.265,19,.081,0),15:(.66,.255,18,.077,0),16:(.63,.248,17,.074,0),
 17:(.63,.229,17,.070,0),18:(.59,.192,15,.060,0),19:(.51,.148,13,.054,0),
 20:(.38,.095,12,.045,0),21:(.23,.040,10,.035,0),22:(.14,.013,8,.02,0),23:(.076,.004,7,.01,0),
 24:(.026,.005,6,.006,0),25:(.015,.018,5,.006,0),26:(.014,.021,4,.006,0),
 27:(.013,.012,4,.003,.20),28:(.004,.004,4,.002,.1),29:(.000,.000,4,.000,0)}
def clipcurve(f):
    ks=list(K)
    for x,y in zip(ks,ks[1:]):
        if x<=f<=y:
            v=(f-x)/(y-x)
            return [(1-v)*s+v*t for s,t in zip(K[x],K[y])]
    return K[ks[-1]]

guide=json.loads(Path(__file__).with_name('ake-source-landmarks.json').read_text())
assert len(guide['points'])==30
VUP=V((0,4.54,7)).normalized()
VLOOK=V((0,7,-4.54)).normalized()
bpy.context.view_layer.update()
GXY=world_to_camera_view(sc,cam,V((0,0,0)))
GP=(GXY.x*a.size,(1-GXY.y)*a.size)
source_datum=guide['datumSourcePx']
source_scale=guide['referencePixelsToRender']*(3.20/ca.ortho_scale)*a.size/192

def target_world_xy(src):
    return (GP[0]+(src[0]-source_datum[0])*source_scale,
            GP[1]+(src[1]-source_datum[1])*source_scale)

def claw_fit(src,joint,mark,tip,selected,rest_rotation,shoulder,bone_max,bias_y,angle_degrees):
    rt=V(tip)-joint
    # Palm angles are fitted in the optical plane; depth remains an independent prior.
    axis=rt if selected=='L' else V((-.19,-.18,.02))
    read0=rest_rotation.to_3x3()@axis
    ap=rad(angle_degrees)
    read=V((-m.cos(ap),0,0))+VUP*m.sin(ap)+VLOOK*(read0.normalized().dot(VLOOK)*.65)
    correction=read0.rotation_difference(read)
    R=correction.to_matrix().to_4x4()@rest_rotation
    off=R.to_3x3()@rt
    aimx,aimy=target_world_xy(src[mark])
    ux=(aimx-GP[0])*ca.ortho_scale/a.size
    uy=(GP[1]-aimy)*ca.ortho_scale/a.size
    goal=None
    cost=1e10
    for i in range(181):
        y=-1.52+.01*i
        z=(uy-(y+off.y)*VUP.y)/VUP.z-off.z
        test=V((ux-off.x,y,z))
        stretch=max(0,(test-shoulder).length-bone_max+.005)
        score=(y-bias_y)**2+300*stretch**2
        if score<cost:cost=score;goal=test
    return goal,R

def act_pose(yaw=-38.,wide=0,near=0,opened=4,peek=0,blink=0,breath=0,source=None):
    RZ=local_rotation(yaw,Z)
    body = RZ @ Matrix.Translation(V((0,0,.013*breath))) @ rotate_about(rest['body'][0],local_rotation(3.5*wide-1,X))
    head = body @ Matrix.Translation(V((-.012*wide,.012-peek,.088+.021*wide))) @ rotate_about(rest['head.PEEK'][0],local_rotation(-5.5*wide,X))
    shD = body @ rotate_about(rest['shell'][0],local_rotation(2.8*wide+breath*.7,X))
    deforms={'root.GROUND':RZ,'body':body,'head.PEEK':head,'shell':shD,'apron.hinge':body,'tool.pouch':body}
    for n in list(deforms):pose_world(n,deforms[n])
    for tag,s in (('L',-1),('R',1)):
        ex=f'eye.{tag}';ld=f'lid.{tag}'
        ed=head@rotate_about(rest[ex][0],local_rotation((2.7*wide+s*2.1)*(-1 if tag=='R' else 1),Y))
        pose_world(ex,ed)
        # Eyelid moves down and covers more of the dark eye while the stalk stays rigid.
        lc=rest[ld][0]
        ls=Matrix.Diagonal((1,1,1+2.8*blink,1))
        pose_world(ld,ed@Matrix.Translation(V((0,0,-.037*blink)))@rotate_about(lc,ls))
        up=f'upper_claw.{tag}'; fore=f'fore_claw.{tag}'; cl=f'claw.{tag}'; fi=f'finger.{tag}'
        uh,uj=rest[up];_,pj=rest[fore]
        h=body@uh
        wanted=V((-.65-.32*wide,-1.02+.46*wide,.66+wide)) if tag=='L' else V((.58-.14*near,-1.09+.13*near,.625+near))
        goal=RZ@wanted
        # At the high pose, tilt the palm in 3D, not with an out-of-plane image rotate.
        yd=local_rotation(-17*wide if tag=='L' else 12*near,Z)
        pi=local_rotation(-74*wide if tag=='L' else -43*near,X)
        R=RZ@yd@pi
        wrist=rest[cl][0]
        if source:
            wanted_point=(.30*s,-1.407,.643) if tag=='L' else (.57*s,-1.112,.608)
            mark='outerTip' if tag=='L' else 'nearPalm'
            goal,R=claw_fit(source,wrist,mark,wanted_point,tag,R,h,
                            (uj-uh).length+(pj-uj).length,goal.y,
                            source['outerAngleDeg' if tag=='L' else 'nearAngleDeg'])
        # IK in the fixed world coordinate frame; the two modeled links stay constant length.
        bias=(RZ.to_3x3()@V((s*.88,.16,-.58 if tag=='L' else -.46)))
        j,k=chain(h,goal,(uj-uh).length,(pj-uj).length,bias)
        pose_world(up,aim(up,h,j));pose_world(fore,aim(fore,j,k))
        CM=Matrix.Translation(k)@R@Matrix.Translation(-wrist)
        pose_world(cl,CM)
        FCM=CM@rotate_about(rest[fi][0],local_rotation(s*(opened if tag=='L' else (5+34*near)),Z))
        pose_world(fi,FCM)
        pose_world(f'mount.claw.{tag}',CM)
        if tag=='L':
            nd=CM@rotate_about(rest['needle'][0],local_rotation(2+28*wide,X))
            if source:
                # The needle/thread has its own time-varying angular guide, not just
                # attachment to the whole pincer. Treat same-color endpoints as inferred.
                degrees=[-24,-24,-21,-22,-18,-18,-20,-16,-13,7,25,48,68,73,78,76,71,65,58,107,104,85,69,55,44,27,12,-4,-15,-24][source['f']]
                u=rad(degrees)
                nh,nt=rest['needle']
                fwd=(nd.to_3x3()@(nt-nh)).normalized()
                aimdir=V((-m.cos(u),0,0))+VUP*m.sin(u)+VLOOK*(VLOOK.dot(fwd)*.50)
                nrot=fwd.rotation_difference(aimdir).to_matrix().to_4x4()
                nd=rotate_about(nd@nh,nrot)@nd
            pose_world('needle',nd)
        for i in range(3):
            hn=f'leg{i+1}.thigh.{tag}';ln=f'leg{i+1}.shin.{tag}'
            h0,k0=rest[hn]; _,t0=rest[ln]
            h1=body@h0; t1=RZ@t0
            k1,t1=chain(h1,t1,(k0-h0).length,(t0-k0).length,RZ.to_3x3()@V((s,.1,.7)))
            pose_world(hn,aim(hn,h1,k1));ld=aim(ln,k1,t1)
            pose_world(ln,ld);pose_world(f'anchor.sole.{i+1}.{tag}',ld)
    return {'yawDeg':yaw,'outerLift':wide,'nearLift':near,'pincerOpenDeg':opened,'headPeek':peek,'blink':blink}

def action(n,indices,pose):
    rig.animation_data_create()
    ac=bpy.data.actions.new(n);rig.animation_data.action=ac
    records=[]
    for f,x in indices:
        records.append(pose(x))
        for b in PB:
            for attr in ('location','rotation_quaternion','scale'):
                b.keyframe_insert(data_path=attr,frame=f,group=b.name)
    for ch in ac.fcurves:
        for k in ch.keyframe_points:k.interpolation='LINEAR'
    ac.use_fake_user=True
    return ac,records

def wst(f):
    d=clipcurve(f)
    r=act_pose(-38-4.0*d[0]+1.8*d[1],*d,breath=m.sin(f*2*m.pi/29),source=guide['points'][f])
    r['sourceTimeMs']=100*f
    return r
def idle(f):
    th=2*m.pi*f/19
    blink=max(0,1-abs(f-11)*.57)
    return act_pose(-38.+m.sin(th)*2.2, .021+.022*(1-m.cos(th)), .015+.009*m.sin(th),
                    4.1+.8*m.sin(th), .028+.023*m.sin(th), blink, m.sin(th))
directions=[('S',0),('SE',45),('E',90),('NE',135),('N',180),('NW',225),('W',270),('SW',315)]
stitch,stitchmeta=action('Ake / Dock stitch · 30 source-indexed samples',enumerate(range(30),1),wst)
hold,holdmeta=action('Ake / eight actual yaw holds',enumerate(directions,40),lambda d: act_pose(d[1]))
breath,breathmeta=action('Ake / glance and idle breathing',enumerate(range(20),60),idle)
rig.animation_data.action=stitch
sc.frame_set(15)
rig['asset']='ripple-island/harbor/ake'
rig['forward']='-Y front/game South, +Z up; world origin ground; L/R follow modeled role'
rig['edit_notes']='3 independent Actions; weight-1 segments intentionally keep paper folds. Move named Pose bones and keyframe.'
rig['reference']='Frame 1 is source F00, frame 15 is F14, 10 Hz, independent authored geometry.'
rig['attachment_contract']='root.GROUND, mount.claw.L, mount.claw.R, anchor.sole.1…3.L/R; needle independent bone'
for f,l in [(1,'F00 low work'),(11,'F10 lift'),(15,'F14 high work'),(20,'F19 descend'),(26,'F25 low work')]:
    sc.timeline_markers.new(l,frame=f)

for scr in bpy.data.screens:
    for ar in scr.areas:
        if ar.type=='VIEW_3D':
            sp=ar.spaces.active
            sp.region_3d.view_perspective='CAMERA'
            sp.shading.type='SOLID';sp.shading.color_type='MATERIAL'
            sp.overlay.show_floor=False
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True);bpy.context.view_layer.objects.active=rig
bpy.context.preferences.filepaths.save_version=0
if not a.preview:
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'ake-hermit-mender.blend'),compress=True)

def project(p):
    co=world_to_camera_view(sc,cam,V(p))
    return [round(co.x*a.size,5),round((1-co.y)*a.size,5)]
anchors=['root.GROUND','mount.claw.L','mount.claw.R','eye.L','eye.R','shell','needle']+[f'anchor.sole.{i+1}.{s}' for s in ('L','R') for i in range(3)]
def render(clip,i,f,record):
    sc.frame_set(f)
    name=f'{clip}_{i:02}.png'
    read=rig.evaluated_get(bpy.context.evaluated_depsgraph_get()).pose.bones
    meta=dict(record,file=name,frame=i,sourceBlenderFrame=f,
              anchors={k:project(rig.matrix_world@read[k].head) for k in anchors},
              worldSoles={k:list(round(v,6) for v in (rig.matrix_world@read[k].head)) for k in anchors if k.startswith('anchor.sole')})
    meta['tracking']={f'{k}.{suffix}':project(rig.matrix_world@read[k].tail) for k,suffix in
                      [('claw.L','tip'),('claw.R','tip'),('needle','tip'),('eye.L','top'),('eye.R','top')]}
    def landmark(name, BindPt):
        b=read[name]
        x=b.matrix@data.bones[name].matrix_local.inverted()@V(BindPt)
        return project(rig.matrix_world@x)
    meta['landmarks']={'outerTip':landmark('claw.L',(-.30,-1.407,.643)),
                       'nearPalm':landmark('claw.R',(.57,-1.112,.608))}
    if clip=='stitch':
        meta['targetSource']={k:guide['points'][i][k] for k in ('outerTip','nearPalm')}
        meta['targetRender']={k:target_world_xy(v) for k,v in meta['targetSource'].items()}
    sc.render.filepath=str(frames/name)
    bpy.ops.render.render(write_still=True)
    print('RIPPLE_AKE_RENDER',clip,i,flush=True)
    return meta
meta={'size':a.size,'orthoScale':ca.ortho_scale,'elevationDeg':round(m.degrees(m.atan2(4.54,7)),5),
      'fps':10,'samples':a.samples,'referenceToRenderScale':source_scale,'stitch':[],'directions':[],'idle':[]}
for i in ([0,10,14,19,28] if a.preview else range(30)):
    meta['stitch'].append(render('stitch',i,1+i,stitchmeta[i]))
rig.animation_data.action=hold
for i in ([0,2,4,6] if a.preview else range(8)):
    meta['directions'].append(render('dir',i,40+i,dict(holdmeta[i],direction=directions[i][0])))
rig.animation_data.action=breath
for i in ([] if a.preview else range(20)):
    meta['idle'].append(render('idle',i,60+i,breathmeta[i]))
(frames/'raw-anchors.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
