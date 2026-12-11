import {presentsBellSkirt} from '../game/bell-skirt.ts';
import {Box3,Vector3,Ray,Matrix4,type SkinnedMesh} from 'three';
import type {GameState,Pawn} from '../game/contract.ts';
import {warmStorySkin,bindBladeBounds,finiteBladeContact,storyBladeContact} from './storySkinContact.ts';
import {ORDINARY_CUT,bladeBlock,ordinaryInFront,type SteelCover,type SteelRay} from '../game/ordinary-geometry.ts';
import {nativeMoonRematch,storySurface} from '../game/story-surfaces.ts';
import {presentsWindShield,windShieldReceipt} from '../game/wind-shield.ts';
import {practiceSurface} from '../game/practice-surfaces.ts';
import {getActorVisualChoice,fieldVisualFactory} from './visualChoices.ts';
import {approvedCast} from './approvedOverrides.ts';
import {verifyActor,type ActorAdapter} from './assetAdapter.ts';
import {SelectedPracticeSurface} from './selectedPracticeSurface.ts';
import {NativeCreature,actorCatalog} from './creatures.ts';
import type {Box} from './fieldBindTree.ts';
import {fieldBindTemplate} from './packedShellIndex.ts';
import {KiteContactSurface,type KiteSheetTouch} from './kiteContactSurface.ts';
/** Fixed-step native skin for individually supported practice actors. Physics and rendering borrow
 * the same posed originals. The Wind practice kite also borrows its own native
 * paper-body surface; no renderer, framebuffer or browser frame readback. */
type Segment={x:number;y:number;z:number;dx:number;dy:number;dz:number};
type Unit={actor:ActorAdapter;native?:NativeCreature;selected?:SelectedPracticeSurface;visual:string|null;look:string;surface?:ReturnType<typeof skinSurface>;kite?:KiteContactSurface;poseTick?:number};
type Counts={queries:number;triangles:number;mixedVerts:number;maxFaces:number;maxVerts:number};
type Pool={epoch:number;units:Map<string,Unit>;stats:Counts};
const pools=new WeakMap<GameState,Pool>(),origin=new Vector3(),dir=new Vector3(),P=new Vector3(),ray=new Ray();
function pool(s:GameState){let p=pools.get(s);if(p?.epoch!==s.epoch){releaseFieldCast(s);p={epoch:s.epoch,units:new Map(),stats:{queries:0,triangles:0,mixedVerts:0,maxFaces:0,maxVerts:0}};pools.set(s,p);}return p!;}
export function releaseFieldCast(s:GameState){const p=pools.get(s);if(!p)return;for(const u of p.units.values())u.actor.dispose();pools.delete(s);}
function unit(s:GameState,b:Pawn){
 const p=pool(s),id=b.id!,look=b.look!,visual=getActorVisualChoice(s,look);let u=p.units.get(id);
 if(!u||u.visual!==visual||u.look!==look){u?.actor.dispose();
  const base=approvedCast.find(x=>x.look===look)??actorCatalog[look];
  const actor=verifyActor(fieldVisualFactory(s,look,base).create(id),id);
  u={actor,visual,look,native:actor instanceof NativeCreature?actor:undefined};p.units.set(id,u);
 }return u;
}
function pose(s:GameState,b:Pawn){const u=unit(s,b);u.actor.update(s,b);
 // Alternate authored factories may leave the final matrix propagation to Three's render pass.
 if(!u.native)u.actor.world.updateMatrixWorld(true);u.poseTick=s.tick;
 if(storySurface(s,b)||nativeMoonRematch(s,b))warmStorySkin(storySkin(s,b));
 else if(!u.native&&practiceSurface(s,b)==='skin')warmStorySkin(storySkin(s,b),true);
}
export function storySkin(s:GameState,b:Pawn){return unit(s,b).actor.world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound') as SkinnedMesh;}
// Only the two original compact author rigs may take the old 0.65m broad-phase shortcut.
export function usesNativeMossFit(s:GameState,b:Pawn){return !!unit(s,b).native;}
export function fieldLook(b:Pawn){return b.look==='moss-hopper'||b.look==='moss-roller';}
export function advanceFieldCast(s:GameState){for(const b of [s.boss,...(s.adds??[])])if(practiceSurface(s,b)==='moss')pose(s,b!);}
export function displayFieldCast(s:GameState,b:Pawn){const a=unit(s,b).actor;
 if(!isFixedFieldCast(s,b))a.update(s,b); // Render borrows the exact fixed-step pose instead of applying post-impact recoil to the contact frame.
 return {world:a.world,update:()=>{},setHitWhite:(w:number)=>a.setHitWhite?.(w),dispose:()=>{}};}
export function fieldNarrowStats(s:GameState){const v=pools.get(s)?.stats;return v?{...v}:null;}
/** Exactly one original rig in the Wind optional practice. Formal Boss,
 * arrows/skills/shields and all generic ordinary hurtboxes stay as authored. */
export function isPaperKiteField(s:GameState,b=s.boss){
 return !!b&&b.look==='paper-kite'&&b.id==='paper-kite'&&s.journey?.island==='wind-lantern'&&s.journey.region==='arena'&&s.journey.encounter==='field';
}
export function isFixedFieldCast(s:GameState,b=s.boss){return practiceSurface(s,b)!==null||storySurface(s,b)||nativeMoonRematch(s,b);}
export function advanceFixedFieldCast(s:GameState){
 const advance=(b:Pawn|null|undefined)=>{if(!b||!isFixedFieldCast(s,b))return;
  // Wind sword timing was signed with the last fully committed pose; retain that
  // actual guard surface on its receipt frame. Other frames and actors advance normally.
  if(b.look==='wind-guard'&&s.events.some(e=>e.tick===s.tick&&((e.targetId===b.id&&e.bladeActionId!==undefined&&!!e.health)||(e.sourceId===b.id&&windShieldReceipt(e)))))return;
  pose(s,b);};
 advance(s.boss);for(const b of s.adds??[])advance(b);
}
export function paperKiteContact(s:GameState,b:Pawn,l:Segment,limit:number,visible:(p:Point3)=>boolean):KiteSheetTouch|null{
 if(!isPaperKiteField(s,b))return null;
 const u=unit(s,b);
 // Ordinary melee resolves before physics. Use the pose of the last committed
 // body positions (also rendered), not an interpolated future wing or root.
 if(!u.native)return null; // A new kite needs its own approved sheet mask; never borrow Astra's.
 return (u.kite??=new KiteContactSurface(u.native)).touch(u.poseTick??-1,l,limit,b,visible);
}

/** A close bell skirt and the last low bat both sit below the wrist.
 * Freeze a reachable forward height at commitment using its actual authored body joint;
 * never rotate the hero, widen the arc, extend the blade, or select a second target. */
const aimPoint=new Vector3();
export function closePurplePitch(s:GameState,h:Pawn){
 if(s.journey?.region!=='arena'||s.journey.encounter!=='field'||s.journey.island!=='purple-bell')return;
 const alive=[s.boss,...s.adds??[]].filter((b):b is Pawn=>!!b&&b.hp>0&&b.phase!=='dead');
 const b=alive.find(b=>b.id==='bell-shell')??(alive.length===1&&alive[0].id==='echo-bat'?alive[0]:null);
 if(!b||practiceSurface(s,b)!=='skin')return;
 const dx=b.x-h.x,dz=b.z-h.z,d=Math.hypot(dx,dz),front=dx*Math.sin(h.attackYaw)+dz*Math.cos(h.attackYaw);
 // Reuse the standard close-facing gate; a distant or side-on swing retains its original plane.
 if(d<.05||d>=1.64||front<d*Math.cos(.56))return;
 const mount=unit(s,b).actor.world.getObjectByName('moss.foe.'+b.id+'.weak');if(!mount)return;
 mount.getWorldPosition(aimPoint);const dy=aimPoint.y-(h.y+1.035);
 return dy<-.065?Math.max(-33,Math.atan2(dy,Math.max(.33,front-.26))*180/Math.PI):undefined;
}
type Point3={x:number;y:number;z:number};
const L=new Vector3(),Q=new Vector3(),D=new Vector3(),local=new Ray(),lp=new Vector3();
function skinSurface(a:NativeCreature){const t=fieldBindTemplate(a.look,a.fieldTopology());
 // Purely rigid originals never request a posed-vertex cache. One bind template serves every instance.
 const n=t.mixed.length?t.verts.length:0;return{t,verts:new Array<Vector3|undefined>(n),stamps:new Int32Array(n).fill(-1),
 inverses:t.rigid.map(()=>new Matrix4()),forwards:t.rigid.map(()=>new Matrix4()),world:t.rigid.map(()=>new Box3()),scales:t.rigid.map(()=>new Vector3()),matrixTick:-1,boundTick:-1};}
function slab(box:Box,A:Vector3,B:Vector3,lim:number){let lo=.027,hi=lim;for(let k=0;k<3;k++){const p=A.getComponent(k),d=B.getComponent(k);
 if(Math.abs(d)<1e-9){if(p<box.min[k]-.0001||p>box.max[k]+.0001)return false;continue;}
 const v=(box.min[k]-p)/d,w=(box.max[k]-p)/d;lo=Math.max(lo,Math.min(v,w));hi=Math.min(hi,Math.max(v,w));if(lo>hi+.000001)return false;}return true;}
export function nativeFieldContact(s:GameState,b:Pawn,l:Segment,lim:number){
 const p=pool(s),stats=p.stats,u=unit(s,b);
 if(!u.native)return (u.selected??=new SelectedPracticeSurface(u.actor,b.id!)).touch(u.poseTick??s.tick,l,lim,b,stats);
 const m=u.native.rig.skin,g=(u.surface??=skinSurface(u.native)),t=g.t;origin.set(l.x,l.y,l.z);dir.set(l.dx,l.dy,l.dz);ray.set(origin,dir);
 let nearest=lim+.000001,face=-1,tris=0,vcount=0;stats.queries++;
 // All sub-rays in the same committed pose share one world-to-bind matrix per joint.
 bindMatrices(g,m,s.tick);
 for(let i=0;i<t.rigid.length;i++){const group=t.rigid[i],M=g.inverses[i];
  L.copy(origin).applyMatrix4(M);D.copy(origin).add(dir).applyMatrix4(M).sub(L);const scale=D.length();if(scale<1e-9||!slab(group.tree,L,D,nearest))continue;local.set(L,Q.copy(D).multiplyScalar(1/scale));
  function visit(z:Box){if(!slab(z,L,D,nearest))return;if(z.ids){for(const id of z.ids){const f=t.idx[id];tris++;if(!local.intersectTriangle(t.verts[f[0]],t.verts[f[1]],t.verts[f[2]],false,lp))continue;const d=lp.distanceTo(L)/scale;if(d>=.027&&d<nearest){nearest=d;face=id;}}}else {visit(z.a!);visit(z.b!);}}
  visit(group.tree);
 }
 function world(i:number){let v=g.verts[i];if(!v)g.verts[i]=v=new Vector3();if(g.stamps[i]!==s.tick){m.getVertexPosition(t.first[i],v).applyMatrix4(m.matrixWorld);g.stamps[i]=s.tick;vcount++;}return v;}
 // Most faces use one rigid joint and its immutable BVH. Only genuinely blended triangles need posing.
 const y0=Math.min(l.y,l.y+nearest*l.dy),y1=Math.max(l.y,l.y+nearest*l.dy);
 for(const id of t.mixed){const f=t.idx[id],a=world(f[0]),v=world(f[1]),c=world(f[2]);if((a.y<y0&&v.y<y0&&c.y<y0)||(a.y>y1&&v.y>y1&&c.y>y1))continue;tris++;
  if(!ray.intersectTriangle(a,v,c,false,P))continue;const d=P.distanceTo(origin);if(d>=.027&&d<nearest){nearest=d;face=id;}}
 stats.triangles+=tris;stats.mixedVerts+=vcount;stats.maxFaces=Math.max(stats.maxFaces,tris);stats.maxVerts=Math.max(stats.maxVerts,vcount);
 if(face<0)return null;const x=l.x+nearest*l.dx,y=l.y+nearest*l.dy,z=l.z+nearest*l.dz,n=Math.hypot(x-b.x,z-b.z)||1;return{span:nearest,x,y,z,nx:(x-b.x)/n,nz:(z-b.z)/n,face};
}

function bindMatrices(g:ReturnType<typeof skinSurface>,m:SkinnedMesh,tick:number){
 if(g.matrixTick!==tick){g.matrixTick=tick;for(let i=0;i<g.t.rigid.length;i++){
  const j=g.t.rigid[i].j,F=g.forwards[i];F.copy(m.matrixWorld).multiply(m.bindMatrixInverse)
   .multiply(m.skeleton.bones[j].matrixWorld).multiply(m.skeleton.boneInverses[j]).multiply(m.bindMatrix);g.inverses[i].copy(F).invert();}}
}
const bindBox=new Box3(),sA=new Vector3(),sB=new Vector3(),sC=new Vector3();
const boxOverlap=(b:Box)=>b.min[0]<=bindBox.max.x&&b.max[0]>=bindBox.min.x&&b.min[1]<=bindBox.max.y&&b.max[1]>=bindBox.min.y&&b.min[2]<=bindBox.max.z&&b.max[2]>=bindBox.min.z;
const railSlab={o:new Vector3(),d:new Vector3(),margin:new Vector3(),near:0,far:0};
function overlaps(b:Box){
 if(!boxOverlap(b))return false;let lo=railSlab.near,hi=railSlab.far;
 // Inflate this rejection-only slab by MAXIMUM transverse deviation of all actual
 // finite vertices, in the bone's true scale, not an invented damaging cylinder.
 for(let k=0;k<3;k++){const from=railSlab.o.getComponent(k),d=railSlab.d.getComponent(k),r=railSlab.margin.getComponent(k),mn=b.min[k]-r,mx=b.max[k]+r;
  if(Math.abs(d)<1e-13){if(from<mn||from>mx)return false;continue;}
  const a=(mn-from)/d,z=(mx-from)/d;lo=Math.max(lo,Math.min(a,z));hi=Math.min(hi,Math.max(a,z));if(lo>hi)return false;}
 return true;
}
/** The actual working leaves/prongs meet this actor's actual posed mesh. A finite
 * oriented bound walks the immutable per-joint BVH; only surviving leaf faces
 * borrow the original Float32 triangle corners. No rendering or full-skin copy. */
export function practiceBladeContact(s:GameState,h:Pawn,age:number,l:SteelRay,b:Pawn,covers:readonly SteelCover[],m:SkinnedMesh,temporal?:{radius:number;maybe:boolean}){
 if(b.hp<=0||b.phase==='dead'||!ordinaryInFront(h,b)||!m?.visible)return null;
 const p=pool(s),u=unit(s,b);
 if(!u.native){
  // A replacement must identify its own submitted shield, never borrow the native plate.
  const hit=storyBladeContact(s,h,age,l,b,covers,m,temporal,true);
  if(hit&&(hit.part==='shell.hinge'||hit.part==='bell-skirt')&&presentsBellSkirt(s,h,b))return {...hit,bellSkirtFace:hit.face};
  return hit&&(hit.part==='shield'||hit.part==='wind-shield')&&presentsWindShield(s,h,b)?{...hit,windShieldFace:hit.face}:hit;
 }
 const g=u.surface??=skinSurface(u.native),t=g.t,geom=m.geometry,position=geom.attributes.position;
 bindMatrices(g,m,s.tick);const limit=bladeBlock(l,covers,.024)?.hit.span??ORDINARY_CUT.radius;
 const visible=(id:number)=>{const f=id*3;if(f<geom.drawRange.start||f+2>=geom.drawRange.start+geom.drawRange.count)return false;
  return !Array.isArray(m.material)?m.material.visible:geom.groups.some(q=>f>=q.start&&f+2<q.start+q.count&&(m.material as {visible:boolean}[])[q.materialIndex??0]?.visible);};
 let tris=0,verts=0;
 if(g.boundTick!==s.tick){g.boundTick=s.tick;for(let i=0;i<t.rigid.length;i++){const v=t.rigid[i].tree,B=g.world[i],e=g.inverses[i].elements;
  B.min.fromArray(v.min);B.max.fromArray(v.max);B.applyMatrix4(g.forwards[i]).expandByScalar(1e-7);
  g.scales[i].set(Math.hypot(e[0],e[4],e[8]),Math.hypot(e[1],e[5],e[9]),Math.hypot(e[2],e[6],e[10]));}}
 const probe=(only?:"shield"|"skirt")=>finiteBladeContact(s,h,age,l,b,covers,temporal,(accept,v)=>{
  for(let i=0;i<t.rigid.length;i++){
   // This group contains only triangles whose three submitted vertices are rigidly
   // attached to the original shield joint. The plate's outline, thickness and pose are unchanged.
   if(only){const name=m.skeleton.bones[t.rigid[i].j].name;if(only==='shield'?name.split('.').pop()!=='shield':!name.endsWith('.shell.hinge'))continue;}
   if(!g.world[i].intersectsBox(v.box))continue;
   bindBladeBounds(g.inverses[i],g.scales[i],bindBox,s.journey?.equipment.weapon===3,temporal?.radius??0,l,railSlab);
   const F=g.forwards[i];function visit(box:Box){if(!overlaps(box))return;
    const ids=box.ids;if(!ids){visit(box.a!);visit(box.b!);return;}
    for(const id of ids){if(!visible(id))continue;tris++;const k=id*3;
     accept(id,sA.fromBufferAttribute(position,k).applyMatrix4(F),sB.fromBufferAttribute(position,k+1).applyMatrix4(F),sC.fromBufferAttribute(position,k+2).applyMatrix4(F));}}
   visit(t.rigid[i].tree);
  }
  if(only)return; // Blended cloth/body must never manufacture armor.
  function world(i:number){let v=g.verts[i];if(!v)g.verts[i]=v=new Vector3();if(g.stamps[i]!==s.tick){m.getVertexPosition(t.first[i],v).applyMatrix4(m.matrixWorld);g.stamps[i]=s.tick;verts++;}return v;}
  for(const id of t.mixed){if(!visible(id))continue;tris++;const f=t.idx[id];accept(id,world(f[0]),world(f[1]),world(f[2]));}
 },limit);
 const shield=presentsWindShield(s,h,b)?probe('shield'):null;
 const skirt=presentsBellSkirt(s,h,b)?probe('skirt'):null;
 const hit=shield?{...shield,windShieldFace:shield.face}:skirt?{...skirt,bellSkirtFace:skirt.face}:probe();
 const stats=p.stats;stats.queries++;stats.triangles+=tris;stats.mixedVerts+=verts;stats.maxFaces=Math.max(stats.maxFaces,tris);stats.maxVerts=Math.max(stats.maxVerts,verts);return hit;
}
