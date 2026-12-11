import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {WORLD} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {chestFoley} from '../src/fx/island-foley.ts';
import {ARCHIPELAGO,groundHeight,signedLand,siteOf,walkable} from '../src/islands/world.ts';
import {
 buildMossCoveClaspGeometry,
 MOSS_COVE_OPEN_RAD,
 mossCoveClaspPaper,
} from '../src/scene/mossCoveClaspPaper.ts';
import {button,fight,goSite,input,route} from './route-tools.ts';

await readyPhysics();

const moss='morning-moss';
const paints=(g:T.BufferGeometry)=>{
 const colors=g.getAttribute('color'),paint=new T.Color(),values=new Set<string>();
 for(let i=0;i<colors.count;i++)values.add(paint.fromBufferAttribute(colors,i).getHexString());
 return values;
};
function sameGeometry(a:T.BufferGeometry,b:T.BufferGeometry){
 for(const name of ['position','normal','uv','color']){
  const bytes=(g:T.BufferGeometry)=>{
   const view=g.getAttribute(name).array;
   return Buffer.from(view.buffer,view.byteOffset,view.byteLength);
  };
  assert.ok(bytes(a).equals(bytes(b)),name);
 }
}

test('T-CHK-054 low rope art: proper tier selects thicker raised knot and grounded low drapes without modifying the coffer or using another material',()=>{
 const normal=buildMossCoveClaspGeometry(),paper=buildMossCoveClaspGeometry(true);
 const lambert=new T.MeshLambertMaterial({vertexColors:true}),standard=new T.MeshStandardMaterial({vertexColors:true});
 const a=mossCoveClaspPaper(lambert),b=mossCoveClaspPaper(standard);
 const rope=(o:T.Group)=>o.children[0] as T.Mesh<T.BufferGeometry>;
 const leaf=['wood','lid','bound','loose','insignia','ends'] as const;
 try{
  for(const p of ['wood','lid','insignia'] as const)sameGeometry(normal[p],paper[p]);
  sameGeometry(a.coffer.geometry,b.coffer.geometry);
  sameGeometry(a.lid.geometry,b.lid.geometry);
  sameGeometry(rope(a.tied).geometry,paper.bound);
  sameGeometry(rope(a.slack).geometry,paper.loose);
  sameGeometry(rope(b.tied).geometry,normal.bound);
  sameGeometry(rope(b.slack).geometry,normal.loose);
  for(const [rig,solid] of [[a,lambert],[b,standard]] as const){
   let meshes=0;
   rig.root.traverse(obj=>{if(obj instanceof T.Mesh){assert.equal(obj.material,solid);meshes++;}});
   assert.equal(meshes,6);
  }
  const colors=['a12113','eb4927','fcf4df','261914'];
  for(const geom of [paper.bound,paper.loose]){
   const actual=paints(geom);
   for(const color of colors)assert.ok(actual.has(color),color);
  }
  // The static far knot anchor can be higher than either lid. Measure on the parcel only.
  const lidY=(geo:T.BufferGeometry)=>{
   const p=geo.getAttribute('position');
   let ymax=-Infinity;
   for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))<.46&&p.getZ(i)>.0&&p.getZ(i)<.34)ymax=Math.max(ymax,p.getY(i));
   return ymax;
  };
  assert.ok(lidY(paper.bound)>lidY(normal.bound)+.1,'low knot adds a raised folded silhouette');
  const p=paper.loose.getAttribute('position'),lift=new T.Vector3();
  let nearGround=0,left=false,right=false;
  for(let i=0;i<p.count;i++){
   lift.fromBufferAttribute(p,i);
   const x=paper.site.x+lift.x,z=paper.site.z+lift.z;
   assert.ok(signedLand(ARCHIPELAGO[moss],{x,z})<-.20,'loose tail remains on actual cove land');
   const offset=paper.base+lift.y-groundHeight(moss,{x,z});
   assert.ok(offset>-.006,'only the paper underside may cradle into the floor');
   if(offset<.05){
    nearGround++;
    if(lift.z<.85){left ||= lift.x<-.70;right ||= lift.x>.70;}
   }
  }
  assert.ok(nearGround>p.count*.7,'most low tail vertices follow the grounded silhouette');
  assert.ok(left&&right,'the two low tails pool on both sides near the chest, not only near the far knot');
 }finally{
  a.dispose();b.dispose();lambert.dispose();standard.dispose();
  for(const k of leaf){normal[k].dispose();paper[k].dispose();}
 }
});

test('T-CHK-054 same cove side on actual locked E, earned Wind, still closed, then valid E & real round-trip foley receipts',t=>{
 const g=new CampaignGame('low'),material=new T.MeshLambertMaterial();
 const art=mossCoveClaspPaper(material),chest=siteOf(moss,'chest')!,fall=siteOf(moss,'puzzle')!;
 const side={x:chest.x-.72,z:chest.z+.34};
 const foleys=new Map<number,ReturnType<typeof chestFoley>>();
 function step(frame=input()){
  g.step(frame);
  for(const e of g.state.events){
   const voice=chestFoley(e,g.state);
   if(voice)foleys.set(e.id,voice);
  }
 }
 function settle(n=42){for(let k=0;k<n;k++)step();}
 function arm(){
  route(g,side,.06);settle();
  assert.ok(Math.hypot(g.state.hero.x-side.x,g.state.hero.z-side.z)<.07);
  return {tick:g.state.tick,x:g.state.hero.x,z:g.state.hero.z};
 }
 try{
  g.start();
  goSite(g,'chest');const locked=g.journey.crystals;
  step(input({edges:new Set(['interact'])}));
  assert.equal(g.journey.crystals,locked);assert.equal(foleys.size,0);
  const before=arm(),tied=art.present(g.state);
  assert.equal(tied.state,'tied');assert.equal(art.hinge.rotation.x,0);
  assert.ok(art.tied.visible&&art.seal.visible&&!art.slack.visible);

  goSite(g,'boss');button(g,'interact');fight(g);settle(46);
  route(g,WORLD.arena.reward,.38);button(g,'interact');button(g,'interact');
  assert.ok(g.journey.skills.includes('wind'));
  route(g,WORLD.arena.exit,.36);button(g,'interact');assert.equal(g.journey.region,'land');
  const stand=Array.from({length:16},(_,k)=>({
   x:fall.x+Math.sin(k*Math.PI/8),z:fall.z+Math.cos(k*Math.PI/8),
  })).find(p=>walkable(moss,p,.36,g.journey.flags));
  assert.ok(stand);route(g,stand,.10);
  const earned=g.journey.crystals;
  for(let strike=0;strike<8&&!g.journey.flags.includes('puzzle:'+moss);strike++){
   const h=g.state.hero,dx=fall.x-h.x,dz=fall.z-h.z,dist=Math.hypot(dx,dz)||1;
   step(input({x:dx/dist,z:dz/dist,edges:new Set(['attack']),heldAttack:true}));settle(35);
  }
  assert.ok(g.journey.flags.includes('puzzle:'+moss));
  const after=arm(),loose=art.present(g.state);
  assert.equal(loose.state,'untied-closed');assert.equal(art.hinge.rotation.x,0);
  assert.ok(!art.tied.visible&&!art.seal.visible&&art.slack.visible);
  assert.equal(g.journey.crystals,earned);assert.deepEqual([...foleys.values()],['chest_rope']);
  const opening=g.state.tick+1;
  assert.equal(g.state.context?.id,chest.id);
  step(input({edges:new Set(['interact'])}));settle();
  assert.equal(art.present(g.state).angle,MOSS_COVE_OPEN_RAD);
  assert.equal(g.journey.crystals,earned+7);
  assert.deepEqual([...foleys.values()],['chest_rope','chest_open']);
  step(input({edges:new Set(['interact'])}));settle();
  assert.equal(g.journey.crystals,earned+7);
  assert.deepEqual([...foleys.values()],['chest_rope','chest_open']);
  t.diagnostic(JSON.stringify({before,after,opening,locked,earned,paid:g.journey.crystals,foleys:[...foleys.values()]}));
 }finally{art.dispose();material.dispose();g.dispose();}
});
