import type {InkPoints} from './frame-ink.ts';
import type {Feedback} from '../game/contract.ts';
import type {SkillInk} from './skill-ink.ts';

export const blades={ 'blade-wood':.080, 'blade-stone':.115, 'blade-fold':.142 } as const;
export type BladeNib=keyof typeof blades;
export function isBladeNib(kind:string):kind is BladeNib{
 return kind==='blade-wood'||kind==='blade-stone'||kind==='blade-fold';
}
export function coverNib(e:Feedback):BladeNib|undefined{
 if(e.kind!=='blade-cover'||e.source!=='hero'||e.sourceId!=='hero'||e.target!=='world')return;
 return e.targetId==='stump-south'?'blade-wood':e.targetId==='slate-north'?'blade-stone':e.targetId==='purple-fold-wall'?'blade-fold':undefined;
}
export function inkCoverNib(b:SkillInk,e:Feedback,age:number,points:InkPoints){
 const k=coverNib(e);if(!k||age<0||age>(k==='blade-fold'?11:7))return;
 const n=Math.hypot(e.nx,e.nz);if(n<.8||!Number.isFinite(n+e.x+e.y+e.z))return;
 // 2.5mm from the physical surface along its measured OUTWARD normal (never toward a
 // camera). One small two-plane nick + dry chalk-paper dust puff on fold wall: no round hit burst or breaking signal.
 const nx=e.nx/n,nz=e.nz/n,dx=nz,dz=-nx,o=points.set(e.x+nx*.0025,e.y,e.z+nz*.0025),sign=(e.variant&1)?-1:1;
 const pt=(side:number,up:number,away:number)=>points.set(o.x+dx*side*sign+nx*away,o.y+up,o.z+dz*side*sign+nz*away);
 if(k==='blade-fold'){
  const span=12,f=Math.min(1,(span-age)/5);
  const a=pt(-.082,-.038,.002),c=pt(-.018,.016,.009),h=pt(.048,.062,.005),z=pt(.084,.082,.007);
  b.tri(a,c,z,'#8c8276',f*.94);b.tri(a,h,z,'#efe5d4',f*.92);
  const u=Math.min(1,(age+.5)/10),lift=.018+.056*u,out=.014+.096*u;
  for(let i=-1;i<=1;i++){
   const lat=i*(.052+.064*u),up=lift+(i===0?.028:.006)-.018*u*u,aw=out*(i===0?1.12:.86);
   const r=.026*(1-.42*u),col=i===0?'#f4ecdd':i<0?'#d8cfc1':'#bcb3a6';
   b.tri(pt(lat-r,up-.014,aw),pt(lat+r,up+.018,aw+.012),pt(lat+.006,up+.032,aw-.008),col,f*.88);
  }
  return;
 }
 const f=Math.min(1,(8-age)/4),stone=k==='blade-stone',a=pt(-.072,-.036,0),c=pt(-.016,.014,.006),h=pt(.044,.056,.003),z=pt(.074,.077,.005);
 b.tri(a,c,z,stone?'#676e71':'#70594b',f*.93);b.tri(a,h,z,stone?'#d4d3b3':'#c3aa75',f*.91);
 if(age<4){const u=(age+.4)/4;const m=pt(.013+.027*u,.02+.013*u,.009+.027*u);b.tri(m,pt(.040+.021*u,.036+.024*u,.016+.051*u),pt(.036+.022*u,.022+.018*u,.012+.031*u),stone?'#c8c9ab':'#a68860',f*.86);}
}
export function cutTap(which:BladeNib,rate:number){
 const n=Math.ceil(blades[which]*rate),v=new Float32Array(n);
 let seed=which==='blade-fold'?73189:(which==='blade-stone'?4007:912906),last=0,low=0,ph=0;
 for(let i=0;i<n;i++){
  const t=i/rate;seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const noise=(seed>>>0)/2147483648-1,edge=noise-last;last=noise;low+=.14*(noise-low);
  const mode=(hz:number,d:number)=>Math.sin(Math.PI*2*hz*t)*Math.exp(-t/d);
  let p:number;
  if(which==='blade-fold'){
   // Muffled thick-paperboard thud + dull blade rebound and dry dust puff; zero crack/bell chime.
   ph+=Math.PI*2*(76+72*Math.exp(-t/.019))/rate;
   const thud=.44*Math.sin(ph)*Math.exp(-t/.038)+.21*mode(246,.021)+.11*mode(438,.011);
   const dust=.22*(noise-low)*Math.exp(-t/.016)+.08*low*Math.exp(-t/.045);
   p=thud+dust;
  }else if(which==='blade-stone'){
   p=.29*mode(1221,.020)+.14*mode(1886,.011)+.057*mode(369,.008)+.035*edge*Math.exp(-t/.0036);
  }else{
   p=.24*mode(289,.013)+.19*mode(698,.007)+.067*mode(1062,.004)+.092*edge*Math.exp(-t/.0051);
  }
  v[i]=(1-Math.exp(-t/.0008))*p*Math.min(1,(n-i)/(rate*.011));
 }
 return{channels:[v],sampleRate:rate};
}
