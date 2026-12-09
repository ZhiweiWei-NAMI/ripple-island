/* Deterministic local harness for exact assembled mechanics/inputs, NOT browser evidence. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),
 crypto=require('node:crypto'),ct=require('@napi-rs/canvas');
const here=path.resolve(__dirname,'..'),file=process.argv[2]||path.join(here,'dist/ripple-morning-moon-connected-qa.html');
const raw=fs.readFileSync(file,'utf8'),sha=crypto.createHash('sha256').update(raw).digest('hex');
const out=path.join(here,'qa/connected/model-audit.json'), results=[],M='morning-moss',B='moon-shell',Y=.78;
const original=raw.split('<script>')[1].split('</script>')[0];
assert.equal(original.split('/* M2_WORLD_QA_HOOK */').length,2);
const hook=`
globalThis.QA={start:begin,axis(x,y){jo.x=x;jo.y=y;},action:sourceAction,tick(){step(DT);},
 get:globalThis.__rippleVoyageInspect,draw,clean:()=>m2Boss===null,pause:pauseGame,load:bridge.load,archive:bridge.saveJSON,write:bridge.persist,parse:bridge.decode,
 readSaves:()=>[getOld('ripple.archipelago.m2.v2'),getOld('ripple.m2.moon-shell.v1')]};
function getOld(k){return localStorage.getItem(k);}
`;
const data={
 morning:{version:2,room:'dock',x:258,y:915,hp:79,tea:3,teaCap:3,shards:5,nodes:['n2'],grove:false,boss:false,clover:false,leaves:false,weapon:true,armor:true,talked:true,patch:false,assist:true,stacks:1,cozy:false,sound:false,seed:17},
 getMoon(){
  return {schema:'ripple.moon-shell.save.v1',version:1,region:'market',x:275,y:980,hp:19,tea:0,shards:7,nodes:['shell-node-upper'],
    tidePhase:'high',tideRemaining:36,usedWait:0,bossCleared:false,sealEarned:true,guardUnlocked:true,sound:true};
 },
};
const memo=new Map([['ripple.archipelago.m2.v2',JSON.stringify(data.morning)],['ripple.m2.moon-shell.v1',JSON.stringify(data.getMoon())]]);
function classes(){return {add(){},remove(){},toggle(){},contains(){return false}};}
function u(el){
 const refs=new Map(),made=[];
 Object.assign(el,{dataset:{},style:{},classList:classes(),hidden:false,append(x){made.push(x)},appendChild(x){made.push(x)},
 querySelector(q){if(q.includes('button')&&made.length)return made[0];if(!refs.has(q))refs.set(q,u({}));return refs.get(q)}, textContent:'',
 setPointerCapture(){},addEventListener(k,f){if(k==='click')this.click=()=>f({preventDefault(){}});},setAttribute(){},removeAttribute(){},replaceChildren(){made.length=0},
 focus(){},select(){},getBoundingClientRect:()=>({x:0,y:0,left:0,top:0,width:932,height:430})});
 let raw='';
 Object.defineProperty(el,'innerHTML',{get:()=>raw,set(v){raw=v;refs.clear();made.length=0;}});
 return el;
}
function platform(storage){
 const canvas=(w=932,h=430)=>u(ct.createCanvas(w,h)),md={game:canvas(),mini:canvas(144,88)};
 const doc={getElementById:k=>md[k]||(md[k]=u({})),createElement:n=>n==='canvas'?canvas():u({}),addEventListener(){},hidden:false,body:u({})};
 const ls={getItem:k=>storage.get(k)||null,setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
 const S={console,document:doc,localStorage:ls,sessionStorage:ls,Image:ct.Image,Path2D:ct.Path2D,DOMMatrix:ct.DOMMatrix,
  performance:{now:()=>0},requestAnimationFrame(){return 1;},cancelAnimationFrame(){},addEventListener(){},devicePixelRatio:1,innerWidth:932,innerHeight:430,
  setTimeout(){},clearTimeout(){},Intl, navigator:{}};
 S.globalThis=S;S.window=S;
 vm.runInNewContext(original.replace('/* M2_WORLD_QA_HOOK */',hook),S,{timeout:9000,filename:file});
 return {qa:S.QA,S,md,canv:md.game};
}
const same=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
const dist=(p,t)=>Math.hypot(p.x-t[0],(p.y-t[1])/Y);
const px=(p)=>[p.x,p.y],record=(name,data={})=>results.push({name,...data});
const result={status:'FAIL',sha,caveat:'Deterministic assembled game using scripted analog direction and unit sources; not real browser/phone',results};
function audit(){
 let {qa,S,md,canv}=platform(memo);
 qa.start();const start=qa.get();qa.draw();
 assert.equal(start.router.owner,M);assert.equal(start.current.hp,79);assert.equal(start.current.tea,3);assert.equal(start.current.shards,5);
 assert.equal(start.save.lands[B].shards,7);assert.equal(start.save.lands[B].sealEarned,false);assert.equal(start.save.lands[B].guardUnlocked,false);
 same(start.save.shared,{health:79/115,stamina:1,tea:3,sound:false});
 assert(!('hp' in start.save.lands[M]));assert(!('sound' in start.save.lands[B]));
 assert.deepEqual(Object.keys(start.save.shared).sort(),['health','sound','stamina','tea']);
 record('two real legacy codecs, only four shared fields; no legacy unlock propagation');
 const plan=start.geometry,sea=S.createSeaKernel(S.RIPPLE_LINKED_SEA_PLAN),pk=t=>({x:t[0],y:t[1]});
 let samples=0,minMid=Infinity,maxLandStep=0;
 function advance(x=0,y=0){
  qa.axis(x,y);const p=qa.get();qa.tick();samples++;
  const n=qa.get();if(n.router.phase==='sea')assert.equal(n.geometry.legal,true);
  if(p.current&&n.current&&p.router.owner===n.router.owner)maxLandStep=Math.max(maxLandStep,dist(p.current,px(n.current)));
  if(n.router.phase==='sea')minMid=Math.min(minMid,dist(n.router.boat,plan.midpoint.center));
  return n;
 }
 function stop(n=8){let s;for(let i=0;i<n;i++)s=advance();return s;}
 function until(f,max=220){
  let s=qa.get();
  for(let i=0;i<max&&!f(s);i++)s=advance();
  assert(f(s),JSON.stringify({owner:s.router.owner,phase:s.router.phase,current:s.current,boat:s.router.boat}));
  return s;
 }
 function go(t,tol=5,k='any'){
  for(let j=0;j<550;j++){
   const z=qa.get(),w=z.current||z.router.boat;
   if(k==='sea'&&z.router.phase==='moor')return z;
   const d=dist(w,t);if(d<=tol)return z;
   const f=Math.min(1,d/48)/d;
   advance((t[0]-w.x)*f,(t[1]-w.y)/Y*f);
  }
  throw Error('Position missed '+JSON.stringify(t)+' result '+JSON.stringify(qa.get().current||qa.get().router.boat));
 }
 function action(k='use'){qa.action(k);return advance();}
 function board(id){
  const p=plan.ports[id];go(p.landPinXY,4);stop(3);
  const pre=qa.get();assert.equal(pre.router.owner,id);assert(dist(pre.current,p.landPinXY)<9);
  qa.action('atk');if(id===B)advance();
  qa.action('use');
  const x=until(z=>z.router.phase==='sea');
  const e=x.router.events.filter(e=>e.type==='land-to-gangway').at(-1);
  assert.equal(e.worldError,0);assert.equal(e.cleared.activeEffects,0);assert.equal(e.cleared.activeFighters,0);
  assert.equal(e.cleared.before.action,true);same(px(x.router.boat),p.seaPivot);
  record('real land engine at port hands off a live action to inert gangway',{from:id,t:pre.current.context,local:e.local,world:e.world,discardLegacyTiming:e.cleared});
  return x;
 }
 function voyage(from,to){
  const pts=plan.channel.points;if(from===B)pts.reverse();
  const mark=plan.midpoint.center;
  let crossed=false;
  for(let j=1;j<pts.length-1;j++){
   if(!crossed&&sea.pointSeg(...mark,pk(pts[j-1]),pk(pts[j]))<.001){go(mark,4,'sea');crossed=true;assert(qa.get().router.trip.seenMid);}
   go(pts[j],7,'sea');
  }
  assert(crossed);
  const dst=sea.portSpec(to),ap=[dst.b.x+dst.ux*60,dst.b.y+dst.uy*60*Y];
  go(ap,7,'sea');go(px(dst.a),2,'sea');
  const arrived=until(z=>z.router.owner===to);
  const last=arrived.router.events.filter(e=>e.type==='gangway-to-land').at(-1);
  same(px(arrived.current),plan.ports[to].landPinXY);
  assert.equal(last.worldError,0);assert.equal(arrived.router.counts.illegalWater,0);
  const completed=arrived.router.events.filter(e=>e.type==='landed').at(-1).completedTrip;
  assert(completed.seenMid&&completed.turns>3);
  qa.draw(); // Same code from candidate; native Canvas in test only.
  record('continuous berth-to-berth collision run with actual destination engine and render',{from,to,world:last.world,foot:last.engineLocal,region:arrived.current.region,trip:completed});
  return arrived;
 }
 let a=go([338,890],4);assert.equal(a.current.context.id,'n1');stop(2);
 const got=action();assert.equal(got.current.shards,9);assert(got.current.spentNodes.includes('n1'));assert(got.current.spentNodes.includes('n2'));
 record('Morning real finite node consumed once',{shards:got.current.shards,nodes:got.current.spentNodes});
 go([164,929],4);stop(3);assert.equal(qa.get().current.context.id,'chart');
 qa.action('use');assert.equal(qa.get().router.owner,M,'distance gate prevented remote boarding');
 assert.equal(qa.get().mode,'play');assert.equal(qa.get().current.hp,79);
 const onSea=board(M);
 const c=onSea.save.shared;assert.equal(c.health,79/115);assert.equal(c.tea,3);
 const invalid=JSON.parse(qa.archive());invalid.navigation.x=1451;invalid.navigation.y=3800;
 assert.equal(qa.parse(JSON.stringify(invalid)),null,'archive cannot reload a boat inside land');
 const wrong=JSON.parse(qa.archive());wrong.navigation.port='purple-bell';
 assert.equal(qa.parse(JSON.stringify(wrong)),null,'non-authorized third berth not added by local data');
 assert.equal(qa.parse('{"version":999,"schema":"ripple.archipelago.two-berth-qa.v1"}'),null);
 assert.equal(qa.parse('['+'0,'.repeat(9000)+'0]'),null);assert.equal(qa.parse('{"constructor":{"prototype":{"ship":1}}}'),null);
 const restored=platform(new Map(memo));
 restored.qa.start();const sr=restored.qa.get();
 assert.equal(sr.router.owner,'sea');same(px(sr.router.boat),px(onSea.router.boat));
 same(sr.save.shared,onSea.save.shared);
 record('water save reload at exact safe coordinates; malformed/out-of-water/foreign berth/archive-with-executable-like-fields rejected',{offshore:sr.router.boat});
 const b=voyage(M,B);assert.equal(b.current.hp,69);assert.equal(b.current.tea,2);assert.equal(b.current.shards,7);assert.equal(b.current.guardUnlocked,false);
 assert.equal(b.save.lands[M].shards,9);same(b.current.spentNodes,['shell-node-upper']);
 go([235,942],4);stop(2);a=action();assert.equal(a.current.shards,9);assert(a.current.spentNodes.includes('shell-node-west'));
 go([284,981],4);stop(2);a=action();assert.equal(a.mode,'tide-board');
 const initialTide=a.current.tide.phase;
 md.sheet.querySelector('.links').querySelector('button').click();
 a=qa.get();assert.equal(a.router.owner,B);assert.equal(a.mode,'play');assert.equal(a.current.shards,9);
 assert.notEqual(a.current.tide.phase,initialTide);assert.equal(a.current.tide.usedWait,1);
 record('Moon actual resource and tide menu change only local progress',{nodes:a.current.spentNodes,tide:a.current.tide.phase,usedWait:1,shards:a.current.shards});
 board(B);const back=voyage(B,M);
 assert.equal(back.current.hp,79);assert.equal(back.current.tea,3);assert.equal(back.current.shards,9);
 same(back.current.spentNodes,['n2','n1']);same(back.save.lands[B].nodes,['shell-node-upper','shell-node-west']);
 assert.equal(back.save.lands[B].shards,9);same(back.save.shared,c);
 assert.deepEqual(Array.from(qa.readSaves()),[JSON.stringify(data.morning),JSON.stringify(data.getMoon())]);
 assert.equal(back.router.events.filter(e=>e.type==='water-midpoint').length,2);
 assert(back.router.counts.legalWater>2500,JSON.stringify(back.router.counts));assert(back.router.counts.maxSharedStep<=200/60+1e-5);
 record('returned real Morning, island-only spends preserved and original keys unchanged; no heal, tea, cloud rights or resources minted',{
  routerCounts:back.router.counts,maxLandStep,samples,minMid,shared:back.save.shared,morning:back.save.lands[M],moon:back.save.lands[B]});
 // Save codec separately checks hidden extra tea while a third serving is not supported by the destination.
 const rawAgain=platform(new Map(memo));rawAgain.qa.start();
 const r=rawAgain.qa.get();assert.equal(r.router.owner,M);assert.equal(r.current.hp,79);assert(r.current.spentNodes.includes('n1'));
 assert(r.save.lands[B].nodes.includes('shell-node-west'));assert.equal(r.save.lands[B].usedWait,1);same(px(r.current),[205,929]);
 record('same file re-opened, both independent progress and landed position restored');
}
try{audit();result.status='PASS';}catch(e){result.error=String(e.stack||e);console.error(result.error);process.exitCode=1;}
fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({status:result.status,tests:results.map(x=>x.name),sha,error:result.error},null,2));
