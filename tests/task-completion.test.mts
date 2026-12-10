import assert from "node:assert/strict";
import {test} from "node:test";
import {provenPostcardSend,provenSailLanding,provenTaskCompletion,type TaskProof} from "../src/presentation/task-completion.ts";

const journey={} as TaskProof["journey"];
const base:TaskProof={journey,epoch:3,tick:10,island:"morning-moss",region:"land",side:"main",route:0,phase:"idle",x:1,z:2,trade:0,key:false,clear:false,field:false,puzzle:false,puzzleStep:0,chest:false,ending:"unlit",postcardOpen:false,postcardSent:false,postcardDesign:null,sealCount:0,travel:"foot",landfall:undefined,
  goal:{id:"morning-moss:trade",title:"去码头找阿壳",instruction:"互动",target:{x:1,z:2}}};
const grove={id:"morning-moss:visit:grove",title:"穿过苔林广场",instruction:"走到广场",target:{x:3,z:4}};
const arrived={...base,tick:11,route:1,trade:1,goal:grove};
test("new objective ID alone can never substitute for a trade",()=>{
 assert.equal(provenTaskCompletion(base,{...arrived,trade:0}),null);
 assert.equal(provenTaskCompletion(base,arrived)?.from,base.goal.id);
 assert.equal(provenTaskCompletion(base,arrived)?.to,grove.id);
 assert.equal(provenTaskCompletion(arrived,arrived),null);
});
test("route skip, side, world import and backward time have no completion stamp",()=>{
 assert.equal(provenTaskCompletion(base,{...arrived,epoch:4}),null);
 assert.equal(provenTaskCompletion(base,{...arrived,journey:{} as TaskProof["journey"]}),null);
 assert.equal(provenTaskCompletion(base,{...arrived,side:"secret"}),null);
 assert.equal(provenTaskCompletion(base,{...arrived,region:"arena"}),null);
 assert.equal(provenTaskCompletion(base,{...arrived,tick:8}),null);
});
test("real reachable waypoint, not counter alone or bypass into the arena",()=>{
 const next={...arrived,tick:30,route:2,goal:{id:"morning-moss:rest",title:"歇脚",instruction:"坐到台旁"}};
 assert.equal(provenTaskCompletion(arrived,next),null);
 assert.equal(provenTaskCompletion(arrived,{...next,x:3,z:4})?.title,grove.title);
 assert.equal(provenTaskCompletion(arrived,{...next,x:3,z:4,route:3}),null);
});
test("claiming a seal needs an actual key and proper next goal in the same arena",()=>{
 const old={...base,region:"arena",goal:{id:"claim:morning-moss",title:"取印",instruction:"拾取"}} as const;
 const candidate={...old,goal:{id:"exit:morning-moss",title:"回岛",instruction:"去双灯"}} as const;
 assert.equal(provenTaskCompletion(old,candidate),null);
 assert.equal(provenTaskCompletion(old,{...candidate,key:true})?.title,"取印");
});

const ready:TaskProof={...base,island:"lighthouse-center",sealCount:5,ending:"lit",postcardOpen:true,
  goal:{id:"choose-postcard",title:"选一张明信片寄出",instruction:"选图案"}};
const sent:TaskProof={...ready,ending:"postcard",postcardSent:true,postcardDesign:"boat",
  goal:{id:"done",title:"灯塔已亮，明信片已寄出",instruction:"可以返航"}};
test("the accepted real postcard can finish on the same frozen pause tick",()=>{
 assert.deepEqual(provenPostcardSend(ready,sent,true,"boat"),
   {from:"choose-postcard",to:"done",title:ready.goal.title,epoch:3,tick:10});
 assert.equal(provenTaskCompletion(ready,sent),null); // field watcher will never double-play
});
test("failed, already-sent, imported, unopened, mismatched or unsent choices cannot produce a finale",()=>{
 assert.equal(provenPostcardSend(ready,sent,false,"boat"),null);
 assert.equal(provenPostcardSend(sent,sent,true,"boat"),null);
 assert.equal(provenPostcardSend({...ready,postcardSent:true},sent,true,"boat"),null);
 assert.equal(provenPostcardSend(ready,{...sent,postcardSent:false},true,"boat"),null);
 assert.equal(provenPostcardSend(ready,{...sent,epoch:4},true,"boat"),null);
 assert.equal(provenPostcardSend(ready,{...sent,journey:{} as TaskProof["journey"]},true,"boat"),null);
 assert.equal(provenPostcardSend(ready,sent,true,"moss"),null);
 assert.equal(provenPostcardSend({...ready,postcardOpen:false},sent,true,"boat"),null);
 assert.equal(provenPostcardSend({...ready,sealCount:4},sent,true,"boat"),null);
});

const departure:TaskProof={...base,island:"wind-lantern",region:"sea",travel:"boat",sealCount:5,tick:30,
  goal:{id:"sail:lighthouse-center",title:"靠泊中心灯塔",instruction:"靠岸下船",island:"lighthouse-center",region:"sea"}};
const evidence:NonNullable<TaskProof["landfall"]>={id:57,kind:"landfall",source:"world",target:"hero",
  epoch:4,tick:31,x:21,y:0,z:-28,nx:0,nz:1,variant:0,
  landfall:{from:"wind-lantern",to:"lighthouse-center",via:"boat",firstVisit:true}};
const inland:TaskProof={...departure,island:"lighthouse-center",region:"land",travel:"foot",epoch:4,tick:32,landfall:evidence,
  goal:{id:"lighthouse-center:lighthouse",title:"点亮中心灯塔",instruction:"去聚光镜",island:"lighthouse-center",region:"land"}};

test("a proven first docking to the live sail target crosses exactly one epoch",()=>{
 assert.deepEqual(provenSailLanding(departure,inland),{from:"sail:lighthouse-center",to:"lighthouse-center:lighthouse",title:"靠泊中心灯塔",epoch:4,tick:31});
 assert.equal(provenTaskCompletion(departure,inland),null);
 assert.equal(provenSailLanding(inland,inland),null);
 const lit:TaskProof={...inland,tick:33,ending:"lit",goal:{id:"lighthouse-center:postcard",title:"到回声邮亭写明信片",instruction:"沿坡道走"}};
 assert.equal(provenSailLanding(inland,lit),null);
 assert.equal(provenTaskCompletion(inland,lit)?.from,"lighthouse-center:lighthouse");
});

test("non-landing, load, revisit, wrong island, wrong side or stale receipt never complete sailing",()=>{
 for(const b of [
  {...inland,landfall:undefined},
  {...inland,journey:{} as TaskProof["journey"]},
  {...inland,epoch:5},
  {...inland,ending:"lit"},
  {...inland,side:"secret" as const},
  {...inland,tick:47},
  {...inland,tick:30},
  {...inland,landfall:{...evidence,epoch:3}},
  {...inland,landfall:{...evidence,landfall:{...evidence.landfall!,firstVisit:false}}},
  {...inland,landfall:{...evidence,landfall:{...evidence.landfall!,to:"red-maple" as const}}},
  {...inland,landfall:{...evidence,landfall:{...evidence.landfall!,from:"red-maple" as const}}},
  {...inland,landfall:{...evidence,landfall:{...evidence.landfall!,via:"glide" as const}}},
 ])assert.equal(provenSailLanding(departure,b),null);
 const wrongGoal:TaskProof={...departure,goal:{id:"sail:red-maple",title:"靠泊中心灯塔",instruction:"相同文字不算",region:"sea",island:"red-maple"}};
 assert.equal(provenSailLanding(wrongGoal,inland),null);
 assert.equal(provenSailLanding({...departure,goal:{...departure.goal,island:"red-maple"}},inland),null);
 assert.equal(provenSailLanding({...departure,travel:"glide"},inland),null);
 assert.equal(provenSailLanding({...departure,side:"field"},inland),null);
});
