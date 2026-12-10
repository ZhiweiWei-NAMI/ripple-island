import assert from "node:assert/strict";
import { CampaignGame } from "../src/game/campaign.ts";
import { closedVaultAt, RED_VINE_GATE as M, siteOf, walkable } from "../src/islands/world.ts";
import { route, input, button } from "./route-tools.ts";
import { len } from "../src/game/physics.ts";
export function validateMapleDoor(g:CampaignGame,open:boolean){
  assert.equal(g.journey.island,"red-maple");
  const q=new CampaignGame("low");assert.ok(q.load(g.diary()));q.start();
  const j=q.journey,flag="puzzle:red-maple",chest=siteOf("red-maple","chest")!,amount=j.crystals;
  assert.equal(j.flags.includes(flag),open);
  route(q,M.outside,.045);
  for(let i=0;i<35;i++)q.step(input());
  const out=q.diary();
  if(!open){
    assert.equal(closedVaultAt('red-maple',chest,.32,j.flags)?.label,M.label);
    assert.equal(closedVaultAt('red-maple',M.safeReturn,.32,j.flags),null);
    for(const action of ['walk','roll']){
      assert.ok(q.load(out));q.start();
      const foot=q.state.hero;
      let max=-Infinity,eligible=false;
      for(let n=0;n<98;n++){
        q.step(input({x:M.forward.x,z:M.forward.z,run:true,edges:n===10&&action==='roll'?new Set(['dodge']):n===70?new Set(['interact']):new Set()}));
        max=Math.max(max,(foot.x-M.center.x)*M.forward.x+(foot.z-M.center.z)*M.forward.z);
        eligible||=q.state.context?.id===chest.id;
      }
      assert.ok(max<-.39);assert.equal(eligible,false);assert.equal(q.journey.crystals,amount);assert.equal(q.journey.room,'悬空红叶亭');
    }
    // An interior save made before there was a true thorn barrier must not
    // strand its owner, grant the secret, or manufacture a seal or resources.
    const old=structuredClone(out);old.hero.x=chest.x;old.hero.z=chest.z;
    assert.ok(q.load(old));assert.ok(len(q.state.hero,M.safeReturn)<.01);
    assert.deepEqual(q.journey.flags,old.journey!.flags);assert.deepEqual(q.journey.keys,old.journey!.keys);assert.equal(q.journey.crystals,amount);
    assert.equal(q.tea,old.tea);
    const invalid=structuredClone(old);invalid.hero.x+=300;assert.equal(q.load(invalid),false);
  }else{
    assert.equal(closedVaultAt('red-maple',chest,.32,j.flags),null);
    assert.ok(walkable('red-maple',chest,.32,j.flags));
    route(q,chest,.06);assert.ok(len(q.state.hero,chest)<.07);
    assert.equal(q.journey.room,'纸藤背后小储室');button(q,'interact');button(q,'interact');
    assert.equal(q.journey.crystals,amount+7);assert.ok(q.journey.flags.includes('chest:red-maple'));
    const d=q.diary();assert.ok(q.load(d));assert.ok(len(q.state.hero,d.hero)<.01);
  }
  q.dispose();
}
