"""Construct Blender paper sculptures with weighted skeletons and native Actions.
Usage: blender -b -t 2 -P tools/rig/moon-bell/build_rigs.py -- --animal all --render normal
Only native geometry, materials, actions; no transferred reference-image pixels.
"""
import argparse, json, math, random, sys
from pathlib import Path
from collections import OrderedDict
import bpy
from mathutils import Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

parser=argparse.ArgumentParser()
parser.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[3])
parser.add_argument('--animal', default='all', choices=['all','clam','crabking','shear','bellbeast','bat','greatbell'])
parser.add_argument('--render',choices=['none','quick','normal','full'], default='normal')
parser.add_argument('--size',type=int,default=144)
parser.add_argument('--samples',type=int,default=15)
A=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
ROOT=A.root.resolve()
SOURCE=ROOT/'assets/source/moon-bell'
SOURCE.mkdir(parents=True,exist_ok=True)
FRAME_ROOT=ROOT/'build/moon-bell-frames'
FRONT=(0,-1,0)
EL=math.atan2(4.54,7.0)     # same elevation as the main character rig (front = -Y).
DIRS=(('S',0),('SE',45),('E',90),('NE',135),('N',180),('NW',225),('W',270),('SW',315))
PAPER_CACHE={}
rng=random.Random(1743)
TAU=math.tau
pi=math.pi

def vec(x):return Vector(x)
def hexrgb(s):
    s=s.removeprefix('#')
    rgb=[int(s[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb)
def mix(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))
def swatch(name,base, grain=.26, rough=.90, emission=0):
    key=(name,base,grain,rough,emission)
    if key in PAPER_CACHE:return PAPER_CACHE[key]
    col=hexrgb(base)
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*col,1)
    m.use_nodes=True
    nd=m.node_tree.nodes
    li=m.node_tree.links
    bs=nd['Principled BSDF'];bs.inputs['Base Color'].default_value=(*col,1)
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Specular IOR Level'].default_value=.24
    if emission:
        bs.inputs['Emission Color'].default_value=(*col,1)
        bs.inputs['Emission Strength'].default_value=emission
    co=nd.new('ShaderNodeTexCoord');co.location=(-720,40)
    no=nd.new('ShaderNodeTexNoise');no.location=(-505,115)
    no.inputs['Scale'].default_value=76
    no.inputs['Detail'].default_value=2.2
    no.inputs['Roughness'].default_value=.72
    li.new(co.outputs['Object'],no.inputs['Vector'])
    ramp=nd.new('ShaderNodeValToRGB');ramp.location=(-274,160)
    ramp.color_ramp.elements[0].position=.17
    ramp.color_ramp.elements[0].color=(*(x*(1-grain) for x in col),1)
    ramp.color_ramp.elements[1].position=.82
    ramp.color_ramp.elements[1].color=(*(min(1,x*(1+grain*.63)) for x in col),1)
    li.new(no.outputs['Fac'],ramp.inputs['Fac'])
    li.new(ramp.outputs['Color'],bs.inputs['Base Color'])
    bump=nd.new('ShaderNodeBump');bump.location=(-140,-109)
    bump.inputs['Strength'].default_value=.16
    bump.inputs['Distance'].default_value=.019
    li.new(no.outputs['Fac'],bump.inputs['Height'])
    li.new(bump.outputs['Normal'],bs.inputs['Normal'])
    PAPER_CACHE[key]=m
    return m

def mats(prefix,palette):
    return [swatch(prefix+'.'+str(i+1),color) for i,color in enumerate(palette)]

class Studio:
    def __init__(self,key, title, scale, focus, tags):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        PAPER_CACHE.clear()
        rng.seed(729)
        self.key=key
        self.title=title
        self.scale=scale
        self.focus=focus
        self.tags=tags
        self.sc=bpy.context.scene
        self.sc.name=f'Ripple | {title}'
        self.sc.render.engine='CYCLES'
        self.sc.cycles.samples=A.samples
        self.sc.cycles.use_denoising=False
        self.sc.cycles.use_adaptive_sampling=True
        self.sc.cycles.adaptive_threshold=.045
        self.sc.cycles.max_bounces=4
        self.sc.cycles.diffuse_bounces=2
        self.sc.cycles.glossy_bounces=1
        self.sc.cycles.seed=179
        self.sc.render.resolution_x=self.sc.render.resolution_y=A.size
        self.sc.render.resolution_percentage=100
        self.sc.render.fps=10
        self.sc.render.film_transparent=True
        self.sc.render.image_settings.file_format='PNG'
        self.sc.render.image_settings.color_mode='RGBA'
        self.sc.view_settings.view_transform='AgX'
        self.sc.view_settings.look='AgX - Medium High Contrast'
        self.sc.view_settings.exposure=.40
        sky=bpy.data.worlds.new('Ambient | sea-glass')
        self.sc.world=sky;sky.use_nodes=True
        sky.node_tree.nodes['Background'].inputs[0].default_value=(.56,.66,.74,1)
        sky.node_tree.nodes['Background'].inputs[1].default_value=.24
        self.groups={}
        for n in ('01 • Skeleton','02 • Paper-cut mesh','03 • Orthographic bake'):
            c=bpy.data.collections.new(n);self.sc.collection.children.link(c);self.groups[n[:2]]=c
        self.bones=OrderedDict()
        self.bindings=[]
        self.actions={}
        self.add_bone('root.GROUND',(0,0,0),length=.25,role='anchor')
        self.add_bone('body',(0,0,.55),'root.GROUND')
        self.add_bone('anchor.shadow',(0,0,0),'root.GROUND',length=.07,role='anchor')
        self.poses={}
        self.render_records=[]
    def add_bone(self,name,h,parent=None,length=.2,role='deform',tail=None):
        assert name not in self.bones,name
        h=vec(h)
        self.bones[name]=(h,vec(tail) if tail else h+vec((0,0,length)),parent,role)
        return name
    def bind(self,ob,bone,ms,pattern=True,weights=None):
        assert bone in self.bones,bone
        if not isinstance(ms,(list,tuple)):ms=[ms]
        for m in ms:ob.data.materials.append(m)
        if len(ms)>1 and pattern:
            for p in ob.data.polygons:
                p.material_index=rng.choices(range(len(ms)),[5]+[2]*(len(ms)-1))[0]
        self.bindings.append((ob,bone,weights))
        return ob
    def mesh(self,n,v,f,b,ms,indices=None,weights=None):
        d=bpy.data.meshes.new(n)
        d.from_pydata(v,[],f);d.update()
        o=bpy.data.objects.new(n,d);self.groups['02'].objects.link(o)
        self.bind(o,b,ms,indices is None,weights)
        if indices is not None:
            for p,i in zip(d.polygons,indices):p.material_index=i
        return o
    def ico(self,n,p,r,b,ms,sub=2,rot=None):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1)
        o=bpy.context.object;o.name=n;o.data.name=n
        for c in list(o.users_collection):c.objects.unlink(o)
        self.groups['02'].objects.link(o)
        if isinstance(r,(float,int)):r=(r,r,r)
        for v in o.data.vertices:
            c=vec((v.co.x*r[0],v.co.y*r[1],v.co.z*r[2]))
            if rot:c=rot@c
            v.co=vec(p)+c
        return self.bind(o,b,ms)
    def ell(self,n,p,r,b,ms,az=20,lat=11,rot=None,fan=False):
        if isinstance(r,(float,int)):r=(r,r,r)
        points=[]; faces=[]
        for j in range(1,lat):
            t=pi*j/lat
            for i in range(az):
                f=TAU*i/az
                xx=vec((r[0]*math.sin(t)*math.cos(f),r[1]*math.sin(t)*math.sin(f),r[2]*math.cos(t)))
                if rot:xx=rot@xx
                points.append(vec(p)+xx)
        for j in range(lat-2):
            for i in range(az):
                a=j*az+i;c=(j+1)*az+i;d=(j+1)*az+(i+1)%az ;e=j*az+(i+1)%az
                if fan and (i+j)%2==0:faces.extend(((a,c,e),(c,d,e)))
                else:faces.append((a,c,d,e))
        for s in (1,-1):
            center=vec((0,0,s*r[2]))
            if rot:center=rot@center
            points.append(vec(p)+center);end=len(points)-1
            for i in range(az):
                j=0 if s==1 else lat-2
                f=(end,j*az+i,j*az+(i+1)%az)
                faces.append(f if s==1 else f[::-1])
        return self.mesh(n,points,faces,b,ms)
    def skewer(self,n,p,q,r0,r1,b,ms,sides=8):
        p=vec(p);q=vec(q);t=(q-p).normalized()
        u=t.cross(vec((1,0,0) if abs(t.x)<.8 else (0,1,0))).normalized()
        v=t.cross(u).normalized()
        points=[]
        for c,r in ((p,r0),(q,r1)):
            for i in range(sides):
                t1=i*TAU/sides
                points.append(c+r*(math.cos(t1)*u+math.sin(t1)*v))
        faces=[tuple(range(sides-1,-1,-1)),tuple(range(sides,sides*2))]
        for i in range(sides):
            j=(i+1)%sides
            faces.append((i,j,sides+j,sides+i))
        return self.mesh(n,points,faces,b,ms)
    def stroke(self,n,path,rad,b,m, sides=6):
        return [self.skewer(n+'.'+str(i+1),p,q,rad,rad,b,m,sides) for i,(p,q) in enumerate(zip(path,path[1:])) if (vec(p)-vec(q)).length>.0001]
    def mesh_ring(self,n,centers,radii,nside,b,ms,facets=False, indices=None):
        verts=[];faces=[]
        for (x,y,z),(rx,ry) in zip(centers,radii):
            for i in range(nside):
                a=(i+.5)*TAU/nside
                verts.append((x+rx*math.cos(a),y+ry*math.sin(a),z))
        for k in range(len(centers)-1):
            for i in range(nside):
                a=k*nside+i;j=k*nside+(i+1)%nside
                bb=a+nside;c=j+nside
                if facets and (i+k)%2==0: faces.extend(((a,j,bb),(j,c,bb)))
                else:faces.append((a,j,c,bb))
        faces.extend([tuple(range(nside-1,-1,-1)),tuple(range(len(verts)-nside,len(verts)))])
        return self.mesh(n,verts,faces,b,ms,indices=indices)
    def setup(self):
        d=bpy.data.armatures.new(self.title+' | deformation')
        self.rig=bpy.data.objects.new(self.title+' | Armature',d)
        self.groups['01'].objects.link(self.rig)
        self.stage=bpy.data.objects.new('BAKE_YAW | rotate only for export',None)
        self.groups['03'].objects.link(self.stage)
        self.rig.parent=self.stage
        d.display_type='OCTAHEDRAL'
        self.rig.show_in_front=True
        self.rig['asset_id']=self.key
        self.rig['basis']='-Y forward / +Z up / actor ground point (0,0,0)'
        self.rig['shadow_mode']='screen-space grounded oval' if self.key=='bat' else 'ground contact oval'
        bpy.context.view_layer.objects.active=self.rig
        self.rig.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        for n,(h,t,parent,role) in self.bones.items():
            b=d.edit_bones.new(n);b.head=h;b.tail=t
            if parent:b.parent=d.edit_bones[parent]
            b.use_deform=role!='anchor'
        bpy.ops.object.mode_set(mode='OBJECT')
        controls=d.collections.new('01 • Deformation')
        anchors=d.collections.new('02 • Ground & attachment anchors')
        for n,(_,_,_,role) in self.bones.items():
            b=d.bones[n]
            (anchors if role=='anchor' else controls).assign(b)
            b.color.palette='THEME04' if role=='anchor' else 'THEME03'
        for ob,bone,weights in self.bindings:
            ob.parent=self.rig
            if weights:
                for n,pairs in weights.items():
                    w=ob.vertex_groups.new(name=n)
                    for i,weight in pairs:w.add([i],weight,'REPLACE')
            else:
                g=ob.vertex_groups.new(name=bone)
                g.add(list(range(len(ob.data.vertices))),1,'REPLACE')
            m=ob.modifiers.new('Ripple skeleton deformation','ARMATURE')
            m.object=self.rig;m.use_deform_preserve_volume=True
        self.rig.select_set(True)
        d1=bpy.data.cameras.new('Orthographic locked | 32.96°')
        self.cam=bpy.data.objects.new(d1.name,d1);self.groups['03'].objects.link(self.cam)
        self.cam.location=(0,-7,self.focus+4.54)
        self.cam.rotation_euler=(vec((0,0,self.focus))-self.cam.location).to_track_quat('-Z','Y').to_euler()
        d1.type='ORTHO';d1.ortho_scale=self.scale
        self.sc.camera=self.cam
        for name,p,c,e,s in [
          ('Warm paper key',(-3.7,-4.4,6.4),(1,.883,.723),435,3.5),
          ('Sea-glass fill',(3.3,-2.6,3.2),(.71,.86,1),108,3.8),
          ('Sky rim',(1.9,3.1,5.3),(1,.899,.72),295,3.0)]:
            light=bpy.data.lights.new(name,'AREA');light.energy=e;light.color=c;light.shape='DISK';light.size=s
            o=bpy.data.objects.new(name,light);self.groups['03'].objects.link(o);o.location=p
            o.rotation_euler=(vec((0,0,self.focus))-o.location).to_track_quat('-Z','Y').to_euler()
        for a in self.rig.pose.bones:a.rotation_mode='QUATERNION'
        for w in bpy.context.screen.areas:
            if w.type=='VIEW_3D':
                sp=w.spaces.active
                sp.region_3d.view_perspective='CAMERA'
                sp.shading.color_type='MATERIAL'
                sp.overlay.show_relationship_lines=False
    def reset(self):
        for b in self.rig.pose.bones:
            b.location=(0,0,0);b.rotation_quaternion=(1,0,0,0);b.scale=(1,1,1)
    def pose(self,name,rx=0,ry=0,rz=0,d=(0,0,0),sc=(1,1,1)):
        if name not in self.bones: raise ValueError(name)
        b=self.rig.pose.bones[name];basis=b.bone.matrix_local.to_quaternion()
        q=Quaternion((0,0,1),math.radians(rz))@Quaternion((0,1,0),math.radians(ry))@Quaternion((1,0,0),math.radians(rx))
        b.rotation_quaternion=basis.inverted()@q@basis
        b.location=basis.inverted()@vec(d)
        if b.bone.length>.04 and sc!=(1,1,1):
            # All deform bones point upwards in bind pose. Blender local Y is model Z.
            b.scale=(sc[0],sc[2],sc[1])
    def key_action(self,label,states,points,duration):
        self.rig.animation_data_create()
        ac=bpy.data.actions.new(f'{self.title} • {label}')
        self.rig.animation_data.action=ac
        ac.use_fake_user=True
        ac.asset_mark()
        ac['clip']=label
        ac['frame_rate']=10
        ac['duration_ms']=duration
        ac['loop']=label in ('idle','move')
        ac['sample_frames_json']=json.dumps(points)
        for frame,params in states:
            self.reset()
            for n,values in params.items():
                self.pose(n,**values)
            for b in self.rig.pose.bones:
                if not b.bone.use_deform and b.name!='root.GROUND':continue
                for prop in ('rotation_quaternion','location','scale'):
                    b.keyframe_insert(prop,frame=frame,group=b.name)
        for f in ac.fcurves:
            for key in f.keyframe_points:key.interpolation='BEZIER';key.handle_left_type=key.handle_right_type='AUTO_CLAMPED'
        if self.key!='bat':
            # The weapons and joints move around a fixed scene/root origin. Correct
            # only the visible chassis Z so a planted toe or the shell lip meets
            # that origin instead of clipping through the runtime ground plane.
            self.bind_contact(ac)
        self.actions[label]=(ac,points,duration)
    def bind_contact(self,ac):
        b=self.rig.pose.bones['body']
        vis=[ob for ob,_,_ in self.bindings]
        corrections=[]
        for f in range(int(ac.frame_range.x),int(ac.frame_range.y)+1):
            self.sc.frame_set(f)
            d=bpy.context.evaluated_depsgraph_get()
            low=math.inf
            for ob in vis:
                o=ob.evaluated_get(d)
                low=min(low,min((o.matrix_world@v.co).z for v in o.data.vertices))
            corrections.append((f,b.location.y + .008-low))
        for f,val in corrections:
            self.sc.frame_set(f);b.location.y=val
            b.keyframe_insert('location',index=1,frame=f,group=b.name)
        # Integer sampled ground lock, no Hermite overshoot between the corrections.
        for c in ac.fcurves:
            if c.data_path=='pose.bones["body"].location' and c.array_index==1:
                for k in c.keyframe_points:k.interpolation='LINEAR'
        ac['ground_contact_method']='Fixed ground root; evaluated visible meshes lowest-Z body correction, sampled at 10Hz'
    def save(self):
        idle=self.actions['idle'][0];self.rig.animation_data.action=idle
        self.sc.frame_start=1;self.sc.frame_end=int(idle.frame_range.y)
        self.sc.frame_set(1)
        self.sc['gif_comparison']='No corresponding target actor in supplied reference GIFs. Original production animation.'
        self.sc['directions_json']=json.dumps(DIRS)
        self.sc['visual_notes']=' / '.join(self.tags)
        self.sc.timeline_markers.new('F01 / contact at origin',frame=1)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/(self.key+'.blend')),compress=True)
    def screen(self, point):
        v=world_to_camera_view(self.sc,self.cam,point)
        return [round(v.x*A.size,5),round((1-v.y)*A.size,5)]
    def render(self):
        if A.render=='none':return
        dest=FRAME_ROOT/self.key;dest.mkdir(parents=True,exist_ok=True)
        records=[]
        for label,(ac,points,duration) in self.actions.items():
            for di,deg in DIRS:
                if A.render=='quick':
                    if di!='S' or label not in ('idle','telegraph','attack','weak'):continue
                    samples=[points[len(points)//2]]
                elif A.render=='full': samples=list(range(1,points[-1]+1))
                elif label=='idle': samples=list(range(1,points[-1]+1)) if di=='S' else [points[0]]
                elif di=='S':samples=list(range(1,points[-1]+1))
                elif di=='SE':samples=points
                else:continue
                self.stage.rotation_euler.z=math.radians(deg)
                self.rig.animation_data.action=ac
                for i,k in enumerate(samples):
                    self.sc.frame_set(k)
                    bpy.context.view_layer.update()
                    name=f'{label}_{di}_{i:02d}.png'
                    self.sc.render.filepath=str(dest/name)
                    bpy.ops.render.render(write_still=True)
                    anchors={}
                    for b in self.rig.pose.bones:
                        if b.name.startswith(('anchor.','mount.','root.')):
                            anchors[b.name]=self.screen(self.rig.matrix_world@b.head)
                    records.append(dict(file=name, action=label,direction=di,yawDeg=deg,frame=i,sourceBlenderFrame=k,timeMs=(k-1)*100,anchors=anchors))
        data=dict(schema='ripple.rig.frames.v1',animal=self.key,name=self.title,frameRate=10,canvas=[A.size,A.size],
          camera=dict(elevationDeg=round(math.degrees(EL),5),orthographicScale=self.scale,focus=self.focus,forward='-Y'),
          boneCount=len(self.bones),meshCount=len(self.bindings),contact='intentional short hover' if self.key=='bat' else 'Lowest visible mesh z = +0.008 at every integer action sample',
          actionMeta={k:dict(durationMs=d,loop=k in ('idle','move'),requestedFrames=ps) for k,(ac,ps,d) in self.actions.items()},
          directions=DIRS,tags=self.tags,render=A.render,frames=records)
        (dest/'frames.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
        print('RIG_RESULT',self.key,len(records),flush=True)

def P(rx=0,ry=0,rz=0,d=(0,0,0),sc=(1,1,1)):return dict(rx=rx,ry=ry,rz=rz,d=d,sc=sc)
def eye(s,n,p,r,b,m,angle=0):
    rot=Quaternion((0,1,0),math.radians(angle))
    s.ell(n,p,r,b,m,az=12,lat=8,rot=rot)
def shape_curve(x,k):return math.copysign(abs(x)**k,x) if x else 0

def folded_shell(s,name,bone,center,width,depth,height,sign,outer,crown,lip,liner):
    # 10 folds on a radial shell; concentric levels create the paper bevel and an actual inner lining.
    N=40; polar=math.pi*0.5
    levels=(.05,.28,.48,.66,.79,.91,.97,1.00)
    def v(theta,a,inside=False):
        # shell at rear is rounded and taller in front, seam forms the distinctive zig-zag.
        st=math.sin(theta)
        clar=(.85+.15*(.5-.5*math.sin(a)))
        ridge=math.cos(10*a+.13)
        flat=(1+.025*ridge*st**3)
        x=math.cos(a)*width*st*flat
        y=math.sin(a)*depth*st*flat+(.072*(1-st))
        z=height*math.cos(theta)*clar+(.04+(.042*ridge-.021*math.sin(5*a))*st**3)
        if inside:
            x*=.966;y*=.94;z-=.065+.019*st
        return vec(center)+vec((x,y,z*sign))
    pts=[v(l*polar,TAU*i/N,False) for l in levels for i in range(N)]
    I=len(pts)
    pts.extend(v(l*polar,TAU*i/N,True) for l in levels for i in range(N))
    fs=[];ci=[]
    palette=outer+[crown,lip,liner]
    for side in (0,I):
        for j in range(len(levels)-1):
            for i in range(N):
                a=side+j*N+i;b=side+j*N+(i+1)%N
                c=b+N;d=a+N
                f=(a,b,c,d)
                if (sign>0)^bool(side):f=f[::-1]
                m=len(outer)+2 if side else (len(outer)+1 if j>=5 else (len(outer) if j<2 and i%4 in (0,3) else (i//4+(j%2))%len(outer)))
                if side==0 and j in (1,3,4) and i%4 in (1,2):fs.extend(((f[0],f[1],f[2]),(f[0],f[2],f[3])));ci.extend((m,(m+1)%len(outer)))
                else: fs.append(f);ci.append(m)
        fs.append(tuple(side+i for i in range(N)));ci.append(len(outer)+(2 if side else 0))
    for i in range(N):
        a=I-N+i;b=I-N+(i+1)%N
        fs.append((a,b,I+b,I+a));ci.append(len(outer)+1)
    s.mesh(name,pts,fs,bone,palette,ci)
    # Two rows of broad seam panels, not lines pasted onto shell.
    border=swatch('Shell | thin warm cut grain','FFDF9C',.12)
    for j,t in enumerate((.665,.79)):
        for sect in range(8):
            a=-pi*1.06+(pi*1.17)*sect/7
            path=[v((t+.012*(k/4))*polar,a+k*.112) for k in range(5)]
            s.stroke(f'{name}.paper_seam.{j}.{sect}',path,.007,bone,border)

def make_clam():
    s=Studio('clam','吐泡贝',2.65,.58,['Honey flared origami mollusc','hinged upper and lower paper plates','small bubble is prop, not solo character'])
    s.add_bone('hinge.upper',(0,.44,.62),'body',.28)
    s.add_bone('hinge.lower',(0,.44,.36),'body',.26)
    s.add_bone('face',(0,-.23,.47),'body',.23)
    s.add_bone('foot',(0,.13,.12),'body',.14)
    s.add_bone('anchor.foot',(0,.11,.02),'foot',.05,role='anchor')
    s.add_bone('mount.bubble',(0,-.61,.63),'face',.1,role='anchor')
    s.add_bone('foot.L',(-.30,-.22,.12),'body',.13)
    s.add_bone('foot.R',(.30,-.22,.12),'body',.13)
    sh=mats('Shell | honey paper edges',['E6B66A','F1C87D','DFA65E','F3D18F','E7BF83','F9D794'])
    rim=swatch('Shell | warm off-white lip','FBE3AB',.17)
    cap=swatch('Shell | outer crown','FFF0C9',.13)
    inside=swatch('Shell | folded inner shade','A27245')
    dark=swatch('Mollusc | folded plum mantle','453444')
    skin=mats('Mantle | deep plum',['4A384C','533F56','49384B','504056'])
    bright=swatch('Mollusc | ivory eyes','FFDC9E',.08,emission=.15)
    s.ell('Inner black collar',(0,.07,.53),(.56,.48,.36),'body',dark,az=16,lat=9)
    s.ell('Mollusc | deep purple mantle',(0,-.092,.51),(.43,.456,.329),'face',skin,az=18,lat=11,fan=True)
    s.ell('Muscular foot | lower cushion',(0,.04,.12),(.44,.355,.113),'foot',dark,az=18,lat=8)
    for a in (-1,1):
        foot='foot.'+('L' if a<0 else 'R')
        s.ell('Front foot cushion.'+foot,(a*.30,-.240,.101),(.124,.185,.088),foot,swatch('Mantle | foot felt','664D58'),az=10,lat=6)
    for side in (-1,1):
        eye(s,'Warm oval eye '+str(side),(side*.163,-.511,.563),(.057,.065,.091),'face',bright,side*-7)
        s.ell('Eye socket '+str(side),(side*.163,-.475,.563),(.078,.041,.113),'face',dark,az=11,lat=9)
    s.ell('Narrow siphon / closed lip',(0,-.524,.451),(.087,.047,.043),'face',dark,az=12,lat=7)
    folded_shell(s,'Upper fluted origami shell','hinge.upper',(0,.016,.68),.715,.603,.45,1,sh,cap,rim,inside)
    folded_shell(s,'Lower substrate origami shell','hinge.lower',(0,.014,.345),.670,.560,.299,-1,sh,cap,rim,inside)
    s.setup()
    def pose(opening, bob=0, turn=0, t=0, forward=0, hop=0, eyes=0, recoil=0, e=0):
        return {'body':P(rx=recoil,d=(0,forward,bob+hop),rz=turn),
                'hinge.upper':P(rx=-opening,ry=e),
                'hinge.lower':P(rx=opening*.19,ry=-e*.15),
                'face':P(rx=max(0,opening-9)*.19,d=(0,-max(0,opening-8)*.002,0),sc=(1,1,1-eyes)),
                'foot':P(d=(0,0,-bob),sc=(1.06 if hop else 1,1.01,1)),
                'foot.L':P(rx=t*15,d=(0,-t*.091,max(0,t)*.080)),
                'foot.R':P(rx=-t*15,d=(0,t*.091,max(0,-t)*.080))}
    poses={
      'idle':[(1,pose(7)),(4,pose(9,bob=.012,e=1.2)),(7,pose(6,e=-1.1)),(10,pose(7))],
      'move':[(1,pose(7,t=-.75)),(3,pose(8,.045,4,.87)),(5,pose(6,0,1,.40)),(7,pose(8,.04,-4,-1)),(9,pose(7,t=-.75))],
      'telegraph':[(1,pose(7)),(3,pose(4,-.024)),(5,pose(19,.035,-3)),(7,pose(35,.075,0,0,0,0,0,-6,2)),(9,pose(45,.075,0,0,0,0,0,-9,1))],
      'attack':[(1,pose(45,.075,recoil=-9)),(2,pose(55,.09,recoil=-10,e=2)),(3,pose(39,.054,forward=-.145,recoil=10,eyes=.3)),(4,pose(24,.01,forward=-.13,recoil=12,eyes=.4)),(6,pose(12,0,forward=-.04,recoil=4)),(9,pose(7))],
      'hit':[(1,pose(9)),(2,pose(-6,-.032,turn=8,forward=.05,eyes=.80,recoil=-10,e=-5)),(4,pose(0,-.026,turn=-5,forward=.025,eyes=.49,recoil=-3)),(7,pose(7))],
      'recover':[(1,pose(4,-.014,eyes=.5)),(3,pose(12,.045,turn=-4,eyes=.1,e=4)),(6,pose(8,0,turn=3,e=-3)),(9,pose(7))]}
    for n,ks in poses.items():s.key_action(n,ks,[k for k,_ in ks],int((ks[-1][0]-(1 if n in ('idle','move') else 0))*100))
    return s

def claw(s,side,scale,base,art,boss=False):
    x,y,z=base;ii=1 if side=='R' else -1
    def pos(dx,dy,dz):return (x+ii*scale*dx,y+scale*dy,z+scale*dz)
    p0=base;p1=pos(.25,-.14,-.045);p2=pos(.45,-.26,.01)
    arm='arm.'+side; palm='palm.'+side
    thumb='jaw.fixed.'+side;tip='jaw.moving.'+side
    s.add_bone(arm,p0,'body',.2)
    s.add_bone(palm,p1,arm,.21)
    s.add_bone(thumb,p2,palm,.13)
    s.add_bone(tip,pos(.28,-.27,-.025),palm,.17)
    s.add_bone('mount.claw.'+side,pos(.44,-.61,-.059),palm,.051,role='anchor')
    s.skewer('Arm paper linkage '+side,p0,p1,.138*scale,.178*scale,arm,art[2],7)
    s.ell('Broad folded palm '+side,pos(.34,-.22,-.015),(.312*scale,.247*scale,.218*scale),palm,art[:4],az=11,lat=8,fan=True,rot=Quaternion((0,0,1),math.radians(ii*28)))
    # Hooked sharp geometrical pincers, separate mobile opposing finger.
    for is_big, name, b in ((True,'Sharp outer horn',thumb),(False,'Counter tip',tip)):
        if is_big: outline=[(.25,-.27),(.58,-.21),(.703,-.412),(.643,-.665),(.485,-.638),(.52,-.465),(.41,-.404)]
        else: outline=[(.18,-.22),(.342,-.294),(.357,-.396),(.529,-.480),(.501,-.611),(.313,-.563),(.178,-.391)]
        vs=[pos(dx,dy,dz*(.18 if i in (3,4) else (.57 if i in (2,5) else 1))) for dz in (-.139,.149) for i,(dx,dy) in enumerate(outline)]
        N=len(outline);fs=[tuple(range(N-1,-1,-1)),tuple(range(N,2*N))]
        ts=[2,0]
        for i in range(N):
            fs.append((i,(i+1)%N,(i+1)%N+N,i+N));ts.append(4 if i in (2,3,4) else (i+1)%4)
        s.mesh(name+' '+side,vs,fs,b,art,ts)
    s.stroke('Claw raised crease '+side,[pos(.10,-.173,.104),pos(.264,-.128,.192),pos(.504,-.241,.175)],.009*scale,palm,art[4])
    return p0, p1, p2

def crab_leg(s,side,k,root,m,phase=0.,boss=False):
    ii=1 if side=='R' else -1; x,y,z=root
    kn=(x+ii*(.205+(.035 if boss else 0)),y+.06, z-.184)
    toe=(kn[0]+ii*.165,kn[1]+.045,.09)
    bn=f'leg.{side}.{k}';nn=f'foot.{side}.{k}'
    s.add_bone(bn,root,'body',.195)
    s.add_bone(nn,kn,bn,.15)
    s.add_bone(f'anchor.sole.{side}.{k}',(toe[0],toe[1],.025),nn,.05,role='anchor')
    s.skewer('Angular paper thigh '+bn,root,kn,.118 if boss else .095,.104 if boss else .085,bn,m,7)
    s.skewer('Angular pointed paper shin '+nn,kn,toe,.106 if boss else .083,.062 if boss else .052,nn,m[::-1],7)
    s.ell('Folded toe contact '+nn,(toe[0]+ii*.021,toe[1]-.028,.076),(.095,.082,.059),nn,m[-1],az=7,lat=5)

def shield_shell(s,boss,mt,foliage,wood):
    if boss:
        # Oversized asymmetrical ivory shell coils above and wraps one side;
        # exposed front stays clear so the actual claws can pass in front.
        s.add_bone('shell.hinge',(0,.32,.71),'body',.27)
        sh='shell.hinge'
        s.ell('Heavy sculpted chalk shell',(0,.105,.94),(.90,.64,.70),sh,mt,az=15,lat=9,fan=True,rot=Quaternion((0,1,0),math.radians(-21)))
        s.ell('Ivory shell side curl',(-.644,-.07,.73),(.263,.59,.43),sh,mt[::-1],az=13,lat=8,fan=True,rot=Quaternion((0,1,0),math.radians(-29)))
        for row,z in enumerate((.958,1.127,1.31)):
            N=9; vs=[]
            for j in range(N):
                a=(-.95+j*1.90/(N-1))*pi/2.0
                x=(.85-.16*row)*math.sin(a)-.05*row
                y=-.35*math.cos(a)+row*.072
                zz=z-.196*abs(math.sin(a))+.038*math.cos(5*a)
                vs.extend(((x,y-.155,zz-.04),(x*.98,y+.10,zz+.108)))
            fs=[]
            for i in range(N-1):
                f=(2*i,2*i+1,2*i+3,2*i+2);fs.append(f)
            s.mesh('Chalk layered fold '+str(row),vs,fs,sh,mt[:3])
        # Three washed driftwood horns and three low fronds, all born from the shell.
        for i, (p,q,r) in enumerate((
           ((-.25,.21,1.34),(-.432,.21,1.58),(-.667,.26,1.74)),
           ((.04,.11,1.56),(.062,.17,1.77),(.260,.193,1.91)),
           ((.27,.37,1.45),(.385,.38,1.60),(.66,.41,1.71)))):
            s.skewer('Gnarled driftwood Y '+str(i),p,q,.082,.061,sh,wood,6)
            s.skewer('Gnarled driftwood tip '+str(i),q,r,.067,.031,sh,wood,6)
            end=vec(q)+vec((-.11 if i!=0 else .105,.034,.151))
            s.skewer('Wood short side twig '+str(i),q,end,.054,.018,sh,wood[::-1],5)
        for i,(x,y,z,sg) in enumerate(((-.58,.005,1.27,-1),(-.45,-.193,1.35,-1),(.46,-.07,1.302,1),(.38,.17,1.39,1),(-.64,.21,1.26,-1))):
            s.mesh('Folded sea leaf '+str(i),[(x,y,z),(x+sg*.16,y-.055,z+.019),(x+sg*.246,y-.06,z-.067),(x+sg*.14,y+.053,z-.015),(x+sg*.128,y-.035,z+.055)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],sh,foliage,[0,1,2,0])
        s.stroke('Ivory front curved edge',[( -.81,-.178,.80),(-.69,-.37,.92),(-.50,-.452,1.04),(-.19,-.505,1.10),(.16,-.468,1.105),(.43,-.393,1.083),(.59,-.31,1.016)],.023,sh,mt[0])
    else:
        s.add_bone('shell.carapace',(0,.08,.64),'body',.22)
        sh='shell.carapace'
        s.ell('Lower coral folded plates',(0,.08,.67),(.663,.48,.342),sh,mt,az=15,lat=8,fan=True)
        for i in range(6):
            ang=math.pi/6+i*math.pi/4
            r=.43 if i<5 else .30
            x=.50*math.cos(ang);y=.27*math.sin(ang)
            p=(x*.90,y,.81);q=(x*1.138,y+.03,.95);ident=f'Coral fan {i}'
            ex=vec((math.cos(ang)*r*.61,math.sin(ang)*r*.34,r*.68))
            tip=vec(q)+ex
            s.skewer(ident,p,q,.106,.069,sh,mt,6)
            s.skewer(ident+' prong',q,tip,.072,.036,sh,mt[::-1],6)
            s.skewer(ident+' fork',q,vec(q)+.68*ex+vec((.12 if i%2 else -.12,.055,-.06)),.055,.023,sh,mt,5)
        s.stroke('Forehead scallop',[( -.58,-.169,.71),(-.43,-.325,.76),(-.15,-.36,.82),(.12,-.37,.82),(.42,-.32,.76),(.56,-.21,.705)],.019,sh,mt[0])
    return sh

def make_crab(boss):
    key='crabking' if boss else 'shear'
    name='潮壳王·拍浪蟹' if boss else '横行剪蟹'
    st=Studio(key,name,3.96 if boss else 3.12,.98 if boss else .68,
       ['Oversized chalk-white layered armor', 'crooked driftwood horns', 'reveals a vulnerable warm shell seam'] if boss else ['Coral branch silhouette','two visibly different pincers','lateral shear gait'])
    s=st
    masks=mats('Coral | folded claw',['C16047','B65343','9B493C','D6785C','F1D4AC'])
    sh=(mats('Tide shell | ivory fibers',['F5E1BC','E6CDAA','DAB995','D0B493','EED4AE']) if boss else mats('Shear shell | coral facets',['CC775E','BB654F','B95A51','E2876B','C36A5B']))
    wood=mats('Driftwood | folded section',['937056','775640','A98061'])
    green=mats('Shell sprigs',['828F57','73814F','9AA366'])
    ds=mats('Dark face guard',['48333A','50393F','433135'])
    core=swatch('Weak seam | matte amber','DB925B',.16,emission=.22)
    eyes=swatch('Ivory eyes | masked slash','FCE2A8',.04,emission=.3)
    s.add_bone('face',(0,-.24,.51 if boss else .48),'body',.17)
    s.add_bone('weak.chest',(0,-.27,.43),'body',.2)
    s.add_bone('mount.weak',(0,-.50,.56),'weak.chest',.05,role='anchor')
    s.add_bone('armor.bib',(0,-.15,.49),'body',.13)
    s.ell('Low body core',(0,.02,.53 if boss else .39),(.754 if boss else .616,.454 if boss else .395,.363 if boss else .267),'body',masks[1:4],az=15,lat=8,fan=True)
    s.ell('Dark muzzle beneath carapace',(0,-.474 if boss else -.358,.644 if boss else .473),(.455 if boss else .353,.238,.241 if boss else .182),'face',ds,az=13,lat=8,fan=True)
    for n,c in (('L',-1),('R',1)):
        eye(s,'Angled slash eye.'+n,(c*(.187 if boss else .149),-.698 if boss else -.564,.701 if boss else .528),(.087 if boss else .068,.023,.035 if boss else .026),'face',eyes,-23*c)
    if boss:
        s.ell('Inner chest warm fragile seam',(0,-.20,.504),(.239,.141,.204),'weak.chest',core,az=11,lat=6,fan=True)
        s.ell('Paper bib protects seam',(0,-.290,.424),(.35,.117,.171),'armor.bib',ds[0],az=11,lat=7)
    for ii in ('L','R'):
        sign=-1 if ii=='L' else 1
        for k in range(3):
            crab_leg(s,ii,k,(sign*(.53+.04*k if boss else .43+.04*k),(-.145 if boss else -.135)+.269*k,.433 if boss else .346),masks[1:4],boss=boss)
    L=1.23 if boss else .99
    claw(s,'L',L,(-(.57 if boss else .435),-.234,.568 if boss else .462),masks,boss)
    claw(s,'R',L*(1.081 if boss else .825),((.57 if boss else .435),-.248,.57 if boss else .45),masks,boss)
    hinge=shield_shell(s,boss,sh,green,wood)
    s.setup()
    def po(step=0,body=0, x=0, y=0, rot=0, tilt=0, left=0,right=0,arc=0, pin=.11, flinch=0, weak=0):
        a={'body':P(rx=tilt,ry=body*8,rz=rot,d=(x,y,body*.031)),
           'face':P(rx=flinch*14,ry=body*6,rz=-rot*.35,d=(0,-max(0,weak)*.09,0),sc=(1,1,1-.44*flinch)),
           'weak.chest': P(d=(0,-weak*.40,weak*.05)),
           'armor.bib':P(rx=5+weak*46,d=(0,.06*weak,-weak*.145)),
           hinge:P(rx=-weak*22+body*3,ry=arc*4-rot*.25,d=(0,0,weak*.169))}
        for si,hit in [('L',left),('R',right)]:
            i=-1 if si=='L' else 1
            a['arm.'+si]=P(rx=hit*43-i*step*6,ry=-i*(hit*34+arc*10),rz=i*(arc*25+hit*19))
            a['palm.'+si]=P(rx=-hit*39,ry=i*hit*16,rz=i*(-21*arc+hit*13))
            # true opposing hinge: open=position pair moves around two different claw pivots.
            a['jaw.fixed.'+si]=P(rz=i*(10*pin))
            a['jaw.moving.'+si]=P(rz=-i*(34*pin))
            for j in range(3):
                d=(1 if j%2==0 else -1)*i*step
                k=-.05*max(0,d)
                a[f'leg.{si}.{j}']=P(rx=-d*5,ry=i*(-11*d+weak*12),rz=i*d*13)
                a[f'foot.{si}.{j}']=P(rx=d*17,ry=i*(d*6),d=(0,0,-k))
        return a
    poses={
      'idle':[(1,po()),(4,po(body=.64,arc=.07,pin=.27)),(7,po(body=-.28,arc=-.06,pin=.07)),(10,po())],
      'move':[(1,po(step=-1,body=-.50,rot=-3,x=-.04)),(3,po(step=-.15,body=.54,rot=0,x=-.09)),(5,po(step=1,body=-.4,rot=3,x=.03)),(7,po(step=.10,body=.49,rot=0,x=.10)),(9,po(step=-1,body=-.50,rot=-3,x=-.04))],
      'telegraph':[(1,po()),(3,po(body=-.76,tilt=-5,left=.20,right=.13,arc=.12,pin=.34)),(5,po(body=-.36,tilt=-8,left=.68,right=.27,arc=.58,pin=.76)),(8,po(body=.45,tilt=-10,left=.98,right=.57,arc=.73,pin=1)),(10,po(body=.24,tilt=-9,left=1.04,right=.65,arc=.62,pin=1.08))],
      'attack':[(1,po(body=.24,tilt=-9,left=1.04,right=.65,arc=.62,pin=1.08)),(2,po(body=-.42,x=.025,y=-.076,rot=-9,tilt=13,left=-.9,right=-.43,arc=-.31,pin=-.02)),(3,po(body=-.75,x=.054,y=-.12,rot=-9,tilt=14,left=-.81,right=-.51,arc=-.38,pin=.02)),(5,po(body=.32,x=.03,rot=4,tilt=5,left=-.42,right=.13,arc=-.02,pin=.22)),(8,po())],
      'hit':[(1,po()),(2,po(step=.42,body=-.74,x=-.12,y=.085,rot=7,tilt=-9,left=.3,right=-.3,arc=-.17,pin=.02,flinch=.84)),(4,po(step=-.21,body=.43,rot=-5,tilt=2,left=-.1,right=.16,arc=.18,pin=.48,flinch=.22)),(7,po())],
      'recover':[(1,po(body=-.3,tilt=2,left=-.3,right=-.22)),(4,po(body=.41,arc=.16,pin=.25)),(7,po())]}
    if boss:
        poses['weak']=[(1,po(body=-.3)),(3,po(body=-.52,y=.045,tilt=-5,arc=.33,pin=.57,weak=.76)),(6,po(body=-.74,y=.025,tilt=-4,arc=.38,pin=.39,weak=1.0)),(9,po(body=-.69,y=.025,tilt=-3,arc=.29,pin=.46,weak=.92)),(12,po())]
        poses['defeat']=[(1,po()),(3,po(body=-.37,y=.05,tilt=-5,arc=.24,pin=.5,weak=.5,flinch=.50)),(6,po(body=-1.60,y=.1,tilt=12,left=-.51,right=-.78,arc=.67,pin=.70,weak=.68,flinch=.93)),(11,po(body=-1.74,y=.1,tilt=12,left=-.51,right=-.78,arc=.74,pin=.68,weak=.68,flinch=.93))]
    for n,ks in poses.items():s.key_action(n,ks,[k for k,_ in ks],int((ks[-1][0]-(1 if n in ('idle','move') else 0))*100))
    return s

exec(compile(Path(__file__).with_name('bells_and_bat.py').read_text(encoding='utf-8'), 'bells_and_bat.py', 'exec'))

## ENTRYPOINT
if __name__=='__main__':
    makers={'clam':make_clam,'crabking':lambda:make_crab(True),'shear':lambda:make_crab(False),'bellbeast':lambda:make_bell(False),'bat':make_bat,'greatbell':lambda:make_bell(True)}
    for key,make in makers.items():
        if A.animal in ('all',key):
            studio=make();studio.save();studio.render()
