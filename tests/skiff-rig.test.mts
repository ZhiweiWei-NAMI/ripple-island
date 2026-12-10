import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {skiffLug,splitFoam,setLug} from '../src/scene/skiffRig.ts';
const v=new T.Vector3();
function limits(m:T.Mesh){const box=new T.Box3();for(let i=0;i<m.geometry.getAttribute('position').count;i++){m.getVertexPosition(i,v);box.expandByPoint(v);}return box;}
test('one sheet really gathers from broad canvas into a narrow bundle: root, UV and topology stay put',()=>{
 const g=skiffLug(),m=new T.Mesh(g),n=g.getAttribute('position').count,pos=g.getAttribute('position').array.slice();
 let width=-1,height=-1,steps=0;let last:T.Box3|null=null,uuid=g.uuid;
 for(let q=0;q<=120;q++){setLug(m,q/120);const b=limits(m),d=b.getSize(v);assert(uuid===g.uuid&&n===g.getAttribute('position').count);assert(d.x>=width-1e-6&&d.y>=height-1e-6);
 if(last)assert(Math.abs(b.max.x-last.max.x)<.025&&Math.abs(b.max.y-last.max.y)<.027);if(q===0)assert(d.x<.18&&d.y<.8);if(q===120)assert(d.x>1&&d.y>1.30);steps+=Number(d.x>width+.001);width=d.x;height=d.y;last=b;}
 assert(steps>100);assert.deepEqual(g.getAttribute('position').array,pos);g.dispose();
});
test('the moving bow brush starts forward at the actual narrow bow then splits away on both sides, not two circles at the stern',()=>{
 const g=splitFoam(),m=new T.Mesh(g),v=new T.Vector3();for(const k of [0,.5,1]){m.morphTargetInfluences![0]=k;const b=limits(m);assert(b.max.z>.85&&b.min.z>-.52&&b.min.x>0&&b.max.x>.76);
 let head=false,side=false,up=false;for(let i=0;i<g.getAttribute('position').count;i++){m.getVertexPosition(i,v);head||=v.x<.14&&v.z>.85;side||=v.x>.57&&v.z<.45;up||=v.y>.12;}assert(head&&side&&up);}
 g.dispose();
});
