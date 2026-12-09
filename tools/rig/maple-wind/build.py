"""Build and render the independently editable Maple & Wind character rigs.
Usage: blender -b -t 2 --python tools/rig/maple-wind/build.py -- --character red-fox
See README for manifest and optional all-animation multi-yaw bake.
"""
import argparse,json,sys,math as m
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from geometry import coll
from characters import fox
from motion import animate, CLIPS, DIRS

P=argparse.ArgumentParser()
P.add_argument('--character',required=True)
P.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[3])
P.add_argument('--size',type=int,default=176)
P.add_argument('--samples',type=int,default=None)
P.add_argument('--preview',action='store_true')
P.add_argument('--eight-way-actions',action='store_true')
P.add_argument('--no-render',action='store_true')
a=P.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
root=a.root.resolve()
if a.samples is None:a.samples=40 if a.character in ("red-fox","gold-fox") else 28
work=root/'build/maple-wind'/a.character
asset=root/'assets/source/maple-wind'
for x in (work,asset):x.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Ripple Island | '+a.character
sc.render.engine='CYCLES';sc.render.use_persistent_data=True
sc.cycles.samples=a.samples;sc.cycles.use_denoising=False;sc.cycles.use_adaptive_sampling=True
sc.cycles.max_bounces=4;sc.cycles.diffuse_bounces=2;sc.cycles.glossy_bounces=1;sc.cycles.seed=184;sc.cycles.adaptive_threshold=.028
sc.render.resolution_x=sc.render.resolution_y=a.size;sc.render.resolution_percentage=100
sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.fps=10
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=.52
sc.render.image_settings.color_depth='8'
world=sc.world=bpy.data.worlds.new('Sea glass studio ambient')
world.use_nodes=True
back=world.node_tree.nodes.get('Background');back.inputs[0].default_value=(.56,.66,.74,1);back.inputs[1].default_value=.27
stage=coll('03  |  Fixed game camera + paper lighting')

def lamp(name, p, c, power, s, target=(0,0,.85)):
    d=bpy.data.lights.new(name,'AREA');d.color=c;d.energy=power;d.shape='DISK';d.size=s
    o=bpy.data.objects.new(name,d);stage.objects.link(o);o.location=p;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
lamp('Warm craft bench key',(-3.7,-4.4,6.4),(1,.883,.723),470,3.5)
lamp('Cool sea fill',(3.3,-2.6,3.2),(.71,.86,1),132,3.8)
lamp('Honey paper back rim',(1.9,3.1,5.3),(1,.899,.72),295,3.0)
if a.character in ('gold-fox','red-fox'):
    o=fox(a.character=='gold-fox')
    scale=3.86 if a.character=='red-fox' else 2.86
    focus=1.04 if a.character=='red-fox' else .81
    yaw=45 if a.character=='red-fox' else -45
    hover=0
else:
    from characters import OTHER
    build,scale,focus,yaw,hover=OTHER[a.character]
    o=build()
rig=o.finish();acts=animate(o)
ELEV=32.97
cd=bpy.data.cameras.new('Fixed ortho / 33 deg')
cam=bpy.data.objects.new('Fixed ortho / 33 deg',cd);stage.objects.link(cam)
cam.location=(0,-7,focus+7*m.tan(m.radians(ELEV)))
cam.rotation_euler=(Vector((0,0,focus))-cam.location).to_track_quat('-Z','Y').to_euler()
cd.type='ORTHO';cd.ortho_scale=scale;sc.camera=cam
sc.frame_start=1;sc.frame_end=max(int(x.frame_range[1]) for x in acts.values())
sc.frame_set(1);rig.rotation_euler.z=m.radians(yaw)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.type='MATERIAL'
rig['notes']='Cycles transparent bake; ground pivot remains (0,0,0). Use Pose Mode or Action Editor to edit; no sprites in this file.'
rig['camera_elevation_deg']=ELEV
rig['max_graphical_hover_world']=hover
if not a.preview:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(asset/(a.character+'.blend')),compress=True)
if a.no_render:sys.exit(0)

def px(p):
    q=world_to_camera_view(sc,cam,Vector(p));return [round(q.x*a.size,4),round((1-q.y)*a.size,4)]
def xyz(pb):
    return rig.matrix_world@rig.pose.bones[pb].head
groups={}
def shot(kind,i,actual_frame,yaw,action,d=None,t=None):
    name=f'{kind}-{i:02}.png'
    rig.animation_data.action=acts[action];rig.rotation_euler.z=m.radians(yaw)
    sc.frame_set(actual_frame)
    bpy.context.view_layer.update()
    sc.render.filepath=str(work/name)
    bpy.ops.render.render(write_still=True)
    an={k:xyz(k) for k in o.attach}
    return dict(name=name,frame=i, yawDeg=yaw, direction=d, tMs=t, blenderFrame=actual_frame,
                anchors={k:px(v) for k,v in an.items()}, world={k:[round(x,5) for x in v] for k,v in an.items()})
if a.preview:
    for i,(n,y) in enumerate([('S',0),('SE',45),('SW',-45),('N',180)]):
        shot('look',i,1,y,'idle',n)
    for i,f in enumerate([(1,'tell'),(6,'tell'),(4,'attack'),(3,'hit'),(5,'recover')]):
        shot('act',i,f[0],yaw,f[1])
    sys.exit(0)
groups['facing']=[shot('facing',i,1,y,'idle',d,0) for i,(d,y) in enumerate(DIRS)]
for action in acts:
    n,loop=CLIPS[action]
    views=DIRS if a.eight_way_actions else [('SE' if yaw==45 else 'S' if yaw==0 else 'SW',yaw)]
    for d,y in views:
        rows=[shot(action+'-'+d,i,i+1,y,action,d,i*100) for i in range(n)]
        groups[action+'-'+d]=rows
data={'schema':'ripple.character-rig.v1','character':o.key,'frameMs':100,'renderSizePx':a.size,
      'samples':a.samples,'cameraElevationDeg':ELEV,'orthoScale':scale,'ppu':round(a.size/scale,7),
      'boneCount':len(rig.data.bones),'deformBones':sum(b.use_deform for b in rig.data.bones),
      'meshCount':len(o.meshes),'hoverWorldMax':hover, 'clips': {k:{'loop':CLIPS[k][1],'frames':CLIPS[k][0]} for k in acts},
      'coordinates':{'world':'Blender XYZ, Z up. Game forward -Y.', 'yaws':'CCW about +Z, displayed 0=S; 45=SE; no flips.',
                     'pivot':'ground fixed (0,0,0) before cropping', 'time':'samples at exact 100ms authoring interval'},
      'shots':groups}
(work/'raw-anchors.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
