"""Inspect the actual saved .blend: blender -b assets/source/hero/tide-courier.blend --python-exit-code 1 --python tools/rig/verify_blend.py"""
import json
import math

import bpy
from mathutils import Vector

scene=bpy.context.scene
rig=bpy.data.objects.get('Courier / edit or pose me')
assert rig and rig.type=='ARMATURE'
assert len(rig.data.bones)==30
names={b.name for b in rig.data.bones}
anchors={'root.GROUND','anchor.sole.L','anchor.sole.R','mount.hat','mount.hand.L','mount.hand.R','mount.umbrella'}
assert anchors < names
assert all(not rig.data.bones[n].use_deform for n in anchors)
assert rig.data.bones['mount.hat'].parent.name=='head.LOOK'
assert rig.data.bones['mount.umbrella'].parent.name=='chest'
Meshes=[o for o in bpy.data.objects if o.type=='MESH']
skinned=[o for o in Meshes if any(m.type=='ARMATURE' and m.object==rig for m in o.modifiers)]
sockets=[o for o in Meshes if o.parent_type=='BONE' and o.parent==rig]
assert len(skinned)>30 and len(sockets)>=5
for obj in skinned:
    assert all(vert.groups and math.isclose(sum(g.weight for g in vert.groups),1.,abs_tol=1e-6)
               for vert in obj.data.vertices),obj.name
cape=next(obj for obj in skinned if obj.name.startswith('Cape • six-lift'))
assert len(cape.vertex_groups)==5
assert any(len(v.groups)>=3 for v in cape.data.vertices)
act=[v for v in bpy.data.actions if 'Dock turn' in v.name]
assert len(act)==1
assert tuple(act[0].frame_range)==(1,30)
rig.animation_data.action=act[0]
assert scene.render.fps==10 and scene.camera.data.type=='ORTHO' and scene.render.film_transparent
keyhood=[]
solesteps=[]
for n in range(1,31):
    scene.frame_set(n)
    directions=(rig.pose.bones['head.LOOK'].matrix @ rig.pose.bones['head.LOOK'].bone.matrix_local.inverted()).to_quaternion()@Vector((0,-1,0))
    keyhood.append(math.degrees(math.atan2(directions.x,-directions.y)))
    solesteps.append({name:tuple(rig.matrix_world@rig.pose.bones[name].head) for name in ['root.GROUND','anchor.sole.L','anchor.sole.R']})
yaw=[round(keyhood[n],3) for n in (7,14,23)]
assert yaw[0]-yaw[1]>23 and yaw[2]-yaw[1]>23,yaw
eps=max(math.dist(row['root.GROUND'],solesteps[0]['root.GROUND']) for row in solesteps)
fixed=max(math.dist(row['anchor.sole.R'],solesteps[0]['anchor.sole.R']) for row in solesteps)
free=max(math.dist(row['anchor.sole.L'],solesteps[0]['anchor.sole.L']) for row in solesteps)
assert eps<1e-6 and fixed<1e-6 and free<.065,(eps,fixed,free)
ids=[v for v in bpy.data.actions if 'Eight facing holds' in v.name]
assert len(ids)==1 and tuple(ids[0].frame_range)==(40,47)
rig.animation_data.action=ids[0]
angle=[]
for frame in range(40,48):
    scene.frame_set(frame)
    b=rig.pose.bones['hips.YAW']
    f=(b.matrix @ b.bone.matrix_local.inverted()).to_quaternion()@Vector((0,-1,0))
    angle.append(round(math.degrees(math.atan2(f.x,-f.y)))%360)
assert angle==[0,45,90,135,180,225,270,315],angle
are=[v for v in bpy.data.actions if 'Arena dodge' in v.name]
assert len(are)==1 and tuple(are[0].frame_range)==(60,89)
assert len([o for o in sockets if o.name.startswith('Blade •') and o.parent_bone=='mount.hand.R'])==3
assert all(bpy.data.materials.get(n) for n in ('Arena cape • sea outer','Arena cape • dark roll'))
rig.animation_data.action=are[0]
tilts=[]
for frame in (60,71,76,82,88):
    scene.frame_set(frame)
    before=rig.pose.bones['chest'].bone.matrix_local.inverted()
    v=(rig.pose.bones['chest'].matrix@before).to_quaternion()@Vector((0,0,1))
    tilts.append(round(math.degrees(math.acos(max(-1,min(1,v.z)))),2))
assert max(tilts)-min(tilts)>28,tilts

# Inspect saved paper control frames, not a proof from the generated shapes alone:
# all three actions keep one rig; only dock cues deform the far brim.
rig.animation_data.action=act[0]
pkeys=[]
wh=[]
for sm in [0,7,12,16,23,29]:
    scene.frame_set(sm+1)
    deck=bpy.data.objects.get('Hood • open sculpted wrap').data.shape_keys.key_blocks['Far rim rolls behind face']
    pkeys.append(round(deck.value,5))
    wh.append(round(rig.pose.bones['cape.drape'].location.length,6))
assert pkeys==[0,0,.44,.95,0,0],pkeys
assert wh[2]>.10 and wh[3]>.09 and wh[0]==wh[-1]==0,wh
rig.animation_data.action=are[0]
scene.frame_set(76)
assert deck.value==0,deck.value

back_yaws=[]
sole_heights=[]
for index in range(14,18):
    scene.frame_set(60+index)
    h=rig.pose.bones['head.LOOK']
    facing=(h.matrix @ h.bone.matrix_local.inverted()).to_quaternion()@Vector((0,-1,0))
    theta=math.degrees(math.atan2(facing.x,-facing.y))%360
    back_yaws.append(round(theta,3))
    pair=[round((rig.matrix_world@rig.pose.bones['anchor.sole.'+side].head).z,5) for side in ('L','R')]
    if index in (16,17):
        assert max(abs(x-.025) for x in pair)<.01,(index,pair)
        sole_heights.append(pair)
assert all(130<y<225 for y in back_yaws),back_yaws
assert bpy.data.actions.get('Courier — Arena dodge return slash (60…89)')
weapon=bpy.data.objects.get('Blade • moon-card practice sword')
assert weapon and weapon.parent_bone=='mount.hand.R'
p=[Vector((0,0,0)),Vector((0,0,0))]
blade_angles=[]
for frame in range(86,90):
    scene.frame_set(frame)
    w0=weapon.matrix_world@weapon.data.vertices[0].co
    w1=weapon.matrix_world@weapon.data.vertices[5].co
    axis=w1-w0
    theta=math.degrees(math.atan2(-(axis.y*math.sin(math.radians(32.96629))+axis.z*math.cos(math.radians(32.96629))),axis.x))
    blade_angles.append(round(theta,3))
spans=[((v-u+360+180)%360)-180 for u,v in zip(blade_angles,blade_angles[1:])]
assert min(spans)>20 and sum(spans)>150,(blade_angles,spans)
print('RIPPLE_RIG_AUDIT '+json.dumps({'status':'PASS','blender':bpy.app.version_string,'bones':len(names),
   'skinnedMeshes':len(skinned),'accessoryMeshes':len(sockets),'capeWeightedBones':len(cape.vertex_groups),
   'arenaFacingBackF14to17_deg':back_yaws,'arenaBothSolesF16F17_WU':sole_heights,'arenaSwordArcF26to29_deg':blade_angles,'dockBrimFoldF00_07_12_16_23_29':pkeys,'dockDrapeShiftNormF00_07_12_16_23_29':wh,'dockActionFrames':30,'arenaActionFrames':30,'arenaTorsoTiltsF00_11_16_22_28_deg':tilts,'facingFrames':8,'headAnglesF07_F14_F23_deg':yaw,'soleDriftWorld':{'ground':eps,'soleR':fixed,'soleL':free}}))
