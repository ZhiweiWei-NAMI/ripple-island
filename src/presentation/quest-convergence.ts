import {BufferGeometry,Float32BufferAttribute,Color} from 'three';
import {groundHeight,type WorldPoint as P} from '../islands/world.ts';
import type {IslandId} from '../islands/contract.ts';
import {HALO_RADIUS} from './quest-halo.ts';

const SECTIONS=8,ROWS=3,BASE=(SECTIONS+1)*ROWS,SPARKS=2;
const STOP=HALO_RADIUS*.84,RANGE=1.5;
type Span={a:P;x:number;z:number};
const d2=(a:P,b:P)=>(a.x-b.x)**2+(a.z-b.z)**2;
/** Only use the final, already visibility-certified segment. If its end is already
 * inside the ring, use the actual adjacent segment that enters it, never a shortcut
 * from an earlier turn. No path, no witness bead or no exterior segment: no strip. */
export function terminalGatherSpan(beads:readonly P[],tail:P|null,site:P):Span|null{
 if(!tail||!beads.length||beads.at(-1)!==tail||d2(tail,site)>RANGE*RANGE)return null;
 let a=tail,b=site;
 if(d2(a,site)<=STOP*STOP){
  let i=beads.length-2;while(i>=0&&d2(beads[i],site)<=STOP*STOP)i--;
  if(i<0)return null;a=beads[i];b=beads[i+1];
 }
 if(d2(a,site)>RANGE*RANGE)return null;
 const dx=b.x-a.x,dz=b.z-a.z,n=dx*dx+dz*dz,fx=a.x-site.x,fz=a.z-site.z;
 if(n<1e-9)return null;
 const dot=fx*dx+fz*dz,disc=dot*dot-n*(fx*fx+fz*fz-STOP*STOP);
 if(disc<0)return null;
 const t=(-dot-Math.sqrt(disc))/n;
 if(t<0||t>1||t*t*n<.0016)return null;
 return {a,x:a.x+dx*t,z:a.z+dz*t};
}

/** One draw for a small taper and two travelling paper glints. The strip remains
 * physically attached at both ends even between glints and with reduced motion. */
export function makeGatherInk(){
 const geometry=new BufferGeometry(),data=new Float32BufferAttribute(new Float32Array((BASE+SPARKS*5)*3),3);
 const colors=new Float32BufferAttribute(new Float32Array(data.count*3),3),indices:number[]=[],ys=new Float64Array(SECTIONS+1);
 const edge=new Color('#4a6e5b'),core=new Color('#e4d596'),rim=new Color('#acaa74'),bright=new Color('#fff0a6');
 const put=(i:number,c:Color)=>colors.setXYZ(i,c.r,c.g,c.b);
 for(let i=0;i<=SECTIONS;i++){
  const k=i*ROWS;put(k,edge);put(k+1,core);put(k+2,rim);
  if(i<SECTIONS)indices.push(k,k+3,k+1,k+1,k+3,k+4,k+1,k+4,k+2,k+2,k+4,k+5);
 }
 for(let s=0;s<SPARKS;s++){
  const k=BASE+s*5;put(k,bright);for(let h=1;h<=4;h++)put(k+h,h===3?core:rim);
  indices.push(k,k+1,k+2,k,k+2,k+3,k,k+3,k+4,k,k+4,k+1);
 }
 geometry.setAttribute('position',data);geometry.setAttribute('color',colors);geometry.setIndex(indices);
 let lastIsland:IslandId|null=null,ax=NaN,az=NaN,ex=NaN,ez=NaN,lastPhase=NaN;
 return {geometry,update(island:IslandId,points:readonly P[],tail:P,site:P,tick:number,reduced:boolean){
  const span=terminalGatherSpan(points,tail,site);if(!span)return false;
  const moved=island!==lastIsland||span.a.x!==ax||span.a.z!==az||span.x!==ex||span.z!==ez;
  if(moved){ax=span.a.x;az=span.a.z;ex=span.x;ez=span.z;lastIsland=island;}
  const dx=ex-ax,dz=ez-az,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,nx=-uz,nz=ux;
  if(moved)for(let i=0;i<=SECTIONS;i++){
   const t=i/SECTIONS,k=i*ROWS,x=ax+dx*t,z=az+dz*t,half=.059-.032*t;
   const y=ys[i]=groundHeight(island,{x,z})+.031;
   data.setXYZ(k,x+nx*half,y,z+nz*half);data.setXYZ(k+1,x,y+.003,z);data.setXYZ(k+2,x-nx*half,y,z-nz*half);
  }
  // Static reduced-motion state has a deliberately different phase key so a live
  // preference toggle changes immediately; repeated stationary frames upload nothing.
  const phase=reduced?-1:((tick%34)+34)%34;
  if(moved||phase!==lastPhase){
   lastPhase=phase;
   for(let s=0;s<SPARKS;s++){
    const t=reduced?(s?.73:.30):((phase/34)+s*.5)%1,k=BASE+s*5,x=ax+dx*t,z=az+dz*t;
    const u=t*SECTIONS,i=Math.min(SECTIONS-1,Math.floor(u)),y=ys[i]+(ys[i+1]-ys[i])*(u-i)+.015;
    const fade=reduced?1:Math.min(1,t/.12,(1-t)/.18),width=(.056-.019*t)*fade,length=Math.min(.079,len*.14)*fade;
    // +normal, +forward, -normal, -forward is wound towards the sky in XZ.
    data.setXYZ(k,x,y+.007,z);data.setXYZ(k+1,x+nx*width,y,z+nz*width);
    data.setXYZ(k+2,x+ux*length,y,z+uz*length);data.setXYZ(k+3,x-nx*width,y,z-nz*width);
    data.setXYZ(k+4,x-ux*length,y,z-uz*length);
   }
   data.needsUpdate=true;
  }
  return true;
 }};
}
