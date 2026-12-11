import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {RED_VINE_GATE as gate,groundHeight,walkable} from '../src/islands/world.ts';
import {MAPLE_OPEN} from '../src/game/maple-fuse.ts';
import {newMapleFuseView,updateMapleFuseView,MAPLE_SHOT_END} from '../src/scene/mapleFuseCamera.ts';
import {mapleBurnPaper,mapleFusePoint} from '../src/scene/mapleFusePaper.ts';
import type {Cmd} from '../src/game/simulation.ts';
import {input} from './route-tools.ts';
const earned=JSON.parse(readFileSync(new URL('./fixtures/earned-ember-entries.json',import.meta.url),'utf8')).brazier;
await readyPhysics();
const start=(d=earned)=>{const g=new CampaignGame('low');assert.ok(g.load(d));g.start();return g;};
const tap=(g:CampaignGame,t:number,dir=1)=>{const key=[1,30,59].includes(t);g.step(input({x:key?dir:0,heldAttack:key,edges:new Set<Cmd>(key?['attack']:[])}));};
const step=(g:CampaignGame,first:number,last:number)=>{for(let t=first;t<=last;t++)tap(g,t);};
type V3={x:number;y:number;z:number};
const coordinates=(view:T.OrthographicCamera,point:V3,w:number,h:number)=>{
 const p=new T.Vector3(point.x,point.y,point.z).project(view);
 return [(1+p.x)*w/2,(1-p.y)*h/2] as const;
};
const aim=(cam:T.OrthographicCamera,mid:T.Vector3,width:number,height:number,dy=8.2)=>{
 cam.left=-width/2;cam.right=width/2;cam.top=height/2;cam.bottom=-height/2;
 cam.position.copy(mid).add(new T.Vector3(0,dy,11.15));cam.lookAt(mid);cam.updateProjectionMatrix();cam.updateMatrixWorld();return cam;
};
const floor=groundHeight('red-maple',gate.center);
const lintel=(along:number,y:number):V3=>({x:gate.center.x+gate.side.x*along,y:floor+y,z:gate.center.z+gate.side.z*along});
for(const [w,h] of [[1280,720],[844,390],[568,320],[390,844]]){
 for(const calm of [false,true])test(`real torch / running line / gate / restored original projection (${w}x${h}, calm=${calm})`,()=>{
  const g=start(),j=g.journey,s=g.state,rt=newMapleFuseView();
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),f=mapleBurnPaper(mat,mat),native=new T.OrthographicCamera();
  const camera=new T.OrthographicCamera(),a=w/h,baseWidth=Math.max(a<.83?7.3:12.1,a*6.35),mid=new T.Vector3();
  const clip=(xy:readonly number[],n=4)=>assert.ok(xy[0]>n&&xy[0]<w-n&&xy[1]>n&&xy[1]<h-n,`clipped ${xy}`);
  const bounds=(p:V3)=>coordinates(camera,p,w,h);const old=(p:V3)=>coordinates(native,p,w,h);
  const anchor={x:0,y:0,z:0};let still='',focalCount=0,visibleTips=0;
  try{
   for(let t=1;t<=154;t++){
    const d=JSON.stringify(j),h0=s.hero;t===1?mid.set(h0.x+(a<.83?.5:1.35),.46,h0.z-.2):mid.lerp(new T.Vector3(h0.x+(a<.83?.5:1.35),.46,h0.z-.2),1-Math.exp(-5.7/60));
    tap(g,t);const version=JSON.stringify(j);let q=updateMapleFuseView(rt,s,a,calm);assert.equal(JSON.stringify(j),version);
    if(t===67)assert.notEqual(d,version);
    const ww=baseWidth+(q.width-baseWidth)*q.weight,c=mid.clone().lerp(q.focus,q.weight);
    aim(native,mid,baseWidth,baseWidth/a);aim(camera,c,ww,ww/a,q.backY);
    const age=t-67;f.pose(age,s.tick,calm);
    if(t<67){assert.equal(q.weight,0);assert.equal(f.flame.visible,false);assert.equal(j.flags.includes(MAPLE_OPEN),false);continue;}
    if(t===67){assert.equal(q.weight,0);clip(bounds(f.flame.position));assert.ok(f.flame.visible);}
    if(f.tip.visible){
     visibleTips++;mapleFusePoint(age,anchor);
     assert.ok(f.tip.position.distanceTo(new T.Vector3(anchor.x,anchor.y,anchor.z))<1e-10);
     clip(bounds({...anchor,y:anchor.y+.17}));
     const extent=f.trail.geometry.drawRange;
     if(age>4&&extent.count){
      const p=f.trail.geometry.attributes.position,ix=extent.start;
      clip(bounds({x:p.getX(ix),y:p.getY(ix),z:p.getZ(ix)}));
     }
     if(age===37&&w>=568)assert.ok(old(anchor)[1]>h+85,'formerly invisible genuine fire');
     if(age>9&&!calm&&age<26){const p=bounds(anchor);assert.ok(Math.abs(p[0]-w/2)<w*.10);assert.ok(Math.abs(p[1]-h/2)<h*.16);}
    }
    if(calm&&q.weight){
      assert.equal(q.stage,'still');assert.equal(q.weight,1);const v=JSON.stringify([q.focus,q.width,q.backY]);
      if(!still){still=v;focalCount++;}else assert.equal(still,v,'no reduced-motion panning, easing, or zoom');
    }
    if(age>=37&&age<MAPLE_SHOT_END){
      const [x0,y0]=bounds(lintel(-1.05,1.11)),[x1,y1]=bounds(lintel(1.05,0));
      for(const p of [[x0,y0],[x1,y1]])clip(p,14);
      assert.ok(x1-x0>(calm?44:95),`solid geometry width ${x1-x0}`);
      assert.ok(y1-y0>(calm?22:48),`solid geometry height ${y1-y0}`);
      if(!calm){assert.equal(q.stage,'vine');assert.equal(q.weight,1);}
    }
    if(age===59||age===60){assert.equal(walkable('red-maple',gate.inside,.32,j.flags),age===60);}
    if(age>=MAPLE_SHOT_END){assert.equal(q.weight,0);assert.equal(q.backY,8.2);const p=s.hero;assert.deepEqual(bounds(p),old(p));}
   }
   assert.equal(visibleTips,39);assert.equal(focalCount,calm?1:0);
  }finally{g.dispose();f.dispose();mat.dispose();}
 });
}

test('miss, legacy open, partial import and pause never manufacture or replay a flyaway shot',()=>{
 const g=start(),s=g.state,newView=()=>newMapleFuseView();
 try{
   const q=newView();for(let i=1;i<=170;i++){tap(g,i,-1);assert.equal(updateMapleFuseView(q,s,1.8,false).weight,0);}
   assert.equal(g.journey.mapleFuse,undefined);
   assert.ok(g.load(earned));g.start();step(g,1,85);const half=structuredClone(g.diary());
   assert.equal(g.journey.mapleFuse,18);
   assert.equal(updateMapleFuseView(q,s,1.8,false).stage,'route','a delayed first frame can still use the real current receipt');
   g.pause(true);assert.equal(updateMapleFuseView(q,s,1.8,false).weight,0);
   g.pause(false);assert.equal(updateMapleFuseView(q,s,1.8,false).weight,0);assert.ok(!g.journey.flags.includes(MAPLE_OPEN));
   assert.ok(g.load(half));g.start();
   for(let i=1;i<=75;i++){
      g.step(input());assert.equal(updateMapleFuseView(q,s,1.8,false).weight,0);
      assert.equal(g.journey.flags.includes(MAPLE_OPEN),i>=42);
   }
   assert.ok(g.load(g.diary()));g.start();g.step(input());
   assert.equal(updateMapleFuseView(q,s,1.8,true).weight,0);assert.ok(g.journey.flags.includes(MAPLE_OPEN));
 }finally{g.dispose();}
});

test('accepted roll regains normal view at once; exact same physical move and fire time with no camera',()=>{
 const g=start(),blind=start(),s=g.state,q=newMapleFuseView();
 try{
   for(let t=1;t<=86;t++){tap(g,t);tap(blind,t);updateMapleFuseView(q,s,1.8,false);}
   assert.equal(q.weight,1);const before=s.hero.x;
   const roll=input({x:1,edges:new Set<Cmd>(['dodge'])});g.step(roll);blind.step(roll);
   assert.equal(s.hero.phase,'dodge');assert.ok(s.hero.x>before+.02);
   assert.equal(updateMapleFuseView(q,s,1.8,false).weight,0);
   for(let t=88;t<=150;t++){
     const move=input({x:t<100?1:0});g.step(move);blind.step(move);
     assert.equal(updateMapleFuseView(q,s,1.8,false).weight,0);
     assert.deepEqual(g.diary(),blind.diary());assert.deepEqual(g.state.hero,blind.state.hero);
     assert.equal(g.journey.flags.includes(MAPLE_OPEN),t>=127);
   }
 }finally{g.dispose();blind.dispose();}
});
