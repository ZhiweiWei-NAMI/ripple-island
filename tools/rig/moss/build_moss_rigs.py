"""Generate editable moss creatures and their transparent isometric PNG passes.

blender -b -t 4 -P tools/rig/moss/build_moss_rigs.py -- --root . --creature moss-king
The project geometry and animation are authored; no source frames are loaded.
"""
import argparse, bpy, json, math, random, sys
from pathlib import Path
from mathutils import Vector, Quaternion, Matrix, Euler
from bpy_extras.object_utils import world_to_camera_view

p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path('.'))
p.add_argument('--creature',choices=['moss-king','moss-hopper','moss-roller'],required=True)
p.add_argument('--size',type=int,default=192)
p.add_argument('--samples',type=int,default=8)
p.add_argument('--preview',action='store_true')
p.add_argument('--no-render',action='store_true')
p.add_argument('--clip',default=None,help='Re-bake a complete named clip; other passes must already exist.')
a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
root=a.root.resolve()
creature=a.creature
is_boss=creature=='moss-king'
is_hop=creature=='moss-hopper'
name={'moss-king':'苔跳王 · 大团子','moss-hopper':'苔跳怪','moss-roller':'滚苔球'}[creature]
dir_source=root/'assets/source/morning-moss'
dir_render=root/'build/moss-frames'/creature
dir_source.mkdir(parents=True,exist_ok=True)
dir_render.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=a.samples
scene.cycles.use_denoising=False
scene.cycles.max_bounces=4
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.resolution_x=a.size; scene.render.resolution_y=a.size
scene.render.resolution_percentage=100
scene.render.fps=10
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('Warm bounce');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.45,.55,.64,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.48
rng=random.Random(917+is_boss*2+is_hop)
col=bpy.data.collections.new('Moss character • editable sheets');scene.collection.children.link(col)
rig_data=bpy.data.armatures.new(f'{creature} • controls')
rig=bpy.data.objects.new('Armature • '+name,rig_data);col.objects.link(rig)
rig.show_in_front=True
rig['actor_id']=creature
rig['axis']='Blender +Z vertical, local -Y forward, +90° yaw points to screen-right.'
rig['reference_policy']='Original art/mesh; action timing from visual observation, not traced pixels.'
bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
axes={}
def bone(id,head,tail,parent=None,deform=True):
    b=rig_data.edit_bones.new(id);b.head=head;b.tail=tail
    if parent:b.parent=rig_data.edit_bones[parent]
    b.use_deform=deform
    axes[id]=(Vector(head),Vector(tail))
bone('root.GROUND',(0,0,0),(0,0,.4),deform=False)
bone('lift.CENTER',(0,0,.12),(0,0,.45),'root.GROUND',False)
bone('body.CENTER',(0,0,1.0),(0,0,1.67),'lift.CENTER')
bone('squash.MASS',(0,0,1.03),(0,0,1.74),'body.CENTER')
bone('face.CROWN',(0,-.08,1.53),(0,-.08,2.11),'body.CENTER')
bone('jaw.FACE',(0,-.48,1.25),(0,-.47,1.5),'face.CROWN')
bone('crown.PROP',(0,-.01,2.14),(0,-.015,2.5),'face.CROWN')
bone('sprout.A',(-.20,.09,2.04),(-.37,.17,2.65),'face.CROWN')
bone('sprout.B',(.22,.07,2.05),(.42,.10,2.65),'face.CROWN')
bone('rootClip.ROLL',(0,0,1.02),(0,0,1.58),'body.CENTER')
for side,s in [('L',-1),('R',1)]:
    bone('shoulder.'+side,(s*.91,.03,1.42),(s*1.10,-.06,1.15),'body.CENTER')
    bone('forearm.'+side,(s*1.10,-.06,1.15),(s*1.27,-.14,.77),'shoulder.'+side)
    bone('palm.'+side,(s*1.27,-.14,.77),(s*1.34,-.27,.5),'forearm.'+side)
    bone('thigh.'+side,(s*.57,.09,.72),(s*.63,-.09,.41),'body.CENTER')
    bone('shin.'+side,(s*.63,-.09,.41),(s*.69,-.28,.17),'thigh.'+side)
    bone('foot.'+side,(s*.69,-.28,.17),(s*.7,-.65,.12),'shin.'+side)
    bone('plant.'+side,(s*.69,-.28,.17),(s*.70,-.65,.12),'lift.CENTER',False)
    bone('eyelid.'+side,(s*.37,-.813,1.45),(s*.37,-.815,1.65),'face.CROWN')
    bone('leafCuff.'+side,(s*1.18,-.1,1.09),(s*1.59,-.21,1.04),'forearm.'+side)
bone('strike.L',(-1.0,-.65,.37),(-1.07,-.78,.10),'lift.CENTER',False)
bone('mantle.FRONT',(0,-.45,1.93),(0,-.82,1.55),'face.CROWN')
bone('mantle.BACK',(0,.38,1.96),(0,.78,1.53),'face.CROWN')
bone('mantle.L',(-.65,0,1.84),(-1.00,0,1.50),'face.CROWN')
bone('mantle.R',(.65,0,1.84),(1.00,0,1.50),'face.CROWN')
bpy.ops.object.mode_set(mode='OBJECT')
for b in rig.pose.bones:b.rotation_mode='QUATERNION'
if is_boss or is_hop:
    for side in ('L','R'):
        ik=rig.pose.bones['shin.'+side].constraints.new('IK')
        ik.name='Two-segment planted stride'
        ik.target=rig;ik.subtarget='plant.'+side
        ik.chain_count=2;ik.use_tail=True;ik.use_stretch=False
        foot=rig.pose.bones['foot.'+side]
        cr=foot.constraints.new('COPY_ROTATION');cr.name='Sole pitch control'
        cr.target=rig;cr.subtarget='plant.'+side
        cr.target_space='POSE';cr.owner_space='POSE'


strike_constraints=[]
if is_boss:
    ik=rig.pose.bones['forearm.L'].constraints.new('IK');ik.name='Strike fist impact plant'
    ik.target=rig;ik.subtarget='strike.L';ik.chain_count=2;ik.use_tail=True;ik.use_stretch=True
    rig.pose.bones['shoulder.L'].ik_stretch=.35;rig.pose.bones['forearm.L'].ik_stretch=.72
    cr=rig.pose.bones['palm.L'].constraints.new('COPY_ROTATION');cr.name='Strike knuckle floor alignment'
    cr.target=rig;cr.subtarget='strike.L';cr.target_space='POSE';cr.owner_space='POSE'
    strike_constraints.extend((ik,cr))
def srgb(code):

    v=[int(code[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in v)
def paper(key,lo,hi,rough=.85):
    m=bpy.data.materials.new(key);m.use_nodes=True
    m.diffuse_color=(*srgb(hi),1)
    nt=m.node_tree;bs=nt.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=rough
    noise=nt.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=30;noise.inputs['Detail'].default_value=2.5
    bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.15;bump.inputs['Distance'].default_value=.012
    ramp=nt.nodes.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.20;ramp.color_ramp.elements[1].position=.82
    ramp.color_ramp.elements[0].color=(*srgb(lo),1)
    ramp.color_ramp.elements[1].color=(*srgb(hi),1)
    nt.links.new(noise.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    nt.links.new(noise.outputs['Fac'],ramp.inputs[0]);nt.links.new(ramp.outputs[0],bs.inputs['Base Color'])
    return m
P={}
for key,dark,light in [
    ('moss.deep','263629','40594A'),('moss.fir','42563A','6C7841'),('moss.fold','53643A','829049'),
    ('olive.leaf','748339','A2A950'),('lime.leaf','909644','C6BA61'),('leaf.edge','485137','738348'),
    ('leaf.vein','96A257','C3CA77'),('rock.moss','53674D','84905D'),('rock.ochre','675E41','838057'),
    ('crown.gold','AF6B29','EAB950'),('crown.edge','DB9D46','FFE39B'),('crown.inner','8C5928','C88D42'),
    ('belly.honey','BA803C','E7BD69'),('belly.ivory','D9AC54','F3D782'),('belly.rim','987339','BC9949'),
    ('ink','262D23','3B4834'),('eye.cream','EBD9A7','FFF0CC'),('eye.shine','FFEDCC','FFF8E1'),
    ('sprout.green','55783C','7FA458'),('sprout.edge','708C4A','ABC26E'),('foot.fold','54643B','849344')
]:P[key]=paper(key,dark,light)
P['crown.gold'].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.17
P['crown.edge'].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.14

MESHES=[]
def bind(obj,b,weights=None,smooth=False):
    for cc in list(obj.users_collection):cc.objects.unlink(obj)
    col.objects.link(obj)
    obj.parent=rig
    if weights is None:weights={b:[(i.index,1.0) for i in obj.data.vertices]}
    for bn,pairs in weights.items():
        group=obj.vertex_groups.new(name=bn)
        for i,w in pairs:
            if w>0:group.add([i],w,'REPLACE')
    mod=obj.modifiers.new('Skin to editable armature','ARMATURE');mod.object=rig
    mod.use_deform_preserve_volume=True
    for face in obj.data.polygons:face.use_smooth=smooth
    MESHES.append(obj)
    return obj
def mesh(n,verts,faces,b,mats,indices=None,weights=None,smooth=False):
    me=bpy.data.meshes.new(n);me.from_pydata(verts,[],faces);me.update()
    obj=bpy.data.objects.new(n,me)
    for key in mats:me.materials.append(P[key])
    if indices:
        for j,k in enumerate(indices):me.polygons[j].material_index=k
    return bind(obj,b,weights,smooth)
def sph(n,center,scales,b,mats,sub=2,angle=0,smooth=False,warp=.014):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1)
    o=bpy.context.object;o.name=n
    for v in o.data.vertices:
        d=1+rng.uniform(-warp,warp)
        x,y,z=(v.co[i]*scales[i]*d for i in range(3))
        v.co=(center[0]+math.cos(angle)*x+math.sin(angle)*z,center[1]+y,center[2]-math.sin(angle)*x+math.cos(angle)*z)
    for key in mats:o.data.materials.append(P[key])
    for f in o.data.polygons:
        f.material_index=rng.choices(range(len(mats)),weights=[4]+[1]*(len(mats)-1))[0]
    return bind(o,b,smooth=smooth)
def bevel(n,ps,r,b,mat):
    # Narrow vein, embroidered belly edge, eye or expressive mouth.
    v=[];f=[]
    for i,p in enumerate(ps):
        q=Vector(p)
        tangent=(Vector(ps[min(i+1,len(ps)-1)])-Vector(ps[max(0,i-1)])).normalized()
        seed=Vector((0,1,0)) if abs(tangent.y)<.87 else Vector((1,0,0))
        u=tangent.cross(seed).normalized();w=tangent.cross(u).normalized()
        for j in range(6):v.append(tuple(q+r*(math.cos(j*math.tau/6)*u+math.sin(j*math.tau/6)*w)))
        if i:
            for j in range(6):f.append((6*(i-1)+j,6*(i-1)+(j+1)%6,6*i+(j+1)%6,6*i+j))
    f.extend((tuple(range(5,-1,-1)),tuple(range(len(v)-6,len(v)))))
    return mesh(n,v,f,b,[mat],smooth=True)
def leaf(n,base,tip,width,b,style=0,twitch=None):
    # Shape is a folded low-poly leaf, thickened along its exposed edge.
    p=Vector(base);q=Vector(tip);t=q-p
    lateral=Vector((0,0,1)).cross(t)
    if lateral.length<.025:lateral=Vector((1,0,0))
    lateral.normalize()
    normal=t.cross(lateral).normalized()
    if normal.z<0:normal=-normal
    m1=p+t*.30;m2=p+t*.68
    verts=[p,m1+lateral*width*.73,m2+lateral*width,q,m2-lateral*width,m1-lateral*width*.73,
           p+t*.47+normal*width*.30,p+t*.80+normal*width*.11]
    verts += [k-normal*.028 for k in verts[:6]]
    faces=[(0,1,6),(1,2,6),(2,3,7),(2,7,6),(6,7,4),(4,7,3),(5,6,4),(0,6,5),tuple(range(13,7,-1))]
    for i in range(6):faces.append((i,8+i,8+(i+1)%6,(i+1)%6))
    mats=['olive.leaf','lime.leaf','leaf.edge'] if style==0 else (['sprout.green','sprout.edge','leaf.edge'] if style==1 else ['moss.fold','olive.leaf','leaf.edge'])
    mesh(n,[tuple(v) for v in verts],faces,b,mats,[0,random_leaf(),1,0,1,1,0,1]+[2]*7)
    if width>.16:
        bevel(n+' • raised fold',[tuple(p+t*.10+normal*.025),tuple(verts[6]+normal*.016),tuple(verts[7]+normal*.014),tuple(q+normal*.004)],.0105,b,'leaf.vein')
def random_leaf():return rng.randrange(2)
def mantle(bodybone='face.CROWN',wide=1.0,z=0):
    for layer,(count,rad,length,high) in enumerate([(11,.77,.38,1.82),(9,.52,.33,1.99)]):
        for i in range(count):
            ang=i*math.tau/count+layer*.31
            x=math.sin(ang);y=-math.cos(ang)
            a0=(x*rad*.75*wide,y*rad*.58,high+z+.025*rng.random())
            a1=(x*(rad+length)*wide,y*(rad+length)*.83,high+z-.20-.08*rng.random())
            root='mantle.'+('FRONT' if abs(y)>abs(x) and y<0 else 'BACK' if abs(y)>abs(x) else 'L' if x<0 else 'R')
            leaf(f'Mantle • folded tile {layer+1}.{i+1}',a0,a1,.23 if layer==0 else .19,root if bodybone=='face.CROWN' else bodybone,2 if i%4==3 else 0)
def crown():
    # Layered wearable, not a floating sprite: foil rim, reverse edge, three paper facets per point.
    count=24;v=[];f=[];ix=[]
    def point(i,rr,z):
        theta=i*math.tau/count
        return (math.sin(theta)*rr,-math.cos(theta)*rr*.78-.025,z)
    for rr,base in [(.40,2.10),(.44,2.18),(.36,2.19),(.34,2.10)]:
        v.extend(point(i,rr,base) for i in range(count))
    for k in range(3):
        for i in range(count):
            f.append((k*count+i,k*count+(i+1)%count,(k+1)*count+(i+1)%count,(k+1)*count+i));ix.append([0,1,2][k])
    for i in range(0,count,4):
        l=(i-2)%count;r=(i+2)%count
        top=point(i,.51,2.52+(.08 if i%12==0 else 0))
        center=point(i,.445,2.26)
        ids=list(range(len(v),len(v)+4));v.extend((top,center,point(i,.445,top[2]-.022),point(i,.43,2.17)))
        f.extend([(count+l,ids[0],ids[1]),(ids[0],count+r,ids[1]),(2*count+l,ids[2],2*count+r),
                  (count+l,2*count+l,ids[2],ids[0]),(ids[0],ids[2],2*count+r,count+r)])
        ix.extend((0,1,2,2,1))
    mesh('Crown • brass origami facets',v,f,'crown.PROP',['crown.gold','crown.edge','crown.inner'],ix)
    mesh('Crown • moss diamond',[(0,-.395,2.51),(-.10,-.396,2.38),(0,-.44,2.27),(.10,-.396,2.38),(0,-.47,2.38)],
         [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(0,3,2,1)],'crown.PROP',['moss.deep','olive.leaf','moss.fold'],[1,0,0,2,0])
def front_dome(n,c,width,height,depth,b,mats,points=12):
    center=Vector(c);v=[];f=[];idx=[]
    v.append(tuple(center+Vector((0,-depth,0))))
    for ring,k in enumerate((.52,.99)):
        for i in range(points):
            angle=i*math.tau/points
            v.append((c[0]+math.sin(angle)*width*k,c[1]-depth*(.83 if ring==0 else .05),c[2]+math.cos(angle)*height*k))
    for i in range(points):
        j=(i+1)%points
        f.extend([(0,1+i,1+j),(1+i,1+points+i,1+points+j,1+j)])
        idx.extend((1 if i%4==0 else 0,2 if len(mats)>2 and i%2==0 else 0))
    return mesh(n,v,f,b,mats,idx)
def limbtube(n,centers,rads,bones,mats):
    vs=[];fs=[];weights={}
    for row,(p,r,w) in enumerate(zip(centers,rads,bones)):
        for i in range(8):
            u=i*math.tau/8
            k=len(vs);vs.append((p[0]+r*math.cos(u),p[1]+r*math.sin(u),p[2]))
            for nid,influence in w.items():weights.setdefault(nid,[]).append((k,influence))
    for j in range(len(centers)-1):
        for i in range(8):fs.append((j*8+i,j*8+(i+1)%8,(j+1)*8+(i+1)%8,(j+1)*8+i))
    fs.extend((tuple(range(7,-1,-1)),tuple(range(len(vs)-8,len(vs)))))
    return mesh(n,vs,fs,None,mats,[i%len(mats) for i in range(len(fs))],weights,smooth=True)
def boss_model():
    sph('Core • sculpted moss dumpling',(0,.045,1.13),(1.14,.89,.95),'squash.MASS',['moss.deep','moss.fir'],sub=3,warp=.022)
    front_dome('Mottle • golden belly broad plate',(0,-.625,.93),.78,.56,.36,'squash.MASS',
              ['belly.honey','belly.ivory','belly.rim'],points=12)
    mantle();crown()
    for side,s in [('L',-1),('R',1)]:
        sph('Shoulder • '+side,(s*.94,.045,1.36),(.34,.35,.37),'shoulder.'+side,['moss.fir','moss.fold'],2)
        limbtube('Skin ribbon • weighted elbow '+side,[(s*.98,.03,1.38),(s*1.10,-.055,1.16),(s*1.18,-.12,.98),(s*1.28,-.17,.74)],
            [.28,.28,.265,.18],[{'shoulder.'+side:1},{'shoulder.'+side:.45,'forearm.'+side:.55},{'forearm.'+side:1},{'forearm.'+side:.82,'palm.'+side:.18}],
            ['moss.deep','moss.fir','moss.deep'])
        sph('Elbow • flint plate '+side,(s*1.19,-.105,.985),(.29,.3,.27),'forearm.'+side,['rock.moss','moss.fold','rock.ochre'],2)
        sph('Fist • smooth pommel '+side,(s*1.33,-.19,.68),(.34,.34,.275),'palm.'+side,['moss.deep','rock.moss','moss.fir'],2)
        for j in range(3):
            sph('Fist knuckle '+side+str(j),(s*(1.13+.19*j),-.399,.66-(j==2)*.08),(.103,.104,.17),'palm.'+side,['moss.fir','rock.moss'],1)
        for j in range(2):
            leaf('Arm leaf '+side+str(j),(s*(1.02+j*.09),-.03,.98+j*.16),(s*(1.43+j*.07),-.32,1.08+j*.14),.16,'leafCuff.'+side,j%2)
        sph('Knee • greave '+side,(s*.64,-.16,.40),(.355,.37,.31),'shin.'+side,['moss.fir','moss.fold','rock.moss'],2)
        sph('Foot • planted felt '+side,(s*.70,-.42,.194),(.405,.45,.195),'foot.'+side,['foot.fold','moss.fir','rock.moss'],2)
        bevel('Eye socket '+side,[(s*x,y,z) for x,y,z in [(.20,-.824,1.39),(.29,-.829,1.46),(.42,-.776,1.49),(.52,-.724,1.46)]],.065,'face.CROWN','ink')
        bevel('King paper brow '+side,[(s*x,y,z) for x,y,z in [(.205,-.866,1.42),(.29,-.874,1.49),(.405,-.83,1.52),(.50,-.781,1.49)]],.046,'eyelid.'+side,'eye.cream')
        leaf('Cheek tuft '+side,(s*.59,-.67,1.55),(s*.68,-.79,1.27),.125,'face.CROWN',style=0)
        leaf('Great spray '+side,(s*.28,.20,2.02),(s*.94,.42,2.54),.27,'sprout.A' if s==-1 else 'sprout.B',1)
        leaf('Shoulder fan '+side,(s*.53,.08,1.86),(s*1.14,-.03,1.52),.28,'mantle.'+side,0)
    bevel('Mouth • stubborn down-curve',[(-.15,-.875,1.28),(-.07,-.91,1.30),(0,-.92,1.316),(.07,-.91,1.30),(.15,-.875,1.28)],.025,'jaw.FACE','ink')
    for j,(x,y,z) in enumerate([(0,.40,2.72),(.39,.43,2.57),(-.43,.47,2.57)]):
        leaf('Bud top • '+str(j),(0,.2,2.04),(x,y,z),.19,'sprout.A' if j==2 else 'sprout.B',1)
def hopper_model():
    sph('Core • bouncy seed',(0,0,1.07),(.85,.72,.75),'squash.MASS',['moss.deep','moss.fir'],3,warp=.02)
    mantle(wide=.86,z=-.22)
    # Folded two-leaf sprout, leaves individually batted by motion.
    for j,(x,y,z,k) in enumerate([(-.77,-.10,2.68,.38),(.60,.04,2.52,.29)]):
        b=['sprout.A','sprout.B'][j]
        bevel('Sprout stem '+str(j),[(0,0,1.70),(x*.47,y*.65,2.07),(x*.96,y,z-.08)],.045,b,'leaf.vein')
        leaf('Sprout pennant '+str(j),(x*.35,y*.35,2.0),(x,y,z),k,b,1)
    for side,s in [('L',-1),('R',1)]:
        limbtube('Leg • flexible moss fiber '+side,[(s*.46,-.21,.59),(s*.54,-.25,.47),(s*.62,-.32,.30),(s*.66,-.34,.23)],
            [.17,.19,.17,.13],[{'thigh.'+side:1},{'thigh.'+side:.4,'shin.'+side:.6},{'shin.'+side:.35,'foot.'+side:.65},{'foot.'+side:1}],['moss.deep','moss.fir'])
        sph('Boot • seed sole '+side,(s*.64,-.34,.19),(.275,.28,.19),'foot.'+side,['foot.fold','olive.leaf'],2)
        sph('Arm • sprout fin '+side,(s*.71,-.01,1.04),(.23,.28,.34),'forearm.'+side,['moss.fir','olive.leaf'],2)
        sph('Eye '+side,(s*.296,-.737,1.27),(.075,.058,.11),'eyelid.'+side,['eye.cream'],2,smooth=True)
    bevel('Hopper • smile',[(-.114,-.732,1.09),(-.061,-.752,1.047),(0,-.769,1.031),(.061,-.752,1.047),(.114,-.732,1.09)],.018,'jaw.FACE','eye.cream')
def roller_model():
    b='rootClip.ROLL'
    sph('Core • folded armored seed',(0,0,1.05),(1.0,.85,.93),b,['moss.deep','moss.fir'],3,warp=.027)
    # Geodesic patchwork retains distinct geometry from every direction.
    for i in range(22):
        axis=i*math.tau/9
        row=i//9
        z=1.71-row*.58
        radial=[.61,.81,.53][row]
        x,y=math.sin(axis),math.cos(axis)
        if row==1 and y<-.60:continue
        leaf('Armor • broad overlapping leaf '+str(i),(x*radial*.79,y*radial*.72,z+.30),(x*(radial+.21),y*(radial+.16),z-.26),.27,b,0 if i%5 else 2)
    for side,s in [('L',-1),('R',1)]:
        bevel('Roller eye socket '+side,[(s*.17,-.802,1.19),(s*.29,-.822,1.24),(s*.43,-.752,1.33)],.074,b,'ink')
        bevel('Roller eye glare '+side,[(s*.17,-.856,1.20),(s*.29,-.862,1.25),(s*.42,-.805,1.34)],.035,b,'eye.cream')
        sph('Armored fin '+side,(s*.88,.04,.94),(.23,.27,.29),'forearm.'+side,['moss.fold','moss.fir','olive.leaf'],2)
        sph('Roll foot '+side,(s*.64,-.39,.161),(.245,.29,.16),'foot.'+side,['foot.fold','rock.moss','moss.fir'],2)
    bevel('Lower roll lip',[(-.24,-.83,1.027),(0,-.874,.99),(.24,-.83,1.027)],.041,b,'moss.fir')
if is_boss:boss_model()
elif is_hop:hopper_model()
else:roller_model()

# Camera standard: elevation 32.96629 deg, +Z vertical, -Y forward.
target=Vector((0,0,2.16 if is_boss else 1.35))
cam_data=bpy.data.cameras.new('Fixed test orthographic • 32.96629°')
cam=bpy.data.objects.new('Camera • published atlas',cam_data);scene.collection.objects.link(cam)
cam.location=target+Vector((0,-7,4.54))
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
cam_data.type='ORTHO';cam_data.ortho_scale=6.22 if is_boss else 4.16;scene.camera=cam
def light(n,xyz,color,power,size):
    l=bpy.data.lights.new(n,'AREA');l.energy=power;l.shape='DISK';l.size=size;l.color=color
    ob=bpy.data.objects.new(n,l);scene.collection.objects.link(ob);ob.location=xyz
    ob.rotation_euler=(target-ob.location).to_track_quat('-Z','Y').to_euler()
light('Key • amber paper face',(-4,-3.7,7.5),(1,.88,.67),630,4.1)
light('Fill • aqua bounce',(3.4,-1.3,4.7),(.68,.83,1),235,4.6)
light('Rim • canopy ~(north)',(.3,3.5,6),(1,.93,.73),500,3.2)

def apply(id,rotate=(0,0,0),scale=(1,1,1),translate=(0,0,0),key=None):
    p=rig.pose.bones[id]
    q=p.bone.matrix_local.to_quaternion()
    # Rest-space transform (not screen-space movement); can edit on armature.
    loc=q.inverted()@Vector(translate)
    rot=q.inverted()@Euler(tuple(math.radians(v) for v in rotate),'XYZ').to_quaternion()@q
    ss=q.to_matrix().inverted()@Matrix.Diagonal(Vector(scale))@q.to_matrix()
    transform=Matrix.Translation(loc)@rot.to_matrix().to_4x4()@ss.to_4x4()
    p.matrix_basis=transform
    if key is not None:
        for path in ('location','rotation_quaternion','scale'):p.keyframe_insert(path,frame=key,group=id)
def pose(d,k=None):
    for b in rig.pose.bones:b.matrix_basis=Matrix.Identity(4)
    s=d.get('squash',0)
    apply('root.GROUND',(0,0,d.get('yaw',0)),key=k)
    apply('lift.CENTER',translate=(0,0,d.get('lift',0)),key=k)
    apply('body.CENTER',(d.get('bow',0),d.get('lean',0),d.get('twist',0)),translate=(0,0,d.get('sink',0)),key=k)
    apply('squash.MASS',scale=(1+s*.48,1+s*.35,1-s),key=k)
    apply('face.CROWN',(d.get('headPitch',0),0,d.get('headYaw',0)),key=k)
    apply('jaw.FACE',(d.get('jaw',0)*-13,0,0),key=k)
    apply('crown.PROP',(d.get('crown',0),0,d.get('crown',0)*.32),key=k)
    roll=d.get('roll',0)
    apply('rootClip.ROLL',(roll,0,0),key=k)
    if strike_constraints:
        apply('strike.L',translate=(0,0,d.get('fistPlantRaise',0)),key=k)
    for c in strike_constraints:
        c.influence=d.get('fistPlant',0)
        if k is not None:c.keyframe_insert('influence',frame=k,group='Strike IK')
    for side,m in [('L',-1),('R',1)]:
        arm=d.get('arm'+side,0);flare=d.get('flare'+side,0)
        elbow=d.get('elbow'+side,0)
        apply('shoulder.'+side,(arm,-m*(1+d.get('shoulderFlare',0))+flare,0),translate=(0,0,d.get('armLift'+side,0)),key=k)
        apply('forearm.'+side,(elbow,m*flare*.11,0),key=k)
        apply('palm.'+side,(d.get('palm'+side,0),0,-m*elbow*.19),key=k)
        apply('leafCuff.'+side,(d.get('leaf',0)*.42,0,m*d.get('leaf',0)),key=k)
        knee=d.get('leg'+side,0);ankle=d.get('foot'+side,0)
        apply('thigh.'+side,(knee,m*d.get('legFlare',0),0),key=k)
        apply('shin.'+side,(-knee*.48,0,0),key=k)
        apply('foot.'+side,(ankle,0,0),key=k)
        # Separate pose IK during floor contact versus a tucked, airborne leg.
        airborne=d.get('lift',0)>.10
        tuck=max(0,knee)/48 if airborne else 0
        apply('plant.'+side,((ankle if airborne else 0),0,0),translate=(0,.31*tuck,.30*tuck),key=k)
        blink=d.get('blink',0)
        apply('eyelid.'+side,(0,0,m*blink*9),scale=(1,1,1-blink*.78),key=k)
        apply('mantle.'+side,(0,m*d.get('leaf',0)*.59,0),key=k)
    apply('sprout.A',(d.get('leaf',0),-.55*d.get('leaf',0),-d.get('leaf',0)*.22),key=k)
    apply('sprout.B',(d.get('leaf',0)*.78,d.get('leaf',0)*.55,d.get('leaf',0)*.35),key=k)
    apply('mantle.FRONT',(-.65*d.get('leaf',0),0,0),key=k)
    apply('mantle.BACK',(d.get('leaf',0)*.68,0,0),key=k)
    bpy.context.view_layer.update()

# Columns deliberately hand-authored from each ORIGINAL pose, not interpolated
# GIF sampling across the impact. Values are motion estimates, not recovered bones.
# sx,sy = visual ground origin in original 640×360 frame coordinates (downward y).
# lift,bow,lean, yaw, armL,armR, legL,legR,squash, leaf (left/right in character rest view)
GRID=[
 (374,205,0.00,  3,-5,-26,  4,  0,  0,  0,.01,  0),
 (374,205,0.00,  5,-6,-26,  7, -3, -3, -1,.02, -2),
 (373,205,0.00, 12,-7,-27, 14,-14, -9,-10,.07, -7),
 (372,206,0.10, 15,-8,-29, 22,-15,-14,-13,.09,-11),
 (369,206,0.96, -6,-9,-29, 12,-11, 15,  6,-.04,  5),
 (362,207,1.55,-14,-7,-31,  1,  5, 42, 13,-.11,14),
 (351,208,1.96,-16,-5,-31,-26, 22, 48, 15,-.09,21),
 (338,210,2.22,-10,-2,-29,-40, 42, 51, 14,-.075,24),
 (322,213,2.13, -3, 3,-27,-66, 55, 45, 19,-.05,19),
 (303,218,1.62,  3, 7,-23,-118,69, 30, 19,-.025,15),
 (282,220,0.43, 10, 9,-18,-170,73,  1,  5,-.01,12),
 (265,226,0.05, 28,15,-15, 37, 71,-19,-15,.15,16),
 (251,229,0.00, 39,15,-12, 48, 74,-23,-24,.23,25),
 (247,228,0.00, 40,13,-10, 49, 79,-24,-24,.24,23),
 (244,228,0.00, 38,11,-10, 47, 76,-24,-23,.20,15),
 (243,228,0.00, 37,10,-11, 46, 74,-20,-22,.18,12),
 (243,226,0.00, 36, 9,-12, 44, 71,-18,-20,.17, 7),
 (242,224,0.00, 35, 9,-11, 43, 69,-16,-20,.16, 4),
 (241,224,0.00, 33, 7,-11, 39, 68,-16,-18,.15, 1),
 (241,224,0.00, 30, 6,-10, 36, 61,-15,-17,.14,-1),
 (241,224,0.00, 28, 5, -9, 34, 55,-14,-17,.13,-3),
 (242,225,0.00, 21, 4, -7, 23, 42,-11,-15,.11,-4),
 (243,226,0.00, 16, 3, -5, 17, 30, -8,-12,.08,-3),
 (245,227,0.00, 11, 2, -2, 12, 19, -4, -8,.05,-1),
 (246,228,0.00,  7, 1,  0,  8, 10, -2, -4,.02, 0),
 (246,229,0.00,  4, 0,  1,  4,  5,  0,  0,.00, 0),
 (246,229,0.00, -5,-6,  2,-14,  9,  0,  0,.12,10),
 (246,229,0.00, -3,-6,  3, -9, 15,  0,  0,.06, 7),
 (246,229,0.00,  1,-5,  1,  3, 16,  0,  0,.02, 3),
 (246,229,0.00, -7,-7,  0,-15, 12,  0,  0,.11,11),
]
def combat_pose(i):
    sx,sy,z,b,lean,yaw,l,r,ll,lr,s,leaf=GRID[i]
    if i<=3:phase='windup'
    elif i<=8:phase='rise' if i<=7 else 'apex'
    elif i<=10:phase='armed-descent'
    elif i<=15:phase='contact'
    elif i<=20:phase='follow-through'
    elif i<=25:phase='recovery'
    else:phase='hit'
    impact=11<=i<=20
    fin=26<=i<=29
    return dict(sx=sx,sy=sy,lift=z,bow=b,lean=lean,yaw=yaw,armL=(-55+(i-11)*2.2 if impact else l),armLiftL=(.23 if i==10 else .11 if i==9 else 0),armR=r,legL=ll,legR=lr,squash=s,leaf=leaf,phase=phase,
        fistPlantRaise=({11:.078,12:.145,13:.127,14:.130,15:.131,16:.128,17:.072,18:.036,19:.017,20:.005}.get(i,0)),
        fistPlant=(.85 if i==11 else 1.0 if 12<=i<=16 else max(0,(21-i)/5) if 17<=i<=20 else 0),
        sink=-max(0,s)*.64-(.08 if impact else 0),elbowL=(-30 if i==10 else (-16 if i==9 else 7 if impact else max(-9,abs(l)*.32))),
        elbowR=-17 if impact else max(-5,abs(r)*.27), flareL=-9 if impact else 5 if 7<=i<=10 else 0,
        flareR=-(31 if 8<=i<=17 else 12 if 5<=i<=23 else 0), shoulderFlare=9 if 8<=i<=15 else 0,
        headPitch=(8 if impact else -6 if 5<=i<=10 else -2),headYaw=(-2 if i<=20 else 3),crown=leaf*.27,
        footL=(-4 if impact else -ll*.25),footR=(-5 if impact else -lr*.28),jaw=.6 if i in (3,10,11,12,26,29) else .0,
        blink=.65 if i in (2,12,13,26,29) else 0,occluded=i in (5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,26,27,28,29),
        hitFlash=fin and i in (26,27,29))
def short_pose(kind,i):
    t=i/9.; wave=math.sin(t*math.tau)
    if kind=='hop':
        d=dict(yaw=12,bow=-9*wave,armL=26*wave,armR=-26*wave,lift=max(0,math.sin(math.pi*(i-2)/6))*.61 if 2<=i<=8 else 0,
            legL=wave*25,legR=wave*21,squash=.14 if i in (1,2,8) else -.08 if 4<=i<=6 else 0,leaf=25*wave)
    elif kind=='roll':
        norm=(i-2)/6
        d=dict(yaw=25,roll=norm*360 if 2<=i<=8 else 0,lift=.035 if 2<=i<=8 else 0,
            bow=10*wave,squash=.12 if i in (1,2,8) else 0,armL=41*max(wave,0),armR=43*max(-wave,0),leaf=wave*10,
            legL=22*wave,legR=19*wave)
    elif kind=='attack':
        strikes=[0,5,12,15,-18,22,35,24,12,0];ar=[0,-4,-19,-58,-111,-5,31,27,14,0]
        d=dict(yaw=8,armL=ar[i],armR=ar[max(i-1,0)]*.64,elbowL=12+max(0,-ar[i])*.15,
               bow=strikes[i],squash=(.16 if i in (2,6) else .06),lift=.33 if i in (4,5) else 0,
               leaf=wave*18,legL=-6+18*wave,legR=11*wave)
        if not is_boss and not is_hop:
            d.update(roll=[0,0,-42,-60,-90,-187,-285,-345,-360,-360][i],squash=.13 if i<3 else .0,lift=.19 if i in (4,5,6) else 0)
    else: # recoil, quick double counterbounce, damp back to rest
        d=dict(yaw=-9,bow=[0,-21,-14,5,12,5,-4,3,1,0][i],lean=[0,-13,-11,4,7,3,0,0,0,0][i],armL=wave*-45,
               armR=wave*27,squash=[0,.16,.11,.06,.065,.04,.02,.012,0,0][i],leaf=wave*-19,
               blink=.85 if i in (1,2) else 0,hitFlash=i==1,lift=.13 if i in (1,2) else 0,
               roll=20*wave if not is_boss and not is_hop else 0)
    phases={'attack':['read','windup','windup','windup','release','contact','follow-through','recovery','recovery','reset'],'hit':['read','recoil','recoil','bounce','bounce','bounce','recover','recover','settle','reset'],'hop':['read','anticipation','compress','lift','rise','apex','descent','landing','landing','reset'],'roll':['read','anticipation','tuck','roll','roll','roll','roll','uncoil','release','reset']}
    d['phase']=kind if is_boss else phases[kind][i];d['sx']=320;d['sy']=230
    # Compress the tissue, not the sprite/collider; offset only raising armature.
    d['sink']=-.35*d.get('squash',0)
    return d

DIRECTIONS=['S','SE','E','NE','N','NW','W','SW']
scene.frame_end=30 if is_boss else 10
clips={}
def create(clip,poses):
    ac=bpy.data.actions.new(f'{name} • {clip}')
    ac.use_fake_user=True
    rig.animation_data_create().action=ac
    if hasattr(ac,'slots') and len(ac.slots):
        rig.animation_data.action_slot=ac.slots[0]
    for i,d in enumerate(poses,1):
        scene.frame_set(i);pose(d,i)
    # 10 Hz snapshots; Blender viewport playback interpolates between keyed pivots.
    for fc in ac.fcurves:
        for k in fc.keyframe_points:k.interpolation='LINEAR'
    clips[clip]=(ac,poses)
if is_boss:create('combat-reference',[combat_pose(i) for i in range(30)])
else:
    movement='hop' if is_hop else 'roll'
    create(movement,[short_pose(movement,i) for i in range(10)])
create('attack',[short_pose('attack',i) for i in range(10)])
create('hit',[short_pose('hit',i) for i in range(10)])
create('directions',[dict(yaw=i*45,phase='idle',sx=320,sy=230,lift=0) for i in range(8)])
rig.animation_data.action,primary=next(iter(clips.values()))
scene.frame_set(1);pose(primary[0])
for idx,d in enumerate(primary):
    if idx==0 or d['phase']!=primary[idx-1]['phase']:
        scene.timeline_markers.new(d['phase'],frame=idx+1)
rig['editable_actions']=list(clips.keys()).__str__()
for ob in bpy.context.selected_objects:ob.select_set(False)
rig.select_set(True);bpy.context.view_layer.objects.active=rig
for scr in bpy.data.screens:
    for ar in scr.areas:
        if ar.type=='VIEW_3D':
            ar.spaces.active.region_3d.view_perspective='CAMERA'
            ar.spaces.active.shading.type='MATERIAL'
if not a.preview:
    bpy.ops.wm.save_as_mainfile(filepath=str(dir_source/(creature+'.blend')),compress=True)
if a.no_render:raise SystemExit(0)
def anchor(v):
    p=world_to_camera_view(scene,cam,Vector(v))
    return [round(p.x*a.size,4),round((1-p.y)*a.size,4)]
def parent_point(id,p):
    b=rig.pose.bones[id];return b.matrix @ b.bone.matrix_local.inverted() @ Vector(p)
meta={'actor':creature,'caption':name,'canvasSize':a.size,'fps':10,'cameraElevationDeg':32.96629,'orthoScale':cam_data.ortho_scale,
      'boneCount':len(rig.pose.bones),'weightedMeshCount':len(MESHES),'clips':{}}
if a.clip:
    existing=json.loads((dir_render/'raw-anchors.json').read_text())
    assert a.clip in clips and existing['canvasSize']==a.size and abs(existing['orthoScale']-cam_data.ortho_scale)<1e-5
    meta['clips']=existing['clips']
for clip,(act,poses) in clips.items():
    if a.clip and clip!=a.clip:continue
    rig.animation_data.action=act
    raw=[]
    for i,d in enumerate(poses):
        if a.preview and not (clip=='directions' and i in (0,2,4) or clip=='combat-reference' and i in (0,3,6,10,12,20,25)):
            continue
        scene.frame_set(i+1);pose(d)
        filename=f'{clip}-{i:02}.png';scene.render.filepath=str(dir_render/filename)
        bpy.ops.render.render(write_still=True)
        anchors={'ground':anchor((0,0,0)),'soleL':anchor(parent_point('foot.L',(-.70,-.43,.017))),'soleR':anchor(parent_point('foot.R',(.70,-.43,.017))),
          'handL':anchor(parent_point('palm.L',(-1.34,-.27,.54))),'handR':anchor(parent_point('palm.R',(1.34,-.27,.54))),
          'hat':anchor(parent_point('crown.PROP',(0,-.01,2.20))),'jaw':anchor(parent_point('jaw.FACE',(0,-.92,1.25))),
          'vulnerable':anchor(parent_point('squash.MASS',(0,-.98,1.04)))}
        raw.append(dict(index=i,tMs=i*100,file=filename,view=DIRECTIONS[i] if clip=='directions' else None,
                        anchors=anchors,pose=d))
        print('RENDER_FINISH',creature,clip,i,flush=True)
    meta['clips'][clip]=raw
(dir_render/'raw-anchors.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
print('ASSET_COMPLETE',creature,flush=True)
