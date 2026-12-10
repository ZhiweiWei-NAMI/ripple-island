import {Vector3} from 'three';
import type {Feedback} from '../game/contract';
import type {SkillInk} from './frame-ink';
import {isSeaRingCatch} from '../scene/thermalLift.ts';

const gold='#f6c454',white='#fff4dc',fold='#ac733d';
const clamp=(u:number)=>Math.max(0,Math.min(1,u));
const smooth=(u:number)=>(u=clamp(u),u*u*(3-2*u));

/** A gust breaks into two rolled paper edges at the real contact, below the
 * boots. The centre is cut out; no additive sprite, burst emitter or flash.
 * Eight scratch corners write directly into the shared, depth-tested batch. */
export function createThermalPaper(){
 const p=Array.from({length:8},()=>new Vector3()),anchor=new Vector3(),across=new Vector3(),up=new Vector3();
 const cuts=[-1.16,-.79,-.40,-.055,.34,.72,1.12].map((a,i)=>({
  c:Math.cos(a),s:Math.sin(a),w:.19*Math.sin(Math.PI*i/6)**.70,
 }));
 const point=(i:number,x:number,y:number)=>p[i].copy(anchor).addScaledVector(across,x).addScaledVector(up,y);
 function edge(idx:number,slot:number,side:number,rx:number,ry:number,cy:number){
  const {c,s,w}=cuts[idx],x=side*rx*c,y=cy+ry*s+(side<0?.035*c:0);
  point(slot,x,y);
  point(slot+1,x-side*c*w*.43,y-s*w*.43);
  point(slot+2,x-side*c*w,y-s*w-.015);
  point(slot+3,x-side*c*w*1.32,y-s*w*1.32-.022);
 }
 const tipHeights=[.32,-.47];
 return function draw(ink:SkillInk,e:Feedback,age:number,X:Vector3,Y:Vector3,N:Vector3,quiet=false){
  if(!isSeaRingCatch(e)||age<0||age>=20)return;
  const q=clamp(age/18),expand=q*(2-q),fade=1-smooth((age-8)/12);
  const rx=.91+(quiet?.53:1.10)*expand,ry=.36+(quiet?.12:.24)*expand;
  anchor.set(e.x,e.y,e.z).addScaledVector(N,-.18);across.copy(X);up.copy(Y);
  const cy=-.245+.10*expand;
  for(let side=-1;side<=1;side+=2){
   // Three parallel cuts describe the dark reverse fold, ochre paper face and ivory lip.
   // Both ends taper to torn points; facing left/right leaves the eyes and hands clear.
   for(let j=0;j<cuts.length-1;j++){
    edge(j,0,side,rx,ry,cy);edge(j+1,4,side,rx,ry,cy);
    ink.quad(p[0],p[4],p[5],p[1],white,fade);
    ink.quad(p[1],p[5],p[6],p[2],gold,fade);
    ink.quad(p[2],p[6],p[7],p[3],fold,fade*.89);
   }
   const n=quiet?1:2;
   for(let i=0;i<n;i++){
    const h=tipHeights[i],x=side*(rx+.095+(quiet?.06:.20)*expand+(i?.055:0));
    const y=cy+ry*h+(i?-.10:.17)*expand;
    // Each of the four detached diamonds is two faces of the same folded sheet.
    const tail=point(0,x-side*.092,y-.025),crest=point(1,x+side*.035,y+.077),
     nose=point(2,x+side*(.148+.06*expand),y+.071),keel=point(3,x+side*.015,y-.045);
    ink.tri(tail,crest,nose,white,fade*.96);
    ink.tri(tail,nose,keel,gold,fade);
   }
  }
 };
}
