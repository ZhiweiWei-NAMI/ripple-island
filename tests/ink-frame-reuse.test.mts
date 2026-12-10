import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferAttribute,Color,Vector3} from 'three';
import {makeInkLines,makeInkPalette,makeInkPoints,writeInkRange,type SkillInk} from '../src/fx/frame-ink.ts';
import {createSkillInk} from '../src/fx/skill-ink.ts';
import type {SeaShot} from '../src/game/campaign-types.ts';

test('Ink slots retain callers’ corners across a smaller scratch rewind and are isolated by owner',()=>{
 const a=makeInkPoints(4),b=makeInkPoints(4);
 const anchor=a.set(1,2,3),since=a.mark(),left=a.set(4,5,6);
 b.set(99,98,97);
 assert.deepEqual(anchor.toArray(),[1,2,3]);
 a.rewind(since);
 const next=a.set(7,8,9);
 assert.equal(next,left);
 assert.deepEqual(next.toArray(),[7,8,9]);
 assert.deepEqual(anchor.toArray(),[1,2,3]);
 assert.notEqual(b.set(),next);
});
test('A partial Three upload preserves offset/count and reuses its range after renderer clear',()=>{
 const attr=new BufferAttribute(new Float32Array(48),3),upload=writeInkRange(attr);
 upload(12);const record=attr.updateRanges[0];assert.deepEqual(record,{start:0,count:12});assert.equal(attr.version,1);
 attr.clearUpdateRanges();
 upload(9);assert.equal(attr.updateRanges[0],record);assert.deepEqual(attr.updateRanges,[{start:0,count:9}]);assert.equal(attr.version,2);
});
test('A borrowed hue remains as precise as a fresh Three.Color including cache overflow',()=>{
 const read=makeInkPalette(2),borrow=read('#82bcad');
 for(const hex of ['#f5ba98','#abcdef','#102938','#82bcad','#82bcad','#ffffff','#abcdef']){
  const color=read(hex);
  assert.equal(color,borrow);
  assert.deepEqual(color.toArray(),new Color(hex).toArray());
 }
});
test('Projectiles and guard keep independent live corners when drawing crowded/friendly/guard slots in succession',()=>{
 const A=createSkillInk(makeInkLines().stroke),B=createSkillInk(makeInkLines().stroke);
 const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),N=new Vector3(0,0,1),foot=new Vector3(.71,.05,-.63);
 function snapshot(draw:(m:SkillInk)=>void){
  const draws:unknown[]=[];
  const corners=(ps:Vector3[])=>ps.map(p=>p.toArray());
  draw({
   tri(a,b,c,col,f,g,h){draws.push([corners([a,b,c]),col,f,g,h]);},
   quad(a,b,c,d,col,f,g){draws.push([corners([a,b,c,d]),col,f,g]);},
  });
  return draws;
 }
 const q={x:.85,y:.65,z:.38,vx:1.1,vz:-.62,radius:.31,reflected:true,source:'hero',kind:'bubble'} as SeaShot;
 const bubble=()=>snapshot(b=>A.liveShot(b,q,X,Y,N,false,false)),reference=bubble();
 assert.ok(reference.length>24);
 assert.ok(snapshot(b=>B.liveShot(b,{...q,kind:'wave'},X,Y,N,true,true)).length>0);
 const guard=snapshot(b=>A.heldGuardLip(b,foot,.42,[foot,null],N,2,new Vector3(.85,.61,-.3)));
 assert.ok(guard.length>30);
 for(let i=0;i<24;i++){
  const live={...q,kind:(i%2?'gust':'wave') as SeaShot['kind'],radius:i*.035+.19,reflected:i%3===0};
  assert.ok(snapshot(b=>A.liveShot(b,live,X,Y,N,!!(i%2),!!(i%4))).length>0);
  assert.deepEqual(bubble(),reference);
 }
 // Packed result is synchronous. Axes describing the next effect weren't modified.
 assert.deepEqual(N.toArray(),[0,0,1]);
 assert.deepEqual(foot.toArray(),[.71,.05,-.63]);
});
