import assert from 'node:assert/strict';
import test from 'node:test';
import {NativeCreature} from '../src/actors/creatures.ts';
import {buildBindTemplate,type BindTopology,type Box} from '../src/actors/fieldBindTree.ts';
import {fieldBindTemplate} from '../src/actors/packedShellIndex.ts';

type Counts={nodes:number;leaves:number;faces:number};
function same(actual:Box,reference:Box,c:Counts){
 c.nodes++;assert.deepStrictEqual(actual.min,reference.min);assert.deepStrictEqual(actual.max,reference.max);
 if(reference.ids){c.leaves++;c.faces+=reference.ids.length;assert.deepStrictEqual(actual.ids,reference.ids);return;}
 assert.equal(actual.ids,undefined);same(actual.a!,reference.a!,c);same(actual.b!,reference.b!,c);
}
test('both authored shell indices roundtrip every bound, branch, ordered triangle ID, bind vertex and first corner exactly',()=>{
 for(const [look,count] of [['bubble-shell',7012],['scissor-crab',2530]] as const){
  const a=new NativeCreature(look,look);
  try{
   const src=a.fieldTopology(),actual=fieldBindTemplate(look,src),ref=buildBindTemplate(src),c={nodes:0,leaves:0,faces:0};
   assert.strictEqual(fieldBindTemplate(look,src),actual);assert.strictEqual(actual.idx,src.f);
   assert.deepStrictEqual(actual.mixed,[]);assert.deepStrictEqual(ref.mixed,[]);
   assert.equal(actual.verts.filter(Boolean).length,0,'root boxes must not pre-decode face IDs/vertices on first use');
   assert.deepStrictEqual(actual.rigid.map(g=>g.j),ref.rigid.map(g=>g.j));
   for(let i=0;i<ref.rigid.length;i++)same(actual.rigid[i].tree,ref.rigid[i].tree,c);
   assert.equal(c.faces,count);assert.ok(c.leaves>1);assert.deepStrictEqual(actual.first,ref.first);
   for(let i=0;i<ref.verts.length;i++)if(ref.first[i]>=0)assert.ok(actual.verts[i].equals(ref.verts[i]));
  }finally{a.dispose();}
 }
});
test('same-size but noncanonical mixed geometry must never silently reuse a registered rigid index',()=>{
 const a=new NativeCreature('scissor-crab','scissor-crab');
 try{
  const src=a.fieldTopology(),f=src.f[0],vid=f[0],orig=src.v[vid],replacement=[...orig.slice(0,3),orig[3],200,orig[3]===1?2:1,55];
  const altered:BindTopology={v:src.v.slice(),f:src.f};altered.v[vid]=replacement;
  const actual=fieldBindTemplate('scissor-crab',altered),ref=buildBindTemplate(altered);assert.ok(ref.mixed.includes(0));
  assert.deepStrictEqual(actual.mixed,ref.mixed);assert.deepStrictEqual(actual.first,ref.first);assert.equal(actual.verts.filter(Boolean).length,ref.verts.length);
  const c={nodes:0,leaves:0,faces:0};assert.deepStrictEqual(actual.rigid.map(g=>g.j),ref.rigid.map(g=>g.j));for(let i=0;i<ref.rigid.length;i++)same(actual.rigid[i].tree,ref.rigid[i].tree,c);
  assert.equal(c.faces+actual.mixed.length,src.f.length);
 }finally{a.dispose();}
});
