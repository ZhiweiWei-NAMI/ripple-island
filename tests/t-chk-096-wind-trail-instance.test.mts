import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {CampaignGame} from '../src/game/campaign.ts';
import type {GameState} from '../src/game/contract.ts';
import {floorLegal,readyPhysics} from '../src/game/physics.ts';
import {lanternGust} from '../src/fx/lantern-gust-ink.ts';
import {createLanternGustTrails} from '../src/fx/lantern-gust-trail.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();
const {book}=JSON.parse(readFileSync(new URL('./fixtures/wind-fan-boundary-matrix.json',import.meta.url),'utf8'));
type Trail=ReturnType<typeof createLanternGustTrails>;
function sample(trail:Trail,s:GameState){
 const rows:Array<{points:Array<{x:number;y:number;z:number}>;ink:string;alpha:number;tail:number}>=[];
 trail.draw({
  tri(){assert.fail('expected only the two original facets');},
  quad(a,b,c,d,ink,alpha,tail=alpha){
   rows.push({points:[a,b,c,d].map(({x,y,z})=>({x,y,z})),ink,alpha,tail});
  },
 },s);
 return rows;
}

test('real Wind gust IDs, floor clipping and expiry survive independent trail histories',()=>{
 const g=new CampaignGame('low'),a=createLanternGustTrails(),b=createLanternGustTrails(),s=g.state;
 try{
  assert.ok(g.load(book));g.start();assert.equal(s.context?.id,'boss');
  button(g,'interact');assert.equal(s.boss?.hp,170);
  let firstFive=false,checkedIsolation=false,expired=false;
  for(let t=1;t<=155;t++){
   g.step(input({x:t<=85?1:0}));
   const before=JSON.stringify(s.journey!.projectiles),rows=sample(a,s);
   if(t===119||t===140||t===147){
    const live=s.journey!.projectiles.filter(lanternGust);
    assert.deepEqual(live.map(q=>q.id),t===147?[2,3,4,5]:[1,2,3,4,5]);
    assert.equal(rows.length,2*live.length);
    for(const [i,q] of live.entries()){
     const pair=rows.slice(2*i,2*i+2),[tail,head]=pair[0].points.slice(1,3);
     assert.deepEqual([head.x,head.z],[q.x,q.z]);
     assert.ok(Math.hypot(tail.x-head.x,tail.z-head.z)<=1.680001);
     for(const f of pair){
      assert.ok(f.alpha<1&&f.tail<1);
      assert.ok(f.points.every(p=>p.y===.042&&floorLegal('arena',p,0)));
     }
    }
    if(t===119)firstFive=true;
    if(t===140){
     const late=sample(b,s);
     assert.equal(late.length,rows.length);
     const length=(r:typeof rows[number])=>Math.hypot(r.points[1].x-r.points[2].x,r.points[1].z-r.points[2].z);
     assert.ok(length(rows[0])>.26&&length(late[0])<.07);
     assert.deepEqual(sample(a,s),rows,'a late renderer cannot replace the first renderer history');
     assert.deepEqual(sample(b,s),late,'the first renderer cannot extend the late renderer history');
     checkedIsolation=true;
    }
    if(t===147)expired=true;
   }
   assert.equal(JSON.stringify(s.journey!.projectiles),before,'draws must not modify live projectile ownership or position');
  }
  assert.ok(firstFive&&checkedIsolation&&expired);
 }finally{g.dispose();}
});
