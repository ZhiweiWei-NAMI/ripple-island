import {Triangle,Vector3,type BufferAttribute,type InterleavedBufferAttribute,type Object3D,type Scene,type SkinnedMesh} from 'three';
import type {ArmorBreakReceipt,Feedback,GameState} from '../game/contract.ts';
import type {SkillInk} from './skill-ink.ts';

type Material=ArmorBreakReceipt['material'];
type Part='outer-shell'|'crab-bib'|'bell-skirt'|'wind-shield';
type Triplet=readonly[number,number,number];
type Axes={X:Vector3;Y:Vector3;N:Vector3};
type PartCache=Partial<Record<Part,Triplet[]>>;
type Surface={p:Vector3;n:Vector3;tri:Triplet;gap:number};
const target:{[K in Material]:string}={'crab-shell':'crab-king','bell-skirt':'bell-shell','wind-shield':'wind-guard'};
const bone:Record<Part,string>={'outer-shell':'shell.hinge','crab-bib':'armor.bib','bell-skirt':'shell.hinge','wind-shield':'shield'};
const inks:Record<Part,readonly[string,string,string,string,string]>={
 'outer-shell':['#624539','#b96746','#edd0a1','#fff0c7','#ffd9a5'],
 'crab-bib':['#633b38','#a85647','#d88e68','#ffe8bb','#f8c88a'],
 'bell-skirt':['#442943','#775778','#b18faf','#fae0b7','#d4bce9'],
 'wind-shield':['#224756','#377a83','#76c5bd','#e3f2ce','#b5e8db']
};
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=(v:number)=>(v=clamp(v),v*v*(3-2*v));
const vec=()=>new Vector3();
const ranged=(n:number,k:number)=>{let s=((n+3)*1103515245+(k+7)*1013904223)|0;s=(s*1664525+1013904223)|0;s^=s>>>15;return (s>>>0)/4294967296;};
const isLayer=(v:number)=>v===0||v===1||v===2;

/** The heavy's radius is not a shield radius. No unnamed generic "break",
 * proposed aim, damage number or stagger can start this material-specific ink. */
export function armorReceipt(e:Feedback,events:readonly Feedback[]){
 const a=e.armorBreak;
 if(e.kind!=='break'||e.source!=='hero'||e.target!=='boss'||!a||a.cause!=='heavy'||
    target[a.material]!==e.targetId||!isLayer(a.before)||!isLayer(a.after)||a.before-a.after!==1||
    a.material!=='crab-shell'&&a.before!==1||!Number.isInteger(a.actionId)||a.actionId<1||
    !Number.isInteger(a.impactEventId)||a.impactEventId>=e.id||
    !Number.isFinite(e.x)||!Number.isFinite(e.y)||!Number.isFinite(e.z)||
    !Number.isFinite(e.nx)||!Number.isFinite(e.nz)||Math.hypot(e.nx,e.nz)<.8)return null;
 return events.some(i=>i.id===a.impactEventId&&i.epoch===e.epoch&&i.tick===e.tick&&
   i.kind==='heavy-impact'&&i.source==='hero'&&i.target==='world')?a:null;
}
const partOf=(a:ArmorBreakReceipt):Part=>a.material==='crab-shell'?(a.before===2?'outer-shell':'crab-bib'):a.material;
export function storyCrabReceipt(e:Feedback,s:GameState):ArmorBreakReceipt|null{
 if(e.kind!=='break'||e.source!=='hero'||e.target!=='boss'||e.armorBreak||e.targetId||
    s.journey?.island!=='moon-shell'||s.moonRematch||s.boss?.id!=='crab-king'||
    !Number.isInteger(s.hero?.actionId)||s.hero.actionId<1||
    !Number.isFinite(e.x)||!Number.isFinite(e.y)||!Number.isFinite(e.z)||
    !Number.isFinite(e.nx)||!Number.isFinite(e.nz)||Math.hypot(e.nx,e.nz)<.8)return null;
 const hit=s.events.find(i=>i.id<e.id&&i.epoch===e.epoch&&i.tick===e.tick&&
   i.kind==='heavy-impact'&&i.source==='hero'&&i.target==='world');
 return hit?{material:'crab-shell',before:2,after:0,actionId:s.hero.actionId,impactEventId:hit.id,cause:'heavy'}:null;
}
const cache=new WeakMap<SkinnedMesh,PartCache>();
const vecs=Array.from({length:8},vec),plane=new Triangle(vecs[0],vecs[1],vecs[2]);
function strength(ix:BufferAttribute|InterleavedBufferAttribute,w:BufferAttribute|InterleavedBufferAttribute,v:number,j:number){
 let s=0;for(let k=0;k<Math.min(ix.itemSize,w.itemSize,4);k++)if(ix.getComponent(v,k)===j)s+=w.getComponent(v,k);return s;
}
function nativeFaces(s:SkinnedMesh,part:Part){
 let item=cache.get(s);if(!item){item={};cache.set(s,item);}
 let ret=item[part];if(ret)return ret;ret=[];item[part]=ret;
 const g=s.geometry,idx=g.index,p=g.getAttribute('position'),ix=g.getAttribute('skinIndex'),w=g.getAttribute('skinWeight');
 const local=bone[part],qualified=s.name.slice(0,-'.folded-and-bound'.length)+'.'+local;
 const joint=s.skeleton.bones.findIndex(o=>o.name===qualified||o.name===local);
 if(joint<0||!ix||!w||!p)return ret;
 // Cache only real paper triangles with predominantly that physical part's
 // bone support. Do not sample enemy body, hands, face or a proxy collider.
 const n=idx?.count??p.count,tag=new Float32Array(p.count);
 for(let i=0;i<p.count;i++)tag[i]=strength(ix,w,i,joint);
 for(let i=0;i+2<n;i+=3){
  const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
  if(Math.min(tag[a],tag[b],tag[c])>=.58)ret.push([a,b,c]);
 }
 return ret;
}
function registered(scene:Object3D,id:string){
 const o=scene.getObjectByName('moss.cast.'+id+'.folded-and-bound') as SkinnedMesh|undefined;
 return o?.isSkinnedMesh&&o.visible&&o.parent?.visible&&o.skeleton?.bones?.length?o:null;
}
function surface(s:SkinnedMesh,part:Part,e:Feedback):Surface|null{
 const faces=nativeFaces(s,part);
 if(!faces.length)return null;
 s.updateWorldMatrix(true,true);
 const pos=vecs[3].set(e.x,e.y,e.z),normal=vecs[4].set(e.nx,0,e.nz).normalize(),pt=vecs[5],n=vecs[6];
 let record:Surface|null=null,score=.76*.76;
 for(const f of faces){
  s.getVertexPosition(f[0],plane.a).applyMatrix4(s.matrixWorld);
  s.getVertexPosition(f[1],plane.b).applyMatrix4(s.matrixWorld);
  s.getVertexPosition(f[2],plane.c).applyMatrix4(s.matrixWorld);
  if(plane.getArea()<1e-7)continue;
  plane.closestPointToPoint(pos,pt);plane.getNormal(n);
  const d=pt.distanceToSquared(pos),front=n.dot(normal),cost=d+.020*Math.max(0,-front);
  if(cost<score){
   score=cost;
   if(!record)record={p:vec(),n:vec(),tri:f,gap:0};
   record.p.copy(pt);record.n.copy(n);record.tri=f;record.gap=Math.sqrt(d);
  }
 }
 return record;
}
type Cast={e:Feedback;part:Part;mount:Surface;forward:Vector3;side:Vector3};
const LIFE=23;
export function createArmorPaper(){
 let readyEpoch=-1;
 const casts:Cast[]=[];
 const used=new Set<string>();
 const v=Array.from({length:18},vec);
 const up=new Vector3(0,1,0);
 function reset(){casts.length=0;used.clear();readyEpoch=-1;}
 function prepare(scene:Scene,s:GameState){
  if(readyEpoch===s.epoch)return;
  const adds=s.adds;
  for(let i=-1;i<(adds?.length??0);i++){
   const p=i<0?s.boss:adds![i];
   if(!p?.id)continue;
   const a=p.foeArmor?.material??(p.id==='crab-king'?'crab-shell':null);
   if(!a)continue;
   const body=registered(scene,p.id);
   if(!body)return;
   if(a==='crab-shell'){nativeFaces(body,'outer-shell');nativeFaces(body,'crab-bib');}
   else nativeFaces(body,a);
  }
  readyEpoch=s.epoch;
 }
 function take(scene:Scene,s:GameState,e:Feedback){
  const a=armorReceipt(e,s.events)??storyCrabReceipt(e,s);
  const tid=e.targetId??(a?target[a.material]:undefined);
  if(!a||e.epoch!==s.epoch||!tid||s.tick<e.tick||s.tick-e.tick>7)return false;
  const key=e.epoch+':'+a.actionId+':'+tid;
  if(used.has(key))return false;
  const skin=registered(scene,tid);
  if(!skin)return false;
  const part=partOf(a),mount=surface(skin,part,e)??(part==='crab-bib'?surface(skin,'outer-shell',e):null);
  if(!mount)return false;
  used.add(key);
  const f=new Vector3(e.nx,0,e.nz).normalize(),side=new Vector3(f.z,0,-f.x);
  if(mount.n.dot(f)<-.01)mount.n.negate();
  casts.push({e,part,mount,forward:f,side});
  if(casts.length>4)casts.shift();
  return true;
 }
 function split(b:SkillInk,w:Cast,age:number,fade:number,calm:boolean){
  if(age>=13)return;
  const o=w.mount.p,N=w.mount.n,u=w.side,f=1-ease((age-2)/11);
  const col=inks[w.part],wide=w.part==='wind-shield'?.205:w.part==='bell-skirt'?.167:.252;
  const tall=w.part==='bell-skirt'?.295:w.part==='wind-shield'?.199:.218;
  const T=v[11].copy(u).addScaledVector(N,-u.dot(N)).normalize();
  if(T.lengthSq()<.12)T.crossVectors(up,N).normalize();
  const Y=v[12].crossVectors(N,T).normalize();
  if(Y.dot(up)<0)Y.negate();
  const lip=calm?.012:.012+.035*ease((age+.3)/7);
  const point=(j:number,x:number,y:number,depth=lip)=>v[j].copy(o).addScaledVector(N,depth).addScaledVector(T,x*wide).addScaledVector(Y,y*tall);
  point(0,-.52,-.76);point(1,-.20,-.20);point(2,-.055,-.11);point(3,-.21,.36);
  point(4,.33,.94);point(5,.28,.27);point(6,.45,.16);point(7,-.12,-.33);
  b.tri(v[0],v[1],v[7],col[0],fade*f);
  b.quad(v[1],v[3],v[5],v[7],col[0],fade*f);
  b.tri(v[3],v[4],v[5],col[0],fade*f);
  b.quad(v[2],v[3],v[5],v[6],col[3],fade*f*.97);
  b.tri(v[3],v[4],v[5],col[4],fade*f);
  if(w.part==='bell-skirt'){
   point(0,-.69,-.12);point(1,-.22,.10);point(2,-.18,.23);point(3,-.59,.08);
   b.quad(v[0],v[1],v[2],v[3],col[3],fade*f*.89);
  }else if(w.part==='wind-shield'){
   point(0,.11,-.40);point(1,.29,-.32);point(2,.91,-.02);point(3,.42,-.47);
   b.quad(v[0],v[1],v[2],v[3],col[4],fade*f*.92);
  }else{
   point(0,-.94,.07);point(1,-.62,.32);point(2,-.28,.39);point(3,-.54,.14);
   b.quad(v[0],v[1],v[2],v[3],col[3],fade*f*.92);
  }
 }
 function piece(b:SkillInk,w:Cast,i:number,count:number,age:number,alpha:number,axes:Axes,calm:boolean){
  const pal=inks[w.part],rng=ranged(w.e.id,i),seed=ranged(w.e.id,i+23),t=(age+.6)/60,
    sgn=i%2===0?-1:1,span=.43+.56*i/(count-1);
  const airy=w.part==='wind-shield',bell=w.part==='bell-skirt',outer=w.part==='outer-shell';
  const swipe=calm?0:(airy?4.05:bell?2.66:outer?3.65:3.16)*t*span;
  const rise=calm?0:Math.max(-.12,(airy?2.38:bell?2.43:3.75)*t*(.31+.63*rng+.41*(i%3))-(bell?8.4:5.3)*t*t);
  const out=calm?.022:(.028+(airy?.87:bell?.65:.90)*t*(.45+.44*seed));
  const near=calm?0:Math.min(.56,(airy?3.07:bell?2.51:3.20)*t);
  const seen=v[16].copy(w.side).multiplyScalar(.43).addScaledVector(axes.X,.81).normalize();
  // The launch point stays on the physical armor. Only the airborne paper
  // opens toward the readable diagonal instead of moving almost edge-on in YZ.
  const o=v[15].copy(w.mount.p).addScaledVector(w.forward,out).addScaledVector(axes.N,near)
   .addScaledVector(seen,sgn*((.036+.11*span)*span+swipe)).addScaledVector(up,(seed-.49)*.195+rise);
  const yaw=sgn*(.24+seed*.81)+(calm?0:sgn*t*(airy?8.6:bell?5.8:6.8));
  const p=v[13].copy(w.side).multiplyScalar(.50).addScaledVector(axes.X,.75);
  if(p.lengthSq()<.08)p.copy(axes.X);
  p.normalize();
  const axis=v[14].copy(up).multiplyScalar(.76).addScaledVector(axes.Y,.32);
  const px=Math.cos(yaw),py=Math.sin(yaw);
  const length=(airy?.218:bell?.278:outer?.275:.214)*(.63+.66*seed),
        width=(airy?.178:bell?.130:outer?.242:.194)*(.77+.45*rng),grow=calm?.82:.76+.24*ease((age+1)/5);
  const map=(j:number,x:number,y:number,depth=0)=>v[j].copy(o)
   .addScaledVector(p,(px*x*width-py*y*length)*grow)
   .addScaledVector(axis,(py*x*width+px*y*length)*grow).addScaledVector(w.forward,depth*grow);
  if(airy){
   // Long cyan paper slats peel sideways. This is not a circular blue blast.
   map(0,-1.16,-.47);map(1,.12,-.74);map(2,1.20,.67);map(3,.03,.089,.065);map(4,-.54,.77);
   b.tri(v[0],v[1],v[3],pal[0],alpha);b.tri(v[1],v[2],v[3],pal[1],alpha);
   b.tri(v[0],v[3],v[4],pal[2],alpha);b.tri(v[3],v[2],v[4],pal[2],alpha);
   map(5,-.88,-.25);map(6,1.09,.62);map(7,-.14,.25,.041);
   b.tri(v[5],v[6],v[7],pal[4],alpha*.94);
  }else if(bell){
   // A dark vertically fluted bell panel with a gold lower rim and a rib.
   map(0,-.69,.91);map(1,.52,.75);map(2,1.05,-.68);map(3,-.86,-.91);
   map(4,.005,-.38,.063);map(5,-.19,.52,.032);
   b.quad(v[0],v[5],v[4],v[3],pal[1],alpha);
   b.quad(v[5],v[1],v[2],v[4],pal[2],alpha);
   b.tri(v[0],v[1],v[5],pal[0],alpha);
   map(6,-.81,-.69);map(7,.81,-.50);map(8,.07,.71,.041);
   b.quad(v[3],v[6],v[7],v[2],pal[3],alpha);
   b.tri(v[4],v[5],v[8],pal[4],alpha*.83);
  }else{
   // Crab fragments keep the cream scallop and a darker fibrous underside.
   // The torn paper edge stays visible on bright sand and on the pale shell.
   map(0,-1.115,-.29,-.012);map(1,-.995,.59,-.012);map(2,-.30,1.06,-.012);
   map(3,.43,.92,-.012);map(4,1.11,.29,-.012);map(5,.54,-.92,-.012);map(6,.10,.105,.032);
   b.quad(v[0],v[1],v[2],v[6],pal[0],alpha);
   b.quad(v[2],v[3],v[4],v[6],pal[0],alpha);
   b.quad(v[4],v[5],v[0],v[6],pal[0],alpha);
   map(0,-.98,-.26);map(1,-.86,.52);map(2,-.29,.94);map(3,.38,.83);
   map(4,.97,.28);map(5,.47,-.78);map(6,.13,.12,.086);
   b.tri(v[0],v[1],v[6],pal[1],alpha);b.quad(v[1],v[2],v[3],v[6],pal[2],alpha);
   b.tri(v[3],v[4],v[6],pal[3],alpha);b.quad(v[6],v[4],v[5],v[0],pal[1],alpha);
   map(7,-.55,.48);map(8,.33,.58);map(9,-.25,.18,.058);
   b.tri(v[7],v[8],v[9],pal[4],alpha*.90);
  }
 }
 function draw(b:SkillInk,tick:number,axes:Axes,low:boolean,calm:boolean){
  let left=0;
  for(const w of casts){
   const age=tick-w.e.tick;if(age<0||age>=LIFE)continue;
   casts[left++]=w;
   const alpha=1-ease((age-6)/(LIFE-6));
   split(b,w,age,alpha,calm);
   // Static reduced-motion paper, with the same originating part and lifetime.
   const n=calm?3:low?7:9;
   for(let k=0;k<n;k++)piece(b,w,k,n,age,alpha,axes,calm);
  }
  casts.length=left;
 }
 return {take,prepare,draw,reset};
}
