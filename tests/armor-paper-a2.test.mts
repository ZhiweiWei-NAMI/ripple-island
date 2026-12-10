import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Bone,BufferGeometry,Float32BufferAttribute,MeshBasicMaterial,Scene,Skeleton,SkinnedMesh,Uint16BufferAttribute,Vector3} from 'three';
import type {Feedback,GameState} from '../src/game/contract.ts';
import {armorReceipt,createArmorPaper} from '../src/fx/armor-paper.ts';

const pawn=(x=0,y=1,z=0)=>new Vector3(x,y,z);
const heavy:Feedback={id:10,epoch:4,tick:124,kind:'heavy-impact',source:'hero',target:'world',x:-1.4,y:.045,z:0,nx:1,nz:0,variant:0,radius:2.71,halfAngle:Math.PI};
const mark:Feedback={...heavy,id:12,kind:'break',target:'boss',targetId:'bell-shell',sourceId:'hero',x:.11,y:.84,z:-.05,nx:0,nz:1,
 armorBreak:{material:'bell-skirt',before:1,after:0,actionId:7,impactEventId:10,cause:'heavy'}};
const scene=(id='bell-shell',arm='shell.hinge')=>{
 const sc=new Scene(),g=new BufferGeometry(),b=new Bone(),b2=new Bone();
 b.name='moss.cast.'+id+'.'+arm;b2.name='moss.cast.'+id+'.unrelated head';
 // Two disjoint surfaces (the far one has the wrong joint).
 g.setAttribute('position',new Float32BufferAttribute([-.35,.56,-.05,.35,.56,-.05,0,1.07,-.05,
  1.9,.2,.33,2.3,.23,.34,2.1,1.35,.33],3));
 g.setAttribute('skinIndex',new Uint16BufferAttribute([0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],4));
 g.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],4));
 const m=new SkinnedMesh(g,new MeshBasicMaterial());m.name='moss.cast.'+id+'.folded-and-bound';
 m.add(b,b2);m.bind(new Skeleton([b,b2]));sc.add(m);sc.updateMatrixWorld(true);return sc;
};
const ink=()=>{
 const tris:{color:string;p:number[][]}[]=[];
 const add=(color:string,vs:Vector3[])=>tris.push({color,p:vs.map(p=>p.toArray())});
 return {tris,b:{tri(a:Vector3,c:Vector3,d:Vector3,color:string){add(color,[a,c,d]);},
 quad(a:Vector3,c:Vector3,d:Vector3,e:Vector3,color:string){add(color,[a,c,d]);add(color,[d,e,a]);}}};
};
const axes={X:pawn(1,0,0),Y:pawn(),N:pawn(0,0,1)};
const state=(e:Feedback,others=[heavy])=>({epoch:e.epoch,tick:e.tick,events:[...others,e]})as GameState;

test('only named real armor receipt with its own same-epoch and same-tick heavy grants styled fracture',()=>{
 assert.ok(armorReceipt(mark,[heavy]));
 for(const e of [
  {...mark,target:'world' as const},{...mark,targetId:'paper-kite'},{...mark,armorBreak:undefined},{...mark,kind:'hit' as const},
  {...mark,armorBreak:{...mark.armorBreak!,before:2 as const,after:1 as const}},
  {...mark,armorBreak:{...mark.armorBreak!,impactEventId:11}}, {...mark,armorBreak:{...mark.armorBreak!,actionId:0}},
  {...mark,armorBreak:{...mark.armorBreak!,after:1 as const}},{...mark,epoch:14},{...mark,tick:125},
 ] satisfies Feedback[])assert.equal(armorReceipt(e,[heavy]),null,e);
 assert.equal(armorReceipt(mark,[{...heavy,kind:'swing'}]),null);
 assert.equal(armorReceipt(mark,[]),null);
});
test('starts at an actual matching bone-weighted face, deduplicates same action, and fails closed without the correct skin',()=>{
 const f=createArmorPaper(),sc=scene();
 assert.equal(f.take(scene('bell-shell','head'),state(mark),mark),false);
 assert.equal(f.take(scene('paper-kite','shell.hinge'),state(mark),mark),false);
 assert.equal(f.take(sc,state(mark,[]),mark),false);
 assert.equal(f.take(sc,state(mark),mark),true);
 assert.equal(f.take(sc,state(mark),mark),false);
 const start=ink();f.draw(start.b,124,axes,true,false);
 assert.ok(start.tris.length>25);
 assert.ok(start.tris.some(t=>t.color==='#b18faf'));
 // The true bone surface exists around the contact, not on the separate
 // mesh face 2+ m away. First crease vertices are adjacent to that plane.
 assert.ok(start.tris[0].p.every(p=>Math.abs(p[2]+.05)<.10&&p[0]<.6));
 const old=ink();f.draw(old.b,147,axes,true,false);assert.equal(old.tris.length,0);
 f.reset();const empty=ink();f.draw(empty.b,124,axes,true,false);assert.equal(empty.tris.length,0);
});
test('crab shells, bib, bell skirts and wind slats produce separate material palettes; reduced-motion geometry does not fly',()=>{
 const sets=new Set<string>();
 for(const [mat,id,arm,before,after,color]of [
  ['crab-shell','crab-king','shell.hinge',2,1,'#edd0a1'],
  ['crab-shell','crab-king','armor.bib',1,0,'#d88e68'],
  ['bell-skirt','bell-shell','shell.hinge',1,0,'#b18faf'],
  ['wind-shield','wind-guard','shield',1,0,'#76c5bd'],
 ] as const){
  const e={...mark,targetId:id,armorBreak:{...mark.armorBreak!,material:mat,before,after}},f=createArmorPaper();
  assert.equal(f.take(scene(id,arm),state(e),e),true);
  const beforeT=ink(),afterT=ink(),still=ink(),still2=ink();
  f.draw(beforeT.b,124,axes,true,false);f.draw(afterT.b,132,axes,true,false);
  f.draw(still.b,124,axes,true,true);f.draw(still2.b,132,axes,true,true);
  assert.ok(still.tris.length<beforeT.tris.length);
  assert.deepEqual(still.tris.filter(t=>t.color===color),still2.tris.filter(t=>t.color===color));
  assert.notDeepEqual(beforeT.tris.filter(t=>t.color===color),afterT.tris.filter(t=>t.color===color));
  assert.ok(afterT.tris.some(t=>t.color===color));
  sets.add([...new Set(afterT.tris.map(t=>t.color))].sort().join('|'));
 }
 assert.equal(sets.size,4);
});
