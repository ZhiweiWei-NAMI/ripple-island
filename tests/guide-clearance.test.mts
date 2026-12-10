import test from 'node:test';
import assert from 'node:assert/strict';
import {ARCHIPELAGO,SEA_REEFS,sailable,walkable,dist,type WorldPoint as P} from '../src/islands/world.ts';
import {beadsFrom,chartPath,guideBeads,prepareGuide,segmentClear,spaceFor,type PlanSpace} from '../src/presentation/quest-path.ts';
import type {GameState} from '../src/game/contract.ts';
import type {Goal} from '../src/presentation/quest.ts';

const point=([x,z]:[number,number]):P=>({x,z});
const start=point([51.97686463158932,5.564198625419527]);
const moving=([
 [52.15529764614837,5.638439244898952],[52.182317814583705,5.657816370530118],
 [52.210760097147215,5.6782133448787135],[52.27474469892543,5.717803331146916],
 [52.30987263848583,5.737452513375224],[52.348084116902704,5.7548847512463865],
] as [number,number][]).map(point);
const sea:Goal={id:'sail:lighthouse-center',title:'',instruction:'',island:'lighthouse-center',region:'sea',target:ARCHIPELAGO['lighthouse-center'].dock.water,reach:.65};
const state=(p:P,region:'sea'|'land',island:'wind-lantern'|'purple-bell')=>({hero:p,journey:{region,island,flags:[]}} as unknown as GameState);
function dense(points:readonly P[],legal:(x:P)=>boolean,limit=.008){
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(dist(a,b)/limit));for(let j=0;j<=n;j++){
  const t=j/n;assert.ok(legal({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}),`clearance failed along segment ${i} at t=${t}`);
 }}
}
function angles(p:readonly P[]){
 return p.slice(1,-1).map((v,i)=>{const a=p[i],b=p[i+2],x=v.x-a.x,z=v.z-a.z,u=b.x-v.x,w=b.z-v.z;return Math.abs(Math.atan2(x*w-z*u,x*u+z*w))*180/Math.PI;});
}
test('true Wind reef travel: real poses rejoin the cached proven route without implying a hull link through the reef',()=>{
 const e=spaceFor(state(start,'sea','wind-lantern'),sea)!;
 const path=chartPath(start,sea.target!,sea.reach!*.84,e);assert.ok(path.length>1);
 const prepared=prepareGuide(path,e,1.2);
 for(const p of moving){
  assert.ok(sailable(p,.42));
  const before=beadsFrom(path,p,1.2,18);assert.ok(before.length);assert.equal(e.lead!(p,before[0]),false,'reproduce old near-reef unsafe first point');
  const after=guideBeads(prepared,p,1.2,18,e);assert.ok(after.length>3,'still guidance; no hide-only fix');
  dense([p,...after],p=>sailable(p,.42));
 }
});
test('a grazing boat center span with both endpoints legal is rejected even between old sampling ticks',()=>{
 const reef=SEA_REEFS[2],r=reef.r+.42;
 const a={x:reef.x-.064,z:reef.z+r-.00005},b={x:reef.x+.064,z:a.z},e=spaceFor(state(a,'sea','wind-lantern'),sea)!;
 assert.ok(sailable(a,.42)&&sailable(b,.42));assert.ok(segmentClear(a,b,e));assert.equal(e.lead!(a,b),false);
});
test('Wind reef and Purple closed-shortcut visible bends round without cutting across the original padded clearances',()=>{
 const wind=point([55.61441000000001,5.48545]),we=spaceFor(state(wind,'sea','wind-lantern'),sea)!;
 const pos=point([33.04086635541171,-69.53719077519781]);
 const target=ARCHIPELAGO['purple-bell'].sites.find(p=>p.kind==='puzzle'&&p.order===1)!;
 const purple:Goal={id:'side:puzzle:purple-bell:1',title:'',instruction:'',island:'purple-bell',region:'land',target,reach:target.reach,optional:true};
 const pe=spaceFor(state(pos,'land','purple-bell'),purple)!;
 for(const [p,e,g,step,legal] of [[wind,we,sea,1.2,(v:P)=>sailable(v,.48)],[pos,pe,purple,.69,(v:P)=>walkable('purple-bell',v,.365)]] as const){
  const spine=chartPath(p,g.target!,g.reach!*.84,e),rounded=prepareGuide(spine,e,step),visible=guideBeads(rounded,p,step,18,e);
  assert.ok(Math.max(...angles(spine))>40);assert.ok(rounded.points.length>spine.length);assert.ok(Math.max(...angles(visible))<26,JSON.stringify(angles(visible)));
  dense(rounded.points,legal);dense([p,...visible],legal);
 }
});
test('no unsafe rounding, no distant false lead when only an L-shaped thin corridor is legal',()=>{
 const p=[point([0,0]),point([2,0]),point([2,2])],legal=(u:P)=>u.x>=0&&u.z>=0&&u.x<=2&&u.z<=2&&(u.z<.015||u.x>1.985);
 const e:PlanSpace={bounds:{minX:0,maxX:2,minZ:0,maxZ:2},cell:.49,sample:.024,legal};const line=prepareGuide(p,e,.69);
 assert.deepEqual(line.points,p);assert.deepEqual(guideBeads(line,point([1,1]),.69,18,e),[]);
 dense([p[0],...guideBeads(line,p[0],.69,18,e)],legal);
});
