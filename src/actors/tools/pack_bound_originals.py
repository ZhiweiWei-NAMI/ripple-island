"""Repack THIS project's pre-existing editable creature skins. No camera, image, atlas, external URL or legacy renderer."""
import base64,hashlib,json,math,zlib,sys
from pathlib import Path
import bpy
from mathutils import Matrix,Vector
import argparse
arg=argparse.ArgumentParser();arg.add_argument('--blends',type=Path,required=True,help='Directory containing the original editable source folders, e.g. assets/source');arg.add_argument('--out',type=Path,required=True,help='Actor module output folder')
params=arg.parse_args(sys.argv[sys.argv.index('--')+1:]);RAW=params.blends.resolve();DEST=params.out.resolve();DEST.mkdir(parents=True,exist_ok=True)
SPECS={'moss-king': 'morning-moss/moss-king', 'crab-king': 'moon-bell/crabking', 'great-bell': 'moon-bell/greatbell', 'maple-red': 'maple-wind/red-fox', 'maple-gold': 'maple-wind/gold-fox', 'sea-lantern': 'maple-wind/sea-lantern', 'moss-hopper': 'morning-moss/moss-hopper', 'moss-roller': 'morning-moss/moss-roller', 'bubble-shell': 'moon-bell/clam', 'scissor-crab': 'moon-bell/shear', 'bell-shell': 'moon-bell/bellbeast', 'echo-bat': 'moon-bell/bat', 'leaf-tanuki': 'maple-wind/leaf-tanuki', 'lantern-sprite': 'maple-wind/lantern-spirit', 'paper-kite': 'maple-wind/paper-kite', 'wind-guard': 'maple-wind/wind-guard'}
K=Matrix.Rotation(-math.pi/2,4,'X'); Ki=K.inverted();K3=K.to_3x3()
qxyz=lambda a:[round(v*1000) for v in a]; ident=[0,0,0,0,0,0,10000,0,0,0]
rgb=lambda x: max(0,min(255,round((12.92*x if x<.0031308 else 1.055*x**(1/2.4)-.055)*255)))
out={};report={}
for id,fn in SPECS.items():
 path=RAW/(fn+'.blend');bpy.ops.wm.open_mainfile(filepath=str(path)); scene=bpy.context.scene; rig=next(o for o in scene.objects if o.type=='ARMATURE')
 bones=list(rig.data.bones);bn=[b.name for b in bones];idx={b.name:i for i,b in enumerate(bones)};bh=[K3 @ b.head_local for b in bones];rp=[v-(bh[idx[b.parent.name]] if b.parent else Vector()) for b,v in zip(bones,bh)]
 sk=[[b.name,idx.get(b.parent.name,-1) if b.parent else -1,*qxyz(h)] for b,h in zip(bones,bh)];restInv=[b.matrix_local.inverted() for b in bones]
 vertices=[];faces=[];palette=[];cmap={};meshN=0;weighted=0
 for o in scene.objects:
  if o.type!='MESH' or not any(m.type=='ARMATURE' and m.object==rig for m in o.modifiers):continue
  meshN+=1;d=o.data;trans= K @ rig.matrix_world.inverted() @ o.matrix_world;offset=len(vertices)
  for x in d.vertices:
   inf=sorted([(idx[o.vertex_groups[g.group].name],g.weight) for g in x.groups if o.vertex_groups[g.group].name in idx and g.weight>1e-4],key=lambda x:-x[1])[:4]
   if not inf:raise Exception((id,o.name,x.index,'unbound!'))
   total=sum(a[1] for a in inf);w=[round(t/total*255) for (i,t) in inf];w[0]+=255-sum(w)
   vs=[*qxyz(trans@x.co)];weighted+=len(inf)>1
   for j,(i,t) in enumerate(inf):vs+=([i] if len(inf)==1 else [i,w[j]])
   vertices.append(vs)
  d.calc_loop_triangles()
  for t in d.loop_triangles:
   col=o.material_slots[t.material_index].material.diffuse_color[:3] if t.material_index<len(o.material_slots) and o.material_slots[t.material_index].material else [0.25,0.17,0.10]
   col=''.join('%02x'%rgb(c) for c in col)
   if col not in cmap:cmap[col]=len(palette);palette.append(col)
   faces.append([*[offset+i for i in t.vertices],cmap[col]])
 clips={}
 for ac in bpy.data.actions:
  name=ac.name.split('•')[-1].strip().lower()
  if name in ['directions','combat-reference']:continue # explicitly exclude the prior film-fit/azimuth study.
  rig.animation_data_create().action=ac
  if hasattr(ac,'slots') and len(ac.slots):rig.animation_data.action_slot=ac.slots[0]
  frames=list(range(round(ac.frame_range[0]),round(ac.frame_range[1])+1));tracks=[[] for b in bones]
  for fr in frames:
   scene.frame_set(fr);bpy.context.view_layer.update();world=[]
   for j,b in enumerate(bones):
    M=K @ rig.pose.bones[b.name].matrix @ restInv[j] @ Ki @ Matrix.Translation(bh[j]);world.append(M)
   for j,b in enumerate(bones):
    M=world[idx[b.parent.name]].inverted_safe() @ world[j] if b.parent else world[j];P,Q,E=M.decompose();Q.normalize()
    if Q.w<0:Q.negate()
    val=qxyz(P-rp[j])+[round(v*10000) for v in [Q.x,Q.y,Q.z,Q.w]]+[round((x-1)*1000) for x in E]
    if b.name in ('root','root.GROUND'):val=ident.copy()
    if b.name=='lift.CENTER':val[:3]=[0,0,0] # the modern physics controller supplies actual world altitude
    tracks[j].append(val)
  # Original action, solved Blender including constraints; retain changed tracks only.
  clips[name]=[len(frames),[[j,vals if len(set(tuple(x)for x in vals))>1 else [vals[0]]] for j,vals in enumerate(tracks) if any(f!=ident for f in vals)]]
 ext=[[min(v[i] for v in vertices)/1000,max(v[i] for v in vertices)/1000] for i in range(3)];has=hashlib.sha256(path.read_bytes()).hexdigest()
 blob=dict(b=sk,v=vertices,f=faces,p=palette,c=clips,e=ext)
 payload=json.dumps(blob,separators=(',',':'),ensure_ascii=False).encode();enc=zlib.compress(payload,9);out[id]=base64.b64encode(enc).decode()
 report[id]=dict(source='assets/source/'+fn+'.blend',sha256=has,bones=len(sk),editableSubmeshes=meshN,vertices=len(vertices),triangles=len(faces),multiplyWeightedVerts=weighted,actions={k:{'frames':a[0],'movingOrPosedBones':len(a[1])} for k,a in clips.items()},basis='Blender +Z up / -Y forward -> Three +Y up / +Z forward',extent=ext,compressedBytes=len(enc))
(DEST/'speciesPacks.ts').write_text('/** Deterministic zlib packs from the project-owned native armatures; no baked pose sprites. */\nexport const speciesPacks:Readonly<Record<string,string>>='+json.dumps(out,separators=(',',':'))+';\n')
(DEST/'species-provenance.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print('Done',[(i,v['compressedBytes'])for i,v in report.items()])
