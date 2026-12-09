const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('../../src/ui/m2-front.js');
const m=JSON.parse(fs.readFileSync(process.argv[2]));
const F=createM2Front(m);
const v1={...F.camera({x:258,y:915},844,390,1/60,{reset:true})};
assert.equal(v1.scale,844/940);
assert.equal(v1.width,940);
for(const [w,h] of [[667,375],[844,390],[932,430],[390,844],[320,568],[1280,800]]){
 let view={...F.camera({x:1042,y:935},w,h,1/60,{reset:true})};
 for(const p of [{x:0,y:0},{x:1540,y:553},{x:754,y:326}]){
  const x=p.x*view.scale+view.sx,y=p.y*view.scale+view.sy;
  const z=F.screenToWorld({x,y},view);
  assert(Math.abs(z.x-p.x)<1e-8); assert(Math.abs(z.y-p.y)<1e-8);
 }
 const norm=[view.width/w,view.height/h];assert(Math.abs(norm[0]-norm[1])<1e-10)
}
let maxScreen=0,maxOffset=0;
let old={...F.camera({x:1000,y:935},932,430,1/60,{reset:true})};
for(let i=1;i<=85;i++){
 const p={x:1000+i*151/60,y:935-i*.3};
 const view=F.camera(p,932,430,1/60,{lookX:1,moving:1});
 maxScreen=Math.max(maxScreen,Math.hypot(old.sx-view.sx,old.sy-view.sy));
 const cx=p.x*view.scale+view.sx,cy=p.y*view.scale+view.sy;
 assert(cx>90&&cx<842&&cy>80&&cy<390);
 maxOffset=Math.max(maxOffset,Math.abs(view.cx-p.x));
 old={...view};
}
assert(maxScreen<4.4);
const signs=F.getSigns(), status=(x,y,extra={})=>({x,y,region:'mist',mode:'play',coveFound:false,bossActive:false,bossCleared:false,...extra});
assert.equal(signs.length,8);
assert.equal(signs.filter(s=>s.type==='loop').length,6);
assert.ok(!signs.some(s=>s.target==='cove'));
assert.match(F.hintFor(status(404,921)),/环路.*苔林/);
assert.match(F.hintFor(status(238,780)),/纸雾/);
assert.match(F.hintFor(status(1110.2,336.52)),/进入才开战/);
assert.match(F.hintFor(status(1180,366,{bossActive:true})),/可退出/);
assert.equal(F.hintFor(status(404,921),'检查露珠'),'检查露珠');
assert.equal(F.hintFor(status(404,921,{mode:'chart'})),'');
assert.equal(F.hintFor(status(649,174)),'');
const order=[{y:100,id:'b'},[20,()=>{}],{y:41,id:'a'}];
assert.deepEqual(F.sortActors(order).map(x=>Array.isArray(x)?x[0]:x.id),[20,'a','b']);
assert.equal(order[0].id,'b');
const roof={fadeBounds:[10,10,100,100],fadeAlpha:.37};
assert.equal(F.roofAlpha(roof,{x:2,y:2}),1);
assert.equal(F.roofAlpha(roof,{x:10,y:10}),1);
assert(Math.abs(F.roofAlpha(roof,{x:50,y:50})-.37)<1e-10);
assert(F.roofAlpha(roof,{x:14,y:14})>F.roofAlpha(roof,{x:50,y:50}));
let calls=[];
const log=(n,...args)=>calls.push([n,...args]),c={save:()=>log('save'),restore:()=>log('restore'),beginPath:()=>log('path'),rect:(...p)=>log('rect',...p),clip:()=>log('clip')};
F.clipCombat(c,()=>log('draw'),status(100,100));
assert.equal(calls.length,0);
F.clipCombat(c,()=>log('draw'),status(1179,369,{bossActive:true}));
assert.deepEqual(calls,[['save'],['path'],['rect',1170,237,370,316],['clip'],['draw'],['restore']]);
console.log(JSON.stringify({pass:true,worldScreens:6,groundSigns:8,mainMouths:6,maxCameraFrameDeltaPx:maxScreen,sortedDepth:true,bossCanvasBounds:[1170,237,1540,553],coveMarkerHidden:true}));
