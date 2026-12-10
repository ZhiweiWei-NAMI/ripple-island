import {Vector3} from 'three';
/** Immutable original bind data. Used by the ordinary builder and offline shell-index bake. */
export type BindTopology={v:number[][];f:number[][]};
export type Box={min:number[];max:number[];a?:Box;b?:Box;ids?:number[]};
export function buildBindTemplate(t:BindTopology){
 const verts=t.v.map(v=>new Vector3(v[0]*.001,v[1]*.001,v[2]*.001)),idx=t.f,indices=new Map<number,number[]>(),mixed:number[]=[],first=new Int32Array(t.v.length).fill(-1);
 for(let i=0;i<idx.length;i++){const f=idx[i],bones:number[]=[];for(let j=0;j<3;j++){const vi=f[j],v=t.v[vi];if(first[vi]<0)first[vi]=i*3+j;bones.push(v.length===4?v[3]:-1);}
  if(bones[0]>=0&&bones.every(n=>n===bones[0])){let arr=indices.get(bones[0]);if(!arr)indices.set(bones[0],arr=[]);arr.push(i);}else mixed.push(i);}
 function tree(ids:number[]):Box{const box:Box={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};for(const i of ids){const f=idx[i];for(let j=0;j<3;j++){const v=verts[f[j]];for(let k=0;k<3;k++){const c=v.getComponent(k);if(c<box.min[k])box.min[k]=c;if(c>box.max[k])box.max[k]=c;}}}
  if(ids.length<=8){box.ids=ids;return box;}const ext=box.max.map((v,i)=>v-box.min[i]),k=ext.indexOf(Math.max(...ext));
  const center=(id:number)=>{const f=idx[id];return verts[f[0]].getComponent(k)+verts[f[1]].getComponent(k)+verts[f[2]].getComponent(k);};
  ids.sort((i,j)=>center(i)-center(j));const mid=ids.length>>1;box.a=tree(ids.slice(0,mid));box.b=tree(ids.slice(mid));return box;}
 return {verts,idx,mixed,first,rigid:Array.from(indices,([j,ids])=>({j,tree:tree(ids)}))};
}
