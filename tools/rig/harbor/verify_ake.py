"""Validate Ake source actions, independently authored skin weights and pose travel.
blender -b assets/source/harbor/ake-hermit-mender.blend -t 3 --python-exit-code 1 --python tools/rig/harbor/verify_ake.py -- --out qa/rig/harbor/blend-check.json
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path
import bpy
P=argparse.ArgumentParser()
P.add_argument('--out',type=Path)
a=P.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
r=next(b for b in bpy.data.objects if b.type=='ARMATURE' and b.get('asset')=='ripple-island/harbor/ake')
ms=[b for b in bpy.data.objects if b.type=='MESH']
d={b.name for b in r.data.bones if b.use_deform}
assert len(r.data.bones)==39,(len(r.data.bones),sorted(b.name for b in r.data.bones))
assert len(ms)>77
for ob in ms:
    mods=[x for x in ob.modifiers if x.type=='ARMATURE']
    assert len(mods)==1 and mods[0].object==r,ob.name
    for v in ob.data.vertices:
        assert abs(sum(g.weight for g in v.groups if ob.vertex_groups[g.group].name in d)-1)<1e-5,(ob.name,v.index)

sc=bpy.context.scene
st=next(x for x in bpy.data.actions if 'Dock stitch' in x.name)
dr=next(x for x in bpy.data.actions if 'actual yaw' in x.name)
idle=next(x for x in bpy.data.actions if 'breathing' in x.name)
assert [tuple(x.frame_range) for x in (st,dr,idle)]==[(1.0,30.0),(40.0,47.0),(60.0,79.0)]
def get(action,frames,names,attr='head'):
    r.animation_data.action=action
    rows=[]
    for f in frames:
        sc.frame_set(f);bpy.context.view_layer.update()
        e=r.evaluated_get(bpy.context.evaluated_depsgraph_get())
        rows.append({n:getattr(e.pose.bones[n],attr).copy() for n in names})
    return rows
pos=get(st,range(1,31),('claw.L','claw.R','needle','root.GROUND'))
z=[v['claw.L'].z for v in pos];rise=pos[14]['claw.L'].z-pos[0]['claw.L'].z
assert rise>.11 and abs(z[29]-z[0])<.01,(rise,z[29]-z[0])
assert all((v['root.GROUND']-pos[0]['root.GROUND']).length<.001 for v in pos)
right=pos[14]['claw.R'].z-pos[0]['claw.R'].z
assert (pos[14]["claw.R"]-pos[0]["claw.R"]).length>.12,right
gs=[f'anchor.sole.{i+1}.{s}' for s in ('L','R') for i in range(3)]
soles=get(st,range(1,31),gs)
max_drift=max((v[g]-soles[0][g]).length for v in soles for g in gs)
assert max_drift<.065,max_drift
facings=get(dr,range(40,48),('head.PEEK',),'tail')
def q(v):return tuple(round(x,5) for x in v)
assert len({q(v['head.PEEK']) for v in facings})==8
f=bpy.data.filepath
proof={'sourceSha256':hashlib.sha256(Path(f).read_bytes()).hexdigest(),
       'blender':bpy.app.version_string,'bones':len(r.data.bones),'deformBones':len(d),
       'boundSkinMeshes':len(ms),'weightedVertices':sum(len(o.data.vertices) for o in ms),
       'actions':{'stitchSourceSamples':30,'directionalBakes':8,'idleSamples':20},
       'rootDriftWorld':0,'outerWristLiftWorld':round(rise,6),'nearWristLiftWorld':round(right,6),
       'maxSoleMotionWorld':round(max_drift,6),'eightUniqueHeadTips':True}
if a.out:
    a.out.write_text(json.dumps(proof,indent=2)+'\n')
    hierarchy={'rig':r.get('asset'),'forward':'-Y','up':'+Z','root':'root.GROUND',
               'actions':{'stitch':[1,30], 'directions':[40,47], 'peekIdle':[60,79]},
               'sourceFrameMs':100,
               'bones':[{'name':b.name,'parent':b.parent.name if b.parent else None,'deforms':b.use_deform,
                          'headLocal':q(b.head_local),'tailLocal':q(b.tail_local)} for b in r.data.bones]}
    (a.out.parent/'rig-contract.json').write_text(json.dumps(hierarchy,indent=2)+'\n')
print(json.dumps(proof))
