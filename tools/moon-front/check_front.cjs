const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const create=require('../../src/ui/moon-shell-front.js');
require(process.argv[3]||'../../../ripple-m2-front-work/src/ui/m2-front.js');
let raw=fs.readFileSync(process.argv[2],'utf8'),layout,fixture=false;
if(raw.trim().startsWith('{'))layout=JSON.parse(raw);
else{const m=raw.match(/const mockMoon=(\{.*\});/);assert(m);layout=JSON.parse(m[1]);fixture=true}
const F=create(layout);
const m=layout.corridors.find(e=>e.type==='tide-spur'),near=m?.mouthA||layout.pins['wet-pocket'].xy;
const high={x:near[0],y:near[1],mode:'play',region:'tide-maze',tide:{phase:'high',branchOpen:false,blend:1},seen:[]};
const low={...high,tide:{phase:'low',branchOpen:true,blend:0}};
const onlyOut={...high,tide:{phase:'high',branchOpen:true,egress:true,blend:.85}};
const noInfo={...high,tide:null};
const dry=s=>F.routes(s).filter(n=>n.type==='loop').map(n=>n.id).sort();
assert.deepEqual(dry(high),dry(low));assert.deepEqual(dry(high),dry(onlyOut));assert.equal(dry(high).length,10);
const lowMarks=s=>F.routes(s).filter(n=>n.type==='tide-spur').map(n=>n.region);
if(m){assert.deepEqual(lowMarks(high),[]);assert.equal(lowMarks(low).length,2);assert.deepEqual(lowMarks(onlyOut),['tide-hide']);}
assert.equal(lowMarks(noInfo).length,0);
assert.match(F.hintFor(high),/涨潮.*旱路/);
assert.match(F.hintFor(low),/低潮.*开放/);
assert.match(F.hintFor(onlyOut),/仅可沿原岸撤出/);
assert.match(F.hintFor(noInfo),/未同步.*旱路/);
assert.equal(F.hintFor(high,'捡一枚月贝母'),'捡一枚月贝母');
assert(!F.routes(high).some(x=>x.type==='secret-spur'));
assert.equal(F.routes({...high,secretSeen:true}).filter(x=>x.type==='secret-spur').length,2);
assert.equal(F.routes(low).filter(x=>x.type==='field-combat-spur').length,2);
const [gx,gy]=layout.encounter.onlyGate.center;
const guard={...high,x:gx-20,y:gy};
assert.match(F.hintFor(guard),/进门才开战.*可撤/);
assert.match(F.hintFor({...guard,x:gx+1}),/从西门.*撤回/);
assert.match(F.hintFor({...high,region:'secret'}),/原路返回/);
let camCases=0;
for(const [w,h] of [[844,390],[390,844],[320,570],[1024,768],[1280,720],[1930,1080]]){
 for(const [x,y] of [[110,260],[1570,520],layout.pins.dock.xy,layout.regions.market.anchor]){
  const v=F.camera({x,y},w,h,1/60,{reset:true});
  assert(Math.min(v.left,v.top)>=7.99999 && v.right<=1772.0001 && v.bottom<=1292.0001);
  const p=F.screenToWorld({x:x*v.scale+v.sx,y:y*v.scale+v.sy},v);
  assert(Math.abs(p.x-x)<1e-8&&Math.abs(p.y-y)<1e-8);
  camCases++;
 }
}
const roof={fadeBounds:[0,0,200,100],fadeAlpha:.52};
assert.equal(F.roofAlpha(roof,{x:20,y:0}),1);
assert.equal(F.roofAlpha(roof,{x:20,y:20}),.52);
assert.equal(F.roofAlpha(roof,{x:201,y:20}),1);
let calls=[];
const rec=(n,...arg)=>calls.push([n,...arg]);
F.clipCombat({save:()=>rec('save'),restore:()=>rec('restore'),beginPath:()=>rec('begin'),rect:(...a)=>rec('rect',...a),clip:()=>rec('clip')},()=>rec('draw'),{...high,bossActive:true});
assert.deepEqual(calls,[['save'],['begin'],['rect',1270,340,430,371],['clip'],['draw'],['restore']]);
let a=0;
const uid=new Proxy({save(){ a++ },restore(){a--},clip(){assert(a>=1);rec('wet-clipped')},fillRect(){assert(a>=1);rec('wet-fill')}},
 {get(o,k){return Reflect.get(o,k)??(()=>{})}});
const s={...high,tide:{...high.tide,area:layout.tide?.area||{polygon:[[901,1015],[915,1040],[955,1020]]}}};
const vv=F.camera({x:960,y:1010},844,390,1/60,{reset:true});
F.drawGround(uid,s,vv);const wetClips=calls.filter(x=>x[0]==='wet-clipped').length;
assert.equal(wetClips,1);
F.drawGround(uid,{...s,externalTidePaint:true},vv);assert.equal(calls.filter(x=>x[0]==='wet-clipped').length,1);
console.log(JSON.stringify({ok:true,sourceHash:crypto.createHash('sha256').update(raw).digest('hex'),fixture,tideGateFromLayout:!!m,
 cameraCases:camCases,dryMouthsInvariant:dry(high).length,egressOnly:lowMarks(onlyOut),
 realPolygonClip:wetClips,secretMapNotLeaked:true,bossGateClip:[1270,340,1700,711]}));
