import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Bone,BufferGeometry,Float32BufferAttribute,MeshBasicMaterial,Object3D,Scene,Skeleton,SkinnedMesh,Uint16BufferAttribute} from 'three';
import {a017Skin,trueRobeDamage,witness} from '../src/fx/a017-surface.ts';
import type {Feedback} from '../src/game/contract.ts';

const contact:Feedback={id:12,epoch:5,tick:24,kind:'hit',source:'hero',target:'boss',targetId:'sea-lantern',x:0,y:.72,z:0,nx:0,nz:1,variant:0,
  bladeActionId:2,bladeContactAge:7,bladeHilt:{x:0,y:.72,z:1},health:{owner:'sea-lantern',before:170,after:157}};
test('lantern shards require the committed steel receipt, same owner and a strictly lower HP',()=>{
 assert.equal(trueRobeDamage(contact),true);
 assert.equal(trueRobeDamage({...contact,kind:'interrupt'}),true);
 assert.equal(trueRobeDamage({...contact,health:undefined}),false);
 assert.equal(trueRobeDamage({...contact,bladeActionId:undefined}),false);
 assert.equal(trueRobeDamage({...contact,bladeHilt:undefined}),false);
 assert.equal(trueRobeDamage({...contact,bladeContactAge:5}),false);
 assert.equal(trueRobeDamage({...contact,z:-.80}),false);
 assert.equal(trueRobeDamage({...contact,nx:0,nz:0}),false);
 assert.equal(trueRobeDamage({...contact,targetId:'kite'}),false);
 assert.equal(trueRobeDamage({...contact,health:{owner:'kite',before:170,after:157}}),false);
 assert.equal(trueRobeDamage({...contact,health:{owner:'sea-lantern',before:170,after:170}}),false);
 for(const kind of ['swing','wind-contact','ember-contact','block','slam','whiff']as const)
  assert.equal(trueRobeDamage({...contact,kind}),false);
});
test('the launch witness is a real intersected triangle facing incoming steel, not a distant proxy',()=>{
 const scene=new Scene(),g=new BufferGeometry(),m=new MeshBasicMaterial();
 g.setAttribute('position',new Float32BufferAttribute([-.44,.35,0,.44,.35,0,0,1.14,0],3));
 g.setAttribute('skinIndex',new Uint16BufferAttribute(new Uint16Array(12),4));
 g.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
 const skin=new SkinnedMesh(g,m),bone=new Bone(),rig=new Skeleton([bone]);skin.name='moss.cast.sea-lantern.folded-and-bound';skin.userData.sourceRole='A017';
 skin.add(bone);skin.bind(rig);scene.add(skin);scene.updateMatrixWorld(true);
 const h=new Object3D(),e=new Object3D();h.position.set(0,.72,1);e.position.set(0,.72,-1);
 assert.equal(a017Skin(scene,contact),skin);
 const w=witness(skin,contact,h,e);assert.ok(w);
 assert.ok(Math.abs(w.b.x+w.b.y+w.b.z-1)<.00001);
 assert.deepEqual(w.ids,[0,1,2]);
 assert.equal(witness(skin,{...contact,z:.08},h,e),null);
 assert.equal(witness(skin,{...contact,x:.063},h,e),null);
 skin.userData.sourceRole='unverified';
 assert.equal(a017Skin(scene,contact),null);
 g.dispose();m.dispose();rig.dispose();
});
