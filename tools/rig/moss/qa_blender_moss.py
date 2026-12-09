"""Verify actual Blender files, multibone vertex weights, and editable action motion.
blender -b assets/source/morning-moss/moss-king.blend -P tools/rig/moss/qa_blender_moss.py
"""
import bpy, json, math
from mathutils import Vector
r=next(o for o in bpy.data.objects if o.type=='ARMATURE')
s=bpy.context.scene
actor=r.get('actor_id')
assert actor in ('moss-king','moss-hopper','moss-roller')
things=[o for o in bpy.data.objects if o.type=='MESH']
multiskin=0
for o in things:
    arms=[m for m in o.modifiers if m.type=='ARMATURE' and m.object==r]
    assert len(arms)==1 and o.vertex_groups,o.name
    for v in o.data.vertices:
        assert abs(sum(g.weight for g in v.groups)-1)<1e-5,(o.name,v.index)
        assert all(r.data.bones.get(o.vertex_groups[g.group].name) for g in v.groups)
        multiskin+=len(v.groups)>1
assert len(things)>20 and len(r.data.bones)>=28
if actor=='moss-king':
    assert multiskin>=24
    assert all(any(c.type=='IK' for c in r.pose.bones['shin.'+k].constraints) for k in ('L','R'))
D={}
A=r.animation_data
for action in bpy.data.actions:
    lo,hi=[round(x) for x in action.frame_range]
    n=hi-lo+1
    A.action=action
    assert len(action.fcurves)>100
    coords=[]
    for i in range(lo,hi+1):
        s.frame_set(i);bpy.context.view_layer.update()
        coords.append([(round(a,5),round(b,5),round(c,5)) for (a,b,c) in [tuple(r.pose.bones[k].tail) for k in ('shoulder.L','forearm.L','palm.L','body.CENTER','foot.L','sprout.A')]])
    seq=[tuple(k) for k in coords]
    if n==10 and seq[0]==seq[-1]:seq=seq[:-1]
    assert len(set(seq))==len(seq),(action.name,n,len(set(seq)))
    label=action.name.split(' • ')[-1]
    D[label]={'frames':n,'animatedPoseChannels':len(action.fcurves)}
    if label=='combat-reference':
        # Check the evaluated skinned fist surface, not a control's position alone.
        names=('Fist • smooth pommel L','Fist knuckle L')
        objs=[o for o in things if o.name.startswith(names)]
        assert len(objs)==4
        heights={}
        for i in [0,4,7,9,10,11,12,13,14,15,16,17,25]:
            s.frame_set(i+1);bpy.context.view_layer.update()
            dg=bpy.context.evaluated_depsgraph_get()
            e=[o.evaluated_get(dg) for o in objs]
            heights[i]=round(min((o.matrix_world@v.co).z for o in e for v in o.data.vertices),5)
        assert heights[10]>2 and all(abs(heights[k])<.025 for k in range(11,18)),heights
        D[label]['leftFistSurfaceMinZ']=heights

assert len(D)==4
print('MOSS_RIG_QA', json.dumps({'actor':actor,'meshCount':len(things),'boneCount':len(r.data.bones),'blendedVertices':multiskin,'actions':D},ensure_ascii=False))
