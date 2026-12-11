import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {Vector3,Color} from 'three';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {createEmberInk} from '../src/fx/ember-ink.ts';
import {newMapleFuseView,updateMapleFuseView} from '../src/scene/mapleFuseCamera.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {MAPLE_PAPER,MAPLE_FOLD,MAPLE_VEIN} from '../src/islands/world-data/maple-footbridge.ts';
import {input} from './route-tools.ts';

await readyPhysics();
const save=JSON.parse(readFileSync(new URL('./fixtures/earned-ember-entries.json',import.meta.url),'utf8')).brazier;
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
type Box={l:number;r:number;t:number;b:number};
type Tri={p:number[][];col:string;a:number;ba:number;ca:number};
function box(pts:number[][]):Box{
 return {l:Math.min(...pts.map(q=>q[0])),r:Math.max(...pts.map(q=>q[0])),
         b:Math.min(...pts.map(q=>q[1])),t:Math.max(...pts.map(q=>q[1]))};
}
const gap=(a:Box,b:Box)=>Math.max(a.l-b.r,b.l-a.r,a.b-b.t,b.b-a.t);
function record(project:(v:Vector3)=>number[]){
 const groups:Tri[][]=[];let now:Tri[]=[],stems=0;
 const tri=(a:Vector3,b:Vector3,c:Vector3,col:string,x:number,ba=x,ca=x)=>{
  now.push({p:[project(a),project(b),project(c)],col,a:x,ba,ca});
  if(col==='#f0a849'&&++stems===2){groups.push(now);now=[];stems=0;}
 };
 return {groups,ink:{tri,quad(a:Vector3,b:Vector3,c:Vector3,d:Vector3,col:string,x:number,z=x){
  tri(a,b,c,col,x,x,z);tri(c,d,a,col,z,z,x);
 }}};
}
function replay(lead:number,calm:boolean,aspect:number){
 const g=new CampaignGame('low'),s=g.state,f=createEmberInk(),rig=makeCourier(),pose=new CourierPose(rig),camera=newMapleFuseView();
 try{
  assert.ok(g.load(save));g.start();assert.equal(g.journey.island,'red-maple');
  assert.ok(g.journey.skills.includes('ember'));assert.equal(s.context?.id,'puzzle');
  const st=s.tick,mesh=rig.skin;
  const ranges=Object.entries(mesh.geometry.userData.courierSourceParts)
   .filter(([n])=>n.startsWith('Face ')).map(([,a])=>a as [number,number]);
  assert.ok(ranges.length>=5,'use actual visible face geometry, not a ground point or artist-estimated head');
  let last=-1,spent=-1,sum=0,mixedFaceGap=Infinity,pairGap=Infinity;
  const marks:number[][]=[],out:number[]=[],inkSamples:Tri[][][]=[];
  for(let step=0;step<=91+lead;step++){
   const key=[0,29,58].includes(step-lead);
   g.step(input({x:key?1:0,z:0,heldAttack:key,edges:new Set(key?['attack']:[])}));
   pose.update(s);rig.world.updateMatrixWorld(true);mesh.skeleton.update();
   for(const e of s.events){
    if(e.epoch!==s.epoch||e.id<=last)continue;last=e.id;
    if(e.kind==='ember-mark'){
     f.mark(e);assert.equal(e.emberMark?.via,'brazier');assert.equal(e.emberMark?.targetId,'puzzle:red-maple');
     marks.push([e.tick-st,e.emberMark!.count,e.originCutActionId!]);
    }
    if(e.kind==='ember-start'){f.start(e);spent=e.tick-st;sum++;assert.equal(e.radius,2.28);}
   }
   const cam=updateMapleFuseView(camera,s,aspect,calm,true),a=Math.hypot(cam.backY,11.15);
   const X=V(1,0,0),Y=V(0,11.15/a,-cam.backY/a),N=V(0,cam.backY/a,11.15/a),axes={X,Y,N};
   const project=(v:Vector3)=>[v.dot(X),v.dot(Y)];
   const current=record(project);
   f.seeds(current.ink,s.hero,g.journey.ember,s.tick,axes,calm,true);
   if([8,37].includes(step-lead)){
    const control=record(project);f.seeds(control.ink,s.hero,g.journey.ember,s.tick,axes,calm,false);
    assert.deepEqual(current.groups,control.groups);
    assert.equal(current.groups.length,step-lead===8?1:2);
    assert.ok(current.groups.every(q=>q[0].col==='#61253a'&&q.some(t=>t.col==='#ffd689')));
   }
   if(spent<0)continue;
   const age=s.tick-st-spent;
   const legacy=record(project);
   f.seeds(legacy.ink,s.hero,g.journey.ember,s.tick,axes,calm,false);
   assert.equal(legacy.groups.length,age<9?3:0,'non-Maple lifetime stays original');
   if(age>24)continue;
   if(age===16)assert.equal(current.groups.length,3,'second independently sampled draw still has all three glyphs');
   if(age===20)assert.equal(current.groups.length,3,'glyph lifetime is independent of ground-wave expiry');
   const wave=record(project);
   f.wave(wave.ink,s.tick,true,calm);
   if(age<=18)for(const leaf of current.groups)assert.equal(leaf[0].a,.97);
   if(age===23)for(const leaf of current.groups)assert.ok(leaf[0].a<.1,'short fade rather than hard cut');
   if(age===24)assert.equal(current.groups.length,0);
   out.push(current.groups.length);
   if(current.groups.length===0)continue;
   assert.equal(current.groups.length,3);assert.equal(g.journey.ember,0);
   const leaves=current.groups.map(g=>box(g.flatMap(t=>t.p)));
   const face:number[][]=[];
   for(const [lo,hi] of ranges)for(let j=lo;j<hi;j++){
    face.push(project(mesh.getVertexPosition(j,V()).applyMatrix4(mesh.matrixWorld)));
   }
   const fg=box(face);
   for(let n=0;n<leaves.length;n++){
    mixedFaceGap=Math.min(mixedFaceGap,gap(leaves[n],fg));
    for(let k=n+1;k<leaves.length;k++)pairGap=Math.min(pairGap,gap(leaves[n],leaves[k]));
   }
   if(age<=4||age===16)inkSamples.push(current.groups);
  }
  return {marks,sum,spent,out,mixedFaceGap,pairGap,inkSamples};
 }finally{rig.dispose();g.dispose();}
}
function lumi(c:Color){return .2126*c.r+.7152*c.g+.0722*c.b;}
function contrasting(col:string,background:string,alpha:number){
 const bg=new Color(background),a=lumi(bg),b=lumi(bg.clone().lerp(new Color(col),alpha));
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
test('real Red Maple brazier third strike draws three separately projected leaves beside actual front face, then no remainder',()=>{
 for(const [lead,calm,aspect] of [[0,false,1280/720],[10,false,568/320],[10,true,568/320]] as const){
  const d=replay(lead,calm,aspect);
  assert.deepEqual(d.marks,[[lead+9,1,1],[lead+38,2,3],[lead+67,3,5]]);
  assert.equal(d.sum,1);assert.equal(d.spent,lead+67);
  assert.deepEqual(d.out,[...Array(24).fill(3),0]);
  assert.ok(d.pairGap>.30,JSON.stringify({pairGap:d.pairGap,lead,calm}));
  assert.ok(d.mixedFaceGap>.065,JSON.stringify({faceGap:d.mixedFaceGap,lead,calm}));
 }
});
test('actual full leaf ink has a dark silhouette and bright heart across source red/bright maple pigments',()=>{
 const {inkSamples}=replay(0,false,568/320);
 for(const f of inkSamples)for(const leaf of f){
  const dark=leaf[0],light=leaf.find(v=>v.col==='#fff4d2');
  assert.ok(light&&dark.col==='#291827');assert.equal(leaf.filter(v=>v.col===dark.col).length,16);
  // Choose the actual painted edge OR heart on each opaque source color.
  // This is ink math, not a native screen or an every-pixel contrast claim.
  for(const c of [...MAPLE_PAPER,...MAPLE_FOLD,...MAPLE_VEIN]){
   const rim=contrasting(dark.col,c,dark.a),heart=contrasting(light.col,c,Math.min(light.a,light.ba,light.ca));
   assert.ok(Math.max(rim,heart)>4,{c,rim,heart});
  }
 }
});
