import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {SkinnedMesh,Vector3,Triangle} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {getActorVisualChoice,setActorVisualChoices} from '../src/actors/visualChoices.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {selectedLanternStory} from '../src/game/story-surfaces.ts';
import {input,button} from './route-tools.ts';
// Import exactly the registered title pack, not an invented rig. The offline bundle
// resolves extensionless TypeScript/JSON imports; mirror those two resolutions in Node.
const hook=registerHooks({resolve(spec,ctx,next){
 if(!spec.startsWith('.'))return next(spec,ctx);
 const env=spec.endsWith('.json')?{...ctx,importAttributes:{...ctx.importAttributes,type:'json'}}:ctx;
 try{const r=next(spec,env);return spec.endsWith('.json')?{...r,importAttributes:{type:'json'}}:r;}catch(e){if(!/\.[a-z0-9]+$/i.test(spec))for(const suffix of ['.ts','/index.ts'])try{return next(spec+suffix,env);}catch{}throw e;}
}});
await import('../src/actors/localVisualPacks.ts');hook.deregister();
await readyPhysics();
const saved=JSON.parse(readFileSync(new URL('./fixtures/earned-four-seal-lantern-gate.json',import.meta.url),'utf8'));
const p=new Vector3(),v=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3(),tr=new Triangle();
function nearest(m:SkinnedMesh){let gap=Infinity,best=-1;const g=m.geometry;const at=(i:number,x:Vector3)=>m.getVertexPosition(g.index?g.index.getX(i):i,x).applyMatrix4(m.matrixWorld);
 for(let f=0;f<g.attributes.position.count/3;f++){at(3*f,a);at(3*f+1,b);at(3*f+2,c);const d=tr.set(a,b,c).closestPointToPoint(p,v).distanceTo(p);if(d<gap){gap=d;best=f;}}
 return{gap,part:m.userData.triPartTags[best]};}
for(const [J,n,hp,opening,part] of [[1,0,170,undefined,undefined],[103,110,153,undefined,'part_gripping_hand_r'],[104,111,159,undefined,'part_gripping_hand_r'],[105,113,159,undefined,'part_inner_pleated_skirt'],[106,0,170,undefined,undefined],[130,136,159,undefined,'part_wide_sleeve_r'],[135,141,140,'recover','part_wide_sleeve_r']] as const){
 test('earned four-seal first encounter, chosen original A017: D+J'+J,()=>{
  const g=new CampaignGame('low');try{assert.ok(g.load(saved));g.start();setActorVisualChoices(g,null,{unlocked:false});assert.equal(g.state.context?.id,'boss');assert.equal(g.state.journey?.keys.length,4);button(g,'interact');const s=g.state,origin=s.tick,boss=s.boss!;assert.equal(getActorVisualChoice(s,boss.look!),'gemini-pr19-8154');assert.ok(selectedLanternStory(s));const observed:number[]=[];let miss=0;
   for(let i=1;i<=J+13;i++){const j=i===J;g.step(input({x:i<=J?1:0,heldAttack:j,edges:j?new Set(['attack']):new Set()}));if(J===105&&i===112)assert.equal(boss.hp,170);
    for(const e of s.events.filter(x=>x.tick===s.tick&&x.source==='hero')){
     if(e.kind==='whiff'){miss++;assert.equal(i,J+11);}if(!e.health||e.bladeActionId===undefined)continue;
     observed.push(e.tick-origin);assert.deepEqual(e.health,{before:170,after:hp,owner:'sea-lantern'});assert.equal(e.cutOpening,opening);if(J===105)assert.ok(e.bladeContactAge!>7.52&&e.bladeContactAge!<7.60);
     const m=displayFieldCast(s,boss).world.getObjectByName('moss.cast.sea-lantern.folded-and-bound') as SkinnedMesh;
     assert.equal(m.geometry.index,null);assert.equal(m.geometry.groups.length,3);assert.equal(m.geometry.attributes.position.count,9546);p.set(e.x,e.y,e.z);const q=nearest(m);assert.ok(q.gap<.000002);assert.equal(q.part,part);
    }
   }assert.deepEqual(observed,n?[n]:[]);assert.equal(miss,n?0:1);assert.equal(boss.hp,hp);
  }finally{g.dispose();}
 });
}
