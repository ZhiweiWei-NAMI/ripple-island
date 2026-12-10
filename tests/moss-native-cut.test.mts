import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {fieldNarrowStats,nativeFieldContact,displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {fieldBlade,mossFieldCut,startMossCut} from '../src/game/moss-field-cut.ts';
import {input,goSite,button} from './route-tools.ts';
import {Raycaster,Vector3} from 'three';
await readyPhysics();
function gate(){const g=new CampaignGame('low');g.start();goSite(g,'skirmish');button(g,'interact');assert.equal(g.state.boss?.look,'moss-hopper');return g;}
const nearest=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function fresh(g,fn){const start=g.state.tick,ev=[];let oldJ=false;for(let i=0;i<500;i++){const f=fn(i,g.state);if(!f)break;const x=f.x??0,z=f.z??0,d=Math.hypot(x,z)||1,j=!!f.j;g.step(input({x:x/d,z:z/d,run:true,heldAttack:j,edges:new Set(j&&!oldJ?['attack']:[])}));oldJ=j;for(const e of g.state.events)if(e.tick===g.state.tick)ev.push({...e,rel:e.tick-start});}return ev;}
test('Morning field: diagonal key at hop valley strikes a real finite paper triangle, only the named target loses its true HP',()=>{
 const g=gate(),s=g.state,e=fresh(g,(i)=>i<94?{x:1}:i===94?{x:1,z:1,j:true}:i<108?{j:true}:null);
 const hit=e.find(v=>v.fieldCutDamage);assert.ok(hit);assert.equal(hit.rel,105);assert.equal(hit.targetId,'moss-hopper');assert.equal(hit.fieldCutDamage,8);assert.equal(s.boss!.hp,16);assert.equal(s.adds![0].hp,21);
 assert.equal(e.filter(e=>e.fieldCutDamage).length,1);assert.ok(fieldNarrowStats(s)!.maxFaces<300);g.dispose();
});
test('Morning field: a continuous held J can close on both real bodies; a far/backward swing never deals damage; no farm after victory',()=>{
 for(const behind of [true,false]){const g=gate(),s=g.state,old=g.journey.crystals,ev=fresh(g,(i,s)=>{
 if(behind&&i<90)return {x:-1,j:true};if(behind||i>=420||s.defeated)return null;
 const b=[s.boss!,...(s.adds||[])].filter(b=>b.hp>0).sort((a,b)=>nearest(s.hero,a)-nearest(s.hero,b))[0];if(!b)return null;
 const yaw=Math.round(Math.atan2(b.x-s.hero.x,b.z-s.hero.z)/(Math.PI/4))*Math.PI/4;
 return {x:Math.round(Math.sin(yaw)),z:Math.round(Math.cos(yaw)),j:true};
 });
 if(behind){assert.ok(ev.some(e=>e.kind==='whiff'));assert.equal(ev.some(e=>e.fieldCutDamage),false);assert.equal(s.boss!.hp,24);assert.equal(s.adds![0].hp,21);assert.equal(fieldNarrowStats(s)!.queries,0);}
 else{assert.ok(s.defeated);for(const [id,hp] of [['moss-hopper',24],['moss-roller',21]] as const)assert.equal(ev.filter(e=>e.targetId===id&&e.fieldCutDamage).reduce((a,e)=>a+e.fieldCutDamage!,0),hp);assert.equal(g.journey.crystals-old,3);
 const other=fresh(g,(i)=>i<65?{j:true}:null);assert.equal(other.some(e=>e.fieldCutDamage),false);assert.equal(g.journey.crystals-old,3);}
 g.dispose();}
});
test('Morning native BVH agrees with a second brute triangle ray, and a nearer real-height obstacle wins',()=>{
 const g=gate(),s=g.state,b=s.adds![0];const fake={...s.hero,x:b.x-.95,z:b.z,y:0,attackYaw:Math.PI/2,yaw:Math.PI/2,cutPitch:-27,variant:0};
 const l=fieldBlade(fake,8),base=mossFieldCut(s,fake,8,[b],[]);assert.equal(base?.type,'body');if(!base)throw Error('no body');const rr=new Raycaster(new Vector3(l.x,l.y,l.z),new Vector3(l.dx,l.dy,l.dz),.027,1.1814);
 const sm=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound');assert.ok(sm);const all=rr.intersectObject(sm,false);assert.ok(all.length);assert.ok(Math.abs(all[0].distance-base.span)<.00002);
 const prop={x:l.x+l.dx*.14,z:l.z+l.dz*.14,id:'slate-north',r:.055,h:1.45};
 assert.equal(mossFieldCut(s,fake,8,[b],[prop])?.type,'cover');assert.equal(mossFieldCut(s,fake,8,[b],[{...prop,h:.10}])?.type,'body');
 const wrong={...fake,attackYaw:-Math.PI/2};assert.equal(mossFieldCut(s,wrong,8,[b],[]),null);g.dispose();
});
