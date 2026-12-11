import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import type {Pawn} from '../src/game/contract.ts';
import {Triangle,Vector3,SkinnedMesh,Ray,Matrix4} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ORDINARY_CUT,closeShellPitch,flatSteelTilt,ordinarySteel,ordinarySliceAge,ordinarySliceCount,bladeBlock,stableTilt,pairedMoonEdges} from '../src/game/ordinary-geometry.ts';
import {displayFieldCast,fieldNarrowStats} from '../src/actors/fieldContactCast.ts';
import {button,input,fight} from './route-tools.ts';
import {workingSteelFaces,workingSteelMatrix} from '../src/game/chime-sweep.ts';
import {lowShellCandidate} from '../src/game/practice-shells.ts';
await readyPhysics();
const book=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8')).two.book;
function trial(walkBeforeJ:number){
 const g=new CampaignGame('low');try{
  assert.ok(g.load(book));g.start();assert.equal(g.state.context?.id,'skirmish');button(g,'interact');
  const s=g.state,b=s.boss!,h=s.hero,hits:{rel:number;age:number;span:number;distance:number;before:number;after:number}[]=[];let miss=0,pitch:number|undefined;
  assert.equal(b.look,'bubble-shell');assert.equal(b.hp,28);
  for(let rel=1;rel<=walkBeforeJ+25;rel++){const j=rel===walkBeforeJ+1;
   g.step(input({x:rel<=walkBeforeJ+1?1:0,run:true,heldAttack:j,edges:j?new Set(['attack']):new Set()}));
   if(j)pitch=h.flatShellPitch;
   for(const e of s.events){if(e.tick!==s.tick||e.source!=='hero')continue;
    if(e.kind==='whiff')miss++;if(!e.health||e.targetId!=='bubble-shell')continue;
    assert.equal(e.normalCut,'flat');assert.equal(e.kind,'hit');
    const w=displayFieldCast(s,b).world.getObjectByName('moss.cast.bubble-shell.folded-and-bound') as SkinnedMesh;
    const n=w.geometry.getAttribute('position').count;assert.equal(n,7012*3);
    const p=new Vector3(e.x,e.y,e.z),tmp=new Vector3(),t=new Triangle();let d=Infinity;
    // Independent check on the actual submitted skinned triangles, not the BVH.
    for(let i=0;i<n;i+=3){
     w.getVertexPosition(i,t.a).applyMatrix4(w.matrixWorld);w.getVertexPosition(i+1,t.b).applyMatrix4(w.matrixWorld);w.getVertexPosition(i+2,t.c).applyMatrix4(w.matrixWorld);
     d=Math.min(d,t.closestPointToPoint(p,tmp).distanceTo(p));
    }
    const u=e.bladeHilt!;hits.push({rel,age:e.bladeContactAge!,span:Math.hypot(e.x-u.x,e.y-u.y,e.z-u.z),distance:d,before:e.health.before,after:e.health.after});
   }
  }
  return{hp:b.hp,hits,miss,pitch,stats:fieldNarrowStats(s)};
 }finally{g.dispose();}
}
test('moon practice: both formerly separated short replays whiff; one step straddles the real blade limit; closer real mesh contact retains 13',()=>{
 const empty=trial(19),outer=trial(83),phantom=trial(84),justOut=trial(91),fineEdge=trial(92),edge=trial(93),close=trial(97);
 for(const v of [empty,outer,phantom,justOut]){assert.equal(v.hp,28);assert.equal(v.miss,1);assert.deepEqual(v.hits,[]);}
 assert.equal(empty.pitch,undefined);assert.equal(outer.pitch,undefined);assert.equal(phantom.pitch,undefined);
 for(const v of [fineEdge,edge,close]){assert.equal(v.hp,15);assert.equal(v.miss,0);assert.equal(v.hits.length,1);
  const x=v.hits[0];assert.deepEqual([x.before,x.after],[28,15]);assert.ok(x.age>=6&&x.age<=11);assert.ok(x.span<ORDINARY_CUT.radius);
  assert.ok(x.distance<1e-5,'damage receipt must lie on a current posed visible triangle: '+x.distance);
  assert.ok(v.stats&&v.stats.queries&&v.stats.maxFaces<7012&&v.stats.maxVerts===0);
 }
 // J93 contacts between 1/6 samples: native edge + bubble side, not a centerline.
 assert.ok(fineEdge.hits[0].age>7+5/6&&fineEdge.hits[0].age<8);
 assert.ok(ORDINARY_CUT.radius-fineEdge.hits[0].span<.04&&ORDINARY_CUT.radius-edge.hits[0].span<.03);
 assert.ok(edge.pitch!==undefined&&edge.pitch<0&&edge.pitch>=-14);
});
test('low-plane commit never rotates or lengthens the blade; absent, distant, dead, raised and side/back clams cannot pull it',()=>{
 const g=new CampaignGame('low');try{g.load(book);g.start();button(g,'interact');const h={...g.state.hero,x:0,y:0,z:0,attackYaw:0,normalCut:'flat' as const},b={...g.state.boss!,x:0,y:0,z:1.5};
  for(const v of [{...b,z:3},{...b,x:1,z:0},{...b,z:-1},{...b,y:.4},{...b,hp:0}])assert.equal(closeShellPitch(h,v),undefined);
  const near={...h,flatShellPitch:closeShellPitch(h,b)},empty={...h,flatShellPitch:undefined};
  for(let age=6;age<=11;age+=1/6){const a=ordinarySteel(h,age),u=ordinarySteel(near,age),e=ordinarySteel(empty,age);
   assert.deepEqual(a,e);assert.equal(flatSteelTilt(empty,age),stableTilt(age));assert.deepEqual([a.x,a.y,a.z],[u.x,u.y,u.z]);
   assert.ok(Math.abs(Math.atan2(a.dx,a.dz)-Math.atan2(u.dx,u.dz))<1e-9);assert.ok(Math.abs(Math.hypot(u.dx,u.dy,u.dz)-1)<1e-9);
   assert.deepEqual(ordinarySteel({...h,normalCut:'rising'},age),ordinarySteel({...near,normalCut:'rising'},age));
  }
 }finally{g.dispose();}
});

const crabWalk=[[1,1,0,0],[160,1,1,0],[212,0,1,0],[257,1,1,0],[260,0,1,0],[263,1,1,0],[265,0,1,0],[266,1,1,0],[267,0,1,0],[269,1,1,0],[273,0,1,0],[298,-1,1,0]];
type EdgeWitness={age:number;face:number;span:number;point:Vector3};
function nativeTrial(seq:number[][]){
 const actual:{rel:number;who:string;before:number;after:number;age:number;error:number;id:number}[]=[],slices:{rel:number;age:number;crab:EdgeWitness[]}[]=[];
 let origin=0,swings=0,acceptedWhiffs=0;
 // A separate, brute-force oracle over the submitted posed target triangles; retain independent zero-width ray diagnostics. It does
 // not call the game's BVH, use body radii, move any pawn or manufacture an event.
 class WitnessedGame extends CampaignGame{
  protected override sword(h:Pawn){
   if(h.phase!=='attack'||h.phaseT<6||h.phaseT>11)return super.sword(h);
   const s=this.state,at=s.tick-origin,lines=Array.from({length:ordinarySliceCount(h.phaseT)},(_,i)=>{
    const age=ordinarySliceAge(h.phaseT,i),l=ordinarySteel(h,age),cap=bladeBlock(l,this.activeArenaCovers(),.024)?.hit.span??ORDINARY_CUT.radius;
    return{age,cap,r:new Ray(new Vector3(l.x,l.y,l.z),new Vector3(l.dx,l.dy,l.dz))};
   });
   const evidence=new Map<string,EdgeWitness[]>(),t=new Triangle(),p=new Vector3();
   for(const b of [s.boss!,s.adds![0]]){
    const skin=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound') as SkinnedMesh;
    const n=skin.geometry.getAttribute('position').count;
    assert.equal(n,b.id==='scissor-crab'?2530*3:7012*3);
    const raw:(EdgeWitness|null)[]=lines.map(()=>null);
    for(let i=0;i<n;i+=3){
     skin.getVertexPosition(i,t.a).applyMatrix4(skin.matrixWorld);skin.getVertexPosition(i+1,t.b).applyMatrix4(skin.matrixWorld);
     skin.getVertexPosition(i+2,t.c).applyMatrix4(skin.matrixWorld);
     for(let k=0;k<lines.length;k++){const q=lines[k];if(!q.r.intersectTriangle(t.a,t.b,t.c,false,p))continue;
      const span=p.distanceTo(q.r.origin);if(span>=.027&&span<(raw[k]?.span??q.cap))raw[k]={age:q.age,face:i/3,span,point:p.clone()};
     }
    }
    evidence.set(b.id!,raw.filter((v):v is EdgeWitness=>!!v));
   }
   super.sword(h);
   for(const e of s.events){
    if(e.tick!==s.tick||e.source!=='hero'||!e.health||e.bladeActionId===undefined)continue;
    const age=e.bladeContactAge!,b=[s.boss!,s.adds![0]].find(x=>x.id===e.targetId)!;
    const skin=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound') as SkinnedMesh;
    const P=new Vector3(e.x,e.y,e.z),tmp=new Vector3(),tri=new Triangle(),g=skin.geometry;
    let skinDistance=Infinity;for(let i=0;i<g.attributes.position.count;i+=3){
     skin.getVertexPosition(i,tri.a).applyMatrix4(skin.matrixWorld);skin.getVertexPosition(i+1,tri.b).applyMatrix4(skin.matrixWorld);skin.getVertexPosition(i+2,tri.c).applyMatrix4(skin.matrixWorld);
     skinDistance=Math.min(skinDistance,tri.closestPointToPoint(P,tmp).distanceTo(P));}
    // The reference uses a brute-force point/face distance, not the game BVH, its SAT or its witnesses.
    const M=workingSteelMatrix(ordinarySteel(h,age),h,age,new Matrix4());let steelDistance=Infinity;
    for(const [a,b,c] of workingSteelFaces(s.journey!.equipment.weapon===3)){
     tri.a.copy(a).applyMatrix4(M);tri.b.copy(b).applyMatrix4(M);tri.c.copy(c).applyMatrix4(M);
     steelDistance=Math.min(steelDistance,tri.closestPointToPoint(P,tmp).distanceTo(P));}
    const err=Math.max(skinDistance,steelDistance);assert.ok(err<1e-6,`receipt must be on BOTH real faces: ${skinDistance}, ${steelDistance}`);
    actual.push({rel:at,who:e.targetId!,before:e.health.before,after:e.health.after,age,error:err,id:e.bladeActionId});
   }
   const both=actual.filter(q=>q.rel===at);
   if(both.length===2&&both[0].age!==both[1].age){const pair=pairedMoonEdges(s);
    assert.deepEqual(pair?.map(v=>v.bladeContactAge),both.map(v=>v.age).sort((a,b)=>a-b));
   }
   slices.push({rel:at,age:h.phaseT,crab:evidence.get('scissor-crab')!});
  }
 }
 const g=new WitnessedGame('low');
 try{
  assert.ok(g.load(book));g.start();assert.equal(g.state.context?.id,'skirmish');button(g,'interact');const s=g.state;origin=s.tick;
  let ix=0,last=false;for(let t=1;t<=seq.at(-1)![0]+25;t++){
   if(seq[ix+1]?.[0]===t)ix++;const [,x,z,j]=seq[ix],m=Math.max(1,Math.hypot(x,z));
   g.step(input({x:x/m,z:z/m,heldAttack:!!j,edges:j&&!last?new Set(['attack']):new Set()}));last=!!j;
   for(const e of s.events){if(e.tick!==s.tick||e.source!=='hero')continue;if(e.kind==='swing')swings++;if(e.kind==='whiff')acceptedWhiffs++;}
  }
  return{actual,slices,swings,acceptedWhiffs,beat:g.journey.windBeat,hp:[s.boss!.hp,s.adds![0].hp],stats:fieldNarrowStats(s)!};
 }finally{g.dispose();}
}
test('a real key-diagonal at 318 never clips the crab; the close eastern stroke really deals 9 to its carapace',()=>{
 const gap=nativeTrial([...crabWalk,[318,1,1,1],[319,0,0,0]]);
 assert.equal(gap.swings,1);assert.equal(gap.beat,1);assert.deepEqual(gap.hp,[28,25]);assert.equal(gap.actual.length,0);
 assert.ok(gap.slices.some(t=>t.rel===324&&t.age===6));assert.ok(gap.slices.every(t=>!t.crab.length));
 const close=nativeTrial([...crabWalk,[316,1,0,1],[317,0,0,0]]);
 assert.deepEqual(close.actual.map(e=>[e.rel,e.who,e.before,e.after]),[[323,'scissor-crab',25,16],[324,'bubble-shell',28,15]]);
 assert.equal(new Set(close.actual.map(v=>v.id)).size,1);assert.equal(close.beat,1);
 assert.equal(close.stats.mixedVerts,0);assert.ok(close.stats.maxFaces<2530/10);
});
test('one real input sweep crosses both distinct posed native bodies and earns exactly one learned beat',()=>{
 const both=nativeTrial([...crabWalk,[318,.9963557923724988,.08529440196032752,1],[319,0,0,0]]);
 assert.deepEqual(both.actual.map(e=>[e.rel,e.who,e.before,e.after]),[[324,'scissor-crab',25,16],[326,'bubble-shell',28,15]]);
 assert.equal(both.swings,1);assert.equal(new Set(both.actual.map(e=>e.id)).size,1);assert.equal(both.beat,1);
});
test('the independent posed-face oracle also sees both real targets during the original same-tick reward contract',()=>{
 const f=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8')).two;
 const pair=nativeTrial(f.inputChanges);assert.equal(pair.swings,1);assert.equal(pair.actual.length,2);
 assert.deepEqual(pair.actual.map(e=>e.who).sort(),['bubble-shell','scissor-crab']);assert.equal(pair.actual[0].rel,pair.actual[1].rel);
 assert.equal(pair.actual[0].id,pair.actual[1].id);assert.equal(pair.beat,1);
});


test('earned natural practice clear: the last surviving low crab can be physically struck by the next frontal flat cut',()=>{
 class Watch extends CampaignGame{
  last=false;actual=false;
  protected override sword(h:Pawn){
   const s=this.state,b=lowShellCandidate(s);
   if(h.phase==='attack'&&h.phaseT===6&&h.normalCut==='flat'&&b?.look==='scissor-crab'){
    assert.equal([s.boss,...s.adds??[]].filter(v=>v&&v.hp>0&&v.phase!=='dead').length,1);
    assert.ok(h.flatShellPitch!==undefined&&h.flatShellPitch>=-14&&h.flatShellPitch<0);this.last=true;
   }
   super.sword(h);
   if(this.last&&s.events.some(e=>e.tick===s.tick&&e.bladeActionId===h.actionId&&e.normalCut==='flat'&&e.health&&e.targetId==='scissor-crab'))this.actual=true;
  }
 }
 const g=new Watch('low');try{assert.ok(g.load(book));g.start();button(g,'interact');fight(g);assert.ok(g.last&&g.actual);assert.equal(g.state.adds![0].hp,0);}finally{g.dispose();}
});
