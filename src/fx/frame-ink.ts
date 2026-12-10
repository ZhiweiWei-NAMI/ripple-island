import { Color, Vector3, type BufferAttribute } from 'three';

type P=Readonly<{x:number;y:number;z:number}>;
export type SkillInk={
 tri(a:Vector3,b:Vector3,c:Vector3,color:string,opacity:number,ba?:number,ca?:number):void;
 quad(a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:string,opacity:number,end?:number):void;
};

/** Scene-owned temporary points. Ink copies their coordinates synchronously;
 * persistent histories, marks and event payloads never own these slots.
 * Callers reset at each independent primitive, or rewind to only free its locals.
 * A capacity mistake fails visibly instead of wrapping and corrupting a live point. */
export function makeInkPoints(capacity:number){
 const points=Array.from({length:capacity},()=>new Vector3());
 let used=0;
 const take=()=>points[used++];
 return {
  set(x=0,y=0,z=0){return take().set(x,y,z);},
  copy(p:P){return take().copy(p);},
  mark(){return used;},
  rewind(to=0){used=to;},
 };
}
export type InkPoints=ReturnType<typeof makeInkPoints>;

/** Six vectors for all synchronous strokes. Preserve the original, distinct
 * collapsed-beam fallback and degenerate brush rejection. */
export function makeInkLines(){
 const delta=new Vector3(),side=new Vector3(),A=new Vector3(),B=new Vector3(),C=new Vector3(),D=new Vector3();
 function line(ink:SkillInk,a:Vector3,z:Vector3,width:number,color:string,alpha:number,normal:Vector3,end:number,allowFlat:boolean){
  side.crossVectors(delta.subVectors(z,a),normal);
  if(side.lengthSq()<(allowFlat?1e-8:.000001)){if(!allowFlat)return;side.set(width,0,0);}
  else side.setLength(width*.5);
  ink.quad(A.copy(a).add(side),B.copy(a).sub(side),C.copy(z).sub(side),D.copy(z).add(side),color,alpha,end);
 }
 return {
  beam(ink:SkillInk,a:Vector3,z:Vector3,width:number,color:string,alpha:number,normal:Vector3,end=alpha){
   line(ink,a,z,width,color,alpha,normal,end,true);
  },
  stroke(ink:SkillInk,a:Vector3,z:Vector3,width:number,color:string,alpha:number,normal:Vector3,end=alpha){
   line(ink,a,z,width,color,alpha,normal,end,false);
  },
 };
}
export type InkStroke=ReturnType<typeof makeInkLines>['stroke'];

/** Fixed hue cache and a borrowed Color; callers immediately copy components
 * into a buffer. Uncached or future colors still don't allocate a Color. */
export function makeInkPalette(capacity=256){
 const color=new Color(),channels=new Float64Array(capacity*3),offsets=new Map<string,number>();
 let last:string|undefined;
 return (key:string)=>{
  if(last===key)return color;last=key;
  const index=offsets.get(key);
  if(index!==undefined){
   color.r=channels[index];color.g=channels[index+1];color.b=channels[index+2];
  }else{
   color.set(key);
   if(offsets.size<capacity){
    const i=offsets.size*3;offsets.set(key,i);
    channels[i]=color.r;channels[i+1]=color.g;channels[i+2]=color.b;
   }
  }
  return color;
 };
}

/** Same Three partial upload, with the range record created only once. Three
 * may clear updateRanges after an upload; retain the record, not that array. */
export function writeInkRange(attribute:BufferAttribute){
 const record={start:0,count:0};
 return (count:number)=>{
  record.start=0;record.count=count;attribute.updateRanges[0]=record;attribute.updateRanges.length=1;
  attribute.needsUpdate=true;
 };
}
