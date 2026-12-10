// The original earned diaries, original equipment and only real E, directions, Shift and J.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';
import {button,input} from './route-tools.ts';import type {Feedback} from '../src/game/contract.ts';
import {Matrix4,Ray,Triangle,Vector3,type SkinnedMesh} from 'three';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {workingSteelFaces,workingSteelMatrix} from '../src/game/chime-sweep.ts';
import {bladeBlock,ordinarySteel,ORDINARY_CUT} from '../src/game/ordinary-geometry.ts';
import {nativeMoonRematch,isShellBellStory,storyDecision} from '../src/game/story-surfaces.ts';
await readyPhysics();const read=(f:string,k:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+f+'.json',import.meta.url),'utf8'))[k].book;
const field=read('ordinary-combo-replays','two'),again=read('guard-019-moon','moon-two-plates');
class Observed extends CampaignGame{get activeCovers(){return this.activeArenaCovers();}}
const A=new Triangle(),V=new Vector3(),ray=new Ray();
function play(rematch:boolean,j:number,press=true){
 const g=new Observed('low');try{
  assert.ok(g.load(rematch?again:field));g.start();assert.equal(g.state.context?.id,rematch?'boss':'skirmish');button(g,'interact');
  const s=g.state,b=s.boss!,entry=s.tick,target=rematch?'crab-king':'bubble-shell',events:Feedback[]=[],obs=[];
  assert.equal(g.journey.equipment.weapon,rematch?0:1);assert.equal(b.id,target);
  if(rematch){assert.ok(nativeMoonRematch(s,b));assert.ok(!isShellBellStory(s));assert.equal(b.foeArmor?.layers,2);}
  for(let n=1;n<=j+22;n++){
   const x=n<=j?1:0,z=n===j?(rematch&&j===130?0:-1):!rematch&&n>=101&&n<j?1:0,d=Math.max(1,Math.hypot(x,z)),J=n===j&&press;
   g.step(input({x:x/d,z:z/d,run:!rematch,heldAttack:J,edges:J?new Set(['attack']):new Set()}));
   events.push(...s.events.filter(e=>e.tick===s.tick));if(!press||n!==j+6)continue;
   const h=s.hero,l=ordinarySteel(h,6),decision=storyDecision(s);
   if(decision){l.x+=decision.x-h.x;l.y+=decision.y-h.y;l.z+=decision.z-h.z;}
   const e=events.find(e=>e.tick===s.tick&&e.bladeContactAge===6&&(e.targetId===target||e.sourceId===target)),P=e?new Vector3(e.x,e.y,e.z):null;
   const m=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+target+'.folded-and-bound') as SkinnedMesh;
   const cap=bladeBlock(l,g.activeCovers,.024)?.hit.span??ORDINARY_CUT.radius;let skin=Infinity,steel=Infinity,line=Infinity,face=-1;
   ray.set(new Vector3(l.x,l.y,l.z),new Vector3(l.dx,l.dy,l.dz));
   // Independent point/triangle distances and finite centerline through the live skin. No collision BVH.
   for(let k=0;k<m.geometry.attributes.position.count;k+=3){m.getVertexPosition(k,A.a).applyMatrix4(m.matrixWorld);m.getVertexPosition(k+1,A.b).applyMatrix4(m.matrixWorld);m.getVertexPosition(k+2,A.c).applyMatrix4(m.matrixWorld);
    if(ray.intersectTriangle(A.a,A.b,A.c,false,V)){const r=V.distanceTo(ray.origin);if(r>=.027&&r<=cap)line=Math.min(line,r);}
    if(P){const d=A.closestPointToPoint(P,V).distanceTo(P);if(d<skin){skin=d;face=k/3;}}}
   if(P){const M=workingSteelMatrix(l,h,6,new Matrix4());for(const [a,b,c]of workingSteelFaces(false)){A.a.copy(a).applyMatrix4(M);A.b.copy(b).applyMatrix4(M);A.c.copy(c).applyMatrix4(M);steel=Math.min(steel,A.closestPointToPoint(P,V).distanceTo(P));}}
   obs.push({line,skin,steel,face,heroAtContact:h.hp});
  }
  return{obs,events:events.map(e=>({...e,rel:e.tick-entry})),hp:b.hp,other:s.adds?.[0]?.hp,layers:b.foeArmor?.layers,hero:s.hero.hp,
    award:events.some(e=>e.kind==='claim'||e.kind==='clear'||e.kind==='pickup')};
 }finally{g.dispose();}
}
for(const [j,hp,at] of [[105,19,111],[106,19,112],[107,28,118]])test('Moon earned flag: finite edge J'+j+' resolves only a real contact',()=>{
 const r=play(false,j);assert.deepEqual([r.hp,r.other],[hp,25]);const hits=r.events.filter(e=>e.targetId==='bubble-shell'&&e.health&&e.bladeContactAge!==undefined);
 if(j===107){assert.deepEqual(hits,[]);assert.equal(r.events.filter(e=>e.kind==='whiff').length,1);assert.equal(r.events.find(e=>e.kind==='whiff')!.rel,at);}
 else {assert.equal(hits.length,1);assert.equal(hits[0].rel,at);assert.equal(hits[0].bladeContactAge,6);assert.deepEqual(hits[0].health,{before:28,after:19,owner:'bubble-shell'});assert.ok(!r.events.some(e=>e.kind==='whiff'));
  const p=r.obs[0];assert.ok(Math.max(p.skin,p.steel)<1e-6);assert.equal(Number.isFinite(p.line),j===105);
  if(j===106){assert.ok([771,772,773,809,810].includes(p.face));assert.equal(p.heroAtContact,100);}}
});
test('Moon same legal movement without J has no outgoing cut, hit, guard, or award',()=>{
 const r=play(false,106,false);assert.deepEqual([r.hp,r.other,r.award],[28,25,false]);assert.ok(!r.events.some(e=>e.bladeActionId!==undefined));
});
for(const j of [94,130])test('Moon default wooden paddle no-prize rematch J'+j+' keeps separate plates and real pre-controller skin',()=>{
 const r=play(true,j);assert.deepEqual([r.layers,r.award],[2,false]);assert.ok(!r.events.some(e=>e.kind==='block'&&e.sourceId==='crab-king'&&e.bladeContactAge!==undefined));
 if(j===94){assert.equal(r.hp,120);assert.equal(r.events.filter(e=>e.kind==='whiff').length,1);assert.equal(r.events.find(e=>e.kind==='whiff')!.rel,105);}
 else {assert.equal(r.hp,97);const e=r.events.find(e=>e.health?.owner==='crab-king')!;assert.deepEqual([e.rel,e.bladeContactAge,e.cutOpening],[136,6,'recover']);assert.ok(Math.max(r.obs[0].skin,r.obs[0].steel)<1e-6);}
});
