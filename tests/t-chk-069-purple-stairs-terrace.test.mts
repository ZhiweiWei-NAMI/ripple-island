import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import R from "@dimforge/rapier3d-compat";
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from "three";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics,type Surface} from "../src/game/physics.ts";
import type {V2} from "../src/game/contract.ts";
import {ARCHIPELAGO,dist,groundHeight,routeDistance,signedLand} from "../src/islands/world.ts";
import {button,goSite,input,route} from "./route-tools.ts";
import {thumbTravel} from "../src/presentation/thumb.ts";

const hook=registerHooks({resolve(spec,ctx,next){
 try{return next(spec,ctx);}catch(e){
  if((e as NodeJS.ErrnoException).code!=="ERR_MODULE_NOT_FOUND"||!spec.startsWith("."))throw e;
  try{return next(spec+".ts",ctx);}catch{throw e;}
 }
}});
const {buildIsle}=await import("../src/scene/campaignLand.ts");
hook.deregister();
await readyPhysics();
const id="purple-bell", island=ARCHIPELAGO[id], terrace=island.rooms.find(r=>r.id==="terrace")!,
  stair=island.routes.find(r=>r.id==="stairs--low-sign")!,
  west=island.routes.find(r=>r.id==="terrace--stairs")!,
  east=island.routes.find(r=>r.id==="entrance--terrace")!,
  fixture=JSON.parse(readFileSync(new URL("./fixtures/earned-two-seal-purple-berth.json",import.meta.url),"utf8"));
const pos=(p:V2)=>({x:p.x,z:p.z});
const body=(g:CampaignGame)=>(g as unknown as {body:Surface}).body;
function game(diary=fixture){
 const g=new CampaignGame("low");assert.ok(g.load(diary));g.start();
 if(g.journey.travel==="boat"){
  assert.equal(g.state.context?.id,"dock-in:"+id);
  button(g,"interact");for(let n=0;n<50;n++)g.step(input());
 }
 assert.equal(g.journey.island,id);assert.equal(g.journey.travel,"foot");return g;
}
function follow(g:CampaignGame,target:V2,run:boolean,tolerance=.095){
 const h=g.state.hero;
 let peak=h.y;
 for(let n=0;n<420;n++){
  const dx=target.x-h.x,dz=target.z-h.z,d=Math.hypot(dx,dz);
  if(d<tolerance)return peak;
  const prev=pos(h);
  g.step(input({x:dx/d,z:dz/d,run}));
  peak=Math.max(h.y,peak);assert.ok(h.grounded);
  if(n>10&&d>.45)assert.ok(dist(h,prev)>.004,"no swallowed ordinary stride on the authored corridor");
 }
 assert.fail("ordinary path never reaches the next stone waypoint");
}
function rays(g:CampaignGame,mesh:Mesh,p:{x:number,y:number,z:number},u:{x:number,y:number,z:number},far:number){
 const b=body(g);
 const hit=b.world.castRay(new R.Ray(p,u),far,true,undefined,undefined,b.heroCollider);
 const face=new Raycaster(new Vector3(p.x,p.y,p.z),new Vector3(u.x,u.y,u.z),0,far).intersectObject(mesh)[0];
 return {hit,face};
}

test("earned Purple approach walks then runs back on real terraced stone with rendered and physical risers",()=>{
 const g=game(),mesh=new Mesh(buildIsle(id).solid,new MeshBasicMaterial({side:DoubleSide}));
 try{
  const [a,b]=stair.points, heights=[];
  for(let i=0;i<=16;i++){
   const t=i/16,p={x:a.x+(b.x-a.x)*t,y:2,z:a.z+(b.z-a.z)*t},
     {hit,face}=rays(g,mesh,p,{x:0,y:-1,z:0},3);
   assert.ok(hit&&face);assert.ok(Math.abs(hit.timeOfImpact-face.distance)<.00003);
   heights.push(face.point.y);
  }
  assert.ok(Math.min(...heights)<.005&&Math.max(...heights)>.235);
  for(const y of [.06,.12,.18,.24])assert.ok(heights.some(p=>Math.abs(p-y)<.00003),"actual level stone treads are separately raised");
  route(g,stair.points[0],.075);
  const up=stair.points.slice(1).map(p=>follow(g,p,false));
  const back=[...stair.points].reverse().slice(1).map(p=>follow(g,p,true));
  assert.ok(Math.max(...up)>.23&&Math.max(...back)>.23);
 }finally{mesh.material.dispose();mesh.geometry.dispose();g.dispose();}
});

test("both visible West Terrace parapets have matched faces, genuine rail contacts and unblocked old stair mouths",()=>{
 const g=game(),mesh=new Mesh(buildIsle(id).solid,new MeshBasicMaterial({side:DoubleSide}));
 try{
  route(g,stair.points[0],.075);for(const p of [...west.points].reverse())follow(g,p,false);
  const earned=g.diary(), r=terrace.r*.884, point=(a:number)=>({x:terrace.at.x+r*Math.cos(a*Math.PI/180),z:terrace.at.z+r*Math.sin(a*Math.PI/180)});
  for(const arc of [[233,260,287,314,340],[54,87,121,154]])for(let i=1;i<arc.length;i++){
   const a=point(arc[i-1]),b=point(arc[i]),span=dist(a,b),m={x:(a.x+b.x)/2,z:(a.z+b.z)/2},
    ux=(b.z-a.z)/span,uz=(a.x-b.x)/span,y=groundHeight(id,m)+.42;
   assert.ok(routeDistance(m,west)>.7&&routeDistance(m,east)>.7&&signedLand(island,m)<-.16);
   const local=game(earned);
   try{
    const handles=[];
    for(const side of [-1,1]){
     const {hit,face}=rays(local,mesh,{x:m.x+ux*side*.23,y,z:m.z+uz*side*.23},
       {x:-side*ux,y:0,z:-side*uz},.21);
     assert.ok(hit&&face,"each actual face is both visible and solid");
     assert.ok(Math.abs(hit.timeOfImpact-face.distance)<.00003,"no inward invisible railing");
     handles.push(hit.collider.handle);
    }
    assert.equal(handles[0],handles[1]);
    const theta=(arc[i]+arc[i-1])*Math.PI/360,
     x=Math.cos(theta), z=Math.sin(theta);
    const h=local.state.hero,epoch=local.state.epoch,hp=h.hp, c=body(local).controller;
    let contacted=false;
    const step=(f:Parameters<typeof input>[0])=>{
     local.step(input(f));
     assert.ok(h.grounded);assert.equal(h.hp,hp);assert.equal(local.state.epoch,epoch);
     for(let j=0;j<c.numComputedCollisions();j++){
      const hit=c.computedCollision(j);
      if(hit?.collider?.handle===handles[0]&&Math.abs(hit.normal1.y)<.15)contacted=true;
     }
    };
    for(let n=0;n<43;n++)step({x,z,run:true});
    assert.ok(contacted&&signedLand(island,h)<-.50);
    for(let r=0;r<2;r++){
     const at=pos(h),stamina=h.stamina;
     step({x,z,run:true,heldDodge:true,edges:new Set(["dodge"])});
     assert.equal(h.phase,"dodge");assert.ok(h.stamina<stamina);
     for(let n=0;n<40&&h.phase==="dodge";n++)step({x,z,run:true});
     assert.notEqual(h.phase,"dodge");assert.ok(dist(h,at)<.025);
    }
    const at=pos(h);for(let n=0;n<14;n++)step({x:-x,z:-z});
    assert.ok(dist(h,at)>.4,"real reversal frees the capsule");
   }finally{local.dispose();}
  }
  goSite(g,"rest");assert.equal(g.state.context?.id,"rest");
  for(const p of [...east.points].reverse())follow(g,p,false);
  assert.equal(g.journey.room,"地牢入口");
 }finally{mesh.material.dispose();mesh.geometry.dispose();g.dispose();}
});


// Fixed-tick stick moves from the independent 844×390/568×320 held-centre
// trials, compressed as real move coordinates relative to the captured pole.
// Replay from the earned berth, not from authored hip coordinates. Both
// press/release pairs began at the actual dial centre; no state writes.
const heldCenter = [
 {diameter:93.984375, fullHold:167, end:248, label:844,
  moves:[[65,21.083694458007812,14.890625],[143,18.559112548828125,13.094512939453125],[144,17.72711181640625,12.508087158203125],[145,16.94292449951172,11.9544677734375],[146,16.20349884033203,11.43328857421875],[147,15.506645202636719,10.94195556640625],[148,14.849700927734375,10.479095458984375],[149,14.2303466796875,10.043121337890625],[150,0,0],[167,-4.57818603515625,25.402618408203125]]},
 {diameter:77.109375, fullHold:166, end:245, label:568,
  moves:[[65,17.376197814941406,12.27215576171875],[142,15.371833801269531,10.83892822265625],[143,14.703216552734375,10.367645263671875],[144,14.0731201171875,9.923309326171875],[145,13.479225158691406,9.5045166015625],[146,12.919578552246094,9.10968017578125],[147,12.392196655273438,8.7374267578125],[148,11.894844055175781,8.386962890625],[149,0,0],[166,-3.7701568603515625,20.936187744140625]]},
] as const;

test("earned partial-stick centre walks do not lose real fixed steps on adjacent Purple tread tops",()=>{
 for(const tape of heldCenter){
  const g=new CampaignGame("low");
  try{
   assert.ok(g.load(fixture));g.start();assert.equal(g.state.context?.id,"dock-in:"+id);
   const {hero:h}=g.state, epoch0=g.state.epoch, edges=new Map(tape.moves.map(([tick,x,y])=>[tick,[x,y]]));
   let peak=0, vector={x:0,z:0}, islandEpoch=0, start:V2|null=null;
   while(g.state.tick<tape.end){
    const t=g.state.tick, moved=edges.get(t);
    if(moved)vector=thumbTravel({x:moved[0],y:moved[1]},{x:0,y:0},tape.diameter);
    if(t===tape.fullHold){start=pos(h);islandEpoch=g.state.epoch;assert.ok(islandEpoch>epoch0);}
    const before=pos(h);
    g.step(input({...vector,run:Math.hypot(vector.x,vector.z)>.86,...(t===5?{edges:new Set(["interact"])}:{})}));
    if(t>=tape.fullHold+6){
     assert.equal(g.journey.island,id);assert.equal(g.journey.travel,"foot");
     assert.equal(g.state.epoch,islandEpoch);assert.equal(h.hp,80);assert.equal(h.stamina,h.maxStamina);assert.ok(h.grounded);
     assert.equal(h.phase,"walk");
     assert.ok(dist(h,before)>.020, `held ${tape.label} tread walk shortened at fixed tick ${g.state.tick}: ${dist(h,before)}`);
    }
    if(start)peak=Math.max(peak,h.y);
   }
   assert.ok(start&&dist(start,h)>3&&peak>.235);
   for(let i=0;i<10;i++)g.step(input());
   // Genuinely walk back at the same .80 stick force; downhill bevels and
   // normal bottom exit remain physical, with ordinary HP and energy untouched.
   const [foot]=stair.points;
   let count=0;
   for(;dist(foot,h)>.12&&count<170;count++){
    const x=foot.x-h.x,z=foot.z-h.z,m=Math.hypot(x,z),old=pos(h);
    g.step(input({x:.80*x/m,z:.80*z/m}));
    assert.ok(h.grounded);assert.equal(h.hp,80);assert.equal(h.stamina,h.maxStamina);
    if(count>5&&m>.45)assert.ok(dist(old,h)>.020,"no swallowed slow descending stride");
   }
   assert.ok(count<170&&dist(foot,h)<.12);
  }finally{g.dispose();}
 }
});

test("the real +36 cm side returns down the bevel without losing a sprint stride",()=>{
 const g=game();
 try{
  const [a,b]=stair.points, len=dist(a,b), ux=(b.x-a.x)/len,uz=(b.z-a.z)/len,
    at=(t:number)=>({x:a.x+ux*t+uz*.36,z:a.z+uz*t-ux*.36});
  route(g,at(0),.035);for(let n=0;n<12;n++)g.step(input());
  const peak=follow(g,at(len),true,.125);
  for(let n=0;n<10;n++)g.step(input());
  assert.ok(peak>.232&&follow(g,at(0),true,.125)>.232);
 }finally{g.dispose();}
});
