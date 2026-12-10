import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {GameState} from '../src/game/contract.ts';
import {siteOf,ARCHIPELAGO,routeDistance,signedLand,groundHeight,dist,walkable} from '../src/islands/world.ts';
import {ISLAND_IDS} from '../src/islands/contract.ts';
import {COASTS} from '../src/islands/world-data/coast-polygons.ts';
import {railFeet,lookoutRail} from '../src/scene/lookoutRail.ts';
import {Paper} from '../src/scene/paperGeometry.ts';
import {makeLookoutCoast} from '../src/scene/lookoutCoasts.ts';
import {newTowerLook,updateTowerLook,towerSurvey} from '../src/scene/lighthouseLookout.ts';
const pad=siteOf('lighthouse-center','updraft')!;
const current=(tick:number,mode:'foot'|'glide'|'boat'='foot',changes:any={}):GameState=>{
 const at=changes.at??pad;
 return {mode:'approach',epoch:changes.epoch??1,tick,hero:at,journey:{island:'lighthouse-center',region:mode==='foot'?'land':'sea',gliding:mode==='glide',travel:mode,keys:[1,2,3,4,5],skills:['glide'],...changes.book},events:changes.events??[]} as unknown as GameState;
};
const launch=(tick=1,at=pad)=>({epoch:1,tick,kind:'glide-start',source:'hero',x:at.x,z:at.z});
test('a new epoch, merely flying over the tower, launching at sea, wind-cliff, four seals or no edge cannot acquire the tower survey',()=>{
 for(const book of [{},{island:'wind-lantern'},{keys:[1,2,3,4]},{skills:[]}]){
  for(const [prior,dispatch] of [['boat',true],['glide',true],['foot',false]] as const){
   const q=newTowerLook();updateTowerLook(q,current(0,prior,{book}));
   for(let t=1;t<160;t++)assert.equal(updateTowerLook(q,current(t,'glide',{book,events:dispatch?[launch()]:[]})),0);
  }
 }
 const q=newTowerLook();updateTowerLook(q,current(0));updateTowerLook(q,current(1,'glide',{events:[launch()]}));
 assert.ok(updateTowerLook(q,current(50,'glide'))>.35);assert.equal(updateTowerLook(q,current(51,'glide',{epoch:2})),0);
});
test('real tower launch: cloth reads first, five-island look holds, then returns monotonically; an early stow fades and an ordinary re-launch stays local',()=>{
 const q=newTowerLook();updateTowerLook(q,current(0));updateTowerLook(q,current(1,'glide',{events:[launch()]}));
 assert.equal(updateTowerLook(q,current(11,'glide')),0);assert.equal(updateTowerLook(q,current(100,'glide')),1);
 const w=[];for(let t=160;t<=264;t++)w.push(updateTowerLook(q,current(t,'glide')));
 assert.equal(w[0],1);assert.equal(w.at(-1),0);assert.ok(w.every((v,i)=>i===0||v<=w[i-1]));
 const a=newTowerLook();updateTowerLook(a,current(0));updateTowerLook(a,current(1,'glide',{events:[launch()]}));assert.equal(updateTowerLook(a,current(100,'glide')),1);
 assert.equal(updateTowerLook(a,current(101,'boat')),1);const mid=updateTowerLook(a,current(118,'boat'));assert.ok(mid>0&&mid<1);assert.equal(updateTowerLook(a,current(140,'boat')),0);assert.equal(updateTowerLook(a,current(141,'glide',{events:[launch(141)]})),0);
});
test('distance release cannot reacquire during the same glide; spectator pose does not change the state',()=>{
 const q=newTowerLook();updateTowerLook(q,current(0));updateTowerLook(q,current(1,'glide',{events:[launch()]}));const s=current(101,'glide',{at:{x:pad.x+24,z:pad.z}});const before=JSON.stringify(s);const v=updateTowerLook(q,s);assert.ok(v>0&&v<1);assert.equal(JSON.stringify(s),before);assert.equal(updateTowerLook(q,current(102,'glide')),v);
});
test('rail is separate from the seat, inside the unmodified coastal lip and outside the two original walk lanes',()=>{
 const a=ARCHIPELAGO['lighthouse-center'],seat=siteOf('lighthouse-center','rest')!,b=new Paper();
 for(let i=1;i<railFeet.length;i++)for(let k=0;k<=16;k++){const u=k/16,A=railFeet[i-1],B=railFeet[i],p={x:A.x+(B.x-A.x)*u,z:A.z+(B.z-A.z)*u};
 assert.ok(signedLand(a,p)<-.15);assert.ok(dist(p,seat)>1.44);assert.ok(Math.min(...a.routes.map(r=>routeDistance(p,r)))>.96);}
 assert.ok(walkable('lighthouse-center',seat,.32));lookoutRail(b);
 let min=Infinity,max=-Infinity;for(let i=0;i<b.p.length;i+=3){let h=b.p[i+1]-groundHeight('lighthouse-center',{x:b.p[i],z:b.p[i+2]});max=Math.max(max,h);min=Math.min(min,h);}
 assert.ok(min<0&&max>.45&&max<.49);
});
test('six real batched distance meshes share the authored X/Z coasts; including holes, piers and room props fits a fixed triangle budget',()=>{
 let count=0;
 for(const id of ISLAND_IDS){const m=makeLookoutCoast(id),p=m.getAttribute('position');
  assert.ok(p.count/3<1350);count+=p.count/3;
  const feet=new Set<string>();for(let i=0;i<p.count;i++)feet.add(p.getX(i).toFixed(2)+','+p.getZ(i).toFixed(2));
  for(const ring of COASTS[id])for(const [x,z] of ring)assert.ok(feet.has(x.toFixed(2)+','+z.toFixed(2)));
  m.dispose();
 }
 assert.ok(count<5500);assert.ok(towerSurvey.width(844/390,true)>190&&towerSurvey.width(1280/720,false)<160);
});
