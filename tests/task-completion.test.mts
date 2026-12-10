import assert from "node:assert/strict";
import {test} from "node:test";
import {provenTaskCompletion,type TaskProof} from "../src/presentation/task-completion.ts";

const journey={} as TaskProof["journey"];
const base:TaskProof={journey,epoch:3,tick:10,island:"morning-moss",region:"land",side:"main",route:0,phase:"idle",x:1,z:2,trade:0,key:false,clear:false,field:false,puzzle:false,puzzleStep:0,chest:false,ending:"unlit",postcardOpen:false,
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
