import assert from "node:assert/strict";
import test from "node:test";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {MossGame,type Diary} from "../src/game/simulation.ts";
import {button,goSite} from "./route-tools.ts";
import {createDiarySaveQueue,openedDiaryView,type DiarySaveView} from "../src/game/diary-save-queue.ts";

const DB="ripple.archipelago.campaign.offline.v2", KEY="diary", BACKUP="diary:backup";
const CORRUPT={version:2,island:"archipelago",hero:{x:"broken"}};
type Mode="readonly"|"readwrite";
type Op="get"|"put";
type Fail={mode:Mode;op:Op;key:string;sync?:boolean};
type Event={tx:number;mode:Mode;at:string;key?:string};
type FakeEvent={error:DOMException;defaultPrevented:boolean;preventDefault():void};
type FakeRequest={result?:unknown;onsuccess?:()=>void;onerror?:(e:FakeEvent)=>void};
type Tx={oncomplete?:()=>void;onabort?:()=>void;onerror?:(e:FakeEvent)=>void;
 objectStore(name:string):{get(k:string):FakeRequest;put(v:unknown,k:string):FakeRequest};abort():void};
let moduleGeneration=0;
const cold=()=>import(new URL(`../src/game/save.ts?save-test=${++moduleGeneration}`,import.meta.url).href) as Promise<typeof import("../src/game/save.ts")>;

// Purposeful IDB model, not "a Map is persistence": each store transaction
// has an ordered snapshot, async requests and commit/abort events. A default
// failed request aborts, including previously staged writes. Nothing writes to a
// device, and no native browser or actual power-loss claim follows from this.
function memoryStore(seed:Record<string,unknown>={}){
 const disk=new Map(Object.entries(structuredClone(seed))),faults:Fail[]=[],events:Event[]=[];
 const starts:Array<()=>void>=[];let busy=false,nextId=0;
 const startNext=()=>{if(!busy&&starts.length){busy=true;starts.shift()!();}};
 const fail=(mode:Mode,op:Op,key:string,sync:boolean)=>{
  const i=faults.findIndex(f=>f.mode===mode&&f.op===op&&f.key===key&&Boolean(f.sync)===sync);
  if(i<0)return false;
  faults.splice(i,1);return true;
 };
 const factory={
  open(name:string,version:number){
   assert.equal(name,DB);assert.equal(version,1);
   const request:FakeRequest={};
   queueMicrotask(()=>{request.result=db;request.onsuccess?.();});
   return request;
  },
 };
 const db={close(){},transaction(name:string,mode:Mode):Tx{
  assert.equal(name,"v1");
  const txId=++nextId,pending:Array<()=>void>=[];
  let staged:Map<string,unknown>|null=null,ended=false,scheduled=false;
  const log=(at:string,key?:string)=>events.push({tx:txId,mode,at,key});
  const finish=(commit:boolean)=>{
   if(ended)return;
   ended=true;
   if(commit&&mode==="readwrite"){
    disk.clear();
    for(const entry of staged!)disk.set(...entry);
   }
   log(commit?"commit":"abort");
   queueMicrotask(()=>{
    busy=false;(commit?tx.oncomplete:tx.onabort)?.();startNext();
   });
  };
  const pump=()=>{
   if(!staged||scheduled||ended)return;
   scheduled=true;
   queueMicrotask(()=>{
    scheduled=false;if(ended)return;
    const task=pending.shift();
    if(!task){finish(true);return;}
    try{task();}catch{finish(false);}
    pump();
   });
  };
  const request=(op:Op,key:string,v?:unknown)=>{
   assert(!ended,"attempted request on a closed transaction");
   if(op==="put")assert.equal(mode,"readwrite");
   if(fail(mode,op,key,true)){log("throw",key);throw new DOMException("synthetic synchronous failure","InvalidStateError");}
   const req:FakeRequest={},snapshot=structuredClone(v);
   if(op==="put")log("queue-put",key);
   pending.push(()=>{
    if(fail(mode,op,key,false)){
     log("error",key);
     const e:FakeEvent={error:new DOMException("synthetic request failure",op==="put"?"QuotaExceededError":"UnknownError"),
      defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};
     req.onerror?.(e);tx.onerror?.(e);
     if(!e.defaultPrevented)finish(false);
     return;
    }
    log(op,key);
    if(op==="get")req.result=structuredClone(staged!.get(key));
    else staged!.set(key,snapshot);
    req.onsuccess?.();
   });
   pump();return req;
  };
  const tx:Tx={abort(){assert(!ended);finish(false);},objectStore(name){
   assert.equal(name,"v1");return {get:k=>request("get",k),put:(v,k)=>request("put",k,v)};
  }};
  starts.push(()=>{
   log("begin");staged=new Map(structuredClone([...disk]));pump();
  });
  startNext();return tx;
 }};
 const snapshot=()=>new Map(structuredClone([...disk]));
 return {factory,disk,snapshot,faults,events};
}
type Store=ReturnType<typeof memoryStore>;
async function use<T>(model:Store|null,f:()=>Promise<T>):Promise<T>{
 const names=["window","indexedDB"] as const;
 const old=names.map(n=>Object.getOwnPropertyDescriptor(globalThis,n));
 const put=(k:string,value:unknown)=>Object.defineProperty(globalThis,k,{configurable:true,writable:true,value});
 put("window",globalThis);put("indexedDB",model?.factory);
 try{return await f();}finally{
  names.forEach((n,i)=>{if(old[i])Object.defineProperty(globalThis,n,old[i]!);else Reflect.deleteProperty(globalThis,n);});
 }
}

await readyPhysics();
const practice=new MossGame("low");
practice.start();
const legacy=practice.diary();
assert.equal(legacy.version,1);
practice.dispose();
const real=new CampaignGame("low");real.start();
const older=real.diary();
goSite(real,"resource");button(real,"interact");
const durable=real.diary();
goSite(real,"trade");button(real,"interact");
const newer=real.diary();
assert.equal(older.journey!.crystals,3);
assert.equal(durable.journey!.crystals,11);
assert.equal(newer.journey!.tradeStep,1);
real.dispose();

test("single-slot legacy v1 and earned v2 keep the original database/schema; rotate the last committed primary",async()=>{
 const db=memoryStore({[KEY]:legacy});
 await use(db,async()=>{
  const save=await cold();
  assert.deepEqual(await save.readDiary(),{kind:"IndexedDB",found:legacy});
  assert.equal(db.disk.has(BACKUP),false,"reading does not migrate or rewrite");
  assert.equal(await save.writeDiary(durable),"IndexedDB");
  assert.deepEqual(db.disk.get(BACKUP),legacy);
  assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:durable});
  assert.equal(await save.writeDiary(newer),"IndexedDB");
  assert.deepEqual(db.disk.get(BACKUP),durable);
  assert.deepEqual([...db.disk.keys()].sort(),[KEY,BACKUP].sort());
 });
});

test("invalid or missing primary reads the committed backup without changing data; invalid backup not trusted",async()=>{
 for(const seed of [{[KEY]:CORRUPT,[BACKUP]:durable},{[BACKUP]:durable}]){
  const db=memoryStore(seed);
  await use(db,async()=>{
   const before=db.snapshot();
   assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:durable});
   assert.deepEqual(db.snapshot(),before);
   assert.equal(new Set(db.events.filter(e=>e.at==="get").map(e=>e.tx)).size,1,
    "invalid primary and backup must be read from the same coherent snapshot");
   const g=new CampaignGame("low");
   try{
    const row=await (await cold()).readDiary();
    assert(row.found&&g.load(row.found));
    assert.deepEqual(g.diary().journey!.gathered,durable.journey!.gathered);
    assert.equal(g.diary().journey!.crystals,11);
   }finally{g.dispose();}
  });
 }
 await use(memoryStore({[KEY]:CORRUPT,[BACKUP]:CORRUPT}),async()=>{
  assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:null});
 });
});

test("a primary request error aborts before a separate readonly backup transaction; no false durable empty",async()=>{
 for(const backup of [durable,undefined]){
  const db=memoryStore(backup?{[KEY]:newer,[BACKUP]:backup}:{[KEY]:newer});
  db.faults.push({mode:"readonly",op:"get",key:KEY});
  await use(db,async()=>{
   const before=db.snapshot();
   assert.deepEqual(await (await cold()).readDiary(),backup?
    {kind:"IndexedDB",found:durable}:{kind:"仅本次",found:null});
   const reads=db.events.filter(e=>e.at==="get"||e.at==="error");
   assert.deepEqual(reads.map(r=>[r.tx,r.mode,r.key]),[[1,"readonly",KEY],[2,"readonly",BACKUP]]);
   assert(db.events.findIndex(e=>e.tx===1&&e.at==="abort")<
    db.events.findIndex(e=>e.tx===2&&e.at==="begin"));
   assert.deepEqual(db.snapshot(),before);
  });
 }
});

test("failed backup put, primary put, or primary request leave both durable slots exactly intact",async()=>{
 const faults:Fail[]=[
  {mode:"readwrite",op:"put",key:BACKUP},
  {mode:"readwrite",op:"put",key:KEY},
  {mode:"readwrite",op:"put",key:KEY,sync:true},
  {mode:"readwrite",op:"get",key:KEY},
 ];
 for(const fault of faults){
  const db=memoryStore({[KEY]:durable,[BACKUP]:legacy});db.faults.push(fault);
  await use(db,async()=>{
   const before=db.snapshot();
   assert.equal(await (await cold()).writeDiary(newer),"仅本次");
   assert.deepEqual(db.snapshot(),before);
   assert(db.events.some(e=>e.at==="abort"));
   if(fault.op==="put"&&fault.key===KEY)
    assert(db.events.some(e=>e.at===(fault.sync?"queue-put":"put")&&e.key===BACKUP),
     "backup put had been accepted before the failed primary put");
   else if(fault.op==="get")
    assert(!db.events.some(e=>e.at==="put"),"failed primary request must not queue a write");
  });
 }
});

test("after an aborted valid older write, a later success cannot replace the sole durable backup",async()=>{
 const db=memoryStore({[KEY]:CORRUPT,[BACKUP]:durable});
 db.faults.push({mode:"readwrite",op:"put",key:KEY});
 await use(db,async()=>{
  const save=await cold(),prior=db.snapshot();
  assert.equal(await save.writeDiary(older),"仅本次"); // legitimate 3-crystal snapshot, not committed
  assert.deepEqual(db.snapshot(),prior);
  assert.equal(await save.writeDiary(newer),"IndexedDB");
  assert.deepEqual(db.disk.get(KEY),newer);
  assert.deepEqual(db.disk.get(BACKUP),durable);
  db.disk.set(KEY,CORRUPT); // the fault lives in the model, never on a user's drive
  assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:durable});
 });
});

test("two queued valid saves rotate in committed order, not call-time state",async()=>{
 const db=memoryStore({[KEY]:legacy});
 await use(db,async()=>{
  const save=await cold();
  assert.deepEqual(await Promise.all([save.writeDiary(durable),save.writeDiary(newer)]),["IndexedDB","IndexedDB"]);
  assert.deepEqual(db.disk.get(KEY),newer);
  assert.deepEqual(db.disk.get(BACKUP),durable);
  assert.equal(db.events.filter(e=>e.at==="commit"&&e.mode==="readwrite").length,2);
 });
});

test("original 12,000-character import cap, malformed values and unavailable storage stay truthful",async()=>{
 const db=memoryStore({[KEY]:durable,[BACKUP]:legacy});
 await use(db,async()=>{
  const save=await cold(),before=db.snapshot(),text=JSON.stringify(newer);
  assert.deepEqual(save.parseDiary(text.padEnd(12000," ")),newer);
  assert.equal(save.parseDiary(text.padEnd(12001," ")),null);
  assert.equal(save.parseDiary(text.slice(0,60)),null);
  assert.equal(await save.writeDiary(CORRUPT as unknown as Diary),"仅本次");
  assert.deepEqual(db.snapshot(),before);
  assert.equal(db.events.length,0);
 });
 await use(null,async()=>{
  const save=await cold();
  assert.equal(await save.writeDiary(newer),"仅本次");
  assert.deepEqual(await save.readDiary(),{kind:"仅本次",found:null});
 });
});

test("caller distinguishes available storage with no recoverable record from a real cold restore",async()=>{
 const g=new CampaignGame("low");
 try {
  for(const seed of [{},{[KEY]:CORRUPT,[BACKUP]:CORRUPT},{[KEY]:CORRUPT,[BACKUP]:durable}]){
   const db=memoryStore(seed);
   await use(db,async()=>{
    const before=db.snapshot(),row=await (await cold()).readDiary();
    const resumed=!!row.found&&g.load(row.found);
    const view=openedDiaryView(row.kind,resumed);
    assert.deepEqual(view,{storage:"IndexedDB",diaryStatus:seed[BACKUP]===durable?"durable":"unwritten"});
    assert.deepEqual(db.snapshot(),before);
    assert(!db.events.some(e=>e.mode==="readwrite"));
   });
  }
  assert.deepEqual(openedDiaryView("仅本次",false),{storage:"仅本次",diaryStatus:"session-only"});
  assert.deepEqual(openedDiaryView("仅本次",true),{storage:"仅本次",diaryStatus:"session-only"});
 }finally{g.dispose();}
});

test("caller: commit earned A, abort B, cold A, then explicit same-revision save gives cold B and backup A",async()=>{
 const db=memoryStore(),g=new CampaignGame("low");
 try{
  g.start();
  await use(db,async()=>{
   const save=await cold(),states:DiarySaveView[]=[];
   const queue=createDiarySaveQueue({
    initial:openedDiaryView("IndexedDB",false),
    revision:()=>g.saveRevision,snapshot:()=>g.diary(),write:save.writeDiary,publish:view=>states.push(view),
   });
   const old=g.diary(),revA=g.saveRevision;
   const writes=()=>db.events.filter(e=>e.mode==="readwrite"&&e.at==="begin").length;
   assert.equal(queue.view.diaryStatus,"unwritten");
   await queue.store();
   assert.equal(writes(),1);
   assert.deepEqual(queue.revisions,{attempted:revA,durable:revA});
   assert.deepEqual(db.disk.get(KEY),old);
   assert.equal(db.disk.has(BACKUP),false);

   goSite(g,"resource");button(g,"interact");g.pause(true);
   const live=g.diary(),revB=g.saveRevision;
   assert.equal(live.journey!.crystals,11);
   assert.equal(old.journey!.crystals,3);
   assert.notEqual(revA,revB);
   db.faults.push({mode:"readwrite",op:"put",key:KEY});
   const attempted=queue.checkpoint();
   assert.equal(queue.view.diaryStatus,"saving");
   await Promise.resolve(); // the transaction has started before the duplicate boundary request
   assert.equal(queue.checkpoint(),attempted);
   await attempted;
   assert.equal(writes(),2);
   assert.deepEqual(queue.revisions,{attempted:revB,durable:revA});
   assert.deepEqual(queue.view,{storage:"仅本次",diaryStatus:"session-only"});
   assert.deepEqual(g.diary(),live,"the real live B vector is still present after the fault");
   assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:old});
   assert.equal(db.disk.has(BACKUP),false,"the staged A backup was also rolled back");

   for(let n=0;n<250;n++) {
    assert.equal(queue.autosave(),undefined);
    assert.equal(queue.checkpoint(),undefined);
   }
   assert.equal(writes(),2,"no same-revision retry loop or hidden pause/pagehide promotion");
   assert.equal(g.saveRevision,revB);
   assert.deepEqual(g.diary(),live);
   await queue.store(); // same callable as the actual named button; no second import or world step
   assert.equal(writes(),3);
   assert.deepEqual(queue.revisions,{attempted:revB,durable:revB});
   assert.deepEqual(queue.view,{storage:"IndexedDB",diaryStatus:"durable"});
   assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:live});
   assert.deepEqual(db.disk.get(BACKUP),old);
   assert.deepEqual(states.map(x=>x.diaryStatus),["saving","durable","saving","session-only","saving","durable"]);
   assert.equal(queue.autosave(),undefined);
   assert.equal(writes(),3);
  });
 }finally{g.dispose();}
});

test("caller coalesces to the latest actual game, does not revive a stale retry or flash durable mid-queue",async()=>{
 const db=memoryStore(),g=new CampaignGame("low");
 try {
  g.start();
  await use(db,async()=>{
   const save=await cold(),states:DiarySaveView[]=[],sent:Diary[]=[];
   let unblock!:()=>void;
   const gate=new Promise<void>(resolve=>{unblock=resolve;});
   const queue=createDiarySaveQueue({
    initial:openedDiaryView("IndexedDB",false),
    revision:()=>g.saveRevision,snapshot:()=>g.diary(),
    write:async d=>{
     sent.push(d);
     if(sent.length===1)await gate;
     return save.writeDiary(d);
    },
    publish:view=>states.push(view),
   });
   const initial=g.diary(),a=queue.store();
   await Promise.resolve();
   assert.equal(sent.length,1);
   assert.ok(g.load(durable));
   const replaced=g.diary(),b=queue.store();
   assert.equal(a,b);
   assert.ok(g.load(newer));
   const latest=g.diary(),c=queue.store();
   assert.equal(a,c);
   assert.notDeepEqual(replaced,latest);
   assert.equal(queue.view.diaryStatus,"saving");
   unblock();
   await c;
   assert.deepEqual(sent,[initial,latest],"older queued snapshot was superseded; only current explicit choice persists");
   assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:latest});
   assert.deepEqual(db.disk.get(BACKUP),initial);
   assert.deepEqual(states.map(x=>x.diaryStatus),["saving","durable"]);
  });
 }finally{g.dispose();}
});

test("caller normal checkpoints still save real position before a revision tick; a new revision after failure stays eligible",async()=>{
 const db=memoryStore(),g=new CampaignGame("low");
 try{
  g.start();
  await use(db,async()=>{
   const save=await cold();
   const queue=createDiarySaveQueue({
    initial:openedDiaryView("IndexedDB",false),
    revision:()=>g.saveRevision,snapshot:()=>g.diary(),write:save.writeDiary,publish:()=>{},
   });
   const before=g.diary(),fixed=g.saveRevision;
   await queue.store();
   const {input}=await import("./route-tools.ts");
   for(let n=0;n<12;n++)g.step(input({x:1}));
   assert.equal(g.saveRevision,fixed,"normal movement has not reached its autosave revision tick");
   const after=g.diary();
   assert.notDeepEqual(after.hero,before.hero);
   g.pause(true);
   await queue.checkpoint();
   assert.deepEqual(db.disk.get(KEY),after,"ordinary pause retains the latest physically reached position");

   g.setMuted(!g.muted);
   db.faults.push({mode:"readwrite",op:"put",key:KEY});
   await queue.autosave();
   assert.equal(queue.view.diaryStatus,"session-only");
   assert.deepEqual(db.disk.get(KEY),after);
   assert.equal(queue.autosave(),undefined);
   g.setQuality(g.quality==="low"?"high":"low");
   const newChange=g.diary();
   await queue.autosave();
   assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:newChange});
   assert.deepEqual(db.disk.get(BACKUP),after);
  });
 }finally{g.dispose();}
});

test("caller cannot replay a failed in-flight snapshot over a newer explicit restore",async()=>{
 const db=memoryStore(),g=new CampaignGame("low");
 try{
  g.start();
  await use(db,async()=>{
   const save=await cold(),sent:Diary[]=[];
   const boot=g.diary();
   let unblock!:()=>void;
   const gate=new Promise<void>(resolve=>{unblock=resolve;});
   const queue=createDiarySaveQueue({
    initial:openedDiaryView("IndexedDB",false),
    revision:()=>g.saveRevision,snapshot:()=>g.diary(),
    write:async d=>{
     sent.push(d);
     if(sent.length===2){
      await gate;
      db.faults.push({mode:"readwrite",op:"put",key:KEY});
     }
     return save.writeDiary(d);
    },
    publish:()=>{},
   });
   await queue.store();
   assert.ok(g.load(durable));
   const oldIntent=g.diary(),first=queue.store();
   await Promise.resolve();
   assert.deepEqual(sent,[boot,oldIntent]);
   assert.ok(g.load(newer));
   const latest=g.diary();
   assert.equal(first,queue.store());
   // A boundary callback is not allowed to strip the queued explicit intent.
   assert.equal(first,queue.checkpoint());
   unblock();
   await first;
   assert.deepEqual(sent,[boot,oldIntent,latest]);
   assert.deepEqual(await (await cold()).readDiary(),{kind:"IndexedDB",found:latest});
   assert.deepEqual(db.disk.get(BACKUP),boot,"aborted B never becomes a durable generation");
   assert.equal(queue.autosave(),undefined);
   assert.equal(queue.view.diaryStatus,"durable");
  });
 }finally{g.dispose();}
});
