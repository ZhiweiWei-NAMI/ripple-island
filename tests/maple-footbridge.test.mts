import test from 'node:test';
import assert from 'node:assert/strict';
import {Surface, readyPhysics} from '../src/game/physics.ts';
import {observeGroundSprint} from '../src/game/sprint-observation.ts';
import {ARCHIPELAGO,groundHeight,surfaceAt,walkable,RED_VINE_GATE,siteOf} from '../src/islands/world.ts';
import {MAPLE_DECK as deck, MAPLE_LITTER,touchedMapleLeaf} from '../src/islands/world-data/maple-footbridge.ts';
import {MapleFootLeaves} from '../src/fx/MapleFootLeaves.ts';
import type {GameState} from '../src/game/contract.ts';
const id='red-maple',a=ARCHIPELAGO[id],p=(x:number,z:number)=>({x,z});
const spec=(on:boolean)=>({bounds:a.bounds,walk:(v,r)=>walkable(id,v,r),height:v=>groundHeight(id,v),surface:v=>surfaceAt(id,v),colliders:a.colliders,flatDeck:on?deck:undefined});
const down=-.002-11.5/3600;

test('the deck is the real entrance; it does not change sugar eligibility or either berth / vine branch',()=>{
  const q=a.landmarks.find(k=>k.id==='sugar-bridge')!.at,pz=siteOf(id,'puzzle')!;
  assert.deepEqual(q,p(76.25,-70.235));assert.equal(q.x,pz.x);assert.equal(q.z,pz.z);
  assert.equal(surfaceAt(id,q,[]),'timber');assert.equal(surfaceAt(id,q,['sugar:red-maple']),'sugar');
  assert.equal(surfaceAt(id,a.dock.land,[]),'timber');assert.ok(Math.hypot(q.x-a.dock.land.x,q.z-a.dock.land.z)>4);
  assert.equal(walkable(id,RED_VINE_GATE.inside,.32,[]),false);
  assert.equal(walkable(id,RED_VINE_GATE.inside,.32,['sugar:red-maple']),false);
  assert.equal(walkable(id,RED_VINE_GATE.inside,.32,['puzzle:red-maple']),true);
});

test('registered original native KCC input: 2.55mm on triangular terrain vs 10.15cm on one local deck',async()=>{
  await readyPhysics();
  const pos={x:76.22089385986328,y:.7581305503845215,z:-69.76266479492188};
  for(const on of [false,true]){
    const s=new Surface('approach',pos,null,spec(on));s.heroBody.setTranslation(pos,false);s.world.step();
    const result=s.move('hero',0,6.09/60,down);
    assert.equal(result.grounded,true);assert.ok(Math.abs(result.dz-(on?.1015:.00255096075))<.00002);
    assert.ok(Math.abs(result.dx)<.00002);s.dispose();
  }
});

test('continuous actual double-direction steps with a real closed side: never skip a barrier for tangential speed',async()=>{
  await readyPhysics();
  for(const ox of [0,-.075,.075,-.15,.15,-.25,.25])for(const dir of [1,-1])for(const gait of ['run','roll']){
    const s=new Surface('approach',p(76.22089385986328+ox,dir>0?-72.06:-68.94),null,spec(true));let samples=0;
    for(let i=0;i<52;i++){const from=s.heroBody.translation(),v=gait==='run'?4.45:8.4-(i%20)*.165,step=s.move('hero',0,dir*v/60,down);s.step();
      if(from.z>=deck.minZ&&from.z<=deck.maxZ&&step.z>=deck.minZ&&step.z<=deck.maxZ){
        assert.ok(Math.abs(step.dz*60-dir*v)<.001);assert.ok(step.y<.014);samples++;
      }
      if(dir*(step.z-(dir>0?-68.92:-72.08))>0)break;
    }
    assert.ok(samples>=20);s.dispose();
  }
  const q=deck.cheek,s=new Surface('approach',p(76.15,q.z),null,spec(true));
  for(let i=0;i<22;i++){s.move('hero',-.10,0,down);s.step();}
  const stop=s.heroBody.translation();assert.ok(stop.x>q.x+q.w/2+.290&&stop.x<q.x+q.w/2+.370);
  s.dispose();
});

test('a real sprint heel must overlap an individual printed leaf; weather, bare timber, walking and idle cannot spawn these cuttings',()=>{
  const leaf=MAPLE_LITTER[5],bare={x:deck.maxX-.08,z:(deck.minZ+deck.maxZ)/2},off={x:78.7,z:-69.31};
  const make=(phase='walk')=>({epoch:2,tick:2,playing:true,paused:false,mode:'approach',hero:{phase,y:0,grounded:true,locomotion:'ground',speed:4.45,vx:0,vz:4.45,x:leaf.x,z:leaf.z},journey:{region:'land',travel:'foot',island:id,flags:[]}} as unknown as GameState);
  assert.equal(touchedMapleLeaf(bare),null);assert.equal(touchedMapleLeaf(off),null);
  for(const [name,pt,mask,phase,flags,sprinting,expected] of [
    ['step',leaf,1,'walk',[],true,3],['no footfall',leaf,0,'walk',[],true,0],
    ['walk',leaf,1,'walk',[],false,0],['standing',leaf,1,'idle',[],false,0],
    ['roll',leaf,1,'dodge',[],true,0],['bare wood',bare,1,'walk',[],true,0],
    ['dry land',off,1,'walk',[],true,0],['on sugar',leaf,1,'walk',['sugar:red-maple'],true,0]
  ] as const){
    const fx=new MapleFootLeaves(false),s=make(phase);s.journey!.flags=[...flags];fx.sync(s,null);s.tick++;
    if(sprinting)observeGroundSprint(s);
    const foot={x:pt.x,z:pt.z,y:0};
    fx.sync(s,{epoch:s.epoch,tick:s.tick,mask,points:[foot,foot]});
    assert.equal(fx.mesh.count,expected,name);
    if(expected){let h=fx.mesh.instanceMatrix.array[13];assert.ok(h>=.023&&h<.04);s.tick+=5;fx.sync(s,null);assert.ok(fx.mesh.instanceMatrix.array[13]>h+.14);
      s.tick+=25;fx.sync(s,null);assert.equal(fx.mesh.count,0);}
    fx.dispose();
  }
});
