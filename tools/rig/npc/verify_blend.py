"""Run with each saved NPC blend to verify that real poses and skins survive reopening.

blender -b assets/source/npc/dozy-frog.blend --python-exit-code 1 --python tools/rig/npc/verify_blend.py
"""
import hashlib,json, math
import bpy
R,= [o for o in bpy.context.scene.objects if o.type=='ARMATURE']
S=bpy.context.scene
assert R.animation_data and R.animation_data.action and S.render.fps==10
assert len(R.pose.bones)>10
assert all(not tx.use_module for tx in bpy.data.texts)
arts=[o for o in S.objects if o.type=='MESH']
assert len(arts)>20
for o in arts:
 assert any(m.type=='ARMATURE' and m.object==R for m in o.modifiers),o.name
 names={g.index:g.name for g in o.vertex_groups}
 for v in o.data.vertices:
  assert abs(sum(g.weight for g in v.groups)-1)<.0014,(o.name,v.index)
  assert all(R.data.bones[names[g.group]].use_deform for g in v.groups),(o.name,v.index)
assert R.data.bones.get('root.GROUND') and not R.data.bones['root.GROUND'].use_deform
samples={}
for tag,span in [('idle',range(1,13)),('story',range(25,45)),('facing',range(50,58))]:
 geo=[];quat=set()
 for frame in span:
  S.frame_set(frame)
  bpy.context.view_layer.update()
  assert R.pose.bones['root.GROUND'].head.length<1e-5
  rq=R.pose.bones['root.GROUND'].rotation_quaternion
  quat.add(tuple(round(v,4) for v in rq))
  dg=bpy.context.evaluated_depsgraph_get();h=hashlib.sha256()
  for o in arts:
   new=o.evaluated_get(dg);m=new.to_mesh();M=new.matrix_world
   for v in m.vertices:
    xyz=M@v.co
    assert all(math.isfinite(a) for a in xyz),(o.name,frame)
    h.update(str(tuple(round(a,4) for a in xyz)).encode())
   new.to_mesh_clear()
  geo.append(h.hexdigest())
 assert len(set(geo))>={'facing':8,'idle':8,'story':18}[tag],(tag,len(set(geo)),len(geo))
 if tag=='facing':assert len(quat)==8
 else:assert len(quat)==1
 samples[tag]={'samples':len(geo),'uniqueGeometry':len(set(geo)),'uniqueRootRotationQuaternions':len(quat)}
print('NPC_BLEND_PASS '+json.dumps({'rig':R.name,'bones':len(R.pose.bones),'skinnedObjects':len(arts),'sampleChecks':samples}))
