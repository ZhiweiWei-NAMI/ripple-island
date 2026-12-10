import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createSkillInk} from '../src/fx/skill-ink.ts';
import {makeInkLines,type SkillInk} from '../src/fx/frame-ink.ts';
import type {SeaShot} from '../src/game/campaign-types.ts';

const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),N=new Vector3(0,0,1);
const palette=new Set(['#d5ad48','#f9dc78']);
const shot:SeaShot={id:1,kind:'gust',source:'gold-fox',reflected:false,x:.25,y:.62,z:.35,vx:-3.790887,vz:-.263011,radius:.22,ttl:112};
function capture(q:SeaShot,low:boolean,crowded:boolean){
 const draws:{points:number[][];color:string}[]=[];
 const ink:SkillInk={
  tri(a,b,c,color){draws.push({points:[a,b,c].map(p=>p.toArray()),color});},
  quad(a,b,c,d,color){draws.push({points:[a,b,c,d].map(p=>p.toArray()),color});},
 };
 createSkillInk(makeInkLines().stroke).liveShot(ink,q,X,Y,N,low,crowded);
 return draws;
}

test('Both original Maple gusts retain their sage leading arc and get a gold fold, with no new primitives',()=>{
 for(const direction of [[-3.790887,-.263011],[-3.744751,.645631]]) for(const low of [false,true]) for(const crowded of [false,true]){
  const q={...shot,vx:direction[0],vz:direction[1]},gold=capture(q,low,crowded),sage=capture({...q,source:'wind-lantern'},low,crowded);
  assert.equal(gold.length,sage.length);
  assert.ok(gold.some(p=>palette.has(p.color)) && gold.some(p=>p.color==='#687e71'));
  if(crowded){ // The single arc changes only its central facets' color.
   assert.deepEqual(gold.map(p=>p.points),sage.map(p=>p.points));
   assert.deepEqual([gold[0],gold.at(-1)],[sage[0],sage.at(-1)]);
  }else{ // The full original front arc stays untouched; the inner fold is gold.
   const half=gold.length/2;
   assert.deepEqual(gold.slice(0,half),sage.slice(0,half));
   assert.ok(gold.slice(half).every(p=>palette.has(p.color)));
  }
 }
});

test('Reflected Maple shots, hero shots, other gusts, bubbles and waves do not inherit the gold-fox palette',()=>{
 for(const low of [false,true]) for(const crowded of [false,true]) for(const kind of ['gust','wave','bubble'] as const){
  for(const reflected of [false,true]) for(const source of ['gold-fox','wind-lantern','hero']){
   if(kind==='gust'&&source==='gold-fox'&&!reflected)continue;
   const drawn=capture({...shot,kind,source,reflected},low,crowded);
   assert.ok(drawn.length>0 && drawn.every(p=>!palette.has(p.color)),`${source}/${kind}/${reflected}`);
   if(source==='gold-fox')assert.deepEqual(drawn,capture({...shot,kind,source:'wind-lantern',reflected},low,crowded));
  }
 }
});
