/** Approved visual assets only. Does not know inventory rules, damage or the input system.
 * All authored PR modules remain unmodified. Original courier gear and its contact sockets
 * stay live; only the proven original draw ranges are hidden while replacements are fitted. */
import * as T from 'three';
import {gearSurfaces,type GearSurfacePlan} from './gearSurfaces';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {createBellTonebladeMesh} from './selectedGearAssets/bell-toneblade/BellTonebladeMesh';
import {createNacreShouldersArmor} from './selectedGearAssets/nacre-shoulders/NacreShouldersArmor';
import {createPaperFourleafMesh} from './selectedGearAssets/paper-fourleaf/PaperFourleafMesh';
import {createWarmMapleClaspMesh} from './selectedGearAssets/warm-maple-clasp/WarmMapleClaspMesh';
type Eq={weapon:number;armor:number;charm:number};type Kit={groups:T.Group[];close:()=>void;animate?:(t:number,dt:number)=>void;awaken?:(on:boolean)=>void};
const UP=new T.Vector3(0,1,0),temp=new T.Vector3();
function metric(p:T.Object3D,name:string){const g=new T.Group();g.name=name;p.updateWorldMatrix(true,false);
 const s=p.getWorldScale(new T.Vector3());if(Math.abs(s.x-s.y)>.001||Math.abs(s.y-s.z)>.001||s.x<.01)throw Error('Unsupported nonuniform gear socket');
 g.scale.setScalar(1/s.x);p.add(g);return g;
}
function nativeDir(from:T.Object3D,to:T.Object3D){const a=from.getWorldPosition(new T.Vector3()),b=to.getWorldPosition(new T.Vector3()),length=a.distanceTo(b);
 return{axis:from.worldToLocal(b).normalize(),length};
}
function rollRig(fit:T.Group,dir:T.Vector3){fit.quaternion.setFromUnitVectors(UP,dir);}
const remove=(groups:T.Group[])=>{for(const g of groups)g.removeFromParent();};
/** Geometry-only one-time batching; don't steal meshes from a different hinge or
 * material. All coloured normals, UVs, positions and per-part transforms are kept. */
function batch(root:T.Object3D){const sources:T.Object3D[]=[];root.traverse(o=>{if(o.children.some(c=>(c as T.Mesh).isMesh))sources.push(o)});const owned:T.BufferGeometry[]=[];
 for(const parent of sources){const bins=new Map<T.Material,T.Mesh[]>();for(const child of [...parent.children]){const m=child as T.Mesh;if(!m.isMesh||m.children.length||Array.isArray(m.material))continue;const a=bins.get(m.material);if(a)a.push(m);else bins.set(m.material,[m])}
 for(const [material,parts] of bins)if(parts.length>1){const ar=parts.map(p=>{p.updateMatrix();const g=p.geometry.index?p.geometry.toNonIndexed():p.geometry.clone();g.applyMatrix4(p.matrix);return g});let baked:T.BufferGeometry|null=null;try{baked=mergeGeometries(ar,false)}finally{for(const g of ar)g.dispose()}
 if(!baked)continue;owned.push(baked);const m=new T.Mesh(baked,material);m.name='ripple.gear.layer.'+parts.map(v=>v.name).join('+');m.castShadow=parts[0].castShadow;m.receiveShadow=parts[0].receiveShadow;for(const o of parts)o.removeFromParent();parent.add(m);}}
 return()=>{for(const g of owned)g.dispose()};}
export class SelectedWearables{
 private readonly skin:T.SkinnedMesh|undefined;private readonly safe:boolean;private readonly plan:GearSurfacePlan|null;
 private cache=new Map<string,Kit>();private indices=new Map<number,T.BufferAttribute>();
 private active={weapon:-1,armor:-1,charm:-1};private mapleAwake=false;private keepMask=-1;private lastT=-1;private armorHost?:T.Object3D;private fault=new Set<string>();
 constructor(private hero:T.Object3D){
  const o=hero.getObjectByName('moss.hero.folded-and-bound') as T.SkinnedMesh|undefined;this.skin=o?.isSkinnedMesh?o:undefined;this.plan=this.skin?gearSurfaces(this.skin):null;this.safe=!!this.plan;
 }
 private createBlade():Kit|undefined{
  const host=this.hero.getObjectByName('moss.hero.knife.hilt'),hinge=this.hero.getObjectByName('moss.hero.knife.fold'),tip=this.hero.getObjectByName('moss.hero.knife.tip'),leaf=tip?.parent;
  if(!this.safe||!host||!hinge||!tip||!leaf||!(leaf as T.Bone).isBone)return;
  const a=createBellTonebladeMesh();const d1=nativeDir(host,hinge),d2=nativeDir(leaf,tip);
  if(d1.length<.48||d1.length>.68||d2.length<.51||d2.length>.72){a.dispose();return}
  const g=metric(host,'ripple.gear.A027.grip-fit'),tail=metric(leaf,'ripple.gear.A027.hinge-fit');rollRig(g,d1.axis);rollRig(tail,d2.axis);g.add(a.root);a.root.name='ripple.gear.A027';
  // Real twin paper rails have uniform cross-section. Split their original four
  // box strips once at the physical old hinge, same coloured faces/materials/width.
  // Resting fork is compact; opening follows the live original bladeLeaf bone, not input timers.
  for(const name of ['prong_l','prong_r','prong_edge_l','prong_edge_r']){
   const m=a.root.getObjectByName(name) as T.Mesh,m2=m.clone(false);m.geometry.computeBoundingBox();const b=m.geometry.boundingBox!,sy=m.scale.y,baseY=a.bones.blade_body.position.y+m.position.y+b.min.y*sy;
   const src=b.max.y-b.min.y;const visible=d1.length-baseY;
   m.scale.y=visible/src;m.position.y=baseY-a.bones.blade_body.position.y-b.min.y*m.scale.y;
   m2.name=name+'.hinged';m2.scale.y=d2.length/src;m2.position.set(m.position.x,-b.min.y*m2.scale.y,m.position.z);
   tail.add(m2);
   if(name==='prong_l'||name==='prong_r'){const end=new T.Object3D();end.name='ripple.gear.A027.edge.'+name.slice(-1);end.position.set(m.position.x,d2.length,m.position.z);tail.add(end);}
  }
  const end=a.sockets.bladeTip;tail.add(end);end.name='ripple.gear.A027.tip';end.position.set(0,d2.length,0);
  a.sockets.grip.name='ripple.gear.A027.hilt';
  const baseSurfaces=batch(a.root),railSurfaces=batch(tail);return{groups:[g,tail],close:()=>{remove([g,tail]);baseSurfaces();railSurfaces();a.dispose()},animate:(_,dt)=>a.update(dt)};
 }
 private createArmor():Kit|undefined{
  const neck=this.hero.getObjectByName('moss.hero.travel.shoulders'),mantle=this.hero.getObjectByName('moss.hero.gear.mantle');
  if(!this.safe||!neck||!mantle)return;
  const a=createNacreShouldersArmor(),g=metric(neck,'ripple.gear.A032.neck-fit');g.add(a.root);a.root.name='ripple.gear.A032';
  // Render clothing outside the existing courier, instead of placing the small standalone
  // vest behind the shirt at the old rear mantle hinge. Neck and arm span stay authoritative.
  // Scale width and depth of cloth only, leaving shoulder-shell features in authored proportions.
  const vest=a.root.getObjectByName('plum_vest') as T.Mesh;
  vest.scale.x*=1.52;vest.scale.z*=1.70;vest.scale.y*=1.09;vest.position.y-=.005;
  // The labelled child has the same live shoulder joints but a wider, lower hood.
  // Keep the original two shells joined over its upper sleeves instead of behind its cheeks.
  const child=this.plan?.kind==='labelled';
  for(const n of ['nacre_pauldron_l','nacre_pauldron_r']){const s=a.root.getObjectByName(n)!;s.position.x*=child?1.40:1.23;s.position.y+=child?.002:.075;s.position.z+=child?.029:.008;s.scale.z*=1.04;}
  for(const n of ['chest_shell_top','chest_shell_bot']){const s=a.root.getObjectByName(n);if(s)s.position.z+=.067;}
  a.bones.clasp_front.position.z+=.074;
  const spot=new T.Object3D(),button=a.root.getObjectByName('button_r') as T.Mesh;button.updateMatrix();button.geometry.computeBoundingBox();spot.position.set(0,button.geometry.boundingBox!.max.y,0).applyMatrix4(button.matrix);spot.name='ripple.gear.A032.strap-pin';button.parent!.add(spot);this.armorHost=spot;const outerSurfaces=batch(a.root);
  return{groups:[g],close:()=>{remove([g]);outerSurfaces();a.dispose()},animate:(_,dt)=>a.update(dt)};
 }
 private createCharm(id:number):Kit|undefined{
  const head=this.hero.getObjectByName('moss.hero.gear.charm');if(!head)return;
  const a=id===0?createPaperFourleafMesh():createWarmMapleClaspMesh(),code=id===0?'A036':'A039';
  const g=metric(head,'ripple.gear.'+code+'.plate-fit');g.add(a.root);a.root.name='ripple.gear.'+code;
  const socket=a.sockets.charmMount;const plug=socket.getWorldPosition(new T.Vector3());a.root.position.sub(a.root.worldToLocal(plug));socket.name='ripple.gear.'+code+'.mount';
  if(id===3)a.setVariantState(this.mapleAwake?'awakened':'normal');
  return{groups:[g],close:()=>{remove([g]);a.dispose()},animate:(t)=>a.sampleIdleSway(t,.32),awaken:id===3?(on)=>a.setVariantState(on?'awakened':'normal'):undefined};
 }
 private toggle(key:string,want:boolean,create:()=>Kit|undefined){
  let v=this.cache.get(key);if(want&&!v&&!this.fault.has(key))try{v=create();if(v)this.cache.set(key,v);else this.fault.add(key)}catch{this.fault.add(key)}
  if(v)for(const g of v.groups)g.visible=want;return !!(want&&v);
 }
 private mask(mask:number){if(!this.safe||!this.skin||mask===this.keepMask)return;this.keepMask=mask;
  if(mask===0){this.skin.geometry.setIndex(null);return;}let b=this.indices.get(mask);if(!b){const kept:number[]=[];
  const plan=this.plan!,reject=new Uint8Array(plan.count);
  if(mask&1) for(const [a,z] of plan.hide.weapon)reject.fill(1,a,z);
  if(mask&2) for(const [a,z] of plan.hide.mantle)reject.fill(1,a,z);
  for(let i=0;i<plan.count;i++)if(!reject[i])kept.push(i);
  b=plan.count<65536?new T.Uint16BufferAttribute(kept,1):new T.Uint32BufferAttribute(kept,1);this.indices.set(mask,b)}this.skin.geometry.setIndex(b);
 }
 update(eq:Eq){
  if(eq.weapon===this.active.weapon&&eq.armor===this.active.armor&&eq.charm===this.active.charm)return;
  const blade=this.toggle('27',eq.weapon===3,()=>this.createBlade()),armor=this.toggle('32',eq.armor===2,()=>this.createArmor());
  this.toggle('36',eq.charm===0,()=>this.createCharm(0));this.toggle('39',eq.charm===3,()=>this.createCharm(3));this.mask((blade?1:0)|(armor?2:0));
  this.active={...eq};for(const [k,v] of this.cache)if(k==='36'||k==='39'){
   const g=v.groups[0],base=this.hero.getObjectByName('moss.hero.gear.charm')!;
   // The original shirt peg or the actual fitted pearl breastplate's exterior
   // takes the same charm; do not let the assembly disappear inside the new shell.
   const pin=this.plan?.kind==='labelled'?this.hero.getObjectByName('moss.hero.gear.charm.pin'):undefined;
   const parent=armor&&this.armorHost?this.armorHost:pin||base;if(g.parent!==parent)parent.add(g);const ws=parent.getWorldScale(temp);g.scale.set(1/ws.x,1/ws.y,1/ws.z);
   // For the original shirt, follow its authored brass button front: centre
   // [.06,1.26,.19] against the named peg [.052,1.243,.166], with a .014m dome.
   if(armor||pin){g.position.set(0,0,0)}else if(this.plan?.kind==='original'){g.position.set(.008,.017,.038)}else g.position.set(0,0,0);
  }
 }
 overridesCharm(id:number){return(id===0||id===3)&&!!this.cache.get(id===0?'36':'39')?.groups[0].visible}
 step(t:number,awake=false){if(awake!==this.mapleAwake){this.mapleAwake=awake;this.cache.get('39')?.awaken?.(awake)}if(t===this.lastT)return;const dt=this.lastT>=0&&t>this.lastT?Math.min(3,t-this.lastT)/60:1/60;this.lastT=t;for(const s of this.cache.values())if(s.groups[0].visible)s.animate?.(t/60,dt);}
 dispose(){this.mask(0);for(const s of this.cache.values())s.close();this.cache.clear();this.indices.clear();}
}
