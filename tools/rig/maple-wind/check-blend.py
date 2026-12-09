"""Run under Blender after reopening one deliverable. Verifies actual bindings and saved actions."""
import bpy, json
from mathutils import Vector
a=next(o for o in bpy.data.objects if o.type=='ARMATURE')
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
assert meshes and len(a.data.bones)>6
n=0
for m in meshes:
 mods=[mod for mod in m.modifiers if mod.type=='ARMATURE']
 assert len(mods)==1 and mods[0].object==a
 gm={g.index:g.name for g in m.vertex_groups}
 for v in m.data.vertices:
    assert abs(sum(g.weight for g in v.groups)-1)<1e-4,(m.name,v.index)
    assert all(gm[g.group] in a.data.bones for g in v.groups)
    n+=1
sc=bpy.context.scene
assert sc.camera.data.type=='ORTHO'
moves={}
for act in bpy.data.actions:
 a.animation_data.action=act
 vals=[]
 for i in range(int(act.frame_range[0]),int(act.frame_range[1])+1):
    sc.frame_set(i)
    assert (a.pose.bones['anchor.ground'].head-Vector((0,0,0))).length<1e-5
    v=tuple(round(float(x),5) for pb in a.pose.bones if not pb.name.startswith('anchor.') for row in pb.matrix for x in row)
    vals.append(v)
 assert len(set(vals))>2
 moves[act['game_clip']]=len(set(vals))
print('RIG_CHECK '+json.dumps({'rig':a['rig_id'],'matchedVertices':n,'armatureMeshes':len(meshes),'actionsDistinctPoseCounts':moves}))
