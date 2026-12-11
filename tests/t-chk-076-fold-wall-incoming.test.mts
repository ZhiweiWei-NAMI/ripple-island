import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Matrix4,Triangle,Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import type {Pawn,V2} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {parseDiary} from '../src/game/save.ts';
import {ordinarySteel} from '../src/game/ordinary-geometry.ts';
import {workingSteelFaces,workingSteelMatrix} from '../src/game/chime-sweep.ts';
import {siteOf,groundHeight,walkable} from '../src/islands/world.ts';
import {foldTouch,foldWallRoot,PURPLE_FOLD_WALL as W} from '../src/islands/world-data/purple-fold-wall.ts';
import {input,route} from './route-tools.ts';

await readyPhysics();
const id='purple-bell',target='purple-fold-wall',open='purple-wall-open';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json',import.meta.url),'utf8'));
const site=siteOf(id,'puzzle')!,root=foldWallRoot(site),cx=Math.cos(W.yaw),sx=Math.sin(W.yaw);
const local=(u:number,v:number)=>({x:root.x+cx*u+sx*v,z:root.z-sx*u+cx*v});
const water={x:37.08,z:-77.41},mid=groundHeight(id,site)+W.midY;
const slab=new Box3(new Vector3(-W.width/2,-W.height/2,-W.depth/2),new Vector3(W.width/2,W.height/2,W.depth/2));
const t=new Triangle(),m=new Matrix4();
function realSteel(h:Pawn,age:number,fork:boolean){
  let n=0;
  for(let k=age===6?4:1;k<=4;k++){
    const sub=age-1+k/4,l=ordinarySteel(h,sub);workingSteelMatrix(l,h,sub,m);
    for(const f of workingSteelFaces(fork)){
      for(const [v,i] of [[t.a,0],[t.b,1],[t.c,2]] as const){
        v.copy(f[i]).applyMatrix4(m);
        const x=v.x-root.x,z=v.z-root.z;v.set(cx*x-sx*z,v.y-mid,sx*x+cx*z);
      }
      if(slab.intersectsTriangle(t))n++;
    }
  }
  return n;
}
function run(p:V2,side:'across'|'away',draw:boolean,held=false){
  const g=new CampaignGame('low');assert.ok(g.load(fixture));g.start();
  try{
    assert.deepEqual(g.journey.keys,['morning-moss','moon-shell']);
    assert.deepEqual(g.journey.skills,['wind','tide']);assert.ok(!g.journey.flags.includes(open));
    route(g,p,.019);for(let n=0;n<42;n++)g.step(input());
    const s=g.state,h=s.hero,beg=s.events.at(-1)?.id??0,hp=h.hp,epoch=s.epoch,crystals=g.journey.crystals;
    const yaw=Math.atan2(root.x-h.x,root.z-h.z)+(side==='away'?Math.PI:0);
    const witness=new Map<number,{tick:number;n:number}[]>();
    if(draw){
      // Observe the real committed ground hook and independently intersect its living steel.
      // Do not aim, re-pose, spawn, change the result, or use the fold solver as the witness.
      const observer=g as unknown as {worldSwordContact:(h:Pawn,age:number)=>boolean};
      const call=observer.worldSwordContact.bind(g);
      observer.worldSwordContact=(a,age)=>{
        const stream=witness.get(a.actionId)??[];
        stream.push({tick:s.tick,n:realSteel(a,age,g.journey.equipment.weapon===3)});witness.set(a.actionId,stream);
        return call(a,age);
      };
    }
    const x=.18*Math.sin(yaw),z=.18*Math.cos(yaw);
    const step=(p:Parameters<typeof input>[0]={})=>{
      g.step(input(p));assert.equal(s.epoch,epoch);assert.equal(h.hp,hp);
      assert.notEqual(h.phase,'charge');assert.equal(s.chargeAim,null);
      assert.ok(!g.journey.flags.includes(open)&&!walkable(id,water,.32,g.journey.flags));
    };
    if(held){
      step({x,z,heldAttack:true,edges:new Set(['attack'])});
      for(let i=0;i<54;i++)step({heldAttack:true});for(let i=0;i<35;i++)step();
    }else for(let i=0;i<6;i++){
      step({x,z,edges:new Set(['attack'])});for(let j=0;j<34;j++)step();
    }
    const events=s.events.filter(e=>e.id>beg);
    assert.equal(g.journey.crystals,crystals);assert.ok(!events.some(e=>e.kind.startsWith('heavy')||e.kind==='break'));
    const book=parseDiary(JSON.stringify(g.diary()));assert.ok(book);
    const cold=new CampaignGame('low');assert.ok(cold.load(book));cold.start();
    try{
      assert.ok(!cold.journey.flags.includes(open));
      assert.ok(!cold.state.events.some(e=>e.targetId===target));
    }finally{cold.dispose();}
    const hits=events.filter(e=>e.kind==='blade-cover'&&e.targetId===target);
    return {events,hits,witness,wind:events.filter(e=>e.kind==='wind-release'),swing:events.filter(e=>e.kind==='swing')};
  }finally{g.dispose();}
}
test('the earned two-seal courier strikes only real fold-wall faces and Wind releases never open the bridge',()=>{
  const q=run(local(0,-.57),'across',true);
  assert.deepEqual(q.swing.map(e=>e.normalCut),['flat','rising','cleave','flat','rising','cleave']);
  assert.equal(q.wind.length,2);
  const byKind=q.swing.map(e=>q.hits.filter(h=>h.bladeActionId===e.bladeActionId).length);
  assert.deepEqual(byKind,[0,1,1,0,1,1],'a real flat steel over the short slab is not a wall impact');
  for(const hit of q.hits){
    assert.ok(foldTouch(site,hit,.00001));
    assert.ok(hit.y>=mid-W.height/2-1e-6&&hit.y<=mid+W.height/2+1e-6);
    if(hit.originCutActionId!==undefined){
      const source=q.wind.find(e=>e.originCutActionId===hit.originCutActionId);
      assert.ok(source&&foldTouch(site,source,99)!.distance>0&&source.tick===hit.tick);
    }else assert.ok(q.witness.get(hit.bladeActionId!)?.some(w=>w.tick===hit.tick&&w.n>0));
  }
  assert.equal(q.hits.filter(h=>h.originCutActionId!==undefined).length,2);
});
test('Wind leaving the same slab from within never pretends to strike it; outside close incoming still rebounds',()=>{
  const outward=run(local(0,-.03),'away',false);
  assert.equal(outward.wind.length,2);assert.equal(outward.swing.length,6);
  assert.ok(outward.wind.every(e=>{
    const f=foldTouch(site,e,99)!;return f.distance===0&&e.nx*f.normal.x+e.nz*f.normal.z>.80;
  }), 'this is a real movement/input departure from the occupied slab, not a planted pose');
  assert.equal(outward.hits.length,0);
  const close=run(local(0,-.10),'across',false);
  assert.equal(close.hits.filter(e=>e.originCutActionId!==undefined).length,2);
  assert.ok(close.wind.every(e=>{const d=foldTouch(site,e,99)!.distance;return d>0&&d<.035;}));
});
test('genuine far, outside back turn, and a two-seal long J cannot award false wall or heavy feedback',()=>{
  const far=run({x:35.5,z:-81},'across',false),back=run(local(0,-.57),'away',false);
  for(const q of [far,back]){
    assert.equal(q.wind.length,2);assert.equal(q.swing.length,6);assert.equal(q.hits.length,0);
  }
  assert.ok(far.wind.every(e=>!foldTouch(site,e,e.radius!)));
  assert.equal(back.events.filter(e=>e.kind==='chime-strike'&&e.targetId==='puzzle-1').length,6,'the actual nearby bronze retains its separate contact');
  const held=run(local(0,-.57),'across',false,true);
  assert.ok(held.hits.some(e=>e.bladeActionId!==undefined));
});
