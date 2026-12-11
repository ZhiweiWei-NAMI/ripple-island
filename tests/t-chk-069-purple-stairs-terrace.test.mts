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
