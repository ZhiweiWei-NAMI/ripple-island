import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Matrix4,OrthographicCamera,Vector3} from 'three';
import {readyPhysics} from '../src/game/physics.ts';
import {createSkillInk,crabReturnContact,crabReturnOrigin,type SkillInk} from '../src/fx/skill-ink.ts';
import {crabReturnMarkPose,createCrabReturnAfterimage,createCrabReturnReadGate,CRAB_RETURN_MARK_MS,CRAB_RETURN_REDUCED_MS,CRAB_RETURN_MARK_SIZE} from '../src/fx/crab-return-afterimage.ts';
import {makeInkLines} from '../src/fx/frame-ink.ts';
import {fixture,mount} from './armor-019-play.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();
const saves=fixture('guard-019-moon.json');
const draw=createSkillInk(makeInkLines().stroke);
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),N=new Vector3(0,0,1);
function capture(){
 const quads:{pts:Vector3[];color:string;alpha:number}[]=[],tris:string[]=[];
 const batch:SkillInk={
  quad(a,b,c,d,color,alpha){quads.push({pts:[a,b,c,d].map(p=>p.clone()),color,alpha})},
  tri(_a,_b,_c,color){tris.push(color)},
 };
 return {batch,quads,tris,colors:()=>new Set([...quads.map(x=>x.color),...tris])};
}
function trueRun(which:string, guardAt:number,x:number,z:number){
 const g=mount(saves[which],'boss');
 button(g,'interact');const shots=[],events=[];
 try{
  for(let t=1;t<=155;t++){
   g.step(input({x:t<=110?x:0,z:t<=110?z:0,run:true,
    edges:t===guardAt?new Set(['guard']):new Set(),heldGuard:t>=guardAt&&t<guardAt+24}));
   shots.push(g.journey.projectiles.map(q=>({...q})));
   events.push(...g.state.events.filter(e=>e.tick===g.state.tick).map(e=>({...e,t})));
   assert.equal(g.journey.island,'moon-shell');
  }
  return {shots,events};
 }finally{g.dispose();}
}
test('real shield, same authored Crab shot, one live gold/blue frame and the old exact damage',()=>{
 const {shots,events}=trueRun('moon-two-plates',109,1,0),
  contacts=events.filter(e=>crabReturnContact(e,'moon-shell','arena'));
 assert.equal(contacts.length,1);const [hit]=contacts;
 assert.equal(hit.t,111);assert.deepEqual(hit.health,{before:120,after:97,owner:'crab-king'});
 const shot=shots[109].find(q=>q.reflected&&q.source==='crab-king')!;
 assert.equal(shot.id,2);assert.ok(Math.abs(shot.vx-5.69972)<.001);
 assert.ok(!shots[108].find(q=>q.id===shot.id)?.reflected);
 assert.ok(!shots[110].some(q=>q.id===shot.id));
 assert.ok(Math.abs(shot.x+shot.vx/60-hit.x)<1e-8);
 assert.ok(Math.abs(shot.z+shot.vz/60-hit.z)<1e-8);
 for(const crowded of [false,true]){
  const live=capture(),old=capture();
  draw.liveShot(live.batch,shot,X,Y,N,true,crowded);
  draw.liveShot(old.batch,shots[108].find(q=>q.id===shot.id)!,X,Y,N,true,crowded);
  assert.ok(live.colors().has('#ffd77d')&&live.colors().has('#347cbb'));
  assert.ok(!old.colors().has('#ffd77d')&&!old.colors().has('#347cbb'));
 }
 assert.deepEqual(events.filter(e=>e.kind==='block').map(e=>e.t),[119,121]);
 assert.ok(!crabReturnContact(hit,'purple-bell','arena')&&!crabReturnContact(hit,'moon-shell','land'));
 assert.ok(!crabReturnContact({...hit,sourceId:'echo-bat'},'moon-shell','arena'));
 assert.ok(!crabReturnContact({...hit,health:undefined},'moon-shell','arena'));
 // Native Moon camera pitch, i.e. GameView's orthographic (8.2,11.15)
 // sightline; screen translation and scale cannot affect the overlap test.
 const tilt=Math.atan2(8.2,11.15),cy=new Vector3(0,Math.cos(tilt),-Math.sin(tilt)),cn=new Vector3(0,Math.sin(tilt),Math.cos(tilt));
 for(const calm of [false,true]){
  const early=capture(),clear=capture();
  draw.crabContactInk(early.batch,hit,X,cy,cn,7,calm,shots[117]);
  draw.crabContactInk(clear.batch,hit,X,cy,cn,8,calm,shots[118]);
  assert.equal(early.quads.length,0); // still underneath a live hostile bubble
  assert.equal(clear.quads.length,4);
 }
 for(const calm of [false,true]){
  let oldY:number[]|undefined;
  for(let age=-1;age<=20;age++){
   const c=capture();draw.crabContactInk(c.batch,hit,X,Y,N,age,calm,[]);
   if(age<0||age>=20){assert.equal(c.quads.length,0);continue;}
   assert.deepEqual(c.quads.map(p=>p.color),['#ffd77d','#347cbb','#ffd77d','#347cbb']);
   assert.equal(c.tris.length,0);
   assert.ok(c.quads.every(q=>q.alpha>0));
   if(age<=14)assert.ok(c.quads.every(q=>q.alpha===1));
   const pts=c.quads.flatMap(x=>x.pts);
   assert.ok(pts.every(p=>Math.abs(p.x-hit.x)<.16&&Math.abs(p.y-hit.y)<.29&&Math.abs(p.z-hit.z-.23)<1e-8));
   assert.ok(pts.every(p=>Math.abs(p.y-hit.y)>.09)); // real gap: no filled bubble
   const ys=pts.map(p=>p.y);if(calm&&oldY)assert.deepEqual(ys,oldY);oldY=ys;
  }
 }
});
test('late block, no Tide, and wrong-side routes cannot produce a colored hit receipt',()=>{
 for(const [save,age,x,z] of [
  ['moon-two-plates',108,1,0],['moon-first-ordinary-block',109,1,0],['moon-two-plates',109,0,1],
 ] as const){
  const {events,shots}=trueRun(save,age,x,z);
  assert.ok(!events.some(e=>crabReturnContact(e,'moon-shell','arena')));
  assert.ok(!shots.some(qs=>qs.some(q=>q.source==='crab-king'&&q.reflected)));
 }
});

test('real physical one-tick return supplies the unchanged signed endpoints and negatives',()=>{
 const {events,shots}=trueRun('moon-two-plates',109,1,0);
 const hit=events.find(e=>crabReturnContact(e,'moon-shell','arena'))!;
 const from=crabReturnOrigin(hit,events)!;
 assert.ok(from);
 assert.equal(from.crabBubbleReturnId,2);assert.equal(hit.crabBubbleReturnId,2);
 assert.deepEqual([from.id,hit.id,from.t,hit.t],[2,4,110,111]);
 assert.equal(events.find(e=>e.id===3)?.kind,'tide-parry');
 assert.equal(shots[109].some(q=>q.id===2&&q.reflected),true);
 assert.equal(shots[110].some(q=>q.id===2),false);
 assert.deepEqual(hit.health,{before:120,after:97,owner:'crab-king'});
 assert.ok(Math.abs(Math.hypot(hit.x-from.x,hit.y-from.y,hit.z-from.z)-.095)<1e-9);
 for(const bad of [
  {...from,crabBubbleReturnId:3}, {...from,crabBubbleReturnId:undefined},
  {...from,tick:from.tick-1}, {...from,epoch:from.epoch+1}, {...from,kind:'tide-parry' as const}
 ])assert.equal(crabReturnOrigin(hit,[bad]),undefined);
 assert.equal(CRAB_RETURN_MARK_MS,300);
 assert.ok(CRAB_RETURN_REDUCED_MS<CRAB_RETURN_MARK_MS);
 for(const [slot,tick,x,z] of [['moon-two-plates',108,1,0],['moon-first-ordinary-block',109,1,0],['moon-two-plates',109,0,1]] as const){
  assert.ok(trueRun(slot,tick,x,z).events.every(e=>e.crabBubbleReturnId===undefined));
 }
});

test('fixed CSS afterimage is centered and oriented by the true 568/844 camera endpoints',()=>{
 const {events}=trueRun('moon-two-plates',109,1,0),hit=events.find(e=>crabReturnContact(e,'moon-shell','arena'))!,from=crabReturnOrigin(hit,events)!;
 // Unmodified A6 follow-camera matrices from the matched R3 instrumented arms.
 const actual=[
  [844,390,[.12747180911913714,0,0,0,0,.22223456552290158,-.010781790963930922,0,0,-.16343707957738052,-.014660606005832903,0,.032898381098403914,-.27063338514254665,-.7401529395873765,1]],
  [568,320,[.15540695233331367,0,0,0,0,.2222227001793605,-.010781790963930922,0,0,-.16342835349513504,-.014660606005832903,0,.04249416704795409,-.26983389906525806,-.7401471069000027,1]],
 ] as const;
 for(const [width,height,m] of actual){
  const vp=new Matrix4().fromArray([...m]),a=new Vector3(from.x,from.y,from.z).applyMatrix4(vp),
   b=new Vector3(hit.x,hit.y,hit.z).applyMatrix4(vp);
  const mark=crabReturnMarkPose(a,b,width,height)!;
  assert.ok(mark.x>width*.5+20&&mark.x<width*.6&&mark.y>height*.55&&mark.y<height*.6);
  assert.ok(mark.angle<1&&mark.angle>0);
  assert.equal(CRAB_RETURN_MARK_SIZE,16); // CSS; not derived from the low-quality drawing buffer
  const other=crabReturnMarkPose(b,a,width,height)!;assert.equal(mark.x,other.x);assert.equal(mark.y,other.y);
  assert.ok(Math.abs(Math.abs(mark.angle-other.angle)-180)<1e-8);
  assert.equal(crabReturnMarkPose({...a,z:2},b,width,height),undefined);
 }
});
test('presentation gate consumes a true recent physical receipt once, never on cold/pause/epoch/hidden',()=>{
 const g=mount(saves['moon-two-plates'],'boss');
 button(g,'interact');const gate=createCrabReturnReadGate();
 let accepted=0;
 try{
  for(let t=1;t<=130;t++){
   g.step(input({x:t<=110?1:0,z:0,run:true,edges:t===109?new Set(['guard']):new Set(),heldGuard:t>=109&&t<133}));
   if(t===112||t===113)continue;
   const out=gate(g.state,true);
   if(!out.trace)continue;
   accepted++;assert.equal(t,111);assert.equal(out.trace.to.crabBubbleReturnId,2);
   assert.equal(gate(g.state,true).trace,undefined);
   assert.equal(createCrabReturnReadGate()(g.state,true).trace,undefined); // cold mount
   assert.equal(gate({...g.state,paused:true},true).live,false);
   assert.equal(gate(g.state,true).trace,undefined);
   assert.equal(gate({...g.state,epoch:g.state.epoch+1},true).trace,undefined);
   assert.equal(gate(g.state,false).live,false);
   assert.equal(gate(g.state,true).trace,undefined);
  }
  assert.equal(accepted,1);
 }finally{g.dispose();}
});

test('one native-size SVG markup starts its own bounded animation on eligible presentation and cleans without dispatch',()=>{
 const children=new Set<{remove():void}>(),handlers=new Map<string,()=>void>(),animations:{onfinish:(()=>void)|null;cancel():void}[]=[];
 let duration=-1,xform='',pointer='',textHidden='',animationSawPlacement=false;
 const rect={left:0,top:0,width:568,height:320};
 const shape=()=>({
  dataset:{},style:{},setAttribute(k:string,v:string){if(k==='aria-hidden')textHidden=v;},
  append(){},remove(){children.delete(this);},
  animate(_keys:unknown,options:{duration:number}){
   duration=options.duration;animationSawPlacement=children.has(this);
   const anim={onfinish:null,cancel(){}};animations.push(anim);return anim;
  }
 });
 const parent={getBoundingClientRect:()=>rect,append(e:ReturnType<typeof shape>){children.add(e);pointer=(e.style as {pointerEvents:string}).pointerEvents;}};
 const doc={hidden:false,defaultView:{matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})},
  addEventListener(k:string,cb:()=>void){handlers.set(k,cb);},removeEventListener(k:string){handlers.delete(k);},createElementNS:shape};
 const canvas={ownerDocument:doc,closest:()=>parent,getBoundingClientRect:()=>rect} as unknown as HTMLCanvasElement;
 const camera=new OrthographicCamera(-6,6,3,-3,.1,100);camera.position.set(0,8.2,11.15);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const afterimage=createCrabReturnAfterimage(),g=mount(saves['moon-two-plates'],'boss');
 try{
  button(g,'interact');
  for(let t=1;t<=113;t++){
   g.step(input({x:t<=110?1:0,z:0,run:true,edges:t===109?new Set(['guard']):new Set(),heldGuard:t>=109&&t<133}));
   if(t===111)continue; // first eligible presentation sees hit already logged
   afterimage.draw(g.state,camera,canvas);
   if(t<112)assert.equal(children.size,0);
   if(t===112){
    assert.equal(children.size,1);assert.equal(animations.length,1);assert.equal(duration,300);
    const el=[...children][0] as ReturnType<typeof shape>;xform=(el.style as {transform:string}).transform;
    const centered=xform.match(/^translate\(([-.\d]+)px,([-.\d]+)px\) translate\(-50%,-50%\) rotate\(([-.\d]+)deg\)$/);
    assert.ok(centered,'CSS centering uses the rendered size, not the SVG width attribute');
    const current=g.state.events.findLast(e=>crabReturnContact(e,'moon-shell','arena'))!;
    const start=crabReturnOrigin(current,g.state.events)!;
    const a=new Vector3(start.x,start.y,start.z).project(camera),b=new Vector3(current.x,current.y,current.z).project(camera);
    const expected=crabReturnMarkPose(a,b,rect.width,rect.height)!;
    assert.equal(Number(centered[1]),expected.x);assert.equal(Number(centered[2]),expected.y);assert.equal(Number(centered[3]),expected.angle);assert.equal(pointer,'none');assert.equal(textHidden,'true');assert.equal(animationSawPlacement,true);
   }
  }
  handlers.get('visibilitychange')?.();assert.equal(children.size,0);
  afterimage.draw(g.state,camera,canvas);assert.equal(children.size,0);assert.equal(animations.length,1);
 }finally{afterimage.dispose();g.dispose();}
 assert.equal(handlers.size,0);
});
