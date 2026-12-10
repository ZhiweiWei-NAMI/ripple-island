import type {Paper,Vec,Pt} from '../../scene/paperGeometry.ts';
import {ARCHIPELAGO,groundHeight} from '../world.ts';

// The playable E point is the standing point in front of the seat. The stone does
// not belong to the moving tide mesh. All offsets below are in world metres.
const site=ARCHIPELAGO['moon-shell'].sites.find(s=>s.kind==='rest')!;
export const fishingStone={x:site.x,z:site.z,y:groundHeight('moon-shell',site),top:.265,
  centerZ:-.424,hipsBack:.286,ankleZ:.014,ankleX:.144,
  // Hand-cut, convex upper rim, seen from above. This *is* the load-bearing top.
  rim:[[-.590,-.127],[-.496,-.209],[.462,-.209],[.588,-.136],[.601,.096],[.492,.180],[-.500,.180],[-.603,.098]] as Pt[]};
export type FishingApproach={x:number;z:number;yaw:number;fromX:number;fromZ:number;fromYaw:number;turn:number;strides:number;backBeats:number;backX:number;backZ:number};
export const fishingBeat=6; // simulation ticks per alternating short footfall
export const gatherTick=(a:FishingApproach)=>(a.strides+1)*fishingBeat;
/** Shared path for physics and IK. Ease only the ends; a planted shoe must not
 * suddenly inherit the high middle velocity of a full-arc smoothstep. */
export function fishingMark(a:FishingApproach,beat:number){
 const scale=(raw:number)=>{const t=Math.max(0,Math.min(1,raw)),w=.14,k=1-w;
   return t<w?t*t/(2*w*k):t>k?1-(1-t)**2/(2*w*k):(t-w/2)/k;};
 if(a.backBeats){
   if(beat<a.backBeats){const u=scale(beat/a.backBeats);return{x:a.fromX+(a.backX-a.fromX)*u,z:a.fromZ+(a.backZ-a.fromZ)*u,yaw:a.fromYaw};}
   const u=scale((beat-a.backBeats)/(a.strides-a.backBeats)),move=scale((u-.43)/.57);
   return{x:a.backX+(a.x-a.backX)*move,z:a.backZ+(a.z-a.backZ)*move,yaw:a.fromYaw+a.turn*u};
 }
 const u=scale(beat/a.strides);
 return {x:a.fromX+(a.x-a.fromX)*u,z:a.fromZ+(a.z-a.fromZ)*u,yaw:a.fromYaw+a.turn*u};
}
// A backless slab can be used from either shore-facing edge, or from a short end.
// Keep the original standing/E point for the whole open front. Entering behind the
// stone no longer sends the courier straight through the solid to that front point.
export function fishingApproach(p:{x:number;z:number;yaw:number}):FishingApproach{
 const s=fishingStone,u=p.x-s.x,v=p.z-s.z-s.centerZ,side=Math.sign(u);
 const seat=Math.abs(u)>.54&&Math.abs(v)<.32?{x:s.x+side*.83,z:s.z+s.centerZ,yaw:side*Math.PI/2}:
  v>=0?{x:s.x,z:s.z,yaw:0}:{x:s.x,z:s.z+2*s.centerZ,yaw:Math.PI};
 const turn=Math.atan2(Math.sin(seat.yaw-p.yaw),Math.cos(seat.yaw-p.yaw));
 // Bound BOTH support travel and the arc swept by a boot when turning in place.
 const nx=Math.sin(seat.yaw),nz=Math.cos(seat.yaw),along=(p.x-seat.x)*nx+(p.z-seat.z)*nz;
 // If facing into the lip from arm's length, take a short step BACK first.
 // Turn with the knees no longer beside the solid, then back onto the seat.
 const back=Math.abs(turn)>2.10||along<-.047?Math.max(0,.175-along):0;
 const backBeats=back>.015?Math.ceil(back/.135):0,backX=p.x+nx*back,backZ=p.z+nz*back;
 const strides=backBeats+Math.max(1,Math.ceil(Math.hypot(backX-seat.x,backZ-seat.z)/(backBeats?.094:.148)),Math.ceil(Math.abs(turn)/.79));
 return {...seat,fromX:p.x,fromZ:p.z,fromYaw:p.yaw,turn,strides,backBeats,backX,backZ};
}
export function overFishingStone(x:number,z:number){const s=fishingStone,a=s.rim;x-=s.x;z-=s.z+s.centerZ;for(let i=0;i<a.length;i++){const p=a[i],q=a[(i+1)%a.length];if((q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0])<-.000001)return false}return true;}

/** Low, backless, salt-worn granite: two broad splayed piers, cleft bedding,
 * a pale broken arris and just one fossil impression in the free left end. */
export function makeFishingStone(b:Paper,x:number,y:number,z:number){const s=fishingStone;z+=s.centerZ;
 const at=(u:number,h:number,v:number):Vec=>[x+u,y+h,z+v];
 const course=(loop:Pt[],base:number,top:number,sx:number,sz:number,tx:number,tz:number,ox:number,low:string[],dx=0)=>{const a=loop.map(([u,v])=>at(ox+u*sx,base,v*sz)),c=loop.map(([u,v])=>at(ox+dx+u*tx,top,v*tz));for(let i=0;i<a.length;i++){const j=(i+1)%a.length;b.quad(a[i],c[i],c[j],a[j],low[i%low.length]);}return c;};
 const feet:Pt[]=[[-.85,-.69],[-.60,-.98],[.70,-.98],[1,-.54],[.94,.67],[.59,.98],[-.68,.98],[-1,.60]];
 for(const side of [-1,1]){const u=side*.360;course(feet,.002,.045,.132,.146,.119,.134,u,['#738685','#82908a','#667f80']);course(feet,.045,.129,.119,.134,.091,.113,u,['#657e80','#879a96','#748b8a']);}
 const r=s.rim;b.surface(r.map(([u,v])=>at(u*.911,.120,v*.805)),'#738487');course(r,.120,.146,.911,.805,1.004,1.021,0,['#758886','#748786','#687f82','#859793']);
 course(r,.146,.231,1.004,1.021,1.026,1.051,0,['#889d9f','#90a4a3','#7e9698','#9badac','#8fa3a3','#95a9a8','#829a9a','#8da3a1']);
 const crown=course(r,.231,s.top,1.026,1.051,1,1,0,['#c4d2c9','#d6dccd','#bbc9c1','#e2dfcb','#c5cec0','#d1d7c7','#d6d9c9','#bccbc5']);
 const c=at(-.125,s.top,-.005),patina=['#b5c7c2','#bdcec6','#c6d1c8','#bfcfc7','#c1cec4','#b8cac4','#c4d0c7','#bfd0c8'];for(let i=0;i<crown.length;i++)b.tri(c,crown[(i+1)%crown.length],crown[i],patina[i]);
 // Quartz ribbon follows only the front cut edge; nothing is laid across the seating area.
 b.quad(at(-.46,.166,.1866),at(-.275,.185,.1872),at(-.271,.196,.1877),at(-.462,.176,.1873),'#dce0c8');
 b.tri(at(-.274,.185,.1874),at(-.108,.203,.1880),at(-.273,.196,.1879),'#d5ddc6');
 // Five rays in an old shell fossil, cut into the left free corner. A flush
 // print (not a second raised stool surface or a hovering prop).
 const fan=(u:number,v:number)=>at(-.451+u,s.top+.00035,-.007+v);
 b.surface([fan(-.079,-.027),fan(-.067,.029),fan(0,.067),fan(.074,.026),fan(.079,-.026),fan(.051,-.071),fan(-.041,-.076)],'#8ba09f');
 for(const [u,v] of [[-.060,-.025],[-.037,-.056],[0,-.060],[.039,-.052],[.059,-.021]])b.tri(fan(-.009,.043),fan(u+.007,v-.002),fan(u-.006,v),'#d5d9bf');
}
