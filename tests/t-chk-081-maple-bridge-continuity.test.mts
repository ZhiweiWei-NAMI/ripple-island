import test from "node:test";
import assert from "node:assert/strict";
import {CampaignGame} from "../src/game/campaign.ts";
import {RULE,WORLD,type V2} from "../src/game/contract.ts";
import {len,readyPhysics,type Surface} from "../src/game/physics.ts";
import {ARCHIPELAGO,OCEAN_Y,groundHeight,walkable} from "../src/islands/world.ts";
import {MAPLE_DECK,mapleBoardAt} from "../src/islands/world-data/maple-footbridge.ts";
import {button,goSite,input,route} from "./route-tools.ts";

await readyPhysics();
const island="red-maple",maple=ARCHIPELAGO[island],deck=MAPLE_DECK;
const pause=(g:CampaignGame,n:number)=>{while(n--)g.step(input());};
const at=(x:number,z:number)=>({x,z});

// Real first dock: no editing or teleporting an earned diary to a desired sample.
function landInMaple(){
  const g=new CampaignGame("low");g.start();
  try{
    for(const id of ["moon-shell","purple-bell",island] as const){
      goSite(g,"dock");button(g,"interact");pause(g,28);
      assert.equal(g.journey.travel,"boat");
      const start={...g.state.hero};route(g,ARCHIPELAGO[id].dock.water,.28);
      assert.ok(len(start,g.state.hero)>10);
      assert.equal(g.state.context?.id,"dock-in:"+id);
      button(g,"interact");
      for(let n=0;n<28&&g.journey.transition;n++)g.step(input());
      assert.equal(g.journey.island,id);assert.equal(g.journey.travel,"foot");
      assert.equal(g.state.events.findLast(e=>e.kind==="landfall")?.landfall?.to,id);
    }
    pause(g,10);return g.diary();
  }finally{g.dispose();}
}
function play(diary:ReturnType<CampaignGame["diary"]>){
  const g=new CampaignGame("low");assert.ok(g.load(diary));g.start();pause(g,3);
  assert.equal(g.journey.island,island);assert.ok(!g.journey.flags.includes("sugar:red-maple"));
  return g;
}
const walk=(g:CampaignGame,p:V2)=>walkable(island,p,WORLD.metrics.heroRadius,g.journey.flags);

for(const rolling of [false,true])test(`real first Maple landing: ${rolling?"roll":"sprint"} both ways over the bridge and its flat apron`,t=>{
  const diary=landInMaple(),points=[
    at(77.62,-72.47),at(76.25,-72.16),at(76.25,-69.14),at(77.66,-69.49),
    at(79.642,-68.255),at(80.907,-64.212),at(80.992,-59.95),at(79.185,-57.696),
  ];
    const g=play(diary),s=g.state,h=s.hero,epoch=s.epoch,hp=h.hp;
    let sampled=0,rolls=0,boards=0;
    const losses:{t:number;x:number;z:number;fraction:number}[]=[];
    // Observe actual requested and accepted KCC strides; never change either.
    const body=(g as unknown as {body:Surface}).body,move=body.move.bind(body);
    body.move=(who,dx,dz,dy)=>{
      const from=body.heroBody.translation(),out=move(who,dx,dz,dy);
      const requested=Math.hypot(dx,dz);
      // Sample only the actual unblocked, level bridge/approach. The intended
      // concave shore is a barrier, not a contract for sideways acceleration.
      const inside=(p:V2)=>p.x>=75.5&&p.x<=81.47&&p.z>=-73.40&&p.z<=-63.96;
      if(who==="hero"&&requested>.04&&inside(from)&&inside(at(from.x+dx,from.z+dz))&&
        groundHeight(island,from)===0&&groundHeight(island,at(from.x+dx,from.z+dz))===0&&
        [0,.25,.5,.75,1].every(k=>walk(g,at(from.x+dx*k,from.z+dz*k)))){
        // This tester's course runs down the middle of the original deck and
        // away from its cheek, including when changing modes at the elbow.
        if(from.x>deck.cheek.x+deck.cheek.w/2+.33){
          const f=Math.hypot(out.dx,out.dz)/requested;sampled++;
          if(f<.33)losses.push({t:s.tick,x:from.x,z:from.z,fraction:f});
        }
      }
      return out;
    };
    const stepTo=(dest:V2)=>{
      for(let k=0;k<290&&len(h,dest)>.19;k++){
        const d=len(h,dest),early=h.phase==="dodge"&&h.phaseT===RULE.dodge-2;
        const K=rolling&&d>1.05&&h.stamina>=20&&(h.phase==="idle"||h.phase==="walk"||early);
        const old=h.actionId;
        g.step(input({x:(dest.x-h.x)/d,z:(dest.z-h.z)/d,run:true,heldDodge:K,edges:K?new Set(["dodge"]):new Set()}));
        if(h.actionId!==old&&h.phase==="dodge")rolls++;
        if(mapleBoardAt(h))boards++;
        assert.ok(h.grounded&&walk(g,h)&&h.y>OCEAN_Y+.65);
        assert.equal(s.epoch,epoch);assert.equal(h.hp,hp);
      }
      assert.ok(len(h,dest)<=.19,`did not reach lawful heading ${JSON.stringify(dest)}`);
    };
    try{
      for(const dest of points)stepTo(dest);
      assert.equal(g.journey.room,"落叶迷廊");
      pause(g,35);
      for(const dest of [...points.slice(0,-1).reverse(),maple.dock.land])stepTo(dest);
      assert.ok(boards>70&&sampled>200);assert.ok(rolling?rolls>=6:rolls===0);
      assert.deepEqual(losses,[],"genuine full legal stride cannot disappear on the near-planar apron");
      t.diagnostic(`${rolling?"roll":"sprint"}: ${sampled} actual open steps, ${boards} deck frames, ${rolls} rolls`);
    }finally{g.dispose();}
});

test("a real Maple roll and sprint into the cheek and the end of the pier stay blocked",()=>{
  const diary=landInMaple();
  for(const [point,v,max] of [
    [at(76.23,deck.cheek.z),at(-1,0),.6],
    [maple.dock.land,at(maple.dock.water.x-maple.dock.land.x,maple.dock.water.z-maple.dock.land.z),.7],
  ] as const){
    const g=play(diary),s=g.state,h=s.hero;
    try{
      route(g,point,.036);pause(g,35);
      const origin=at(h.x,h.z),epoch=s.epoch,hp=h.hp,r=Math.hypot(v.x,v.z);
      let dodge=false;
      for(let i=0;i<72;i++){
        g.step(input({x:v.x/r,z:v.z/r,run:true,heldDodge:i===0,edges:i===0?new Set(["dodge"]):new Set()}));
        dodge ||= h.phase==="dodge";
        assert.ok(h.grounded&&walk(g,h)&&h.y>OCEAN_Y+.65);
        assert.equal(s.epoch,epoch);assert.equal(h.hp,hp);assert.equal(g.journey.travel,"foot");
      }
      assert.ok(dodge);
      assert.ok(len(h,origin)<max,"a real solid edge must stay impassable");
      if(v.x===-1)assert.ok(h.x>deck.cheek.x+deck.cheek.w/2+.29);
    }finally{g.dispose();}
  }
});
