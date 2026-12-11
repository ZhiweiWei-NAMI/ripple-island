import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Triangle,Vector3,type SkinnedMesh} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {isMapleDuet,storySurface} from '../src/game/story-surfaces.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {button,input} from './route-tools.ts';
await readyPhysics();
const book=JSON.parse(readFileSync(new URL('./fixtures/earned-maple-fox-gate.json',import.meta.url),'utf8'));
const v=()=>new Vector3(),T=new Triangle(),A=v(),B=v(),C=v(),P=v(),N=v();
function distanceToSkin(m:SkinnedMesh,p:Vector3){let best=Infinity;const g=m.geometry,n=g.index?.count??g.attributes.position.count;
 for(let i=0;i<n;i+=3){const take=(k:number,v:Vector3)=>m.getVertexPosition(g.index?g.index.getX(k):k,v).applyMatrix4(m.matrixWorld);
  take(i,A);take(i+1,B);take(i+2,C);T.set(A,B,C);best=Math.min(best,T.closestPointToPoint(p,N).distanceTo(p));}return best;}
for(const [at,expected] of [[93,0],[94,0],[95,0],[96,0],[110,10],[149,27]] as const){
 test(`earned three-seal gate, real fork J${at}: ${expected||'miss'}, second fox stays 63`,()=>{
  const g=new CampaignGame('low');try{assert.ok(g.load(book));g.start();const s=g.state;assert.equal(s.context?.id,'boss');button(g,'interact');assert.equal(isMapleDuet(s),true);assert.equal(s.journey?.equipment.weapon,3);
   const b=s.boss!,other=s.adds![0],t=s.tick,seen:number[]=[];let misses=0;
   assert.ok(storySurface(s,b)&&storySurface(s,other));assert.ok(!storySurface(s,{...b}));
   for(let n=1;n<=at+12;n++){
    const j=n===at,diag=j&&at!==149;
    g.step(input({x:n>at?0:diag?Math.SQRT1_2:1,z:diag?-Math.SQRT1_2:0,heldAttack:j,edges:j?new Set(['attack']):new Set()}));
    for(const e of s.events){if(e.tick!==s.tick||e.source!=='hero')continue;
     if(e.kind==='whiff'){misses++;assert.equal(e.tick-t,at+11);}
     if(!e.health||e.bladeActionId===undefined)continue;seen.push(e.tick-t);
     assert.equal(e.bladeContactAge,6);assert.equal(e.normalCut,'flat');assert.equal(e.cutOpening,at===149?'recover':undefined);assert.deepEqual(e.health,{before:82,after:82-expected,owner:b.id});
     const mesh=displayFieldCast(s,b).world.getObjectByName('moss.cast.red-fox.folded-and-bound') as SkinnedMesh;
     // An independent brute-force walk of all submitted triangles, not the contact accelerator.
     assert.ok(distanceToSkin(mesh,P.set(e.x,e.y,e.z))<.000002);
    }
   }
   assert.deepEqual(seen,expected?[at+6]:[]);assert.equal(misses,expected?0:1);assert.equal(b.hp,82-expected);assert.equal(other.hp,63);
  }finally{g.dispose();}
 });
}

test('three-seal gate, legal turn sequence and J166: gold alone takes a normal cut',()=>{
 const g=new CampaignGame('low');try{assert.ok(g.load(book));g.start();button(g,'interact');const s=g.state,t=s.tick,b=s.adds![0],strokes:number[]=[];
  for(let n=1;n<=180;n++){
   const diag=n<18||n>=21&&n<24||n>=28&&n<31||n>=34&&n<36,j=n===166;
   g.step(input({x:diag?Math.SQRT1_2:1,z:diag?Math.SQRT1_2:0,heldAttack:j,edges:j?new Set(['attack']):new Set()}));
   for(const e of s.events.filter(e=>e.tick===s.tick&&e.source==='hero'&&e.health)){
    assert.deepEqual(e.health,{owner:'gold-fox',before:63,after:48});assert.equal(e.bladeContactAge,8);assert.equal(e.cutOpening,undefined);strokes.push(e.tick-t);
    const mesh=displayFieldCast(s,b).world.getObjectByName('moss.cast.gold-fox.folded-and-bound') as SkinnedMesh;
    assert.ok(distanceToSkin(mesh,P.set(e.x,e.y,e.z))<.000002);
   }
  }
  assert.deepEqual(strokes,[174]);assert.deepEqual([s.boss!.hp,b.hp],[82,48]);
 }finally{g.dispose();}
});

test('earned Maple gate: one ordinary fork swing keeps both real body contacts as red begins its tell',()=>{
 const g=new CampaignGame('low');
 try{
  assert.ok(g.load(book));g.start();
  assert.equal(g.state.context?.id,'boss');button(g,'interact');
  const s=g.state,t=s.tick,red=s.boss!,gold=s.adds![0];
  assert.ok(isMapleDuet(s));assert.equal(s.journey?.equipment.weapon,3);
  assert.deepEqual([red.hp,gold.hp],[82,63]);
  const hits:{at:number;who:string;before:number;after:number;age:number}[]=[],actions=new Set<number>();
  for(let n=1;n<=169;n++){
   // D + S for the opening diagonal bursts, one D + W correction, D otherwise.
   // This is ordinary keyboard walking and a single J edge, never a charge or skill.
   const down=n<18||n>=21&&n<24||n>=28&&n<31||n>=34&&n<36,up=n===149,j=n===157;
   g.step(input({x:down||up?Math.SQRT1_2:1,z:down?Math.SQRT1_2:up?-Math.SQRT1_2:0,
    heldAttack:j,edges:j?new Set(['attack']):new Set()}));
   if(n===168){
    assert.equal(red.phase,'windup');assert.equal(red.phaseT,2);
    assert.equal(s.cue?.kind,'slam');
   }
   for(const e of s.events){
    if(e.tick!==s.tick||e.source!=='hero'||!e.health||e.bladeActionId===undefined)continue;
    const b=e.targetId===gold.id?gold:e.targetId===red.id?red:null;
    assert.ok(b);assert.equal(e.kind,'hit');assert.equal(e.normalCut,'flat');
    assert.equal(e.health.owner,b.id);assert.ok(e.bladeContactAge!==undefined);
    const skin=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound') as SkinnedMesh;
    assert.ok(distanceToSkin(skin,P.set(e.x,e.y,e.z))<.000002);
    actions.add(e.bladeActionId);
    hits.push({at:e.tick-t,who:e.health.owner,before:e.health.before,after:e.health.after,age:e.bladeContactAge});
   }
  }
  assert.deepEqual(hits,[{at:165,who:'gold-fox',before:63,after:36,age:8},{at:168,who:'red-fox',before:82,after:67,age:11}]);
  assert.equal(actions.size,1);assert.deepEqual([red.hp,gold.hp],[67,36]);
 }finally{g.dispose();}
});
