"""Use Blender to read scene-world hips/head/hood coordinates from a saved rig."""
import argparse,json,sys
from pathlib import Path
import bpy
from bpy_extras.object_utils import world_to_camera_view
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path,required=True)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
r=bpy.data.objects.get('Courier / edit or pose me')
shade=bpy.data.objects.get('Hood • open sculpted wrap')
acts=[x for x in bpy.data.actions if x.name.startswith('Courier — Arena dodge')]
assert r and shade and len(acts)==1
scene=bpy.context.scene;cam=scene.camera
r.animation_data.action=acts[0]
out=[]
for i in range(30):
 scene.frame_set(60+i);bpy.context.view_layer.update()
 deps=bpy.context.evaluated_depsgraph_get()
 f=shade.evaluated_get(deps);m=f.to_mesh()
 vs=[f.matrix_world@x.co for x in m.vertices]
 top=max(vs,key=lambda v:world_to_camera_view(scene,cam,v).y)
 f.to_mesh_clear()
 def v(p):return [round(float(n),6) for n in p]
 k={name:v(r.matrix_world@r.pose.bones[name].head) for name in ('root.GROUND','hips.YAW','chest','head.LOOK','upper_arm.R','forearm.R','hand.R')}
 out.append({'frame':i,'bones':k,'visibleHighestProjectionHoodVertexWorld':v(top),
             'topPxRenderY':round((1-world_to_camera_view(scene,cam,top).y)*scene.render.resolution_y,6)})
a.output.parent.mkdir(exist_ok=True,parents=True);a.output.write_text(json.dumps(out,indent=2)+'\n')
print('Saved measured joint geometry for %s poses.'%len(out))
