import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Ray,Triangle,Vector3,type SkinnedMesh} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {PRACTICE_CAST,practiceSurface,practiceTradeDraw} from '../src/game/practice-surfaces.ts';
import {displayFieldCast,nativeFieldContact} from '../src/actors/fieldContactCast.ts';
import {fixture} from './armor-019-play.ts';
import {button,input} from './route-tools.ts';
await readyPhysics();
const guard=fixture('guard-019-field.json');
function inGate(book:any){const g=new CampaignGame('low');assert.ok(g.load(book));g.start();assert.equal(g.state.context?.id,'skirmish');button(g,'interact');return g;}
test('the five canonical field pairs are explicit; formal encounters, rematches, unknown and surrogate IDs never select a practice skin',()=>{
 const g=inGate(guard['purple-practice-front-windup-direct'].book);
 try{const s=g.state,b=s.boss!;
  assert.equal(new Set(PRACTICE_CAST.flat()).size,10);
  for(const role of ['boss','rematch'])assert.equal(practiceSurface({...s,journey:{...s.journey!,encounter:role} as any},b),null);
  assert.equal(practiceSurface(s,{...b,id:'another-entity'}),null);
  assert.equal(practiceSurface(s,{...b,id:'future-unregistered',look:'future-unregistered'}),null);
  assert.equal(practiceSurface(s,b),'skin');
 }finally{g.dispose();}
});
test('old Purple Shift+D/J103 is a full whiff; five steps closer hits bell once, including the same-step incoming interruption',()=>{
 for(const at of [103,108]){const g=inGate(guard['purple-practice-front-windup-direct'].book);
  try{const s=g.state,b=s.boss!,hp=b.hp,t=s.tick;let n=0,whiff=0,trade=false;
   for(let step=1;step<=at+22;step++){
    const j=step===at;g.step(input({x:step<=at?1:0,run:true,heldAttack:j,edges:j?new Set(['attack']):new Set()}));
    for(const e of s.events)if(e.tick===s.tick&&e.source==='hero'){
     if(e.kind==='whiff')whiff++;
     if(e.health?.owner===b.id&&e.bladeActionId!==undefined){n++;assert.equal(e.tick-t,115);assert.deepEqual(e.health,{before:32,after:22,owner:'bell-shell'});
      if(s.hero.phase==='hurt'){const drawn=practiceTradeDraw(s);assert.equal(drawn.phase,'attack');assert.equal(drawn.phaseT,7);assert.equal(drawn.actionId,e.bladeActionId);assert.equal(s.hero.phase,'hurt');trade=true;}
     }
    }
   }
   if(at===103)assert.deepEqual([n,whiff,b.hp],[0,1,hp]);else assert.deepEqual([n,whiff,b.hp,trade],[1,0,22,true]);
  }finally{g.dispose();}
 }
});
const red=JSON.parse(readFileSync(new URL('./fixtures/ordinary-practice-maple-gate.json',import.meta.url),'utf8'));
for(const [label,book] of [['purple',guard['purple-practice-front-windup-direct'].book],['maple',red],['wind',guard['wind-practice-front-windup-direct'].book]] as const)
test(label+' submitted rigid and mixed triangles: independent short face-normal rays agree with source solver on a moving pose',()=>{
 const g=inGate(book);try{
  const s=g.state;for(let i=0;i<62;i++)g.step(input({x:1,run:true}));
  for(const b of [s.boss!,...s.adds??[]]){if(practiceSurface(s,b)!=='skin')continue;
   const m=displayFieldCast(s,b).world.getObjectByName('moss.cast.'+b.id+'.folded-and-bound') as SkinnedMesh;
   const geom=m.geometry,ix=geom.index,n=ix?.count??geom.attributes.position.count,idx=geom.attributes.skinIndex,weight=geom.attributes.skinWeight,all:Triangle[]=[],mixed:number[]=[];
   for(let k=0;k<n;k+=3){const ids=[0,1,2].map(j=>ix?ix.getX(k+j):k+j),j=idx.getX(ids[0]);
    if(ids.some(i=>idx.getX(i)!==j||weight.getY(i)>0))mixed.push(k/3);
    all.push(new Triangle(...ids.map(j=>m.getVertexPosition(j,new Vector3()).applyMatrix4(m.matrixWorld)) as [Vector3,Vector3,Vector3]));}
   const stats=[0,0],targets=[...Array.from({length:14},(_,i)=>(i*179+19)%all.length),...mixed];
   const a=new Vector3(),o=new Vector3(),u=new Vector3(),work=new Vector3(),ray=new Ray();
   for(const fid of targets){const tri=all[fid];tri.getNormal(u);if(u.lengthSq()<.99)continue;tri.getMidpoint(a);o.copy(a).addScaledVector(u,-.05);ray.set(o,u);
    let nearest=.071,win=-1;all.forEach((f,i)=>{if(!ray.intersectTriangle(f.a,f.b,f.c,false,work))return;const r=work.distanceTo(o);if(r>=.027&&r<nearest){nearest=r;win=i;}});
    assert.ok(win>=0);const l={x:o.x,y:o.y,z:o.z,dx:u.x,dy:u.y,dz:u.z},hit=nativeFieldContact(s,b,l,.071);
    assert.ok(hit&&Math.abs(hit.span-nearest)<.00001,b.id+' face '+fid);
    assert.equal(nativeFieldContact(s,b,l,nearest-.000025),null,'nearer cover/tip must win');
    stats[mixed.includes(win)?1:0]++;
   }
   assert.ok(stats[0]>0);if(b.id==='echo-bat'||b.id==='leaf-tanuki')assert.ok(mixed.length>0&&stats[1]>0);
   else assert.equal(mixed.length,0);
  }
 }finally{g.dispose();}
});
