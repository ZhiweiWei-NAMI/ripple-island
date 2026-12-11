import type {InkPoints} from './frame-ink';
import type {Feedback} from '../game/contract';
import type {SkillInk} from './skill-ink';
export const blades={ 'blade-wood':.080, 'blade-stone':.115 } as const;
export type BladeNib=keyof typeof blades;
export function coverNib(e:Feedback):BladeNib|undefined{
 if(e.kind!=='blade-cover'||e.source!=='hero'||e.sourceId!=='hero'||e.target!=='world')return;
 return e.targetId==='stump-south'?'blade-wood':(e.targetId==='slate-north'||e.targetId==='purple-fold-wall')?'blade-stone':undefined;
}
export function inkCoverNib(b:SkillInk,e:Feedback,age:number,points:InkPoints){
 const k=coverNib(e);if(!k||age<0||age>7)return;
 const n=Math.hypot(e.nx,e.nz);if(n<.8||!Number.isFinite(n+e.x+e.y+e.z))return;
 // 2mm from the physical surface along its measured OUTWARD normal (never toward a
 // camera). One small two-plane nick: no round hit burst, no HP or breaking signal.
 const nx=e.nx/n,nz=e.nz/n,dx=nz,dz=-nx,o=points.set(e.x+nx*.0025,e.y,e.z+nz*.0025),sign=(e.variant&1)?-1:1;
 const pt=(side:number,up:number,away:number)=>points.set(o.x+dx*side*sign+nx*away,o.y+up,o.z+dz*side*sign+nz*away);
 const f=Math.min(1,(8-age)/4),stone=k==='blade-stone',a=pt(-.072,-.036,0),c=pt(-.016,.014,.006),h=pt(.044,.056,.003),z=pt(.074,.077,.005);
 b.tri(a,c,z,stone?'#676e71':'#70594b',f*.93);b.tri(a,h,z,stone?'#d4d3b3':'#c3aa75',f*.91);
 if(age<4){const u=(age+.4)/4;const m=pt(.013+.027*u,.02+.013*u,.009+.027*u);b.tri(m,pt(.040+.021*u,.036+.024*u,.016+.051*u),pt(.036+.022*u,.022+.018*u,.012+.031*u),stone?'#c8c9ab':'#a68860',f*.86);}
}
export function cutTap(which:BladeNib,rate:number){const n=Math.ceil(blades[which]*rate),v=new Float32Array(n),stone=which==='blade-stone';let seed=stone?4007:912906,last=0;
 for(let i=0;i<n;i++){const t=i/rate;seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const noise=(seed>>>0)/2147483648-1,edge=noise-last;last=noise;
  const mode=(hz:number,d:number)=>Math.sin(Math.PI*2*hz*t)*Math.exp(-t/d);
  const p=stone?.29*mode(1221,.020)+.14*mode(1886,.011)+.057*mode(369,.008)+.035*edge*Math.exp(-t/.0036):
     .24*mode(289,.013)+.19*mode(698,.007)+.067*mode(1062,.004)+.092*edge*Math.exp(-t/.0051);
  v[i]=(1-Math.exp(-t/.0006))*p*Math.min(1,(n-i)/(rate*.009));}return{channels:[v],sampleRate:rate};}
