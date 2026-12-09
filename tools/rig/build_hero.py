"""Build the editable Ripple hero and render its fixed-camera sprites.
Run in Blender, not system Python:
  blender -b -t 6 --python tools/rig/build_hero.py -- --root .
Pass --preview to render only three comparison poses to a scratch directory.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Quaternion, Vector

P = argparse.ArgumentParser(description=__doc__)
P.add_argument('--root', type=Path, default=Path.cwd())
P.add_argument('--frames-dir', type=Path)
P.add_argument('--preview', action='store_true')
P.add_argument('--source-only', action='store_true', help='Save editable Blender source without baking textures')
P.add_argument('--size', type=int, default=192)
P.add_argument('--samples', type=int, default=28)
P.add_argument('--group', choices=('turn','arena','all'),default='all')
A = P.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
ROOT = A.root.resolve()
FRAMES = (A.frames_dir or ROOT / 'build' / 'hero-frames').resolve()
FRAMES.mkdir(parents=True, exist_ok=True)
sys.path.insert(0,str(Path(__file__).resolve().parent))
from arena_pose import arena_pose_table, apply_arena

for folder in ('assets/source/hero', 'assets/runtime/hero'):
    (ROOT / folder).mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Ripple | Tide Courier'
scene.render.engine = 'CYCLES'
scene.cycles.samples = A.samples
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = True
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 2
scene.cycles.seed = 748
scene.render.resolution_x = A.size
scene.render.resolution_y = A.size
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.fps = 10
scene.cycles.use_animated_seed=False
scene.frame_start, scene.frame_end = 1, 89
scene.use_preview_range=True
scene.frame_preview_start, scene.frame_preview_end=1,30
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = 0.40
sky = bpy.data.worlds.new('Sea-glass studio ambient')
scene.world = sky
sky.use_nodes = True
sky.node_tree.nodes.get('Background').inputs[0].default_value = (0.56, 0.66, 0.74, 1.0)
sky.node_tree.nodes.get('Background').inputs[1].default_value = .24

def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

RIGC = collection('01  •  Courier rig')
SKIN = collection('02  •  Paper anatomy')
GEAR = collection('03  •  Optional equipment')
STAGE = collection('04  •  Fixed 2.5D bake camera')
DATA = bpy.data.armatures.new('Courier — 30 bone paper rig')
RIG = bpy.data.objects.new('Courier / edit or pose me', DATA)
RIGC.objects.link(RIG)
RIG.show_in_front = True
RIG['hood_fold_v4'] = 0.0
DATA.display_type = 'OCTAHEDRAL'
bpy.context.view_layer.objects.active = RIG
RIG.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')

def bone(name, head, tail, parent=None, deform=True):
    b = DATA.edit_bones.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = DATA.edit_bones[parent]
    b.use_deform = deform

bone('root.GROUND', (0, 0, 0), (0, 0, .29), deform=False)
bone('hips.YAW', (0, .03, .65), (0, .03, .91), 'root.GROUND')
bone('spine', (0, .03, .82), (0, .02, 1.13), 'hips.YAW')
bone('chest', (0, .02, 1.08), (0, .02, 1.38), 'spine')
bone('head.LOOK', (0, 0, 1.38), (0, 0, 1.91), 'chest')
bone('cape.shoulder', (0, .20, 1.29), (0, .30, 1.03), 'chest')
bone('cape.drape', (0, .30, 1.03), (0, .43, .75), 'cape.shoulder')
bone('cape.hem', (0, .43, .75), (0, .61, .51), 'cape.drape')
bone('mount.hat', (0, .02, 2.077), (0, .02, 2.21), 'head.LOOK', False)
bone('mount.umbrella', (0, .269, 1.18), (0, .269, 1.41), 'chest', False)
for side, sign in (('L', 1), ('R', -1)):
    s = sign
    bone('upper_arm.' + side, (.197*s, .012, 1.285), (.274*s, -.015, 1.055), 'chest')
    bone('forearm.' + side, (.274*s, -.015, 1.055), (.292*s, -.045, .835), 'upper_arm.' + side)
    bone('hand.' + side, (.292*s, -.045, .835), (.327*s, -.071, .749), 'forearm.' + side)
    bone('mount.hand.' + side, (.323*s, -.100, .798), (.323*s, -.173, .81), 'hand.' + side, False)
    bone('thigh.' + side, (.111*s, .015, .722), (.145*s, -.01, .465), 'hips.YAW')
    bone('shin.' + side, (.145*s, -.01, .465), (.159*s, .008, .172), 'thigh.' + side)
    bone('foot.' + side, (.159*s, .008, .172), (.165*s, -.154, .068), 'shin.' + side)
    bone('anchor.sole.' + side, (.166*s, -.098, .018), (.166*s, -.17, .018), 'foot.' + side, False)
    bone('cape.tip.' + side, (.27*s, .341, .908), (.53*s, .480, .571), 'cape.drape')
    bone('cape.lapel.' + side, (.226*s,-.087,1.267), (.333*s,-.204,.76), 'chest')
bpy.ops.object.mode_set(mode='OBJECT')
assert len(DATA.bones) == 30, len(DATA.bones)
for b in DATA.bones:
    if b.name.startswith(('shin.','foot.','anchor.sole.','forearm.','hand.','mount.hand.')):
        b.inherit_scale='NONE'
buckets = {
    'Root & body': ('root.', 'hips.', 'spine', 'chest', 'head.'),
    'Arms & feet': ('upper_arm.', 'forearm.', 'hand.', 'thigh.', 'shin.', 'foot.'),
    'Paper cape': ('cape.',),
    'Equipment & contact anchors': ('mount.', 'anchor.'),
}
for group, prefixes in buckets.items():
    c = DATA.collections.new(group)
    for b in DATA.bones:
        if b.name.startswith(prefixes):
            c.assign(b)

def srgb(h):
    vals = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(v/12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4 for v in vals)

def material(name, low, high=None, roughness=.79, bump=.060):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(low), 1)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    p = n.get('Principled BSDF')
    p.inputs['Base Color'].default_value = m.diffuse_color
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Specular IOR Level'].default_value = .23
    if high:
        wide = n.new('ShaderNodeTexNoise')
        wide.label = 'Paper dye variations'; wide.inputs['Scale'].default_value = 41
        wide.inputs['Detail'].default_value = 2
        ramp = n.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = .25
        ramp.color_ramp.elements[1].position = .77
        ramp.color_ramp.elements[0].color = (*srgb(low), 1)
        ramp.color_ramp.elements[1].color = (*srgb(high), 1)
        link.new(wide.outputs['Fac'], ramp.inputs[0]); link.new(ramp.outputs[0], p.inputs['Base Color'])
        fine = n.new('ShaderNodeTexNoise')
        fine.label = 'Fiber tooth'; fine.inputs['Scale'].default_value = 125
        fine.inputs['Detail'].default_value = 2
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = .014
        link.new(fine.outputs['Fac'], b.inputs['Height']); link.new(b.outputs[0], p.inputs['Normal'])
    return m

M = {k: material(k, lo, hi, .77, strength) for k, lo, hi, strength in [
    ('Hood • jade outer', '338C95', '49A4A9', .16),
    ('Hood • tide fold', '38959B', '58AEB2', .14),
    ('Hood • dark underfold', '1B5259', '2E7178', .13),
    ('Hood • deckled lip', '2E6D71', '4D8E90', .11),
    ('Hood • deep liner', '193838', '294C4D', .11),
    ('Tunic • dark tidal teal', '245B60', '397B7D', .15),
    ('Tunic • second panel', '377B7D', '55A19C', .12),
    ('Tunic • paper seam', '4B9692', '6CB2A7', .11),
    ('Coat • autumn straw', 'B48133', 'DAB151', .14),
    ('Coat • ochre fold', 'A57233', 'D1A34A', .12),
    ('Coat • honey buff', 'C99841', 'E7B85B', .13),
    ('Coat • golden lip', 'D4A94D', 'ECC472', .09),
    ('Coat • umber liner', '866138', 'AB7C40', .15),
    ('Skin • peach card', 'DF9D68', 'F2BC87', .08),
    ('Skin • soft cheek', 'D18B61', 'EDAE77', .08),
    ('Hair • dark walnut', '39251F', '56382A', .12),
    ('Hair • warm side', '563628', '73503A', .12),
    ('Boot • chestnut', '503024', '6C4231', .10),
    ('Boot • turned cuff', '6F4835', '87583E', .10),
    ('Boot • sole', '382625', '54392D', .08),
    ('Clothing • espresso', '47372E', '60493A', .10),
    ('Button • brass', 'BC7A28', 'DEAA46', .10),
    ('Paper • shell white', 'DCC79D', 'F4E7C6', .10),
    ('Umbrella • coral repair', '9B5846', 'B36D52', .10),
    ('Blade • paper moon steel', '7AABA6', 'C4E6D6', .06),
    ('Blade • folded moon edge', 'B3D0BF', 'E7EBCE', .06),
    ('Arena cape • sea outer', '287079', '4A9A9E', .12),
    ('Arena cape • dark roll', '1B525E', '346F79', .12),
    ('Arena • charcoal trouser','221F22','3F3939',.08),
    ('Arena • rust leather sleeve','563A2E','8C6142',.12),
    ('Arena • chest wrap','2A382E','3E5C49',.11),
    ('Arena • slate shoe','2F2724','5B463A',.10),
]}
for variant in [n for n in M if n.startswith('Arena')]:
    M[variant].use_fake_user=True
M['Eye • roasted coffee'] = material('Eye • roasted coffee', '2F2422')
M['Eye • glint'] = material('Eye • glint', 'F5DDB1')
M['Mouth • sepia ink'] = material('Mouth • sepia ink', '76412E')

def parent_or_skin(obj, group, vertex_weights=None):
    obj.parent = RIG
    for name in sorted({n for w in vertex_weights for n in w} if vertex_weights else {group}):
        g = obj.vertex_groups.new(name=name)
        if vertex_weights:
            for idx, w in enumerate(vertex_weights):
                if (value := w.get(name, 0)) > 0:
                    g.add([idx], value, 'REPLACE')
        else:
            g.add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
    md = obj.modifiers.new('Courier skin deformation', 'ARMATURE')
    md.object = RIG
    md.use_deform_preserve_volume = True
    return obj

def mesh(name, vertices, faces, mats, group, *, indices=None, smooth=False, thickness=0,
         bevel=0, weights=None, col=SKIN):
    d = bpy.data.meshes.new(name)
    d.from_pydata(vertices, [], faces)
    d.update()
    # Vertices supplied counterclockwise on open paper sheets; closed solids get normals checked.
    obj = bpy.data.objects.new(name, d)
    col.objects.link(obj)
    for material_name in mats:
        d.materials.append(M[material_name])
    for poly in d.polygons:
        poly.material_index = indices[poly.index] if indices else 0
        poly.use_smooth = smooth
    parent_or_skin(obj, group, weights)
    if thickness:
        thick = obj.modifiers.new('Card stock thickness', 'SOLIDIFY')
        thick.thickness = thickness
        thick.offset = 0
        thick.use_even_offset = True
        if len(mats) > 1:
            thick.material_offset = len(mats)-1
            thick.material_offset_rim = len(mats)-1
    # Thick, sharply serrated folded cape corners must not use a miter
    # normal correction — it can blow an acute corner into an antenna.
    if thickness and ('Cape •' in name or 'cape fold' in name):
        thick.use_even_offset = False
        thick.use_quality_normals = True
    if bevel:
        v = obj.modifiers.new('Fold catchlight', 'BEVEL')
        v.width, v.segments, v.limit_method = bevel, 2, 'ANGLE'
        v.angle_limit = math.radians(18)
    return obj

def ellipsoid(name, center, scale, mat, group, axes=None, n=20, steps=12, col=SKIN):
    # Create closed, properly oriented vesica meshes in bind coordinates.
    o = Vector(center)
    def p(x, y, z):
        d = Vector((x*scale[0], y*scale[1], z*scale[2]))
        if axes:
            d = axes[0]*d.x + axes[1]*d.y + axes[2]*d.z
        return tuple(o + d)
    verts = [p(0,0,1)]
    for j in range(1, steps):
        t = math.pi*j/steps
        for i in range(n):
            a = math.tau*i/n
            verts.append(p(math.sin(t)*math.cos(a), math.sin(t)*math.sin(a), math.cos(t)))
    verts.append(p(0,0,-1))
    faces = [(0,1+i,1+(i+1)%n) for i in range(n)]
    for j in range(steps-2):
        for i in range(n):
            ni = (i+1)%n
            faces.append((1+j*n+i, 1+(j+1)*n+i, 1+(j+1)*n+ni, 1+j*n+ni))
    end = 1+(steps-2)*n
    faces += [(len(verts)-1,end+(i+1)%n,end+i) for i in range(n)]
    return mesh(name,verts,faces,[mat],group,smooth=True,col=col)

def tube(name, points, rads, mat, group, n=10, col=SKIN):
    pts = [Vector(p) for p in points]
    vert, faces = [], []
    for j, (p,r) in enumerate(zip(pts, rads)):
        axis = (pts[min(j+1, len(pts)-1)]-pts[max(0, j-1)]).normalized()
        up = Vector((0, 0, 1)) if abs(axis.z) < .85 else Vector((0,1,0))
        u = axis.cross(up).normalized()
        v = axis.cross(u).normalized()
        r1, r2 = (r, r) if isinstance(r, (float,int)) else r
        for i in range(n):
            a = math.tau*i/n
            vert.append(tuple(p+u*(r1*math.cos(a))+v*(r2*math.sin(a))))
    faces.append(tuple(reversed(range(n))))
    for j in range(len(pts)-1):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(range(len(vert)-n,len(vert))))
    return mesh(name,vert,faces,[mat],group,smooth=True,col=col)

def ring_body(name, rings, mats, group, n=16, phase=0, smooth=False, bevel=.009):
    # rings are ordered low to high or start to finish, each is z, y, width, depth.
    vert = []
    for j,(z,y,w,d) in enumerate(rings):
        for i in range(n):
            a=math.tau*i/n + phase
            edge = 1 + .021*(1 if i%2 else -1)
            vert.append((math.cos(a)*w*edge, y+math.sin(a)*d, z))
    faces = [tuple(reversed(range(n)))]
    idx = [0]
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
            idx.append((1 if i in (0,2,n-3,n-5,n-6) else 0) if len(mats)>1 else 0)
    faces.append(tuple(range(len(vert)-n,len(vert)))); idx.append(0)
    return mesh(name,vert,faces,mats,group,indices=idx,smooth=smooth,bevel=bevel)

def q(a): return math.radians(a)

# Teal two-piece tunic; front opening shows readable blue volume instead of one card.
ring_body('01 • Under tunic & shorts', [(.53,.020,.215,.143),(.70,.029,.231,.153),(.824,.025,.192,.142)],
          ['Clothing • espresso'],'hips.YAW',16,smooth=True)
ring_body('02 • Skirt / deckled sea paper', [(.580,-.039,.274,.200),(.615,-.034,.278,.190),(.761,.003,.229,.175),(.872,.008,.189,.153)],
          ['Tunic • dark tidal teal','Tunic • second panel'],'hips.YAW',14,phase=.135)
ring_body('03 • Shoulder tunic', [(.835,.001,.183,.146),(.96,.006,.208,.163),(1.17,.002,.235,.174),
                                  (1.272,.012,.217,.144),(1.328,.009,.116,.092)],
          ['Tunic • dark tidal teal','Tunic • second panel'],'chest',18,phase=.130,smooth=True)
tube('04 • Waist ribbon',[(0,.004,.794),(0,.004,.840)],
     [(.235,.176),(.214,.165)],'Clothing • espresso','hips.YAW',n=18)
ellipsoid('05 • Waist brass stud',(.051,-.175,.813),(.028,.011,.027),'Button • brass','hips.YAW',n=12,steps=6)
tube('06 • Front trim seam',[(-.054,-.238,.611),(-.052,-.213,.744),(-.043,-.170,.86)],
     [.010,.009,.005],'Tunic • paper seam','hips.YAW',n=6)
ellipsoid('07 • Neck paper joint',(0,-.023,1.365),(.110,.102,.170),'Skin • peach card','chest')

for side,s in [('L',1),('R',-1)]:
    def p(x,y,z): return (x*s,y,z)
    tube('Sleeve • '+side,[p(.170,.012,1.273),p(.232,-.006,1.174),p(.274,-.018,1.051)],
         [.095,.076,.056],'Tunic • second panel','upper_arm.'+side,n=14)
    ellipsoid('Elbow paper join • '+side,p(.274,-.019,1.057),(.058,.059,.057),
              'Tunic • dark tidal teal','forearm.'+side,n=14,steps=9)
    tube('Forearm sleeve • '+side,[p(.274,-.015,1.063),p(.284,-.027,.935),p(.292,-.044,.843)],
         [.056,.049,.037],'Coat • ochre fold','forearm.'+side,n=12)
    tube('Folded cuff • '+side,[p(.289,-.041,.866),p(.295,-.044,.844)],
         [.043,.042],'Coat • ochre fold','forearm.'+side,n=11)
    ellipsoid('Paper mitten • '+side,p(.305,-.059,.802),(.040,.032,.053),
              'Skin • peach card','hand.'+side,n=16,steps=9)
    ellipsoid('Thumb • '+side,p(.288,-.080,.815),(.015,.016,.026),
              'Skin • soft cheek','hand.'+side,n=12,steps=7)
    tube('Upper leg • '+side,[p(.113,.023,.712),p(.132,.004,.571),p(.145,-.01,.441)],
         [.105,.099,.086],'Clothing • espresso','thigh.'+side,n=13)
    tube('Lower leg • '+side,[p(.145,-.01,.485),p(.150,.003,.297),p(.159,.008,.161)],
         [.081,.071,.076],'Boot • chestnut','shin.'+side,n=13)
    tube('Boot rolled paper top • '+side,[p(.150,.002,.320),p(.150,.006,.277)],
         [.083,.089],'Boot • turned cuff','shin.'+side,n=12)
    # A closed boot sole has a small horizontal face exactly at ground Z=.018.
    bottom = [(-.080,.056),(.065,.055),(.092,-.027),(.087,-.155),(.045,-.213),(-.028,-.225),(-.088,-.183),(-.096,-.052)]
    if s < 0:
        bottom = [(-x,y) for x,y in reversed(bottom)]
    verts = []
    for z, dx, dy, bias in [(.018,1,.99,0),(.056,1.00,1.0,0),(.112,.88,.83,.010),(.181,.58,.43,.048)]:
        for x,y in bottom:
            verts.append((.164*s+x*dx*.84,y*dy*.86+bias,z+.014*max(0,-y/.225)*(z/.181)))
    # bottom contour is clockwise from above; orient sides with recalc.
    faces = [tuple(range(8))]
    idx = [1]
    for j in range(3):
        for i in range(8):
            a=j*8+i;b=j*8+(i+1)%8
            faces.append((b,a,a+8,b+8))
            idx.append(1 if j==0 else 0)
    faces.append(tuple(reversed(range(24,32))));idx.append(0)
    mesh('Boot • grounded layered sole '+side,verts,faces,['Boot • chestnut','Boot • sole'],
         'foot.'+side,indices=idx,bevel=.014)
    tube('Boot upper band • '+side,[p(.108,-.125,.107),p(.159,-.154,.119),p(.226,-.122,.104)],
         [.008,.009,.007],'Boot • turned cuff','foot.'+side,n=6)

# Hood is a genuine open-waterproof paper shell wrapping around the skull.
HEAD='head.LOOK'
def hoodpos(theta, a, expand=0):
    sin, cos = math.sin, math.cos
    dx, dy, dz = sin(theta)*sin(a), -cos(theta), sin(theta)*cos(a)
    z = 1.720 + (.426+expand)*dz + .033*max(0,dz)**2
    # Peak travels toward BACK of hood for a recognizably folded side/back silhouette.
    peak = max(0,dy)**1.65 * max(0,dz+.36)**1.8
    y = -.019 + (.436+expand)*dy + .17*peak
    x = (.461+expand)*dx*(1 - .10*max(0,-dz)**1.5)
    return (x,y,z)

def aperture(a):
    return q(51.3 + 13.5*max(0,math.cos(a)) + 2.5*abs(math.sin(a)) - 8.5*max(0,-math.cos(a)))

N=24
rows=[0,.076,.17,.29,.43,.58,.72,.84,.93,.975]
hood=[]
for j,t in enumerate(rows):
    for i in range(N):
        a=math.tau*i/N
        theta=aperture(a)*(1-t) + math.pi*t
        hood.append(hoodpos(theta,a))
hood.append((0,.436-.019,1.720))
faces=[];idx=[]
for j in range(len(rows)-1):
    for i in range(N):
        ni=(i+1)%N
        faces.append((j*N+i,(j+1)*N+i,(j+1)*N+ni,j*N+ni))
        # Broader dyed paper facets, not artificial striping.
        idx.append(1 if i in (21,22,23,0,1,2) and j<7 else 2 if i in (9,10,11,12,13,14) and j<8 else 0)
for i in range(N):
    faces.append(((len(rows)-1)*N+i,len(hood)-1,(len(rows)-1)*N+(i+1)%N))
    idx.append(0)
mesh('Hood • open sculpted wrap',hood,faces,['Hood • jade outer','Hood • tide fold',
     'Hood • dark underfold','Hood • deep liner'],HEAD,indices=idx,thickness=.041,smooth=True,bevel=.004)
lip=[hoodpos(aperture(a),a, .001) for a in [math.tau*i/(N*2) for i in range(N*2+1)]]
tube('Hood • narrow deckled binding',lip,[.007+.0012*math.cos(math.tau*i/(N*2)) for i in range(N*2+1)],
     'Hood • deckled lip',HEAD,n=7)
# Distinct folded note on the back. Polygonal crease is legible on the S/E and back frames.
foldverts=[(-.275,.178,1.970),(-.047,.422,1.991),(-.155,.716,1.927),(-.309,.541,1.808),
           (-.236,.316,1.793),(-.070,.417,1.880)]
mesh('Hood • pointed paper back fold',foldverts,[(0,1,2,5),(0,5,4),(2,3,4,5),(0,4,3)],
     ['Hood • tide fold','Hood • jade outer','Hood • dark underfold'],
     HEAD,indices=[0,1,2,2],thickness=.021,bevel=.014)
seam=[hoodpos(aperture(0)*(1-t)+math.pi*t,0,.003) for t in (.08,.16,.24,.34,.45,.56,.67,.76)]
tube('Hood • crown crease',seam,[.005,.006,.006,.005,.005,.004,.003,.002],'Hood • deckled lip',HEAD,n=6)

# Face has asymmetric laid paper bangs and embedded eyes. No mirrored paint.
F_CENTER,F_RAD=(0,-.181,1.680),(.326,.233,.352)
ellipsoid('Face • paper cheek volume',F_CENTER,F_RAD,'Skin • peach card',HEAD,n=32,steps=22)
def facepos(x,z,alt=0):
    fx,fy,fz=F_CENTER
    a,b,c=F_RAD
    y=fy-b*math.sqrt(max(.006,1-((x-fx)/a)**2-((z-fz)/c)**2))-alt
    return (x,y,z)

for s, eye_z in [(-1,1.690),(1,1.685)]:
    x=s*.153;pos=Vector(facepos(x,eye_z,.003))
    normal=Vector((pos.x / F_RAD[0]**2, (pos.y-F_CENTER[1])/F_RAD[1]**2,
                   (pos.z-F_CENTER[2])/F_RAD[2]**2)).normalized()
    ax=Vector((0,0,1)).cross(normal).normalized()
    az=ax.cross(-normal).normalized()
    axes=(ax,-normal,az)
    ellipsoid(f'Face • inlaid {"L" if s>0 else "R"} eye',pos,(.023,.009,.041),'Eye • roasted coffee',HEAD,
              axes,n=18,steps=10)
    gl=pos + normal*.009 + ax*(-.009) + az*.013
    ellipsoid(f'Face • {"L" if s>0 else "R"} eye glint',gl,(.005,.003,.006),'Eye • glint',HEAD,axes,n=10,steps=6)
    xp=s*.182
    brow=[facepos(xp+.025*d,1.762+.009*(1-abs(d)),.006) for d in (-1,-.5,0,.5,1)]
    tube(f'Face • {"L" if s>0 else "R"} brow',brow,
         [.004,.005,.006,.005,.003],'Hair • warm side',HEAD,n=6)
ellipsoid('Face • beveled button of nose',(.006,-.412,1.628),(.027,.024,.023),'Skin • soft cheek',HEAD,n=20,steps=13)
smile=[facepos(x,z,.006) for x,z in [(-.034,1.566),(-.017,1.560),(.011,1.560),(.032,1.566)]]
tube('Face • tiny quiet smile',smile,[.003,.004,.004,.002],'Mouth • sepia ink',HEAD,n=6)
# Sweep fringe separately from rear lining to retain accurate self-occlusion.
ellipsoid('Hair • walnut crown cap',(0,-.177,1.895),(.332,.206,.203),'Hair • dark walnut',HEAD,n=28,steps=18)
def bang(name, cols, mat, skew=.0):
    vs=[]
    for x,zbot,ztop in cols:
        for k in range(4):
            t=k/3
            px=x+skew*t
            z=zbot*(1-t)+ztop*t
            vs.append(facepos(px,z,.022+.026*math.sin(math.pi*t)))
    fs=[]
    for a in range(len(cols)-1):
        for j in range(3):
            i=a*4+j;fs.append((i,i+4,i+5,i+1))
    mesh(name,vs,fs,[mat],HEAD,thickness=.020,bevel=.006,smooth=True)
bang('Hair • long swept lock',[(-.318,1.729,1.847),(-.289,1.723,1.925),(-.211,1.748,1.997),
     (-.112,1.801,2.024),(-.011,1.914,2.019),(.091,1.971,2.010)],'Hair • dark walnut',.010)
bang('Hair • inner amber crease',[(-.254,1.754,1.940),(-.183,1.768,1.999),(-.114,1.810,2.005),
     (-.042,1.883,2.018),(.030,1.973,2.025)],'Hair • warm side',-.021)
bang('Hair • short opposite lock',[(.025,1.927,2.000),(.115,1.852,2.015),
     (.197,1.809,1.996),(.278,1.781,1.935),(.318,1.750,1.852)],'Hair • dark walnut',-.016)

# The cape is a skin-weighted double-sided sheet, not an overlay of sprites.
cape_angs=[-143,-129,-116,-102,-88,-74,-60,-45,-30,-14,0,14,30,45,60,74,88,102,116,129,143]
bands = [(1.285,.226,.194,.015),(1.214,.327,.245,.031),(1.049,.377,.322,.095),
         (.860,.419,.405,.134),(.634,.439,.556,.218),(.500,.451,.641,.280)]
verts=[];weights=[]
for j,(z,xr,yr,ybias) in enumerate(bands):
    for i,angle in enumerate(cape_angs):
        a=q(angle)
        side=math.copysign(1,a)
        b=abs(a)
        fold=(.56*math.cos(i*math.pi/2)+.47*math.sin(i*1.81))*max(0,(j-.5)/(len(bands)-1))
        ap=q(angle*(1-.146*max(0,(j-1)/(len(bands)-1))))
        nx=(xr+fold*.040)*math.sin(ap)
        ny=(yr+fold*.090)*math.cos(ap)+ybias
        nz=z+.079*(b/math.pi)**2+.061*fold
        if j==5:
            # Offset scalloped paper cut hem in alternating folded peaks.
            nz += .080 if i%4==1 else .006 if i%4==2 else -.033
            if i in (0, len(cape_angs)-1):
                nz+=.068
        verts.append((nx,ny,nz))
        wing=min(.78,max(0,(b-.45)/1.52))*max(0,(j-1)/4)
        tip='cape.tip.'+('L' if side>0 else 'R')
        central=[
            {'cape.shoulder':1},
            {'cape.shoulder':.91,'cape.drape':.09},
            {'cape.shoulder':.53,'cape.drape':.47},
            {'cape.drape':.87,'cape.hem':.13},
            {'cape.drape':.40,'cape.hem':.60},
            {'cape.drape':.16,'cape.hem':.84},
        ][j]
        weights.append({**{k:v*(1-wing) for k,v in central.items()},tip:wing})
n=len(cape_angs);faces=[];idx=[]
for j in range(len(bands)-1):
    for i in range(n-1):
        a=j*n+i
        faces.append((a,a+1,a+n+1,a+n))
        idx.append([0,0,2,2,0,0,0,1,1,0,0,0,0,2,2,0,0,1,1,0][i])
mesh('Cape • six-lift hand-cut paper broadcloth',verts,faces,
     ['Coat • autumn straw','Coat • ochre fold','Coat • honey buff','Coat • umber liner'],
     'cape.shoulder',indices=idx,thickness=.037,bevel=.007,weights=weights)
# Full cowl across both shoulders, narrow front overlap. Independent weighted
# cape folds are physical occluders for the arms rather than a recolor overlay.
ring_body('Cape • continuous rounded golden yoke',[(1.207,-.012,.305,.212),
          (1.259,-.004,.305,.184),(1.309,-.006,.229,.132),(1.331,-.002,.122,.097)],
          ['Coat • autumn straw'],'chest',18,phase=0,smooth=True,bevel=.006)
for suffix,s in [('R',-1),('L',1)]:
    vs=[(.075*s,-.153,1.297),(.161*s,-.144,1.335),(.265*s,-.045,1.290),
        (.302*s,.068,1.238),(.374*s,.077,1.041),(.421*s,.037,.838),
        (.398*s,-.115,.731),(.315*s,-.202,.681),(.245*s,-.250,.818),
        (.206*s,-.223,1.055),(.141*s,-.185,1.213),(.303*s,-.184,1.058),
        (.360*s,-.169,.862)]
    m=[(0,1,2,10),(2,3,4,11,10),(4,5,12,11),(5,6,7,12),(12,7,8,9,11),(10,11,9)]
    weight=[]
    for x,y,z in vs:
        a=1-max(0,min(1,(z-1.03)/.273))*.87
        weight.append({'chest':1-a,'cape.lapel.'+suffix:a})
    mesh(suffix+' • front cape fold / arm occluder',vs,m,
         ['Coat • autumn straw','Coat • ochre fold','Coat • honey buff','Coat • umber liner'],
         'chest',indices=[0,0,0,1,0,2],thickness=.018,bevel=.010,weights=weight)
ellipsoid('Cape • brass throat clasp',(0,-.181,1.273),(.022,.013,.025),
          'Button • brass','chest',n=14,steps=10)


# Bind-space refined dock proportions; all facial surfaces/lip remain coherent.
# Preserve neck articulation, tighten the hood, and make inner cheeks less puffy.
for obj in SKIN.objects:
    if obj.vertex_groups.get(HEAD):
        for v in obj.data.vertices:
            v.co.x*=.885
            v.co.y*=.923
            v.co.z=1.383+(v.co.z-1.383)*.912
        obj.data.update()


# A local wrap seam bows away from the far cheek as the head swings open.
# A mesh shape control actually moves the outer cap and the lip; it does
# not recolor visible pixels and is zero for the other authored actions.
for name in ('Hood • open sculpted wrap','Hood • narrow deckled binding'):
    hood_local=bpy.data.objects.get(name)
    assert hood_local
    basis=hood_local.shape_key_add(name='Bind paper')
    folded=hood_local.shape_key_add(name='Far rim rolls behind face')
    for v,k in zip(basis.data,folded.data):
        px,py,pz=v.co
        m=min(1,max(0,(px-.015)/.26))
        c=min(1,max(0,(.16-py)/.30))
        z=min(1,max(0,(.33-abs(pz-1.695))/.20))
        w=m*c*z
        k.co.x-=.208*w
        k.co.y+=.135*w
        k.co.z-=.010*w
        # Second and last V4 brim pass. The front-visible cheek rim is
        # extended toward the central face as the opposite lip tucks away.
        # Both sides physically move; don't tune the near mask by recolor.
        near=min(1,max(0,(-px-.018)/.204))*c*c*z
        k.co.x+=.145*near
        k.co.y-=.179*near
        k.co.z+=.007*near
    curve_driver=folded.driver_add('value').driver
    curve_driver.type='SCRIPTED'
    var=curve_driver.variables.new();var.name='fold';var.type='SINGLE_PROP'
    var.targets[0].id=RIG
    var.targets[0].data_path='["hood_fold_v4"]'
    curve_driver.expression='fold'

def bone_attach(obj, name):
    # A real rigid socket attachment, independent of chest/hat skin weighting.
    world = obj.matrix_world.copy()
    for mod in list(obj.modifiers):
        if mod.type == 'ARMATURE':
            obj.modifiers.remove(mod)
    obj.parent = RIG
    obj.parent_type = 'BONE'
    obj.parent_bone = name
    bpy.context.view_layer.update()
    obj.matrix_world=world

def equip(obj, where):
    bone_attach(obj,where)
    obj.hide_render=True
    obj.hide_set(True)

# Editable example accessory meshes are off in the specific dock pose, like the reference.
s='chest'
equip(tube('Umbrella • cherrywood hook',[(.210,.29,.639),(.163,.294,.98),(.076,.287,1.368),
     (.048,.282,1.463),(-.021,.271,1.521),(-.082,.268,1.486),(-.089,.270,1.422)],
     [.017,.018,.023,.029,.028,.024,.024],'Boot • chestnut',s,n=9,col=GEAR),'mount.umbrella')
body=[(.21,.307,.63),(.210,.325,.728),(.148,.333,1.022),(.083,.286,1.394)]
equip(tube('Umbrella • folded warm paper panels',body,[.025,.069,.103,.030],
     'Paper • shell white',s,n=6,col=GEAR),'mount.umbrella')
for dx in [-.054, .008, .058]:
    equip(tube('Umbrella • coral repair seam '+str(dx),[(.205+dx*.43,.375,.728),(.148+dx,.436,1.02),(.09+dx*.35,.327,1.29)],
           [.008,.008,.006],'Umbrella • coral repair',s,n=6,col=GEAR),'mount.umbrella')
equip(ellipsoid('Hat • optional brass paper button',(0,.006,2.192),(.122,.108,.064),
     'Button • brass',HEAD,col=GEAR),'mount.hat')

blade_parts=[]
blade_outline=[(.365,-.146,.865),(.376,-.210,.845),(.385,-.268,.834),
               (.426,-.461,.823),(.397,-.678,.835),(.364,-.717,.844),
               (.337,-.655,.854),(.321,-.419,.863),(.337,-.270,.870),
               (.352,-.440,.880),(.364,-.660,.858)]
for obj in [
    mesh('Blade • moon-card practice sword',blade_outline,[(0,1,2,8),(2,3,4,10,9),(4,5,6,10),(10,6,7,8,9),(8,7,6,5,0)],
         ['Blade • paper moon steel','Blade • folded moon edge'],
         'chest',indices=[0,0,1,1,1],thickness=.010,bevel=.008,col=GEAR),
    tube('Blade • wrapped grip',[(.352,-.111,.868),(.354,-.182,.868),(.365,-.222,.866)],[.016,.022,.023],
         'Boot • chestnut','chest',n=10,col=GEAR),
    tube('Blade • understated guard',[(.317,-.208,.872),(.353,-.211,.876),(.404,-.212,.862)],[.013,.017,.013],
         'Button • brass','chest',n=10,col=GEAR),
]:
    for vertex in obj.data.vertices:
        vertex.co.x=-(vertex.co.x-.027)
        vertex.co.y=-.065+(vertex.co.y+.111)*1.25
        vertex.co.z-=.063
    obj.data.update()
    equip(obj,'mount.hand.R')
    blade_parts.append(obj)

# Scene orientation: Blender -Y is model front / game S (toward camera).
camera_data=bpy.data.cameras.new('Orthographic / locked plate')
CAM=bpy.data.objects.new('Orthographic / aim (0, 0, 1.08)',camera_data)
STAGE.objects.link(CAM)
CAM.location=(0,-7,5.62)
CAM.rotation_euler=(Vector((0,0,1.08))-CAM.location).to_track_quat('-Z','Y').to_euler()
camera_data.type='ORTHO'
camera_data.ortho_scale=2.90
camera_data.lens=48
scene.camera=CAM

def lamp(name, position, color, power, size):
    d=bpy.data.lights.new(name,'AREA')
    d.color=color; d.energy=power; d.shape='DISK'; d.size=size
    o=bpy.data.objects.new(name,d)
    STAGE.objects.link(o);o.location=position
    o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
lamp('Warm broad papercraft key',(-3.7,-4.4,6.4),(1.0,.883,.723),435,3.5)
lamp('Cool sea fill',(3.3,-2.6,3.2),(.71,.86,1),108,3.8)
lamp('Sky edge',(1.9,3.1,5.3),(1,.899,.72),295,3.0)

# Note: clip dials below are authored from visual inspection, not measured 3D angles.
# The exact index is the source's sample number, 10 Hz, no artificial intermediate source frames.
KEYS={
    # f: torso delta, head delta, look pitch, shoulder roll, wind, near follow-through, heel lift
     0:( 0,-3, 0, 0, .42, 0, 0),
     3:( 0,-2,-1, 1, .37, 1, 0),
     7:( 3, 0,-2, 0,-.12, 1, 0),
     9:( 2,-4,-2,-1,-.27, 0, 0),
    11:(-7,-8,-.5, -2, .08,-5, .6),
    13:(-15,-11, 1,-3, .63,-8, 1.75),
    15:(-16,-13, 0,-2, .79,-9, 1.60),
    17:(-13,-11,-2,-1, .64,-8, 1.15),
    19:(-7,-7,-1, 0, .32,-5,.3),
    21:( 0,-3,-1, .5, .01,-1,0),
    23:( 2, 0,-1, 1, -.14,1,0),
    25:( 1,-1,-.4, .8,.09,0,0),
    27:( 0,-3,.4, .5,.41,0,0),
    29:( 0,-3,0, 0,.42,0,0)
}
DIRS = [('S',0),('SE',45),('E',90),('NE',135),('N',180),('NW',225),('W',270),('SW',315)]

def curve(f, j):
    ticks=list(KEYS)
    for a,b in zip(ticks,ticks[1:]):
        if a<=f<=b:
            t=(f-a)/(b-a)
            s=t*t*(3-2*t)
            return KEYS[a][j]*(1-s)+KEYS[b][j]*s
    return KEYS[ticks[-1]][j]

# Once calibrated, carry a fixed source plate ground anchor, both clips.
DOCK_WRIST={0:(392,264),4:(391,264),7:(392,267),9:(392,265),12:(392,263),13:(393,265),
            14:(394,266),15:(395,268),16:(395,269),18:(394,265),23:(392,266),28:(393,266),29:(392,264)}
def wr_goal(f):
    kk=list(DOCK_WRIST)
    for a,b in zip(kk,kk[1:]):
        if a <= f <= b:
            return [u+(v-u)*(f-a)/(b-a) for u,v in zip(DOCK_WRIST[a],DOCK_WRIST[b])]
    return DOCK_WRIST[kk[-1]]

B=RIG.pose.bones
def rotation(name,yaw=0,pitch=0,roll=0):
    pb=B[name]
    pb.rotation_mode='QUATERNION'
    # Map scene-rest axes into each bone's rest basis; local Y/Z are not
    # assumed to be consistent between shoulder, cape and leg bones.
    inv=pb.bone.matrix_local.to_quaternion().inverted()
    rot=Quaternion(Vector((0,0,1)),q(yaw)) @ Quaternion(Vector((1,0,0)),q(pitch)) @ Quaternion(Vector((0,1,0)),q(roll))
    pb.rotation_quaternion=inv @ rot @ inv.inverted()

def reset():
    RIG['hood_fold_v4']=0.0
    for pb in B:
        pb.rotation_quaternion=(1,0,0,0)
        pb.location=(0,0,0)
        pb.scale=(1,1,1)

def stagger():
    # One boot is fractionally forward; same split for the whole clip.
    for side,delta in (('L',-.061),('R',.048)):
        b=B['thigh.'+side]
        b.location=b.bone.matrix_local.to_quaternion().inverted() @ Vector((0,delta,0))

def dock_flow(f):
    # Tension gradually arrives from the same wind side. The weighted
    # lower drape and near tip move at different phases.
    gust=(0,0,0,0,0,0,0,0,0,0,.06,.29,.79,1,1,.88,.67,.48,.32,.19,.08,0,0,0,0,0,0,0,0,0)[f]
    fold=(0,0,0,0,0,0,0,0,0,0,.12,.20,.44,.63,.76,.86,.95,.85,.70,.48,.19,0,0,0,0,0,0,0,0,0)[f]
    return gust,fold

def turn_pose(f, offset=0.0):
    reset()
    torso,head,pitch,roll,wind, follow, heel = (curve(f,i) for i in range(7))
    rotation('hips.YAW',yaw=68+offset)
    stagger()
    # Hip/front sole transforms do not drift as the torso follows the head.
    rotation('spine',yaw=torso*.72,pitch=-.5,roll=roll*.38)
    rotation('chest',yaw=torso*.28,pitch=-1,roll=roll*.62)
    rotation('head.LOOK',yaw=head+2*min(1,-torso/14) if torso<0 else head,pitch=pitch-1,roll=-roll*.53)
    rotation('cape.shoulder',yaw=wind*4,pitch=-4+wind*5,roll=-wind*3)
    rotation('cape.drape',yaw=wind*7,pitch=-9+wind*15,roll=-wind*3)
    rotation('cape.hem',yaw=wind*6,pitch=-8+wind*5,roll=wind*2)
    rotation('cape.tip.L',yaw=wind*3,roll=wind*3,pitch=-4+wind*4)
    rotation('cape.tip.R',yaw=-wind*6,roll=-wind*4,pitch=-7+wind*8)
    reveal=max(0,min(1,-torso/15))
    rotation('cape.lapel.R',yaw=3-27*reveal,pitch=-1+5*reveal,roll=2+5*reveal)
    rotation('cape.lapel.L',yaw=-2+18*reveal,pitch=-2+4*reveal,roll=-1-4*reveal)
    rotation('upper_arm.L',pitch=-1+2*reveal,roll=3+6*reveal)
    rotation('upper_arm.R',pitch=1-follow*.24,roll=-4-abs(follow)*.28)
    rotation('forearm.L',pitch=-4+3*reveal,roll=-1+2*reveal)
    rotation('forearm.R',pitch=-2+follow*.17,roll=1)
    rotation('foot.L',pitch=-heel*.65)
    gust,fold=dock_flow(f)
    RIG['hood_fold_v4']=float(fold)
    windbasis=Quaternion(Vector((0,0,1)),q(torso+68+offset))
    bpy.context.view_layer.update()
    shift_world('cape.drape',windbasis@Vector((-.052*gust,.156*gust,.080*gust)))
    bpy.context.view_layer.update()
    shift_world('cape.hem',windbasis@Vector((-.020*gust,.054*gust,.035*gust)))
    bpy.context.view_layer.update()
    shift_world('cape.tip.R',windbasis@Vector((-.040*gust,.041*gust,.012*gust)))
    bpy.context.view_layer.update()
    # Far sleeve continues downward through the collar. Fit nearest plausible
    # 3-D wrist to the manually exposed 2-D one, with exact per-clip projection.
    B['upper_arm.L'].scale=(.94,1.56,.94)
    B['forearm.L'].scale=(.91,1.55,.91)
    bpy.context.view_layer.update()
    shift_world('upper_arm.L',Vector((.081,.001,-.026)))
    bpy.context.view_layer.update()
    pivot=(367.4171,289.6633)
    measured=wr_goal(f)
    wp=Vector(B['upper_arm.L'].head)
    targetx=(measured[0]-pivot[0])/48.62
    targety=(measured[1]-pivot[1])/48.62
    wrist=wp+Vector((targetx-wp.x,0,0)) + DOW*(targety-DOW.dot(wp)) + DEPTH*(-.017)
    ww=chain('upper_arm.L','forearm.L',wrist,(.15,-.04,-1))
    rotation('hand.L',pitch=-7)
    return {'capeGustV4':gust,'hoodFoldV4':fold,'farWristFitWU':ww,'hipsYawDeg':68+offset,'torsoYawDeg':round(torso+68+offset,4),'headYawDeg':round(head+torso+68+offset,4),
            'wind':round(wind,5)}

def direction_pose(yaw):
    reset()
    rotation('hips.YAW',yaw=yaw)
    stagger()
    rotation('spine',pitch=-.5)
    rotation('chest',pitch=-1)
    rotation('upper_arm.L',pitch=-2,roll=3)
    rotation('upper_arm.R',pitch=1,roll=-5)
    rotation('forearm.L',pitch=-7)
    rotation('forearm.R',pitch=-4)
    rotation('cape.shoulder',pitch=1)
    rotation('cape.drape',pitch=6)
    return {'hipsYawDeg':yaw,'torsoYawDeg':yaw,'headYawDeg':yaw,'wind':0.0}

def key_bound_pose(frame):
    RIG.keyframe_insert(data_path='["hood_fold_v4"]',frame=frame,group='Paper hood')
    for pb in B:
        if pb.name.startswith(('root.','anchor.','mount.')):
            continue
        pb.keyframe_insert('rotation_quaternion',frame=frame,group=pb.name)
        if pb.name.startswith(('thigh.','hips.','spine','chest','head.LOOK','upper_arm.','cape.')):
            pb.keyframe_insert('location',frame=frame,group=pb.name)
        if pb.name in ('head.LOOK','cape.shoulder','hips.YAW') or pb.name.startswith(('thigh.','shin.','upper_arm.','forearm.')):
            pb.keyframe_insert('scale',frame=frame,group=pb.name)

def action(name, pairs, fn):
    RIG.animation_data_create()
    RIG.animation_data.action=bpy.data.actions.new(name)
    out=[]
    for number,item in pairs:
        out.append(fn(item))
        key_bound_pose(number)
    act=RIG.animation_data.action
    act.use_fake_user=True
    for channel in act.fcurves:
        for key in channel.keyframe_points:
            key.interpolation='LINEAR'
    RIG.animation_data.action=None
    return act,out

def set_pos_world_axes(name,v):
    pb=B[name]
    pb.location=pb.bone.matrix_local.to_3x3().inverted() @ Vector(v)

def shift_world(name,dxyz):
    pb=B[name]
    qB=pb.bone.matrix_local.to_quaternion()
    if pb.parent:
        qB=pb.parent.matrix.to_quaternion() @ pb.parent.bone.matrix_local.to_quaternion().inverted() @ qB
    pb.location += qB.inverted()@Vector(dxyz)

def orient(name,target):
    # Rotate the real bone; vector is in the fixed model world, not sprite space.
    pb=B[name]
    old=pb.matrix.to_quaternion()
    delta=(old @ Vector((0,1,0))).rotation_difference(Vector(target).normalized())
    pb.rotation_quaternion=pb.rotation_quaternion @ old.inverted() @ delta @ old

def force_world(name,want):
    pb=B[name]
    old=pb.matrix.to_quaternion()
    pb.rotation_quaternion=pb.rotation_quaternion @ old.inverted() @ want

def chain(upper,lower,target,bend_direction):
    A=Vector(B[upper].head)
    D=Vector(target)-A
    if D.length<1e-4:D=Vector((0,0,-.001))
    axis=D.normalized()
    l1=(B[upper].tail-B[upper].head).length
    l2=(B[lower].tail-B[lower].head).length
    dist=max(abs(l1-l2)+.002,min(l1+l2-.005,D.length))
    guess=Vector(bend_direction)-axis*axis.dot(bend_direction)
    if guess.length<1e-3:guess=Vector((0,1,0))-axis*axis.y
    bend=guess.normalized()
    along=(l1*l1-l2*l2+dist*dist)/(2*dist)
    mid=A+axis*along+bend*math.sqrt(max(0,l1*l1-along*along))
    dest=A+axis*dist
    orient(upper,mid-A)
    bpy.context.view_layer.update()
    orient(lower,dest-B[lower].head)
    bpy.context.view_layer.update()
    return round((dest-Vector(target)).length,4)

# Fixed 2.5D projection, e=32.97°. Placement is later registered to H/sole
# with an independent, single scale solve against the source plate, not per frame.
ARENA_FIT_WUPX=41
ELEV=q(32.96629)
DOW=Vector((0,-math.sin(ELEV),-math.cos(ELEV)))
DEPTH=Vector((0,math.cos(ELEV),-math.sin(ELEV)))

def battle(i):
    row=arena_pose_table[i]
    apply_arena(row, reset, rotation)
    dx,dy=row['headTweakPlatePx']
    hx=row['leanX']+max(-.15,min(.15,dx*.43/41))
    hy= -.164 if i==16 else -.102 if i==17 else 0
    # The unfolding spine and longer set of arena limbs gives a higher
    # standing head without shifting the actor's fixed screen origin.
    hiprise={12:.012,13:.043,14:.125,15:.122,16:.113,17:.116,18:.053,19:.017}.get(i,0)
    axial={13:(.018,.007),14:(.036,.046),15:(.032,.039),16:(.038,.039),17:(.033,.030),18:(.021,.011)}.get(i,(0,0))
    basez=-row['pelvisDrop']+hiprise
    if i==22:
        hx-=.014
        hy=-.055
        basez-=.054
    if i==28:
        hy=-.025
    hx+= {26:-.018,27:-.063,28:-.020,29:.035}.get(i,0)
    set_pos_world_axes('hips.YAW',(hx,hy,basez))
    bpy.context.view_layer.update()
    shift_world('spine',Vector((max(-.087,min(.087,dx*.27/41)),0,axial[0]))+DOW*max(-.085,min(.085,dy*.38/41)))
    bpy.context.view_layer.update()
    shift_world('head.LOOK',Vector((0,0,axial[1])))
    B['head.LOOK'].scale=(.765,.787,.774)
    B['cape.shoulder'].scale=(.74,.90,.74)
    for side in ('R','L'):
        # Arena silhouette has the same limb length on all 30 samples,
        # not a per-frame rubber stretch. Decoupled lower-bone scaling.
        B['thigh.'+side].scale=(.80,1.40,.80)
        B['shin.'+side].scale=(.79,1.34,.79)
    bpy.context.view_layer.update()
    body=Quaternion(Vector((0,0,1)),q(row['yaw']))
    front=body@Vector((0,-1,0))
    rX,rY,lX,lY,rZ,lZ=row['feet']
    error={}
    goals=[]
    for side,dx,dy,z in [('R',rX,rY,rZ),('L',lX,lY,lZ)]:
        foot='foot.'+side; anchor='anchor.sole.'+side
        pitch=6+180*z if z>.02 else 0
        angle=body@Quaternion(Vector((1,0,0)),q(pitch))
        wish=Vector((dx/ARENA_FIT_WUPX,-dy/(ARENA_FIT_WUPX*math.sin(ELEV)),z+.025))
        bvector=B[anchor].bone.head_local-B[foot].bone.head_local
        ank=wish-angle@bvector
        goals.append((side,z,angle,ank,wish))
    # Place support sole first. The swing limb follows its target only within
    # reach; residual from the inferred toe at the edge of the silhouette kept.
    correction=0
    for side,z,angle,ank,wish in goals:
        hip=B['thigh.'+side].head
        lim1=(B['thigh.'+side].tail-hip).length
        lim2=(B['shin.'+side].tail-B['shin.'+side].head).length
        h=math.hypot(ank.x-hip.x,ank.y-hip.y)
        reach=lim1+lim2-.008
        slack=max(0,reach*reach-h*h)
        dz=hip.z-ank.z-math.sqrt(slack)
        if z<.026:
            correction=max(correction,min(.112,dz))
    if correction>0:
        set_pos_world_axes('hips.YAW',(hx,hy,basez-correction))
        bpy.context.view_layer.update()
    for side,z,angle,ank,wish in goals:
        foot='foot.'+side; anchor='anchor.sole.'+side
        bend=front
        if i==22 and side=='R':
            bend=front*.48+Vector((0,.29,.68))
        if i==22 and side=='L':
            bend=front*.90+Vector((-.18,-.16,.021))
        if side=='L' and 26<=i<=29:
            # Evidence is a dark turn in the front leg, not the exact
            # source knee position. Guide the bending plane with a gentle arc.
            left_k={26:.35,27:1.05,28:.50,29:.22}[i]
            bend=front*.40+Vector((-left_k,.15,.025))
        if side=='R' and 27<=i<=29:
            right_k={27:.35,28:.67,29:1.08}[i]
            bend=front*.39+Vector((right_k,-.16,.07))
        e=chain('thigh.'+side,'shin.'+side,ank,bend)
        force_world(foot,angle@B[foot].bone.matrix_local.to_quaternion())
        bpy.context.view_layer.update()
        error[anchor]=round((B[anchor].head-wish).length,5)
    if 26<=i<=29:
        left_shift={26:.022,27:.054,28:.037,29:.013}[i]
        right_shift={26:.010,27:.028,28:.041,29:.063}[i]
        # Bend shoulders from actual attachment stations. All weapon angles
        # remain authored in V3; this is not a newly 'recovered' source blade.
        shift_world('upper_arm.L',Vector((-left_shift,-.012,-left_shift*.65)))
        bpy.context.view_layer.update()
        shift_world('upper_arm.R',Vector((right_shift,-.011,-right_shift*.40)))
        bpy.context.view_layer.update()
    rx,rz,lx,lz,blade=row['wrist']
    for side,x,z in [('R',rx,rz),('L',lx,lz)]:
        # A depth regularizer keeps occluded wrists near their own side instead
        # of simply drawing stretched forearms to every proposed image point.
        b=B['upper_arm.'+side].head
        wrist=Vector((x/ARENA_FIT_WUPX,b.y-(.12 if side=='R' else .20),z))
        if i==28 and side=='R':
            wrist.y-=.044
            wrist.z-=.030
        lateral=body@Vector((-1 if side=='R' else 1,0,-.38))
        error['wrist.'+side]=chain('upper_arm.'+side,'forearm.'+side,wrist,lateral)
    # Blade is a rigid, genuinely attached mesh. Project its rest grip-to-tip
    # axis to the requested arc; while hidden behind effects this is authored.
    hand=B['hand.R']
    rotmat=hand.matrix.to_quaternion()
    grip=Vector((-.329,-.110,.798))
    tip=Vector((-.337,-.822,.781))
    ref=(tip-grip).normalized()
    current=rotmat@hand.bone.matrix_local.to_quaternion().inverted()@ref
    th=q(blade)
    want=(Vector((math.cos(th),0,0))+DOW*math.sin(th)+DEPTH*(.20 if i<26 else -.10)).normalized()
    delta=current.rotation_difference(want)
    hand.rotation_quaternion=hand.rotation_quaternion @ rotmat.inverted() @ delta @ rotmat
    bpy.context.view_layer.update()
    return {'hipsYawDeg':row['yaw'], 'torsoYawDeg':row['yaw']+row['twist'],
            'headYawDeg':row['yaw']+row['twist']+row['head'],
            'wind':row['wind'],'motion':{
                'phase':row['phase'],'referenceFootPx':row['foot'],
                'sourceFootKind':row['note'],'ikResidualWU':error,
                'bladeProjectionDeg':blade,'handTargetPlateXOffset':[rx,lx],
                'intendedFootTargetPlateOffsets':row['feet'],'pelvisSupportCorrectionWU':round(correction,5),'uncoilPelvisRiseWU':hiprise,'neckSpineRiseWU':axial}}
track, turn = action('Courier — Dock turn (30 × 100 ms)',enumerate(range(30),1),turn_pose)
idle, atlas = action('Courier — Eight facing holds (40…47)',
                     enumerate((yaw for _,yaw in DIRS),40),direction_pose)
arena_action, arena=action('Courier — Arena dodge return slash (60…89)',
                       enumerate(range(30),60),battle)
for act, markers in [
    (track, [(1,'ready'),(8,'side / F07'),(15,'reveal / F14'),(24,'return / F23'),(30,'closing')]),
    (arena_action,[(60,'ready'),(68,'coil / F08'),(69,'outbound'),(76,'plant'),(79,'return dash'),(86,'sweep'),(89,'last frame')]),
]:
    for number,label in markers:
        act.pose_markers.new(label).frame=number
RIG.animation_data.action=track
scene.frame_set(15)
RIG['asset'] = 'ripple-island/hero/courier'
RIG['look_clip'] = 'Frame 1 starts frame index F00; frame 15 corresponds to F14; 10Hz; authored independent original geometry.'
RIG['sockets'] = 'mount.hat, mount.hand.L, mount.hand.R, mount.umbrella; anchor.sole.L/R; root.GROUND'
RIG['arena_clip'] = 'Choose action Courier — Arena dodge return slash (60…89); unhide optional Blade meshes for sword. Screen route lives in atlas metadata, not in the Blender root.'
RIG['forward'] = '-Y render / game South; +Z up; source foot anchor world origin'
for number,label in [(1,'F00 / ready'),(8,'F07 / side-facing'),(15,'F14 / turn toward camera'),
                     (24,'F23 / return'),(30,'F29 / loop')]:
    scene.timeline_markers.new(label,frame=number)
# Give saved file a readable Pose Mode edit entry without forcing real-time render.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            wall=area.spaces.active
            wall.region_3d.view_perspective='CAMERA'
            wall.shading.type='SOLID'
            wall.shading.color_type='MATERIAL'
            wall.overlay.show_floor=False
for ob in bpy.context.selected_objects:
    ob.select_set(False)
bpy.context.view_layer.objects.active=RIG
if not A.preview:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/source/hero/tide-courier.blend'),compress=True)
if A.source_only:
    assert not A.preview, '--preview and --source-only are mutually exclusive'
    sys.exit(0)

def screen_point(p):
    v=world_to_camera_view(scene,CAM,Vector(p))
    return [round(v.x*A.size,5),round((1-v.y)*A.size,5)]

names=('root.GROUND','anchor.sole.L','anchor.sole.R','mount.hat','mount.umbrella','mount.hand.L','mount.hand.R')
def feature_points():
    deps=bpy.context.evaluated_depsgraph_get()
    results={}
    for name in ('Hood • open sculpted wrap','Hood • pointed paper back fold','Cape • six-lift hand-cut paper broadcloth',
                 'Forearm sleeve • L','Paper mitten • L','Boot • grounded layered sole L','Boot • grounded layered sole R','Blade • moon-card practice sword'):
        ob=bpy.data.objects.get(name)
        if ob is None or ob.hide_render:
            continue
        ev=ob.evaluated_get(deps)
        me=ev.to_mesh()
        pts=[screen_point(ev.matrix_world@v.co) for v in me.vertices]
        ev.to_mesh_clear()
        results[name]={'bbox':[round(fn(p[k] for p in pts),4) for fn,k in ((min,0),(min,1),(max,0),(max,1))]}
    results['Joint markers']={n:screen_point(RIG.matrix_world@B[n].head) for n in ('head.LOOK','chest','hips.YAW','forearm.L','forearm.R','hand.L','hand.R','shin.L','shin.R','upper_arm.L','upper_arm.R')}
    results['World joint heights']={n:round((RIG.matrix_world@B[n].head).z,5) for n in ('root.GROUND','hips.YAW','spine','chest','head.LOOK','upper_arm.L','upper_arm.R','hand.L','hand.R')}
    return results

def render(kind, idx, actual_frame, values, direction=None):
    scene.frame_set(actual_frame)
    name = f'{kind}_{idx:02d}.png'
    scene.render.filepath = str(FRAMES/name)
    meta = dict(values,frame=idx,sourceBlenderFrame=actual_frame,file=name,anchors={
        n:screen_point(RIG.matrix_world@B[n].head) for n in names},
        worldSoles={n: [round(x,6) for x in (RIG.matrix_world@B[n].head)]
                    for n in ('anchor.sole.L','anchor.sole.R')})
    if direction: meta['direction']=direction
    meta['features']=feature_points()
    bpy.ops.render.render(write_still=True)
    print('RIPPLE_RENDER',kind,idx,flush=True)
    return meta

def enable_arena_look():
    for obj in blade_parts:
        obj.hide_render=False
        obj.hide_set(False)
    # This render-only variant mirrors the reference's blue cloak.
    # The editable file retains the golden dock default with both variant swatches.
    outer=M['Arena cape • sea outer']
    liner=M['Arena cape • dark roll']
    for obj in SKIN.objects:
        for slot in obj.material_slots:
            old=slot.material.name if slot.material else ''
            if old.startswith('Coat • ') and 'Folded cuff' not in obj.name:
                slot.material=liner if any(x in old for x in ('liner','ochre')) else outer
            elif obj.name.startswith(('Sleeve','Forearm','Elbow','Folded cuff')):
                slot.material=M['Arena • rust leather sleeve']
            elif obj.name.startswith(('Upper leg','Lower leg','Boot rolled','01 • Under')):
                slot.material=M['Arena • charcoal trouser']
            elif obj.name.startswith(('Boot •','Boot upper')):
                slot.material=M['Arena • slate shoe']
            elif any(x in obj.name for x in ('02 • Skirt','03 • Shoulder tunic','06 • Front trim')):
                slot.material=M['Arena • chest wrap']

render_meta={'size':A.size,'orthoScale':camera_data.ortho_scale,
             'elevationDeg':round(math.degrees(math.atan2(5.62-1.08,7)),5),
             'samples':A.samples,'fps':10,'turn':[],'directions':[],'arena':[]}
if A.preview:
    for i in (0,7,14,23):
        render_meta['turn'].append(render('turn',i,i+1,turn[i]))
    RIG.animation_data.action=idle
    for i in (0,2,4):
        render_meta['directions'].append(render('dir',i,40+i,atlas[i],DIRS[i][0]))
    enable_arena_look()
    RIG.animation_data.action=arena_action
    for i in (0,9,11,14,15,16,17,19,22,25,26,27,28,29):
        render_meta['arena'].append(render('arena',i,60+i,arena[i]))
else:
    if A.group!='all':
        old_path=FRAMES/'raw-anchors.json'
        assert old_path.exists(),'Group builds require one full baseline with the same render settings'
        previous=json.loads(old_path.read_text())
        assert (previous['size'],previous['samples'])==(A.size,A.samples)
        for name in ('turn','directions','arena'):
            if name!=A.group:render_meta[name]=previous[name]
    if A.group in ('turn','all'):
        for i in range(30):
            render_meta['turn'].append(render('turn',i,i+1,turn[i]))
    if A.group=='all':
        RIG.animation_data.action=idle
        for i,(d,_) in enumerate(DIRS):
            render_meta['directions'].append(render('dir',i,40+i,atlas[i],d))
    if A.group in ('arena','all'):
        enable_arena_look()
        RIG.animation_data.action=arena_action
        for i in range(30):
            render_meta['arena'].append(render('arena',i,60+i,arena[i]))
(FRAMES/'raw-anchors.json').write_text(json.dumps(render_meta,indent=2)+'\n',encoding='utf-8')
