import type {IslandId} from './contract.ts';
// The visible boxes are separated by genuine 14 mm seams; neither a route
// capsule nor a bounding disk describes this finite, square-ended floor.
export type XZ={x:number;z:number};
export const PLANK={bottom:.018,thickness:.058,width:1.24,pitch:.24,seam:.014} as const;
export const PLANK_TOP=PLANK.bottom+PLANK.thickness;
export function quayLayout(a:XZ,b:XZ){
 const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,n=Math.ceil(len/PLANK.pitch),spacing=len/n;
 const panels=Array.from({length:n+1},(_,i)=>({x:a.x+dx*(i/n),z:a.z+dz*(i/n)}));
 return {a,b,len,ux,uz,n,spacing,panels,yaw:Math.atan2(ux,uz),width:PLANK.width,depth:spacing-PLANK.seam,bottom:PLANK.bottom,top:PLANK_TOP};
}
export type Quay=ReturnType<typeof quayLayout>;
export function plankAt(q:Quay,x:number,z:number){
 const dx=x-q.a.x,dz=z-q.a.z,t=dx*q.ux+dz*q.uz,s=dx*q.uz-dz*q.ux,i=Math.round(t/q.spacing);
 return i>=0&&i<=q.n&&Math.abs(t-i*q.spacing)<=q.depth/2+1e-7&&Math.abs(s)<=q.width/2+1e-7;
}
export interface PierTimberPalette{
 readonly planks:readonly [string,string,string,string];
 readonly plankSide:string;
 readonly curbTop:string;
 readonly curbSide:string;
 readonly curbDeep:string;
 readonly foldCrease:string;
 readonly pilingBody:string;
 readonly pilingShade:string;
 readonly bollardCap:string;
}
export const PIER_TIMBER_PALETTES:Readonly<Record<IslandId,PierTimberPalette>>={
 'morning-moss':{
  planks:['#c8925c','#ba824d','#d39f68','#b17946'],
  plankSide:'#865938',
  curbTop:'#633e26',
  curbSide:'#4a2d1b',
  curbDeep:'#351f12',
  foldCrease:'#f2e7d3',
  pilingBody:'#4c2f1c',
  pilingShade:'#331e10',
  bollardCap:'#c9925b',
 },
 'moon-shell':{
  planks:['#d19e6a','#c38e5b','#dba976','#b98453'],
  plankSide:'#8e613e',
  curbTop:'#6c452b',
  curbSide:'#52331f',
  curbDeep:'#3b2314',
  foldCrease:'#f5ebda',
  pilingBody:'#553520',
  pilingShade:'#392213',
  bollardCap:'#d4a26d',
 },
 'purple-bell':{
  planks:['#b58560','#a77753','#c0916d','#9d6e4b'],
  plankSide:'#785038',
  curbTop:'#593928',
  curbSide:'#432a1d',
  curbDeep:'#2f1d14',
  foldCrease:'#efe6dc',
  pilingBody:'#472d20',
  pilingShade:'#2e1c13',
  bollardCap:'#bc8c67',
 },
 'red-maple':{
  planks:['#c48957','#b67b4b','#cf9563','#ad7243'],
  plankSide:'#845434',
  curbTop:'#623b24',
  curbSide:'#492b19',
  curbDeep:'#341e11',
  foldCrease:'#f3e6d4',
  pilingBody:'#4d2e1b',
  pilingShade:'#331d10',
  bollardCap:'#c88e5c',
 },
 'wind-lantern':{
  planks:['#cca06b','#be915d','#d6ab77','#b48754'],
  plankSide:'#8a603c',
  curbTop:'#68442a',
  curbSide:'#4e321e',
  curbDeep:'#382314',
  foldCrease:'#f4ead8',
  pilingBody:'#523420',
  pilingShade:'#372113',
  bollardCap:'#cfb37c',
 },
 'lighthouse-center':{
  planks:['#c99663','#bb8855','#d3a270','#b27f4e'],
  plankSide:'#885c3a',
  curbTop:'#664128',
  curbSide:'#4c301c',
  curbDeep:'#362113',
  foldCrease:'#f3e8d6',
  pilingBody:'#4f311d',
  pilingShade:'#351f11',
  bollardCap:'#cc9a67',
 },
};
export function pierTimberPalette(id:IslandId):PierTimberPalette{return PIER_TIMBER_PALETTES[id];}
export function pierSilhouetteLayout(q:Quay){
 const curbWidth=.068,curbOffset=q.width*.5+curbWidth*.5,curbBottom=-.018,curbTop=q.top-.003,curbSpan=q.len+q.depth;
 const midX=(q.a.x+q.b.x)*.5,midZ=(q.a.z+q.b.z)*.5;
 const flanks=([-1,1] as const).map(side=>({
  side,
  x:midX+q.uz*curbOffset*side,
  z:midZ-q.ux*curbOffset*side,
  creaseX:midX+q.uz*(curbOffset+curbWidth*.42)*side,
  creaseZ:midZ-q.ux*(curbOffset+curbWidth*.42)*side,
  width:curbWidth,
  bottom:curbBottom,
  top:curbTop,
  span:curbSpan,
 }));
 const toeDist=q.len+q.depth*.5+curbWidth*.45;
 const toe={
  x:q.a.x+q.ux*toeDist,
  z:q.a.z+q.uz*toeDist,
  width:q.width+curbWidth*2,
  depth:curbWidth*.9,
  bottom:curbBottom,
  top:curbTop,
 };
 const posts=([.12,.50,.86] as const).flatMap(t=>([-1,1] as const).map(side=>({
  t,
  side,
  x:q.a.x+(q.b.x-q.a.x)*t+q.uz*(curbOffset+.018)*side,
  z:q.a.z+(q.b.z-q.a.z)*t-q.ux*(curbOffset+.018)*side,
  bollard:t>.80,
  topY:t>.80?.36:.28,
 })));
 return {curbWidth,curbOffset,curbBottom,curbTop,curbSpan,flanks,toe,posts};
}
