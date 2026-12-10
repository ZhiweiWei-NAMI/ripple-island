import {Vector3} from 'three';
import {speciesPacks} from './speciesPacks.ts';
import {shellIndex,type ShellPack} from './shellIndex.generated.ts';
import {buildBindTemplate,type BindTopology,type Box} from './fieldBindTree.ts';
import {isAuthoredFieldTopology} from './creatures.ts';

type Template=ReturnType<typeof buildBindTemplate>;
const cache=new WeakMap<BindTopology,Template>();
function packFor(look:string,src:BindTopology){
  if(!Object.hasOwn(shellIndex,look)||!isAuthoredFieldTopology(look,src))return;
  const p=shellIndex[look],original=speciesPacks[look];
  // The offline build byte-checks every generated node against the current original.
  // In a dev session with newly replaced art, don't use an old-size/old-zlib-checksum pack.
  return p&&original?.length===p.bytes&&original.endsWith(p.tail)&&
    src.v.length===p.nv&&src.f.length===p.nf?p:undefined;
}
const digits=new Uint8Array(128);
for(const [i,c] of Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/').entries())digits[c.charCodeAt(0)]=i;
function byteAt(s:string,i:number){
  const r=i%3,p=((i-r)/3)*4+r;
  return (((digits[s.charCodeAt(p)]<<6)|digits[s.charCodeAt(p+1)])>>(4-2*r))&255;
}
const word=(s:string,i:number)=>((byteAt(s,2*i)<<24)|(byteAt(s,2*i+1)<<16))>>16;
function makeTemplate(src:BindTopology,pack:ShellPack):Template{
  const verts=new Array<Vector3>(src.v.length);
  // No whole-mesh decode, inflate, per-run sort, or new skin. Read the same box/leaf
  // as the authoring tree. A real leaf prepares only its <=8 triangles' original vertices.
  function read(s:string,at:number):Box{
    const min=[word(s,at)*.001,word(s,at+1)*.001,word(s,at+2)*.001];
    const max=[word(s,at+3)*.001,word(s,at+4)*.001,word(s,at+5)*.001];
    const tag=word(s,at+6),next=at+7;
    if(tag<0){
      // A sibling whose bounds reject the ray never even decodes face IDs or vertices.
      let leaf:number[]|undefined;
      return {min,max,get ids(){
        if(leaf)return leaf;leaf=[];
        for(let i=0;i< -tag;i++){
          const id=word(s,next+i);leaf.push(id);const f=src.f[id];
          for(let k=0;k<3;k++){const j=f[k];if(!verts[j]){const v=src.v[j];verts[j]=new Vector3(v[0]*.001,v[1]*.001,v[2]*.001);}}
        }
        return leaf;
      }};
    }
    let left:Box|undefined,right:Box|undefined;
    return {min,max,get a(){return left??=read(s,next)},get b(){return right??=read(s,next+tag)}};
  }
  // The two certified packs contain no mixed face: queries never need a mixed
  // vertex's first corner. Keep the exact original map available on request.
  let first:Template['first']|undefined;
  return {verts,idx:src.f,mixed:[],get first(){
    if(!first){first=new Int32Array(verts.length).fill(-1);
      for(let i=0;i<src.f.length;i++)for(let k=0;k<3;k++){const j=src.f[i][k];if(first[j]<0)first[j]=i*3+k;}}
    return first;
  },rigid:pack.groups.map(([j,s])=>({j,tree:read(s,0)}))};
}
/** Performance only. An unbaked, replaced, or blended original keeps the ordinary builder.
 * No warm-up, idle job, timer, network fetch, cloned rig, or simulation condition. */
export function fieldBindTemplate(look:string,src:BindTopology):Template{
  let t=cache.get(src);
  if(!t){const p=packFor(look,src);t=p?makeTemplate(src,p):buildBindTemplate(src);cache.set(src,t);}
  return t;
}
