/** Wearable ranges are supplied by the currently instantiated courier, not copied across skins.
 * All ranges are half-open, refer to unindexed physical vertices, and must describe whole
 * triangles. Refuse invalid metadata: keep the native body, never substitute a generic skin. */
import type { SkinnedMesh } from 'three';
type Interval = readonly [number,number];type Sections={mantle:Interval[];weapon:Interval[]};
export type GearSurfacePlan={kind:'original'|'labelled',count:number,hide:Sections,tint?:Sections};
const cache=new WeakMap<SkinnedMesh,GearSurfacePlan|null>();
function read(v:unknown,n:number):Interval[]|null{if(!Array.isArray(v)||v.length<1||v.length>128)return null;const arr:Interval[]=[];let prev=-1;for(const q of v){if(!Array.isArray(q)||q.length!==2)return null;const [a,b]=q;if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b>n||a>=b||a%3!==0||b%3!==0||a<prev)return null;arr.push([a,b]);prev=b}return arr}
function pair(input:any,n:number):Sections|null{const m=read(input?.mantle,n),w=read(input?.weapon,n);if(!m||!w)return null;for(const [a,b]of m)for(const [c,d]of w)if(a<d&&c<b)return null;return{mantle:m,weapon:w}}
const inside=(d:Interval[],s:Interval[])=>d.every(([a,b])=>s.some(([c,e])=>c<=a&&b<=e));
function make(s:SkinnedMesh):GearSurfacePlan|null{const g=s.geometry,p=g.attributes.position;if(!p||p.itemSize!==3||!(p.array instanceof Float32Array)||g.index!==null)return null;const n=p.count,decl=g.userData?.rippleCourierSurfaceV1;
 if(!decl){if(n!==10971)return null;let h=2166136261;for(const a of new Uint8Array(p.array.buffer,p.array.byteOffset,p.array.byteLength))h=Math.imul(h^a,16777619);return(h>>>0)===3466153661?{kind:'original',count:n,hide:{mantle:[[4248,6504]],weapon:[[10308,10971]]}}:null}
 if(n%3||n<3||n>200000||decl.schema!=='ripple.courier.surfaces/v1')return null;
 const hide=pair(decl.ranges,n),tint=pair(decl.tintRanges,n);if(!hide||!tint||!inside(tint.mantle,hide.mantle)||!inside(tint.weapon,hide.weapon))return null;
 const ix=g.attributes.skinIndex,weights=g.attributes.skinWeight;if(!ix||!weights||ix.count!==n||weights.count!==n)return null;
 // Secondary ancestry guard keeps a bad author interval from hiding or recolouring head,
 // hands, trousers and boots: an eligible surface must be driven only by its actual bones.
 const allowed={mantle:/^(chest|spine|cape(Shoulder|Mid|Tip|L|R)|lapel[LR])$/,weapon:/^(blade|bladeLeaf)$/};
 for(const k of ['mantle','weapon'] as const)for(const [a,b]of hide[k])for(let i=a;i<b;i++)for(let j=0;j<weights.itemSize;j++)if(weights.getComponent(i,j)>.0001){
  const bone=s.skeleton.bones[ix.getComponent(i,j)]?.name?.split('.').pop();if(!bone||!allowed[k].test(bone))return null;}
 return{kind:'labelled',count:n,hide,tint}}
export function gearSurfaces(s:SkinnedMesh):GearSurfacePlan|null{if(cache.has(s))return cache.get(s)!;const v=make(s);cache.set(s,v);return v;}
