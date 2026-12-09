"""Original Ripple Island NPCs. Run with Blender 4.3+: see README.md.
No concept image is loaded into Blender. Dimensions/poses are editable code and hand-built meshes.
"""
import argparse, math, json, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Vector, Euler, Quaternion
from bpy_extras.object_utils import world_to_camera_view

P=argparse.ArgumentParser()
P.add_argument('--id',required=True,choices=['dozy-frog','shell-apprentice','tone-deaf-bell','sugar-fox','night-watch-crab'])
P.add_argument('--root',default='.')
P.add_argument('--samples',type=int,default=33)
P.add_argument('--threads',type=int,default=2)
P.add_argument('--size',type=int,default=184)
P.add_argument('--preview',action='store_true')
P.add_argument('--save-only',action='store_true')
A=P.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
OUT=Path(A.root).resolve(); SRC=OUT/'assets/source/npc'; RAW=OUT/'build/npc'/A.id
SRC.mkdir(parents=True,exist_ok=True); RAW.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
SC=bpy.context.scene
SC.render.engine='CYCLES'
SC.cycles.samples=A.samples
SC.cycles.use_denoising=False
SC.cycles.diffuse_bounces=2
SC.cycles.transparent_max_bounces=4
SC.render.threads_mode='FIXED'; SC.render.threads=A.threads
SC.render.film_transparent=True
SC.render.resolution_x=SC.render.resolution_y=A.size
SC.render.resolution_percentage=100
SC.render.image_settings.file_format='PNG'; SC.render.image_settings.color_mode='RGBA'
SC.render.fps=10; SC.frame_start=1; SC.frame_end=40
SC.view_settings.view_transform='AgX'; SC.view_settings.look='AgX - Medium High Contrast'

def collection(name):
 c=bpy.data.collections.new(name);SC.collection.children.link(c);return c
RIGS=collection('01 • Bones / poses')
MESH=collection('02 • Articulated paper layers')
GEAR=collection('03 • Story props • removable')
STAGE=collection('04 • Fixed 2.5D bake stage')
MA={}
def lin(x):
 return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def color(h):
 return [lin(int(h[i:i+2],16)/255) for i in (0,2,4)]
def mat(name,h,rough=.79,contrast=.15,metal=0,em=0):
 a=bpy.data.materials.new(name);rgb=color(h)
 a.diffuse_color=(*rgb,1);a.use_nodes=True
 n=a.node_tree.nodes;l=a.node_tree.links;p=n.get('Principled BSDF')
 p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=123;tex.inputs['Detail'].default_value=2.0
 ramp=n.new('ShaderNodeValToRGB')
 for j,f in enumerate((1-contrast,1+contrast)):
  ramp.color_ramp.elements[j].color=(*(min(1,v*f) for v in rgb),1)
 l.new(tex.outputs['Fac'],ramp.inputs['Fac']);l.new(ramp.outputs['Color'],p.inputs['Base Color'])
 bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.13;bump.inputs['Distance'].default_value=.013
 l.new(tex.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],p.inputs['Normal'])
 if em:
  p.inputs['Emission Color'].default_value=(*rgb,1);p.inputs['Emission Strength'].default_value=em
 MA[name]=a;return name
rad=math.radians
sin=lambda x:math.sin(rad(x))
cos=lambda x:math.cos(rad(x))
tau=math.tau
V=Vector

# The authored root is the real world origin. These yaw/pose axes are Blender world rest axes.
ARM=bpy.data.armatures.new(A.id+' • Deformation armature')
R=bpy.data.objects.new(A.id+' | pose rig',ARM);RIGS.objects.link(R);R.show_in_front=True
R['source_gif']='none; concept-driven animation'
R['rest_axes']='-Y forward, +Z up, ground pivot (0,0,0), camera lens locked'
bpy.context.view_layer.objects.active=R;R.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
def B(name,head,tail,parent=None,df=True):
 b=ARM.edit_bones.new(name);b.head=head;b.tail=tail
 if parent:b.parent=ARM.edit_bones[parent]
 b.use_deform=df
 return name
B('root.GROUND',(0,0,0),(0,0,.20),df=False)

def finish():
 bpy.ops.object.mode_set(mode='OBJECT')
 for b in R.pose.bones:b.rotation_mode='QUATERNION'
 groups={k:ARM.collections.new(k) for k in ('Body / silhouette','Legs / arms','Face / expression','Contact / equipment')}
 for b in ARM.bones:
  key='Contact / equipment' if b.name.startswith(('root.','anchor.','mount.')) else 'Legs / arms' if b.name.startswith(('leg.','foot.','arm.','hand.','claw.','pinch.')) else 'Face / expression' if b.name.startswith(('lid.','jaw.','ear.','eye.','cheek.','mouth.')) else 'Body / silhouette'
  groups[key].assign(b);b.color.palette={'Body / silhouette':'THEME04','Legs / arms':'THEME03','Face / expression':'THEME02','Contact / equipment':'THEME05'}[key]
 ARM.display_type='OCTAHEDRAL'

def weights(obj,b):
 # For fabric/body pieces supply multiple weighted groups; pivots/tiny accessories are rigid weights.
 groups={bn:obj.vertex_groups.new(name=bn) for bn in ([b] if isinstance(b,str) else b.keys())}
 for v in obj.data.vertices:
  for bn,g in groups.items():
   w=1 if isinstance(b,str) else b[bn](v.co)
   if w>1e-5:g.add([v.index],min(1,w),'REPLACE')
 mod=obj.modifiers.new('Skin on named bones','ARMATURE');mod.object=R;mod.use_deform_preserve_volume=True
 obj.parent=R
 return obj

def mesh(name,verts,faces,material,b,smooth=False,indices=None,gear=False):
 m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
 for n in ([material] if isinstance(material,str) else material):m.materials.append(MA[n])
 # Meshes are built with conventionally oriented faces; normalize orientation where needed.
 if indices is not None:
  for p,i in zip(m.polygons,indices):p.material_index=i
 if smooth:
  for p in m.polygons:p.use_smooth=True
 o=bpy.data.objects.new(name,m);(GEAR if gear else MESH).objects.link(o)
 weights(o,b)
 return o

def ov(name,c,d,m,b,u=20,v=12,rot=(0,0,0),sm=True,gear=False,shape=None):
 e=Euler([rad(q) for q in rot]).to_matrix()
 vert=[list(V(c)+e@V((0,0,-d[2])))]; faces=[]
 for i in range(1,v):
  t=-math.pi/2+math.pi*i/v
  for j in range(u):
   p=tau*j/u
   q=V((d[0]*math.cos(t)*math.cos(p),d[1]*math.cos(t)*math.sin(p),d[2]*math.sin(t)))
   if shape:q=V(shape(q))
   vert.append(list(V(c)+e@q))
 vert.append(list(V(c)+e@V((0,0,d[2]))))
 for j in range(u):faces.append([0,1+(j+1)%u,1+j])
 for i in range(v-2):
  for j in range(u):
   a=1+u*i+j;q=1+u*i+(j+1)%u;faces.append((a,q,q+u,a+u))
 for j in range(u):faces.append((1+u*(v-2)+j,1+u*(v-2)+(j+1)%u,len(vert)-1))
 return mesh(name,vert,faces,m,b,sm,gear=gear)

def tube(name,pts,rr,m,b,u=12,sm=True,gear=False):
 if isinstance(rr,(int,float)) or (isinstance(rr,tuple) and len(rr)==2):rr=[rr]*len(pts)
 assert len(pts)==len(rr),(name,len(pts),len(rr))
 vs=[];ff=[];vp=list(map(V,pts))
 for i,(c,r) in enumerate(zip(vp,rr)):
  d=(vp[min(i+1,len(vp)-1)]-vp[max(i-1,0)]).normalized()
  ref=V((1,0,0)) if abs(d.x)<.84 else V((0,1,0))
  side=(ref-d*d.dot(ref)).normalized();depth=d.cross(side).normalized()
  a,z=r if isinstance(r,(tuple,list)) else (r,r)
  for j in range(u):
   p=tau*j/u
   vs.append(c+a*math.cos(p)*side+z*math.sin(p)*depth)
 ff.append(tuple(reversed(range(u))))
 for i in range(len(pts)-1):
  for j in range(u):
   a=i*u+j;q=i*u+(j+1)%u;ff.append((a,q,q+u,a+u))
 ff.append(tuple(range((len(pts)-1)*u,len(pts)*u)))
 return mesh(name,vs,ff,m,b,sm,gear=gear)

def band(name,c,Rx,Ry,rh,rz,m,b,strip=None,u=64,v=16,gear=False):
 vs=[];ff=[];ix=[]
 for i in range(u):
  p=tau*i/u
  for j in range(v):
   t=tau*j/v
   vs.append((c[0]+(Rx+rh*math.cos(t))*math.cos(p),c[1]+(Ry+rh*math.cos(t))*math.sin(p),c[2]+rz*math.sin(t)))
 for i in range(u):
  for j in range(v):
   ff.append((i*v+j,((i+1)%u)*v+j,((i+1)%u)*v+(j+1)%v,i*v+(j+1)%v))
   ix.append(strip(i,j) if strip else 0)
 return mesh(name,vs,ff,m,b,True,ix,gear=gear)

def foil(name,outline,depth,m,b,gear=False):
 # outline wound in x/z screen plane, Y depth thickening for real silhouette in side views
 n=len(outline);vs=list(outline)+[(x,y+depth,z) for x,y,z in outline]
 ff=[list(reversed(range(n))),list(range(n,2*n))]
 for i in range(n):ff.append((i,(i+1)%n,(i+1)%n+n,i+n))
 o=mesh(name,vs,ff,m,b,False,gear=gear)
 mod=o.modifiers.new('Punched paper edges','BEVEL');mod.width=min(depth*.22,.035);mod.segments=2
 mw=o.modifiers.new('Weighted corners','WEIGHTED_NORMAL');mw.keep_sharp=True
 return o

def ring_xy(name,c,rx,ry,rz,m,b,gear=False):
 pts=[(c[0]+rx*cos(i*10),c[1],c[2]+ry*sin(i*10)) for i in range(37)]
 return tube(name,pts,rz,m,b,u=8,gear=gear)

def iris(x,y,z,sz,eye,b,wide=1):
 ov('Eye • warm paper sclera',(x,y,z),(sz*wide,.047,sz),'paper',b)
 ov('Eye • brown iris',(x+sz*.17,y-.035,z+.012),(sz*.58,.024,sz*.72),eye,b)
 ov('Eye • catchlight',(x+sz*.00,y-.055,z+sz*.29),(sz*.116,.008,sz*.11),'paper',b)

mat('paper','f4dea9');mat('darks','2f2326');mat('cream','fff0cb');mat('rose','ce7562')
mat('brass','d6a657',.46,.12,.14);mat('amber','f6aa39',.4,.10,.06)
mat('ink','22394a');mat('light blue','91c6bc');mat('gold light','ffd374',.36,.08,.02,.35)
def soft(z,z0,z1):return min(1,max(0,(z-z0)/(z1-z0)))

# Figures. +Z = up, face at -Y. Feet and eye lids are not guessed from a flattened sprite.
def frog():
 C='body.core';H='head.look';T='body.chest';J='jaw.yawn'
 B(C,(0,.11,.47),(0,.11,.74),'root.GROUND')
 B(T,(0,.11,.65),(0,.03,1.04),C); B(H,(0,-.015,1.03),(0,-.04,1.48),T)
 B(J,(0,-.23,1.02),(0,-.54,1.13),H)
 B('gear.float',(0,.12,.28),(0,.12,.59),'root.GROUND');B('mount.goggles',(0,-.01,1.66),(0,-.01,1.83),H,False)
 sides={}
 for s,d in [(-1,'L'),(1,'R')]:
  shoulder=(s*.32,-.03,.88);elbow=(s*.62,-.17,.65);palm=(s*.60,-.42,.55)
  hip=(s*.23,.11,.50);knee=(s*.53,-.12,.54);heel=(s*.41,-.60,.22)
  B('arm.upper.'+d,shoulder,elbow,T);B('arm.lower.'+d,elbow,palm,'arm.upper.'+d);B('hand.'+d,palm,(palm[0],palm[1]-.18,palm[2]-.09),'arm.lower.'+d)
  B('leg.upper.'+d,hip,knee,C);B('leg.lower.'+d,knee,heel,'leg.upper.'+d);B('foot.'+d,heel,(heel[0],heel[1]-.19,heel[2]-.1),'leg.lower.'+d)
  B('anchor.sole.'+d,(heel[0],heel[1]-.125,.025),(heel[0],heel[1]-.14,.05),'foot.'+d,False)
  B('lid.'+d,(s*.277,-.406,1.395),(s*.277,-.492,1.395),H)
  sides[d]=shoulder,elbow,palm,hip,knee,heel
 finish()
 for n,h in [('green','738844'),('leaf','90a655'),('frog lid','7b9349'),('jade','4e6252'),('mint','69aeb1'),('mint light','9ccdc2'),('red strap','b4614f'),('lens','528fad'),('lens gleam','9cc4cc'),('mouth','593536')]:mat(n,h)
 ov('Frog • bean shaped chest',(0,.06,.71),(.475,.405,.44),'green',{C:lambda p:1-soft(p.z,.6,1.02),T:lambda p:soft(p.z,.6,1.02)},u=18)
 ov('Throat & warm flat belly',(0,-.273,.72),(.338,.146,.339),'paper',{C:lambda p:1-soft(p.z,.6,1.01),T:lambda p:soft(p.z,.6,1.01)})
 ov('Broad round frog head',(0,-.12,1.237),(.535,.392,.34),'leaf',H,u=20,v=12)
 for s in [-1,1]:
  ov('Raised brow',(s*.28,-.262,1.454),(.227,.249,.216),'leaf',H)
  ov('Nostril',(s*.078,-.493,1.22),(.023,.009,.015),'jade',H)
 ov('Yawn • internal lip shadow',(0,-.477,1.133),(.247,.038,.105),'mouth',H)
 ov('Lower lip & throat fold',(0,-.42,1.077),(.337,.111,.13),'paper',J)
 tube('Rest smile corners',[(-.29,-.433,1.164),(-.18,-.509,1.145),(0,-.523,1.136),(.17,-.51,1.145),(.29,-.436,1.171)],[.014,.012,.009,.013,.016],'mouth',J)
 tube('Brick goggles elastic',[(-.50,.002,1.41),(-.40,.14,1.60),(0,.225,1.60),(.40,.14,1.60),(.50,.002,1.41)],[(.045,.055)]*5,'red strap',H,u=10)
 for s,d in [(-1,'L'),(1,'R')]:
  x=s*.259
  iris(s*.269,-.465,1.387,.14,'darks',H,1.34)
  # rigid weighted eyelid can lower; the pupils stay attached to the head
  ov('Sleepy lid '+d,(s*.264,-.493,1.531),(.187,.039,.118),'frog lid','lid.'+d,rot=(0,s*7,0))
  tube('Folded upper eyelid '+d,[(s*.421,-.508,1.443),(s*.267,-.525,1.458),(s*.10,-.509,1.449)],.011,'jade','lid.'+d,u=8)
  ov('Swimming goggles backing '+d,(x,-.197,1.655),(.242,.127,.145),'red strap',H,rot=(-18,s*13,0),gear=True)
  ov('Ivory goggles broad rim '+d,(x,-.282,1.687),(.235,.088,.145),'paper',H,rot=(-18,s*13,0),gear=True)
  ov('Deep sea lens '+d,(x,-.344,1.695),(.193,.052,.113),'lens',H,rot=(-18,s*13,0),gear=True,sm=False,u=12,v=8)
  tube('Glint in lens '+d,[(x-.09,-.389,1.709),(x-.049,-.395,1.738),(x+.026,-.380,1.747)],.008,'lens gleam',H,u=6,gear=True)
  shoulder,elbow,palm,hip,knee,heel=sides[d]
  tube('Upper paper arm '+d,[shoulder,V(shoulder).lerp(V(elbow),.52),elbow],[.135,.116,.117],'green','arm.upper.'+d)
  ov('Elbow crease '+d,elbow,(.136,.129,.136),'green','arm.lower.'+d)
  tube('Forearm '+d,[elbow,V(elbow).lerp(V(palm),.6),palm],[.117,.112,.087],'leaf','arm.lower.'+d)
  ov('Draped palm '+d,palm,(.119,.144,.045),'leaf','hand.'+d,rot=(26,s*10,0))
  for i in [-1,0,1]:
   q=s*.60+i*.060
   tube('Finger '+d+str(i),[(q,-.406,.561),(q+i*.021,-.536-i*.016,.492),(q+i*.028,-.575-i*.02,.456)],[.041,.034,.022],'leaf','hand.'+d,u=8)
  tube('Tucked thigh '+d,[hip,V(hip).lerp(V(knee),.45),knee],[.208,.213,.135],'leaf','leg.upper.'+d)
  ov('Knee '+d,knee,(.155,.146,.159),'green','leg.lower.'+d)
  tube('Folded shin '+d,[knee,V(knee).lerp(V(heel),.52),heel],[.120,.104,.074],'leaf','leg.lower.'+d,u=10)
  ov('Long webbed ankle '+d,(heel[0],heel[1]-.062,.154),(.128,.157,.070),'leaf','foot.'+d,rot=(14,0,s*-10))
  for i in [-1,0,1]:
   x=heel[0]+i*.083
   tube('Webbed tip '+d+str(i),[(heel[0]+i*.048,heel[1]-.06,.166),(x,heel[1]-.2+.043*abs(i),.116),(x+i*.025,heel[1]-.24+.048*abs(i),.086)],[.056,.049,.028],'leaf','foot.'+d,u=8)
 ov('Goggles bridge',(0,-.341,1.713),(.103,.065,.054),'paper',H,gear=True)
 band('Inflatable swim ring',(0,.105,.313),.595,.442,.175,.164,['mint','paper','mint light'],'gear.float',lambda i,j:1 if i%16 in {1,2,3,4} else 2 if j in (3,4,5) else 0,gear=True)
 band('Float structural paper seam',(0,.105,.275),.754,.592,.011,.013,'mint','gear.float',u=64,v=8,gear=True)
 ov('Float valve at back',(.37,.612,.40),(.045,.036,.037),'mint light','gear.float',gear=True)
 def pose(story,t):
  pulse=sin(360*t);nap=(sin(180*t)**2) if story else 0
  yawn=(max(0,sin(360*(t-.06)))**3) if story else 0
  blink=max(0,1-abs(t-.53)*19) if not story else nap
  rot(C,x=1.4*pulse-8*nap);rot(T,x=2*pulse-9*nap,z=3*nap);rot(H,x=3*pulse+17*yawn-23*nap,z=4*pulse+8*nap)
  off(C,z=.016*pulse-.065*nap)
  rot(J,x=25*yawn);off(J,z=-.11*yawn)
  for s,d in [(-1,'L'),(1,'R')]:
   off('lid.'+d,z=-.134*blink)
   rot('arm.upper.'+d,y=s*(-4*pulse+17*nap));rot('arm.lower.'+d,x=-7*nap+s*3*pulse)
   rot('hand.'+d,x=6*pulse-12*nap)
   rot('leg.upper.'+d,y=s*(2*pulse+10*nap));rot('leg.lower.'+d,y=s*(-4*nap))
  scl('gear.float',(1.0-.025*nap,1.0-.018*nap,1.0+.04*nap));rot('gear.float',x=3*pulse)
 return pose,[(25,'START • tired gaze'),(29,'YAWN'),(35,'NOD OFF'),(44,'WAKE')]

def crab(apprentice):
 C='body.core';H='head.look';S='shell.swing';J='jaw.yawn';F='gear.float'
 z=.478 if apprentice else .435; shellz=1.19 if apprentice else .89
 B(C,(0,.04,z),(0,.04,z+.30),'root.GROUND')
 B(H,(0,-.23,z+.185),(0,-.29,z+.49),C);B(S,(0,.18,shellz-.38),(0,.18,shellz+.46),C)
 B(J,(0,-.47,z+.15),(0,-.60,z+.13),H)
 B('gear.cloak.L',(-.41,.14,z+.44),(-.66,.16,z-.15),C);B('gear.cloak.R',(.41,.14,z+.44),(.66,.16,z-.15),C)
 B('gear.eye_mask',(0,-.45,z+.67),(0,-.51,z+.78),H)
 B(F,(0,0,.25),(0,0,.48),'root.GROUND')
 coord={}
 for s,d in [(-1,'L'),(1,'R')]:
  for i,p in enumerate([-.14,.16,.42]):
   hip=(s*.33,p,z-.105);knee=(s*(.54+.067*(1-abs(i-1))),p+.065,z-.145);foot=(s*(.65+.073*(1-abs(i-1))),p-.09,.075)
   B('leg.upper.'+d+str(i),hip,knee,C);B('leg.lower.'+d+str(i),knee,foot,'leg.upper.'+d+str(i))
   B('anchor.sole.'+d+str(i),(foot[0],foot[1],.017),(foot[0],foot[1]-.06,.04),'leg.lower.'+d+str(i),False)
   coord[d+str(i)]=hip,knee,foot
  sh=(s*.37,-.27,z+.13);el=(s*.58,-.42,z+.15);w=(s*.60,-.61,z+.17)
  B('arm.upper.'+d,sh,el,C);B('arm.lower.'+d,el,w,'arm.upper.'+d)
  B('claw.'+d,w,(s*.63,-.825,z+.16),'arm.lower.'+d)
  B('pinch.'+d,(s*.585,-.781,z+.16),(s*.499,-.885,z+.153),'claw.'+d)
  B('mount.grip.'+d,(s*.67,-.823,z+.177),(s*.67,-.94,z+.177),'claw.'+d,False)
  B('lid.'+d,(s*.181,-.58,z+.383),(s*.181,-.64,z+.384),H)
  coord[d]=sh,el,w
 B('mount.lantern',(.79,-.58,.84),(.79,-.58,.95),'claw.R',False)
 finish()
 if apprentice:
  items=[('lobster','d27253'),('lobster joint','b85944'),('lobster shine','ee9468'),('shell medium','dfa17b'),('shell shade','b36757'),('shell band','f3c88e'),('shell cream','f7d6a4'),('purple','714e68')]
 else:
  items=[('lobster','b6805a'),('lobster joint','8d5b49'),('lobster shine','d09665'),('shell medium','936852'),('shell shade','63434c'),('shell band','b88758'),('shell cream','dcb381'),('purple','534054')]
 for n,h in items:mat(n,h)
 mat('ribbon','886079');mat('cloth lining','493646')
 if not apprentice:mat('mask blue','6195a7');mat('mask midnight','365c70');mat('caged brass','51433e')
 ov('Rounded warm body',(0,.095,z),(.514,.455,.30),'lobster',C,u=20,v=12)
 ov('Round blunt face',(0,-.393,z+.236),(.407,.25,.247),'lobster shine',H)
 for s,d in [(-1,'L'),(1,'R')]:
  iris(s*.171,-.605,z+.296,.089 if apprentice else .108,'darks',H,1.18)
  ov('Raised sleepy lids '+d,(s*.172,-.64,z+.367),(.101,.022,.057),'lobster shine','lid.'+d,rot=(0,s*8,0))
  ov('Cheek blot '+d,(s*.285,-.579,z+.226),(.061,.017,.033),'rose',H,rot=(5,0,-s*18),sm=False)
  for i in range(3):
   hip,knee,foot=coord[d+str(i)]
   tube('Segmented rounded upper leg '+d+str(i),[hip,V(hip).lerp(V(knee),.59),knee],[.104,.105,.083],'lobster joint','leg.upper.'+d+str(i))
   tube('Warm round walking leg '+d+str(i),[knee,V(knee).lerp(V(foot),.57),foot],[.088,.091,.059],'lobster','leg.lower.'+d+str(i))
   ov('Leg tip '+d+str(i),(foot[0],foot[1]-.028,.072),(.079,.095,.071),'lobster','leg.lower.'+d+str(i),rot=(0,s*10,s*13))
  sh,el,w=coord[d]
  tube('Soft upper reach '+d,[sh,V(sh).lerp(V(el),.56),el],[.13,.118,.097],'lobster joint','arm.upper.'+d)
  tube('Soft forearm '+d,[el,V(el).lerp(V(w),.56),w],[.104,.104,.074],'lobster','arm.lower.'+d)
  ov('Mitten claw '+d,(s*.65,-.737,z+.153),(.162,.212,.128),'lobster shine','claw.'+d,rot=(0,s*14,s*17))
  tube('Rounded fixed claw finger '+d,[(s*.745,-.782,z+.159),(s*.737,-.897,z+.158),(s*.681,-.949,z+.156)],[.101,.081,.049],'lobster shine','claw.'+d,u=12)
  tube('Moveable blunt fingertip '+d,[(s*.59,-.782,z+.154),(s*.562,-.878,z+.144),(s*.605,-.924,z+.141)],[.087,.073,.042],'lobster','pinch.'+d,u=12)
 ov('Yawn dark inside',(0,-.63,z+.18),(.097,.026,.081),'darks',H)
 ov('Lower smile lip',(0,-.621,z+.133),(.115,.026,.049),'lobster shine',J)
 ov('Yawn tongue',(0,-.654,z+.146),(.034,.012,.02),'rose',J)
 if apprentice:
  ov('Peach tall inverted paper shell',(0,.20,1.22),(.511,.454,.699),'shell medium',S,v=16)
  def swirl(p):return (p.x*(1-.115*p.z),p.y,p.z)
  ov('Peach pointed shell cap',(-.10,.294,1.682),(.397,.368,.392),'shell medium',S,rot=(0,-19,0),shape=swirl)
  for i,(zz,rx,ry) in enumerate([(.975,.506,.428),(1.313,.486,.437),(1.639,.339,.337)]):
   band('Cream layered shell band '+str(i),(i*-.049,.221,zz),rx,ry,.022,.105,['shell band','shell cream'],S,lambda a,b:1 if b==3 else 0,u=48)
  pts=[]
  for i in range(41):
   p=i*.29;r=.228*(1-i/47);x=-.13+r*cos(math.degrees(p));zz=1.53+r*sin(math.degrees(p))
   pts.append((x,-.154-.033*(1-i/41),zz))
  tube('Cream embossed shell spiral',pts,[.036-.00049*i for i in range(len(pts))],'shell band',S,u=8)
  band('Asymmetric purple paper belt',(0,-.007,.871),.445,.377,.068,.077,'purple',C,u=52)
  ov('Hand-tied apprentice bow',(.328,-.405,.86),(.095,.061,.092),'ribbon',C,rot=(15,5,18))
  foil('Ribbon end near',[(.32,-.443,.85),(.41,-.447,.833),(.465,-.457,.655),(.36,-.454,.674)],.036,'purple','gear.cloak.R')
  foil('Ribbon end far',[(.30,-.443,.857),(.36,-.452,.807),(.276,-.45,.684),(.202,-.449,.735)],.031,'ribbon','gear.cloak.R')
  band('Swim ring reward prop',(0,-.06,.275),.769,.508,.110,.113,['light blue','paper'],F,lambda i,j:1 if i%16<3 else 0,gear=True)
 else:
  ov('Squat broad sand-limestone shell',(0,.264,.869),(.662,.492,.464),'shell medium',S,u=22)
  for n,zr in enumerate([-.18,.005,.17]):
   band('Low sea-shell band '+str(n),(0,.275,.93+zr),.623-n*.014,.44-n*.006,.013,.057,'shell band',S,u=48,v=12)
  # Cloak is physically two paper panels with different exterior and interior faces.
  for s,d in [(-1,'L'),(1,'R')]:
   coords=[(s*.04,-.473,1.01),(s*.29,-.451,1.018),(s*.574,-.482,.91),(s*.683,-.375,.488),(s*.407,-.486,.425),(s*.172,-.482,.59)]
   foil('Mulberry night cloak '+d,coords,.085,'purple','gear.cloak.'+d)
   tube('Cloak fold '+d,[(s*.11,-.497,.94),(s*.35,-.478,.960),(s*.52,-.484,.828),(s*.63,-.41,.59)],[.030,.029,.022,.017],'ribbon','gear.cloak.'+d)
   tube('Warm drawstring knot loop '+d,[(0,-.534,.831),(s*.129,-.564,.861),(s*.133,-.57,.919),(s*.013,-.569,.875)],[.027,.026,.021,.027],'paper',C)
   tube('Warm drawstring tie end '+d,[(s*.039,-.56,.855),(s*.043,-.55,.752),(s*.095,-.545,.66)],[.02,.025,.024],'paper',C)
  # Smooth whale-eye mask / stitched seam. Pose lowers the prop over the eyes.
  ov('Whale sleeping mask warm trim',(0,-.476,z+.618),(.385,.088,.148),'paper','gear.eye_mask',gear=True,rot=(-13,0,-4))
  ov('Sea blue sleeping mask',(0,-.541,z+.628),(.35,.060,.123),'mask blue','gear.eye_mask',gear=True,rot=(-13,0,-4))
  tube('Ocean-wave motif on sleep mask',[(-.297,-.571,z+.613),(-.245,-.587,z+.655),(-.183,-.592,z+.662),(-.139,-.596,z+.626),(-.069,-.602,z+.637),(-.006,-.604,z+.68),(.056,-.601,z+.664),(.123,-.599,z+.637),(.213,-.587,z+.659),(.278,-.578,z+.635)],.016,'light blue','gear.eye_mask',u=8,gear=True)
  tube('Mask dark fastening line',[(-.38,-.469,z+.599),(-.44,-.33,z+.64),(-.422,-.078,z+.66),(0,.034,z+.69),(.422,-.078,z+.66),(.44,-.33,z+.64),(.38,-.469,z+.599)],.032,'mask midnight',H,gear=True)
  tube('Lantern handle above grasp',[(.68,-.668,.625),(.735,-.626,.764),(.805,-.609,.795),(.899,-.58,.754),(.93,-.59,.64)],.019,'caged brass','claw.R',gear=True)
  ov('Warm honey lantern pane',(.807,-.631,.454),(.128,.119,.179),'gold light','claw.R',gear=True,u=8,v=8,sm=False)
  for zz,rr in [(.28,.131),(.301,.15),(.592,.14),(.621,.101)]:
   ov('Dark lantern iron lip '+str(zz),(.807,-.631,zz),(rr,rr,.031),'caged brass','claw.R',gear=True,u=8,v=6,sm=False)
  for a in [30,120,210,300]:
   x=.807+.121*cos(a);y=-.631+.121*sin(a)
   tube('Lantern cage seam '+str(a),[(x,y,.304),(x,y,.457),(x,y,.604)],.014,'caged brass','claw.R',u=6,gear=True)
 def pose(story,t):
  p=sin(360*t);blink=max(0,1-17*abs(t-.5))
  if apprentice:
   if story:
    flip=180*(1-soft(t,.19,.56)**2*(3-2*soft(t,.19,.56)))
    # Transform around the crab waist; dynamic ground clearance prevents shell penetration.
    lift=1.18*max(0,cos(flip-180))+.86*sin(flip)
    wob=.25*sin(720*t)*max(0,1-soft(t,.54,.8))
    rot(C,y=flip,x=8*wob);off(C,z=lift)
   else:
    rot(C,y=178+4*p,x=5*p);off(C,z=1.18+.026*p)
   rot(S,y=6*p);rot(H,x=7*p);rot(J,x=10+10*sin(720*t))
   sz=.035+(.965*soft(t,.58,.91) if story else 0)
   scl(F,(sz,sz,sz));off(F,z=-.42*(1-sz))
  else:
   nap=sin(180*t)**2 if story else 0
   yawn=max(0,sin(360*(t-.04)))**3 if story else 0
   rot(C,x=3*p+14*nap,y=-8*nap);off(C,z=.015*p-.048*nap)
   rot(S,y=5*p-7*nap);rot(H,x=-4*p+23*yawn-14*nap,z=4*p)
   off(J,z=-.113*yawn);rot(J,x=25*yawn)
   off('gear.eye_mask',z=-.185*nap);rot('gear.eye_mask',x=12*nap)
   rot('gear.cloak.L',x=9*p,z=3*p);rot('gear.cloak.R',x=-8*p,z=-3*p)
  for s,d in [(-1,'L'),(1,'R')]:
   if apprentice:
    sw=sin(720*t+s*90)*(15 if story else 11)
    rot('arm.upper.'+d,z=s*(sw+4),y=s*12*p);rot('arm.lower.'+d,x=20*p);rot('pinch.'+d,z=s*15*sin(720*t+s*40))
    off('lid.'+d,z=-.07*blink)
    for i in range(3):
     rot('leg.upper.'+d+str(i),z=s*18*sin(900*t+i*72+s*32));rot('leg.lower.'+d+str(i),y=s*29*sin(720*t+i*62))
   else:
    rot('arm.upper.'+d,y=s*(12*p+(25 if s<0 else 6)*nap))
    rot('arm.lower.'+d,x=7*p+(26 if s<0 else 2)*nap)
    rot('pinch.'+d,z=s*(8*p+16*yawn));off('lid.'+d,z=-.075*max(blink,.8*nap))
    for i in range(3):rot('leg.lower.'+d+str(i),y=s*(5*p+10*nap))
 return pose,([(25,'UPSIDE DOWN'),(30,'ROCK & COME LOOSE'),(34,'TURN RIGHT-SIDE UP'),(42,'REWARD SWIM RING')] if apprentice else [(25,'WATCH'),(30,'YAWN'),(35,'MASK DOWN • NOD'),(44,'WAKE')])

def qrot(b,x=0,y=0,z=0):
 M=ARM.bones[b].matrix_local.to_3x3()
 return (M.inverted() @ Euler((rad(x),rad(y),rad(z)),'XYZ').to_matrix() @ M).to_quaternion()
def rot(b,x=0,y=0,z=0):
 R.pose.bones[b].rotation_quaternion=qrot(b,x,y,z)
def off(b,x=0,y=0,z=0):
 R.pose.bones[b].location=ARM.bones[b].matrix_local.to_3x3().inverted() @ V((x,y,z))
def scl(b,xyz):
 R.pose.bones[b].scale=xyz
def rest():
 for b in R.pose.bones:
  b.rotation_quaternion=(1,0,0,0);b.location=(0,0,0);b.scale=(1,1,1)

# Scene axes match hero camera: level rotation, elevation 32.966 degrees.
d=bpy.data.cameras.new('Paper island locked camera');CAM=bpy.data.objects.new('Orthographic • no turn',d);STAGE.objects.link(CAM)
look=V((0,0,1.03));CAM.location=(0,-7,1.03+4.54)
CAM.rotation_euler=(look-CAM.location).to_track_quat('-Z','Y').to_euler()
d.type='ORTHO';d.ortho_scale=3.38
SC.camera=CAM
SC.world=bpy.data.worlds.new('Faint coastal sky');SC.world.use_nodes=True
SC.world.node_tree.nodes['Background'].inputs[0].default_value=(.44,.52,.58,1)
SC.world.node_tree.nodes['Background'].inputs[1].default_value=.23
def light(name,p,rgb,watts,size):
 d=bpy.data.lights.new(name,'AREA');d.color=rgb;d.energy=watts;d.shape='DISK';d.size=size
 o=bpy.data.objects.new(name,d);STAGE.objects.link(o);o.location=p;o.rotation_euler=(look-o.location).to_track_quat('-Z','Y').to_euler()
light('Soft warm paper key',(-3.65,-4.4,6.4),(1,.866,.701),461,3.55)
light('Cool sea bounce',(3.35,-2.6,3.2),(.73,.86,1),119,3.55)
light('Warm contour rim',(1.9,3.1,5.3),(1,.907,.77),273,2.9)

if A.id=='dozy-frog': pose,labels=frog()
elif A.id in ('shell-apprentice','night-watch-crab'): pose,labels=crab(A.id=='shell-apprentice')
else:
 exec(compile((Path(__file__).parent/'bell_fox.py').read_text(),str(Path(__file__).parent/'bell_fox.py'),'exec'))
 pose,labels = bell() if A.id=='tone-deaf-bell' else fox()

def xy(p):
 q=world_to_camera_view(SC,CAM,V(p));return [round(q.x*A.size,4),round((1-q.y)*A.size,4)]
def check_floor():
 DG=bpy.context.evaluated_depsgraph_get();low=100
 for o in MESH.objects:
  ob=o.evaluated_get(DG);mo=ob.to_mesh()
  ow=ob.matrix_world
  low=min(low,min(((ow@v.co).z for v in mo.vertices),default=100))
  ob.to_mesh_clear()
 if low<.015 or A.id=='shell-apprentice':
  R.pose.bones['body.core'].location+=ARM.bones['body.core'].matrix_local.to_3x3().inverted() @ V((0,0,.015-low))
  bpy.context.view_layer.update()
 return low
def setpose(st,t,yaw):
 rest();rot('root.GROUND',z=yaw);pose(st,t)
 bpy.context.view_layer.update()
 if A.id in ('shell-apprentice','sugar-fox'):
  check_floor()
def pose_data():
 data={}
 for b in R.pose.bones:
  if b.name.startswith(('anchor.','mount.','root.')):
   p=R.matrix_world@b.head
   data[b.name]=dict(px=xy(p),world=[round(f,5) for f in p])
 return data
def mesh_signature():
 import hashlib
 DG=bpy.context.evaluated_depsgraph_get()
 h=hashlib.sha256()
 for o in MESH.objects:
  ob=o.evaluated_get(DG);m=ob.to_mesh()
  for v in m.vertices:h.update(bytes(str(tuple(round(x,4) for x in ob.matrix_world@v.co)),'utf8'))
  ob.to_mesh_clear()
 return h.hexdigest()
def key(f):
 for b in R.pose.bones:
  b.keyframe_insert(data_path='location',frame=f,group=b.name)
  b.keyframe_insert(data_path='rotation_quaternion',frame=f,group=b.name)
  b.keyframe_insert(data_path='scale',frame=f,group=b.name)

design_yaw={'dozy-frog':19,'shell-apprentice':16,'tone-deaf-bell':20,'night-watch-crab':-18,'sugar-fox':32}[A.id]
SC.frame_end=57
for f in range(1,13): 
 SC.frame_set(f);setpose(False,(f-1)/12,design_yaw);key(f)
for f in range(25,45):
 SC.frame_set(f);setpose(True,(f-25)/19,design_yaw);key(f)
for i in range(8):
 f=50+i
 SC.frame_set(f);setpose(False,0,i*45);key(f)
act=R.animation_data.action;act.name=A.id+' | IDLE 01-12 + STORY 25-44 + FACING 50-57';act.use_fake_user=True
for f,label in [(1,'IDLE'),(12,'IDLE END'),(50,'EIGHT DIRECTIONS START'),(57,'EIGHT DIRECTIONS END')]+labels:
 SC.timeline_markers.new(label,frame=f)
SC.frame_set(1);bpy.context.view_layer.update()
for o in bpy.context.selected_objects:o.select_set(False)
R.select_set(True);bpy.context.view_layer.objects.active=R
for scr in bpy.data.screens:
 for area in scr.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.region_3d.view_perspective='CAMERA'
   area.spaces.active.shading.type='MATERIAL'
R['timelines']='Idle frames 1–12; story frames 25–44; eight real yaws 50–57; 10 fps'
SC['art_provenance']='Original procedural meshes, hand authored articulated motion, per-character source.'
SC['runtime']='Transparent WebP; Canvas draws ground pivot as position. No external scene frames.'
if not A.preview:
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(A.id+'.blend')),compress=True)
if A.save_only:sys.exit(0)
specs=[]
if A.preview:
 specs=[('idle',0,1,design_yaw),('story',5,30,design_yaw),('story',10,35,design_yaw),('story',17,42,design_yaw),('facing',4,54,180)]
else:
 specs=[('facing',i,50+i,i*45) for i in range(8)] + [('idle',i,i+1,design_yaw) for i in range(12)] + [('story',i,i+25,design_yaw) for i in range(20)]
for clip,i,f,yaw in specs:
 SC.frame_set(f)
 bpy.context.view_layer.update()
 path=RAW/f'{clip}-{i:02}.png';SC.render.filepath=str(path)
 anchors=pose_data();signature=mesh_signature()
 bpy.ops.render.render(write_still=True)
 specs_i=dict(clip=clip,frame=i,blenderFrame=f,yawDeg=yaw,
              durationMs=100,file=path.name,anchors=anchors,
              evaluatedMeshSHA256=signature)
 (path.with_suffix('.json')).write_text(json.dumps(specs_i,indent=2)+'\n')
meta=dict(character=A.id,reference='Concept artwork; no confirmed reference GIF appearance',
 renderWidth=A.size,renderHeight=A.size,orthoScale=d.ortho_scale,
 cameraElevationDeg=round(math.degrees(math.atan2(4.54,7)),5),light='soft warm key / sea bounce',
 frameMs=100,boneCount=len(R.pose.bones),deformBoneCount=sum(1 for b in ARM.bones if b.use_deform),meshCount=len(MESH.objects)+len(GEAR.objects),
 posedFrames=len(specs),frameFiles=[f'{c}-{i:02}.png' for c,i,_,_ in specs],storyMarkers=dict(labels))
(RAW/'render.json').write_text(json.dumps(meta,indent=2)+'\n')
