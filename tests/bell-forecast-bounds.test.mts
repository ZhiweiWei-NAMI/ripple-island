import assert from "node:assert/strict";
import test from "node:test";
import { BELL,bellStart,bellWaveRadius,touchesBellWave } from "../src/game/bell.ts";
import { WORLD } from "../src/game/contract.ts";
import { bellForecastBounds } from "../src/fx/bell-route.ts";

test("Bell forecast covers the first inner and last outer lip of the actual moving paper band",()=>{
  const m=bellStart({x:1.61,z:-.1},-Math.PI/2,1,5);
  const route=bellForecastBounds(m);
  assert.ok(Math.abs(route.inner-.46)<1e-8 && Math.abs(route.outer-3.97)<1e-8);
  for(let age=1;age<=BELL.wave;age++){
    const radius=bellWaveRadius(age);
    assert.ok(route.inner<=radius-m.halfWidth && radius+m.halfWidth<=route.outer);
  }
  const hr=WORLD.metrics.heroRadius;
  const exposed=(d:number)=>({x:m.origin.x-d,z:m.origin.z});
  const late={...m,phase:"wave"as const,age:BELL.wave,radius:bellWaveRadius(BELL.wave)};
  assert.equal(touchesBellWave(late,exposed(route.outer+hr+.080),hr),false);
  assert.equal(touchesBellWave(late,exposed(route.outer+hr-.050),hr),true);
  const oldFalseSafe=exposed(m.outerRadius+hr+.080);
  assert.equal(touchesBellWave(late,oldFalseSafe,hr),true);
  assert.ok(Math.hypot(oldFalseSafe.x-m.origin.x,oldFalseSafe.z-m.origin.z)-hr<route.outer);
  assert.equal(touchesBellWave({...late,age:1,radius:bellWaveRadius(1)},oldFalseSafe,hr),false);
});
