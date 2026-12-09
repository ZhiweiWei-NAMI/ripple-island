"""Independent-source verifier. Load each packaged .blend in a new Blender process."""
import json, sys
from collections import defaultdict
from pathlib import Path
from mathutils import Vector
import bpy
from bpy_extras.object_utils import world_to_camera_view

root=Path(__file__).resolve().parents[3]
src=root/'assets/source/moon-bell'; qa=root/'qa/rig/moon-bell'; qa.mkdir(parents=True,exist_ok=True)
results={}
for path in sorted(src.glob('*.blend')):
    bpy.ops.wm.open_mainfile(filepath=str(path))
    sc=bpy.context.scene
    rigs=[o for o in sc.objects if o.type=='ARMATURE']; assert len(rigs)==1,path.name
    rig,=rigs
    k=rig['asset_id']
    actions={a['clip']:a for a in bpy.data.actions if 'clip' in a}
    req={'idle','move','telegraph','attack','hit','recover'}
    if k in ('crabking','greatbell'):req|={'weak','defeat'}
    assert set(actions)==req,(path.name,actions.keys(),req)
    assert len(rig.data.bones)>=8 and sc.camera.data.type=='ORTHO'
    meshes=[o for o in sc.objects if o.type=='MESH'];assert len(meshes)>10
    weighted_multi=0
    for o in meshes:
        m=[m for m in o.modifiers if m.type=='ARMATURE' and m.object==rig]
        assert len(m)==1,(path.name,o.name)
        for v in o.data.vertices:
            assert abs(sum(g.weight for g in v.groups)-1)<1e-5,(o.name,v.index)
            assert all(o.vertex_groups[g.group].name in rig.data.bones for g in v.groups)
        if any(len(v.groups)>1 for v in o.data.vertices):weighted_multi+=1
    assert not [im for im in bpy.data.images if im.source=='FILE' and not im.packed_file and im.filepath],(k,'external images')
    if k=='bat':assert weighted_multi==2
    assert rig.pose.bones['root.GROUND'].head.length<1e-8
    stage=rig.parent; assert stage
    movement={}
    scan=['idle','move','telegraph','attack','hit','recover']+(['weak','defeat'] if 'weak' in actions else [])
    for c in scan:
        ac=actions[c];sc.frame_set(1);rig.animation_data.action=ac
        sc.frame_set(1)
        initial={p.name:p.matrix.copy() for p in rig.pose.bones if p.bone.use_deform}
        n=int(ac.frame_range.y)
        # Independently evaluate the packaged native Actions without generation code.
        dr=defaultdict(float); low=100.0
        anchor_poses=set(); high=-100.0
        for frame in range(1,n+1):
            sc.frame_set(frame)
            dgraph=bpy.context.evaluated_depsgraph_get()
            for b in rig.pose.bones:
                if b.name not in initial:continue
                d=sum(abs(t-q) for row,br in zip(b.matrix,initial[b.name]) for t,q in zip(row,br))
                dr[b.name]=max(dr[b.name],d)
            a=world_to_camera_view(sc,sc.camera,rig.matrix_world@rig.pose.bones['root.GROUND'].head)
            anchor_poses.add((round(a.x,7),round(a.y,7)))
            frame_low=100.0
            for o in meshes:
                q=o.evaluated_get(dgraph)
                if q.data.vertices:
                    frame_low=min(frame_low,min((q.matrix_world@v.co).z for v in q.data.vertices))
            assert (0.08<=frame_low<=0.33) if k=='bat' else (0.006<=frame_low<=0.010), (k,c,frame,frame_low)
            low=min(low,frame_low); high=max(high,frame_low)
        dr={n:round(v,5) for n,v in dr.items() if v>.009}
        assert len(dr)>=3,(k,c,dr)
        assert len(anchor_poses)==1,(k,c,anchor_poses)
        movement[c]={'animationRange':[1,n],'movingDeformBones':len(dr),'lowZ':round(low,5),'highOfLowestZ':round(high,5)}
    results[k]={'name':sc.name,'boneCount':len(rig.data.bones),'meshCount':len(meshes),'weightedFlexibleMeshes':weighted_multi,
       'rootFixed':True,'externalImageCount':0,'clips':movement}
(qa/'verify-source.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
print('RIG_SOURCE_PASS',len(results))
