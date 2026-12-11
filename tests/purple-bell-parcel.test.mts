import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {Vector3,Mesh,type Object3D} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';
import {bellParcelSide,bellParcelRoute,leaveBellParcelRoute,BellBreathGate,BELL_BREATH} from '../src/game/bell-parcel.ts';
import {offkeyConch} from '../src/fx/offkey-conch.ts';
import {keeperSpeech} from '../src/game/npc-dialogue.ts';import {readPack} from '../src/presentation/pack-ledger.ts';
import {objective,WalkNotes,selectedSide} from '../src/presentation/quest.ts';
import {ARCHIPELAGO,siteOf,dist} from '../src/islands/world.ts';import {button,goSite,input,route} from './route-tools.ts';
import {makeCourier} from '../src/actors/courier.ts';import {CourierPose} from '../src/actors/pose.ts';
import {StallKeepers} from '../src/actors/stallKeepers.ts';
const books=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-bell-parcel.json',import.meta.url),'utf8'));await readyPhysics();
const xyz=(o:Object3D)=>o.getWorldPosition(new Vector3()), gap=(a:Object3D,b:Object3D)=>xyz(a).distanceTo(xyz(b));
function world(book:'empty'|'carrying'){
 const g=new CampaignGame('low');assert.ok(g.load(books[book].diary));g.start();const s=g.state;
 const hero=makeCourier(),anim=new CourierPose(hero);
 const palm=hero.world.getObjectByName('moss.hero.palm.L')??hero.world.getObjectByName('moss.hero.travel.helm.L');assert.ok(palm);
 const k=new StallKeepers(palm),notes=new WalkNotes(),gate=new BellBreathGate();const audio:number[]=[];
 const draw=()=>{anim.update(s);hero.world.updateMatrixWorld(true);k.update(s);if(gate.take(s,keeperSpeech(s)?.id,true))audio.push(s.tick);};
 const wait=(n:number)=>{while(n--){g.step(input());draw();}};const hit=()=>{button(g,'interact');draw();};wait(7);
 const get=(name:string,base:Object3D=k.group)=>{const o=base.getObjectByName(name);assert.ok(o,name);return o;};
 const bag=()=>readPack(g.journey,g.tea).filter(x=>x.group==='换物').map(x=>x.name);
 const goal=()=>objective(s,'keys',notes,bellParcelSide(g.journey,selectedSide('main',null,undefined,g.journey)))!;
 const finish=()=>{while(keeperSpeech(s))hit();wait(10);};
 return {g,s,k,palm,wait,hit,draw,get,bag,goal,audio,finish,done(){k.dispose();hero.dispose();g.dispose();}};
}
test('empty hands at actual Bell Keeper: out-of-tune request, no shell, jar, audio or red-maple retarget',()=>{
 const w=world('empty');try{assert.equal(w.s.context?.id,'trade');assert.ok(dist(w.s.hero,siteOf('purple-bell','trade')!)<.6);
 const before=w.goal().id;w.hit();assert.match(keeperSpeech(w.s)!.text,/跑个调|敲反|跑调/);assert.equal(w.g.journey.tradeStep,0);
 for(let i=0;i<144;i++){w.wait(1);assert.equal(w.get('bell-parcel.A043').visible,false);assert.equal(w.get('bell-parcel.A044').visible,false);}
 assert.equal(w.k.workEnvelope(),null);assert.deepEqual(w.audio,[]);assert.deepEqual(w.bag(),[]);assert.equal(w.goal().id,before);assert.equal(bellParcelRoute(w.g.journey),false);
 }finally{w.done();}
});
test('one genuine 2→3 exchange: 3-D PR conch touches lips and hand during its call, then the corked violet jar passes from real palm to real palm',()=>{
 const w=world('carrying');try{
 const {g,s,get,wait,hit,palm}=w,j=g.journey;assert.deepEqual(w.bag(),['走音的小海螺']);
 const h=get('moss.trader.bell.mount.hand.R'),lip=get('bell-parcel.native-lip'),shell=get('bell-parcel.A043'),jar=get('bell-parcel.A044');
 const tip=get('bell-parcel.conch-blowing-tip'),grip=get('socket_grip',shell),clasp=get('bell-parcel.conch-clasp'),jarEdge=get('bell-parcel.jar-contact');
 const conchMesh=get('part_offkey_conch',shell) as Mesh;assert.ok(conchMesh instanceof Mesh);
 const p=new Vector3(),v=new Vector3();const nearClasp=()=>{let d=Infinity;for(let i=0;i<conchMesh.geometry.attributes.position.count;i++){
   conchMesh.getVertexPosition(i,p).applyMatrix4(conchMesh.matrixWorld);d=Math.min(d,p.distanceTo(clasp.getWorldPosition(v)));
 }return d;};
 assert.ok(get('part_jar_body',jar) instanceof Mesh);
 const cash=j.crystals,puzzle=structuredClone(j.puzzles),keys=[...j.keys],startp=xyz(palm);
 hit();const t0=s.tick;assert.equal(j.tradeStep,3);assert.equal(keeperSpeech(s)?.emotion,'thanks');assert.match(keeperSpeech(s)!.text,/赤枫岛/);assert.deepEqual(w.bag(),['紫钟蜂糖罐']);
 assert.deepEqual(j.flags.filter(f=>f==='trade:2'),['trade:2']);assert.equal(j.crystals,cash);assert.deepEqual(j.keys,keys);assert.deepEqual(j.puzzles,puzzle);
 assert.equal(w.goal().id,'trade:3:leave:purple-bell');assert.match(w.goal().title,/赤枫岛/);assert.equal(w.goal().target,siteOf('purple-bell','dock'));
 assert.ok(startp.distanceTo(xyz(grip))<.008,'picked up at actual hero hand');let offer=0;
 for(let t=1;t<=138;t++){wait(1);
  if(t>=28&&t<=63){assert.ok(shell.visible);assert.equal(jar.visible,false);assert.ok(gap(tip,lip)<.008,'blowing tip at native lip');assert.ok(gap(clasp,h)<.008,'actual native hand clasps shell: '+gap(clasp,h));if(t===35)assert.ok(nearClasp()<.001,'the clasp is on an actual authored whorl vertex');}
  if(t===93||t===112){assert.equal(shell.visible,false);assert.equal(jar.visible,true);assert.ok(gap(jarEdge,h)<.01);assert.ok(w.k.workEnvelope()?.containsPoint(xyz(jarEdge)));}
  if(t===93)offer=gap(h,palm);if(t===112)assert.ok(gap(h,palm)<offer-.035,'stretches jar towards recipient');if(t===134){assert.ok(gap(jarEdge,palm)<.008);assert.ok(startp.distanceTo(xyz(palm))>.26,'the real receiving hand reaches out');}
 }
 assert.deepEqual(w.audio,[t0+BELL_BREATH]);assert.equal(shell.visible,false);assert.equal(jar.visible,false);
 const after=g.diary();w.finish();hit();assert.notEqual(keeperSpeech(s)?.emotion,'thanks');wait(150);assert.equal(w.audio.length,1);assert.deepEqual(w.bag(),['紫钟蜂糖罐']);
 assert.ok(g.load(after));wait(4);assert.equal(bellParcelRoute(g.journey),true);assert.equal(w.goal().id,'trade:3:leave:purple-bell');assert.equal(w.get('bell-parcel.A043').visible,false);assert.equal(w.get('bell-parcel.A044').visible,false);assert.deepEqual(w.audio,[t0+BELL_BREATH]);
 }finally{w.done();}
});
test('auto guide only belongs to that gift; manual change wins; otherwise sails to Maple and ends immediately on the fourth accepted exchange',()=>{
 for(const manual of [true,false]){const w=world('carrying');try{w.hit();w.finish();const j=w.g.journey;if(manual){
   leaveBellParcelRoute(j);assert.equal(bellParcelRoute(j),false);assert.ok(!w.goal().id.startsWith('trade:'));continue;}
   goSite(w.g,'dock');w.hit();w.wait(38);assert.equal(w.goal().id,'trade:3:sail:red-maple');assert.equal(w.goal().target,ARCHIPELAGO['red-maple'].dock.water);
   route(w.g,ARCHIPELAGO['red-maple'].dock.water,.24);w.hit();w.wait(38);assert.equal(w.goal().id,'trade:3:give:red-maple');assert.equal(w.goal().target,siteOf('red-maple','trade'));
   goSite(w.g,'trade');w.hit();assert.equal(j.tradeStep,4);assert.deepEqual(w.bag(),['踩扁的砖红纸风车']);assert.equal(bellParcelRoute(j),false);assert.ok(!w.goal().id.startsWith('trade:'));
  }finally{w.done();}}
});
test('audible conch is a finite breath; muted onset and a late return cannot start it again',()=>{
 const w=world('carrying');try{
  w.hit();const r=new BellBreathGate(),late=new BellBreathGate();w.wait(BELL_BREATH);assert.equal(r.take(w.s,keeperSpeech(w.s)?.id,false),null);w.wait(1);assert.equal(r.take(w.s,keeperSpeech(w.s)?.id,true),null);w.wait(25);assert.equal(late.take(w.s,keeperSpeech(w.s)?.id,true),null);
  const wave=offkeyConch(22050).channels[0];assert.equal(wave.length,Math.round(22050*.58));assert.ok(wave.every(Number.isFinite));assert.ok(Math.max(...wave)>.24&&Math.min(...wave)<-.24);
  const periods=(t:number)=>{let z=0;const start=t*22050|0;for(let i=start;i<start+.09*22050;i++)if(wave[i]<=0&&wave[i+1]>0)z++;return z/.09;};
  for(const t of [.076,.28,.41])assert.ok(periods(t)>200&&periods(t)<310);assert.ok(Math.abs(wave[0])<1e-4&&Math.abs(wave.at(-1)!)<1e-4);
 }finally{w.done();}
});

test('standing out of range, closing the next ordinary chat, or a cold import cannot recreate the physical handover',()=>{
 const w=world('carrying');try{
  const p=siteOf('purple-bell','trade')!,book=w.g.diary();
  route(w.g,{x:p.x-2.035,z:p.z-1.175},.12);w.wait(5);assert.notEqual(w.s.context?.id,'trade');w.hit();assert.equal(w.g.journey.tradeStep,2);assert.equal(bellParcelRoute(w.g.journey),false);
  assert.ok(w.g.load(book));w.wait(8);w.hit();const gift=keeperSpeech(w.s);assert.equal(gift?.emotion,'thanks');
  // Dismiss the first pages with real input; that alone need not abort the performance.
  w.finish();w.hit();assert.equal(keeperSpeech(w.s)?.emotion,'chat');w.finish();w.wait(35);
  assert.deepEqual(w.audio,[]);assert.equal(w.get('bell-parcel.A043').visible,false);assert.equal(w.get('bell-parcel.A044').visible,false);
  assert.equal(w.g.journey.tradeStep,3);assert.equal(w.bag()[0],'紫钟蜂糖罐');assert.equal(bellParcelRoute(w.g.journey),true);
 }finally{w.done();}
});
