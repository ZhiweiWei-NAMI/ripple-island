import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {DT} from '../src/game/simulation.ts';
import {readyPhysics,len} from '../src/game/physics.ts';
import {GLIDE_RINGS,OCEAN_Y,sailable,siteOf} from '../src/islands/world.ts';
import {button,goSite,input} from './route-tools.ts';

await readyPhysics();
// The same genuine five-seal diary used for the wind vane. Walk to the pad;
// no character placement, edited resource, debug command or forced receipt.
const saved=JSON.parse(readFileSync(new URL('./fixtures/wind-vane-earned.json',import.meta.url),'utf8'))['5'];
const far=siteOf('lighthouse-center','updraft')!;
function launch(charm:boolean){
 const g=new CampaignGame('low');assert.ok(g.load(saved));g.start();
 if(charm){assert.ok(g.command('craft',4,'charm'));assert.ok(g.command('equip',4,'charm'));}
 goSite(g,'updraft');g.step(input({heldDodge:true,edges:new Set(['dodge'])}));
 for(let n=0;n<20&&!g.journey.gliding;n++)g.step(input({heldDodge:true}));
 assert.ok(g.journey.gliding);return g;
}
function steer(g:CampaignGame,to:{x:number,z:number}){
 const h=g.state.hero,d=len(h,to);assert.ok(d>.001);
 g.step(input({x:(to.x-h.x)/d,z:(to.z-h.z)/d}));
}
for(const charm of [false,true])test('three real physical wind lifts reach the light, '+(charm?'crafted charm 4':'ordinary glider'),()=>{
 const g=launch(charm),s=g.state,j=g.journey,h=s.hero,boat={...j.boat};
 try{
  const catches:{which:string,t:number,from:number}[]=[];let i=0,settled=0,landed=false;
  for(let n=0;n<550&&j.gliding;n++){
   const goal=GLIDE_RINGS[i]??far;
   if(len(h,goal)<(i<3?.45:1.15)){
    if(i<3){i++;continue;}
    assert.equal(s.context?.id,'land-glide');button(g,'interact');landed=true;break;
   }
   const last={alt:j.glideAltitude,y:h.y,st:h.stamina};steer(g,goal);
   const ring=GLIDE_RINGS.find(r=>len(r,h)<=r.reach),receipt=s.events.filter(e=>e.tick===s.tick&&e.kind==='updraft');
   if(receipt.length){
    assert.equal(receipt.length,1);assert.ok(ring);assert.equal(receipt[0].source,'world');assert.equal(receipt[0].target,'hero');
    assert.ok(j.glideAltitude-last.alt>.60,'a physical catch must not lose the third lift to a saturated ceiling');
    assert.ok(h.y-last.y>.60,'the world-space body, not just the rig or the camera, actually rises');
    assert.ok(h.stamina>last.st);assert.ok(Math.abs(receipt[0].y-OCEAN_Y-j.glideAltitude)<1e-6);
    catches.push({which:ring.id,t:s.tick,from:last.alt});
   }else{
    assert.ok(Math.abs(last.st-h.stamina-DT*(charm?7.3:8.3))<1e-8,'ordinary flight expenditure');
    assert.ok(Math.abs(last.alt-j.glideAltitude-DT*.043)<1e-8,'no lift without a catch');
   }
   const ago=catches.find(r=>s.tick-r.t===60);
   if(ago){assert.ok(j.glideAltitude-ago.from>.55,'the terrain-independent height gain persists');settled++;}
  }
  assert.deepEqual(catches.map(r=>r.which),GLIDE_RINGS.map(r=>r.id));
  assert.equal(settled,3);assert.ok(landed);assert.equal(j.island,'lighthouse-center');assert.equal(j.travel,'foot');assert.equal(j.glideAltitude,0);
  assert.deepEqual(j.boat,boat);assert.equal(j.keys.length,5);assert.equal(j.ending,'unlit');
 }finally{g.dispose()}
});
test('repeated genuine catches remain bounded; losing stamina after a high catch safely returns to the same stretch of sea',()=>{
 const g=launch(false),s=g.state,j=g.journey,h=s.hero,hp=h.hp;
 try{
  const itinerary=[0,1,2,1,2,1,2];let i=0,max=0,count=0;
  for(let n=0;n<1200&&i<itinerary.length;n++){
   const goal=GLIDE_RINGS[itinerary[i]];if(len(h,goal)<.45){i++;continue;}
   steer(g,goal);assert.ok(j.gliding);max=Math.max(max,j.glideAltitude);
   if(s.events.some(e=>e.tick===s.tick&&e.kind==='updraft'))count++;
  }
  assert.equal(i,itinerary.length);assert.equal(count,itinerary.length);
  assert.ok(max>=4.10&&max<=4.110001,'loops reach a finite launch-plus-three-lifts ceiling, not unlimited ascension');
  const sea={x:57,z:-35};let found=false,pre={x:h.x,y:h.y,z:h.z};
  for(let n=0;n<1050&&j.gliding;n++){
   const a=Math.atan2(h.z-sea.z,h.x-sea.x);found ||=len(h,sea)<4.5;
   pre={x:h.x,y:h.y,z:h.z};steer(g,found?{x:sea.x+4*Math.cos(a+.78),z:sea.z+4*Math.sin(a+.78)}:sea);
  }
  assert.ok(found);assert.equal(j.travel,'boat');assert.equal(j.glideAltitude,0);assert.equal(h.stamina,0);
  assert.equal(h.hp,hp);assert.ok(sailable(h,.42));assert.ok(len(pre,h)<.20);
  const end=s.events.findLast(e=>e.kind==='glide-end');assert.equal(end?.targetId,'boat');
  assert.ok(end?.skiffCatchFromY!==undefined&&Math.abs(end.skiffCatchFromY-pre.y)<.01);
  for(let n=0;n<90;n++)g.step(input());assert.ok(h.stamina>20);
 }finally{g.dispose()}
});
