import * as T from 'three';
import type {Feedback} from '../game/contract.ts';
import type {RobeWitness} from './a017-surface.ts';
import {createArmorPaper} from './armor-paper.ts';
import {createBreakInk} from './break-ink.ts';
import {createEmberInk} from './ember-ink.ts';
import {makeInkPalette,writeInkRange} from './frame-ink.ts';
import {createLanternGustTrails} from './lantern-gust-trail.ts';
import {createTideInk} from './tide-ink.ts';
import {createWindInk} from './wind-ink.ts';

type P={x:number;y:number;z:number};
const cl=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const sm=(v:number)=>(v=cl(v),v*v*(3-2*v));
const rgb=makeInkPalette();

export const MARK_POOL_CAP=23;

/** Pre-allocated dynamic triangle stream shared by all combat ink FX. */
export function createDynamicInkBatch(max=4200){
 const g=new T.BufferGeometry(),
  po=new T.Float32BufferAttribute(new Float32Array(max*3),3),
  co=new T.Float32BufferAttribute(new Float32Array(max*4),4);
 po.setUsage(T.DynamicDrawUsage);
 co.setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',po);
 g.setAttribute('color',co);
 g.setDrawRange(0,0);
 const uploadPos=writeInkRange(po),uploadColor=writeInkRange(co);
 const m=new T.MeshBasicMaterial({
  name:'Ink, chalk and mica strips',
  vertexColors:true,
  transparent:true,
  side:T.DoubleSide,
  depthWrite:false,
  depthTest:true,
  toneMapped:false,
 });
 const mesh=new T.Mesh(g,m);
 mesh.frustumCulled=false;
 mesh.renderOrder=6;
 let n=0;
 function vertex(p:P,c:T.Color,a:number){
  po.setXYZ(n,p.x,p.y,p.z);
  co.setXYZW(n,c.r,c.g,c.b,a);
  n++;
 }
 function tri(a:P,b:P,c:P,col:string,opacity:number,ba=opacity,ca=opacity){
  if(n+3>max||Math.max(opacity,ba,ca)<.007)return;
  const tint=rgb(col);
  vertex(a,tint,opacity);
  vertex(b,tint,ba);
  vertex(c,tint,ca);
 }
 function quad(a:P,b:P,c:P,d:P,col:string,alpha:number,end=alpha){
  tri(a,b,c,col,alpha,alpha,end);
  tri(c,d,a,col,end,end,alpha);
 }
 return {
  mesh,
  tri,
  quad,
  start(){n=0;},
  end(){
   g.setDrawRange(0,n);
   mesh.visible=n>0;
   if(n){uploadPos(n*3);uploadColor(n*4);}
  },
  dispose(){g.dispose();m.dispose();},
  get count(){return n;},
  get capacity(){return max;},
 };
}
export type DynamicInkBatch=ReturnType<typeof createDynamicInkBatch>;

function pieceGeo(){
 const g=new T.BufferGeometry();
 const A=[-.70,-.04,-.25],B=[-.16,.02,-.57],C=[.69,.04,-.17],D=[.52,-.04,.30],E=[-.38,-.07,.47],F=[-.04,.245,.015];
 const p:number[]=[],co:number[]=[];
 [[A,B,F,1],[B,C,F,1],[C,D,F,.76],[D,E,F,.67],[E,A,F,.84]].forEach(row=>{
  const pts=row.slice(0,3) as number[][],tone=row[3] as number;
  pts.forEach(v=>{p.push(...v);co.push(tone,tone,tone);});
 });
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(co,3));
 g.computeVertexNormals();
 return g;
}

type Bit={
 live:boolean;t:number;life:number;
 x:number;y:number;z:number;
 vx:number;vy:number;vz:number;
 size:number;thin:boolean;roll:number;pitch:number;spin:number;color:string;
};

/** Fixed-capacity instanced folded-paper debris pool with ring-buffer overwrite on saturation. */
export function createPooledPieces(low:boolean){
 const cap=low?28:56,g=pieceGeo();
 const mat=new T.MeshBasicMaterial({
  name:'Pooled folded paper',
  side:T.DoubleSide,
  vertexColors:true,
  toneMapped:false,
  depthWrite:true,
 });
 const mesh=new T.InstancedMesh(g,mat,cap);
 mesh.name='fx.recycled-folded-shreds';
 mesh.frustumCulled=false;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 mesh.count=0;
 mesh.visible=false;
 mesh.renderOrder=1;
 // Three lazily creates the tint attribute on the first setColorAt. Warm
 // that fixed-capacity buffer outside of the first real hit frame.
 mesh.setColorAt(0,rgb('#ffffff'));
 const colors=mesh.instanceColor!,
  uploadMatrices=writeInkRange(mesh.instanceMatrix),
  uploadColors=writeInkRange(colors);
 const obj=new T.Object3D(),
  particles=Array.from({length:cap},():Bit=>({
   live:false,t:0,life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,size:0,thin:false,roll:0,pitch:0,spin:0,color:'#ffffff',
  }));
 let cursor=0,limit=cap;
 function emit(
  t:number,life:number,x:number,y:number,z:number,
  vx:number,vy:number,vz:number,size:number,thin:boolean,
  roll:number,pitch:number,spin:number,color:string,
 ){
  const b=particles[cursor++%limit];
  b.t=t;b.life=life;b.x=x;b.y=y;b.z=z;b.vx=vx;b.vy=vy;b.vz=vz;
  b.size=size;b.thin=thin;b.roll=roll;b.pitch=pitch;b.spin=spin;b.color=color;b.live=true;
 }
 function frame(t:number){
  let count=0;
  for(const b of particles){
   if(!b.live)continue;
   const s=(t-b.t)/60;
   if(s<0)continue;
   if(s>b.life){b.live=false;continue;}
   const gravity=10.6,
    land=(b.vy+Math.sqrt(Math.max(0,b.vy*b.vy+2*gravity*Math.max(0,b.y-.018))))/gravity,
    j=Math.min(s,land),rest=Math.max(0,s-land),
    drag=j*(1-.43*j),glide=rest>0?.018*(1-Math.exp(-rest*12)):0;
   const alphaScale=cl((b.life-s)/.105),size=b.size*Math.sqrt(alphaScale);
   obj.position.set(b.x+b.vx*(drag+glide),Math.max(.019,b.y+b.vy*j-.5*gravity*j*j),b.z+b.vz*(drag+glide));
   obj.rotation.set(b.pitch*.6+j*b.spin*.45,b.roll+j*b.spin,b.pitch+j*b.spin*.83);
   if(rest>0){obj.rotation.x*=1-sm(rest/.08);obj.rotation.z*=1-sm(rest/.08);}
   obj.scale.set(size,b.thin?size*.27:size*.72,b.thin?size*.19:size*.75);
   obj.updateMatrix();
   mesh.setMatrixAt(count,obj.matrix);
   mesh.setColorAt(count,rgb(b.color));
   count++;
  }
  mesh.count=count;
  mesh.visible=count>0;
  if(count){uploadMatrices(count*16);uploadColors(count*3);}
 }
 return {
  mesh,
  emit,
  frame,
  setLow(yes:boolean){
   const next=yes?Math.min(28,cap):cap;
   if(next!==limit){limit=next;for(let i=limit;i<cap;i++)particles[i].live=false;}
  },
  clear(){for(const b of particles)b.live=false;mesh.count=0;mesh.visible=false;cursor=0;},
  get activeCount(){let c=0;for(const b of particles)if(b.live)c++;return c;},
  get capacity(){return limit;},
  get maxCapacity(){return cap;},
  dispose(){g.dispose();mat.dispose();mesh.dispose();},
 };
}

export type PooledMark={e:Feedback|null;t:number;robe?:RobeWitness;robeSlot:RobeWitness};

/** Bounded contact-mark object pool with safe oldest-slot eviction when saturated. */
export function createMarkPool(capacity=MARK_POOL_CAP){
 const marks:PooledMark[]=[];
 const freeMarks:PooledMark[]=Array.from({length:capacity},():PooledMark=>({
  e:null,
  t:0,
  robeSlot:{skin:null as unknown as T.SkinnedMesh,ids:[0,0,0],b:new T.Vector3()},
 }));
 function retire(m:PooledMark){
  m.e=null;
  m.t=0;
  m.robe=undefined;
  m.robeSlot.skin=null as unknown as T.SkinnedMesh;
  freeMarks.push(m);
 }
 function add(e:Feedback,cap:number,robe?:RobeWitness){
  const effectiveCap=Math.max(1,Math.min(cap,capacity));
  while(marks.length>=effectiveCap||freeMarks.length===0){
   const oldest=marks.shift();
   if(!oldest)break;
   retire(oldest);
  }
  const m=freeMarks.pop()!;
  m.e=e;
  m.t=e.tick;
  if(robe){
   m.robeSlot.skin=robe.skin;
   m.robeSlot.ids[0]=robe.ids[0];
   m.robeSlot.ids[1]=robe.ids[1];
   m.robeSlot.ids[2]=robe.ids[2];
   m.robeSlot.b.copy(robe.b);
   m.robe=m.robeSlot;
  }else{
   m.robe=undefined;
  }
  marks.push(m);
  return m;
 }
 function prune(t:number){
  let keep=0;
  for(let i=0;i<marks.length;i++){
   const m=marks[i],e=m.e!;
   if(t-m.t<(e.fieldCutDamage?36:e.kind==='heavy-start'?14:20))marks[keep++]=m;
   else retire(m);
  }
  marks.length=keep;
 }
 function clear(){
  while(marks.length)retire(marks.pop()!);
 }
 return {
  marks,
  add,
  prune,
  clear,
  get activeCount(){return marks.length;},
  get freeCount(){return freeMarks.length;},
  get capacity(){return capacity;},
 };
}

/** Unified combat FX pool container used by FieldFX and headless pool tests. */
export function createCombatFxPool(low=false){
 const group=new T.Group();
 group.name='Moss.Typed.CombatFxPool';
 const ink=createDynamicInkBatch(low?2400:4100);
 const bits=createPooledPieces(low);
 const markPool=createMarkPool(MARK_POOL_CAP);
 const wind=createWindInk();
 const tide=createTideInk();
 const breaking=createBreakInk();
 const embers=createEmberInk();
 const armorPaper=createArmorPaper();
 const lanternTrails=createLanternGustTrails();
 group.add(bits.mesh,ink.mesh);
 function reset(){
  markPool.clear();
  bits.clear();
  wind.reset();
  breaking.reset();
  embers.reset();
  armorPaper.reset();
  lanternTrails.reset();
  ink.start();
  ink.end();
 }
 function stats(){
  return {
   sceneChildren:group.children.length,
   marksActive:markPool.activeCount,
   marksFree:markPool.freeCount,
   marksCapacity:markPool.capacity,
   piecesActive:bits.activeCount,
   piecesCapacity:bits.capacity,
   armorActive:armorPaper.activeCount,
   armorCapacity:armorPaper.capacity,
   lanternTrailsActive:lanternTrails.activeCount,
   lanternTrailsCapacity:lanternTrails.capacity,
   windActive:wind.active,
   breakActive:breaking.active,
   emberActive:embers.active,
   inkVertices:ink.count,
  };
 }
 function dispose(){
  reset();
  ink.dispose();
  bits.dispose();
  group.clear();
 }
 return {group,ink,bits,markPool,wind,tide,breaking,embers,armorPaper,lanternTrails,reset,stats,dispose};
}
