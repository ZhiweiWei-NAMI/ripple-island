import {Vector3,Ray,Matrix4} from 'three';
import type {GameState,Pawn} from '../game/contract.ts';
import {NativeCreature} from './creatures.ts';
import {KiteContactSurface,type KiteSheetTouch} from './kiteContactSurface.ts';
/** Fixed-step native skin for individually supported practice actors. Physics and rendering borrow
 * the same posed originals. The Wind practice kite also borrows its own native
 * paper-body surface; no renderer, framebuffer or browser frame readback. */
type Segment={x:number;y:number;z:number;dx:number;dy:number;dz:number};
type Unit={actor:NativeCreature;surface?:ReturnType<typeof skinSurface>;kite?:KiteContactSurface;poseTick?:number};
type Counts={queries:number;triangles:number;mixedVerts:number;maxFaces:number;maxVerts:number};
type Pool={epoch:number;units:Map<string,Unit>;stats:Counts};
const pools=new WeakMap<GameState,Pool>(),origin=new Vector3(),dir=new Vector3(),P=new Vector3(),ray=new Ray();
function pool(s:GameState){let p=pools.get(s);if(p?.epoch!==s.epoch){releaseFieldCast(s);p={epoch:s.epoch,units:new Map(),stats:{queries:0,triangles:0,mixedVerts:0,maxFaces:0,maxVerts:0}};pools.set(s,p);}return p!;}
export function releaseFieldCast(s:GameState){const p=pools.get(s);if(!p)return;for(const u of p.units.values())u.actor.dispose();pools.delete(s);}
function unit(s:GameState,b:Pawn){const p=pool(s),id=b.id!;let u=p.units.get(id);if(!u){u={actor:new NativeCreature(b.look!,id)};p.units.set(id,u);}return u;}
export function fieldLook(b:Pawn){return b.look==='moss-hopper'||b.look==='moss-roller';}
export function advanceFieldCast(s:GameState){for(const b of [s.boss,...(s.adds??[])])if(b&&b.id&&fieldLook(b))unit(s,b).actor.update(s,b);}
export function displayFieldCast(s:GameState,b:Pawn){const a=unit(s,b).actor;
 if(!isPaperKiteField(s,b))a.update(s,b); // rendering only lends the already-committed kite pose.
 return {world:a.world,update:()=>{},setHitWhite:(w:number)=>a.setHitWhite(w),dispose:()=>{}};}
export function fieldNarrowStats(s:GameState){const v=pools.get(s)?.stats;return v?{...v}:null;}
/** Exactly one original rig in the Wind optional practice. Formal Boss,
 * arrows/skills/shields and all generic ordinary hurtboxes stay as authored. */
export function isPaperKiteField(s:GameState,b=s.boss){
 return !!b&&b.look==='paper-kite'&&b.id==='paper-kite'&&s.journey?.island==='wind-lantern'&&s.journey.region==='arena'&&s.journey.encounter==='field';
}
export function releasePaperKite(s:GameState){
 const p=pools.get(s),u=p?.units.get('paper-kite');if(!p||!u)return;
 u.actor.dispose();p.units.delete('paper-kite');if(!p.units.size)pools.delete(s);
}
export function advancePaperKite(s:GameState){
 if(!isPaperKiteField(s))return;
 const b=s.boss!,u=unit(s,b);u.actor.update(s,b);u.poseTick=s.tick;
}
export function paperKiteContact(s:GameState,b:Pawn,l:Segment,limit:number,visible:(p:Point3)=>boolean):KiteSheetTouch|null{
 if(!isPaperKiteField(s,b))return null;
 const u=unit(s,b);
 // Ordinary melee resolves before physics. Use the pose of the last committed
 // body positions (also rendered), not an interpolated future wing or root.
 return (u.kite??=new KiteContactSurface(u.actor)).touch(u.poseTick??-1,l,limit,b,visible);
}

type Box={min:number[];max:number[];a?:Box;b?:Box;ids?:number[]};
type Point3={x:number;y:number;z:number};
const templates=new Map<string,ReturnType<typeof buildTemplate>>(),M=new Matrix4(),L=new Vector3(),Q=new Vector3(),D=new Vector3(),local=new Ray(),lp=new Vector3();
function buildTemplate(a:NativeCreature){
 const t=a.fieldTopology(),verts=t.v.map(v=>new Vector3(v[0]*.001,v[1]*.001,v[2]*.001)),idx=t.f,indices=new Map<number,number[]>(),mixed:number[]=[],first=new Int32Array(t.v.length).fill(-1);
 for(let i=0;i<idx.length;i++){const f=idx[i],bones:number[]=[];for(let j=0;j<3;j++){const vi=f[j],v=t.v[vi];if(first[vi]<0)first[vi]=i*3+j;bones.push(v.length===4?v[3]:-1);}
  if(bones[0]>=0&&bones.every(n=>n===bones[0])){let arr=indices.get(bones[0]);if(!arr)indices.set(bones[0],arr=[]);arr.push(i);}else mixed.push(i);}
 function tree(ids:number[]):Box{const box:Box={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};for(const i of ids){const f=idx[i];for(let j=0;j<3;j++){const v=verts[f[j]];for(let k=0;k<3;k++){const c=v.getComponent(k);if(c<box.min[k])box.min[k]=c;if(c>box.max[k])box.max[k]=c;}}}
  if(ids.length<=8){box.ids=ids;return box;}const ext=box.max.map((v,i)=>v-box.min[i]),k=ext.indexOf(Math.max(...ext));
  const center=(id:number)=>{const f=idx[id];return verts[f[0]].getComponent(k)+verts[f[1]].getComponent(k)+verts[f[2]].getComponent(k);};
  ids.sort((i,j)=>center(i)-center(j));const mid=ids.length>>1;box.a=tree(ids.slice(0,mid));box.b=tree(ids.slice(mid));return box;}
 return {verts,idx,mixed,first,rigid:Array.from(indices,([j,ids])=>({j,tree:tree(ids)}))};
}
function skinSurface(a:NativeCreature){let t=templates.get(a.look);if(!t){t=buildTemplate(a);templates.set(a.look,t);}return{t,verts:new Array<Vector3|undefined>(t.verts.length),stamps:new Int32Array(t.verts.length).fill(-1)};}
function slab(box:Box,A:Vector3,B:Vector3,lim:number){let lo=.027,hi=lim;for(let k=0;k<3;k++){const p=A.getComponent(k),d=B.getComponent(k);
 if(Math.abs(d)<1e-9){if(p<box.min[k]-.0001||p>box.max[k]+.0001)return false;continue;}
 const v=(box.min[k]-p)/d,w=(box.max[k]-p)/d;lo=Math.max(lo,Math.min(v,w));hi=Math.min(hi,Math.max(v,w));if(lo>hi+.000001)return false;}return true;}
export function nativeFieldContact(s:GameState,b:Pawn,l:Segment,lim:number){
 const p=pool(s),stats=p.stats,u=unit(s,b),m=u.actor.rig.skin,g=(u.surface??=skinSurface(u.actor)),t=g.t;origin.set(l.x,l.y,l.z);dir.set(l.dx,l.dy,l.dz);ray.set(origin,dir);
 let nearest=lim+.000001,face=-1,tris=0,vcount=0;stats.queries++;
 for(const group of t.rigid){
  M.copy(m.matrixWorld).multiply(m.bindMatrixInverse).multiply(m.skeleton.bones[group.j].matrixWorld).multiply(m.skeleton.boneInverses[group.j]).multiply(m.bindMatrix).invert();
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
