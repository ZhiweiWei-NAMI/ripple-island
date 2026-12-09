import {Vector3} from 'three';

/* Reusable ink recipes only. These functions neither discover targets nor authorize skills.
   Radii, heading, tick age, real charge count, live position and contact come from the
   simulation adapter. They reuse the main triangle stream; zero extra draw calls. */
export type FloorProbe=(x:number,z:number)=>number|null;type V=Vector3;type P=Readonly<{x:number;y:number;z:number}>;
export type SkillInk={tri:(a:V,b:V,c:V,color:string,opacity:number,ba?:number,ca?:number)=>void;quad:(a:V,b:V,c:V,d:V,color:string,opacity:number,end?:number)=>void};
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z),yAxis=v(0,1,0);
const sat=(x:number)=>Math.max(0,Math.min(1,x)),ease=(x:number)=>(x=sat(x),x*x*(3-2*x)),tau=Math.PI*2;
function stroke(b:SkillInk,a:V,z:V,wide:number,color:string,alpha:number,normal:V,end=alpha){
 const side=v().crossVectors(v().subVectors(z,a),normal);if(side.lengthSq()<.000001)return;side.setLength(wide*.5);
 b.quad(a.clone().add(side),a.clone().sub(side),z.clone().sub(side),z.clone().add(side),color,alpha,end);}
const local=(p:P,yaw:number,side:number,up:number,fwd:number)=>v(p.x+Math.cos(yaw)*side+Math.sin(yaw)*fwd,p.y+up,p.z-Math.sin(yaw)*side+Math.cos(yaw)*fwd);
const az=(p:P,a:number,r:number,y:number)=>v(p.x+Math.sin(a)*r,p.y+y,p.z+Math.cos(a)*r);
const peak=(age:number,hold:number,end:number)=>1-ease((age-hold)/(end-hold));
function leaf(b:SkillInk,p:V,x:V,y:V,size:number,nib:string,fold:string,alpha:number){
 const pt=(i:number,j:number)=>p.clone().addScaledVector(x,i*size).addScaledVector(y,j*size);
 // A five-lobed folded maple, not a radial spark. The dark seam faces the root.
 const edge=[[0,-.82],[-.21,-.39],[-.73,-.23],[-.48,-.07],[-.78,.26],[-.39,.22],[-.46,.60],[-.20,.43],[0,1.04],[.20,.43],[.46,.60],[.39,.22],[.78,.26],[.48,-.07],[.73,-.23],[.24,-.39]];
 for(let i=0;i<edge.length;i++){const a=edge[i],c=edge[(i+1)%edge.length];b.tri(pt(0,-.24),pt(a[0],a[1]),pt(c[0],c[1]),a[0]<0?fold:nib,alpha)}
}
export function windCut(b:SkillInk,origin:P,yaw:number,radius:number,half:number,age:number,low:boolean){
 if(age<0||age>13||!(radius>.01)||!(half>.01))return;
 const n=low?13:21,go=ease((age+.5)/8),alpha=peak(age,3,13),r=radius*(1-.034*go),minAngle=-half+go*half*.12,maxAngle=half;
 for(let j=0;j<n;j++){const u=j/n,w=(j+1)/n,a=yaw+minAngle+(maxAngle-minAngle)*u,c=yaw+minAngle+(maxAngle-minAngle)*w,pp=Math.sin(u*Math.PI)**.7,nn=Math.sin(w*Math.PI)**.7;
  // Pale leading cut with a blue-green reverse facet. Never fill the whole sector.
  const track=(a:number,k:number,q:number)=>az(origin,a,r-k*(.015+.14*q)*(1-.55*go),.05+.065*q);
  b.quad(track(a,0,pp),track(a,1,pp),track(c,1,nn),track(c,0,nn),'#55aeb6',alpha*(.28+.69*pp),alpha*(.28+.69*nn));
  b.quad(track(a,-.20,pp),track(a,.15,pp),track(c,.15,nn),track(c,-.20,nn),'#cce5dd',alpha*(.24+.66*pp),alpha*(.24+.66*nn));
  if(j>2&&j<n-3&&j%6<4)b.quad(track(a,1.23,pp),track(a,1.49,pp),track(c,1.49,nn),track(c,1.23,nn),'#417b83',alpha*pp*.52,alpha*nn*.52);}
}
// Surface is folded outward and partly transparent even edge-on. Held guard differs from
// a confirmed parry and never implies a reflection. Numerically zero opening draws nothing.
export function tideVeil(b:SkillInk,foot:P,yaw:number,open:number,low:boolean){
 open=sat(open);if(open<=.015)return;const n=low?5:7,alpha=ease(open),p={x:foot.x,y:foot.y,z:foot.z};
 let prev:{top:V,fold:V,base:V}|null=null;for(let j=0;j<=n;j++){const u=j/n,s=u*2-1,k=Math.sqrt(Math.max(0,1-s*s)),side=s*.36*open,front=.24+.30*k*open;
 const row={top:local(p,yaw,side,.77+open*(.23+.24*k),front-.043),fold:local(p,yaw,side,.81+.12*k,front+.037),base:local(p,yaw,side,.76-open*(.20+.17*k),front-.065)};
 if(prev){b.quad(prev.base,row.base,row.fold,prev.fold,'#72aaa7',alpha*.19);b.quad(prev.fold,row.fold,row.top,prev.top,j%2?'#add1c7':'#a1c9c1',alpha*.21);
  stroke(b,prev.top,row.top,.023,'#d2e6d8',alpha*.92,yAxis);stroke(b,prev.base,row.base,.014,'#65979c',alpha*.65,yAxis);}prev=row;}
}
function floorPt(p:P,ang:number,r:number,off:number,sample?:FloorProbe){const q=az(p,ang,r,off);if(sample){const h=sample(q.x,q.z);if(h===null)return null;q.y=h+off;}return q;}
export function shellShock(b:SkillInk,p:P,reach:number,age:number,low:boolean,sample?:FloorProbe){
 if(age<0||age>15||reach<=0)return;const alpha=peak(age,3,15),broad=ease((age+.5)/6),r=reach*(.36+.64*broad),seg=low?19:27;
 for(let i=0;i<seg;i++){const a=i/seg*tau,c=(i+.91)/seg*tau;if(i%7===3)continue;
  // Each facet actually hugs the sloping room mesh. Never "fix" a hidden crater by drawing through scenery.
  const w=(.074+.047*Math.sin((i+.25)/seg*Math.PI)**2)*(1-.30*broad);const u=floorPt(p,a,r,.040,sample),v=floorPt(p,a,r-w,.040,sample),y=floorPt(p,c,r-w,.040,sample),z=floorPt(p,c,r,.040,sample);if(!u||!v||!y||!z)continue;
  b.quad(u,v,y,z,'#61556b',alpha*.96);const aa=u.clone().lerp(v,.06),bb=u.clone().lerp(v,.40),cc=z.clone().lerp(y,.40),dd=z.clone().lerp(y,.06);
  b.quad(aa,bb,cc,dd,'#e8d8c2',alpha*.92);
  if(age<4&&i%5===0){const ua=floorPt(p,a,reach,.043,sample),ub=floorPt(p,a,reach-.19,.043,sample);if(ua&&ub)stroke(b,ua,ub,.045,'#b0a0b6',alpha*.92,yAxis);}}
}
export function splitMaterial(b:SkillInk,p:P,toward:V,up:V,normal:V,age:number){
 if(age<0||age>19)return;const f=peak(age,5,19),gap=.025+.20*ease((age+.5)/7);
 const o=v(p.x,p.y,p.z).addScaledVector(normal,.20),pt=(x:number,y:number)=>o.clone().addScaledVector(toward,x).addScaledVector(up,y);
 for(const k of [-1,1]){const at=(x:number,y:number)=>pt(x,k*(gap+y));const a=at(-.31,.008),c=at(-.10,-.046),d=at(.019,.017),e=at(.27,.025);
   b.quad(a,c,d,at(-.13,.071),k===1?'#715e79':'#a797aa',f);b.tri(c,d,e,'#5d5067',f);stroke(b,a,c,.022,'#d5c7be',f,normal);stroke(b,c,d,.020,'#ccbfbb',f,normal);}
}
export function emberCounter(b:SkillInk,point:P,cx:V,cy:V,count:number,phase:number){
 count=Math.floor(count);if(count<1||count>3)return;
 for(let i=0;i<count;i++){const t=i-1,rr=.12*t+.12*Math.sin(phase*.05+i),c=Math.cos(rr),s=Math.sin(rr);const o=v(point.x,point.y,point.z).addScaledVector(cx,t*.143).addScaledVector(cy,.018*(1-Math.abs(t)));
  leaf(b,o,cx.clone().multiplyScalar(c).addScaledVector(cy,s),cy.clone().multiplyScalar(c).addScaledVector(cx,-s),.075,'#b55e48','#e6a36b',.89);}
}
export function emberEcho(b:SkillInk,p:P,radius:number,age:number,low:boolean,sample?:FloorProbe){
 if(age<0||age>17||radius<=0)return;const f=peak(age,4,17),out=ease((age+.5)/6),r=radius*(.78+.22*out),n=low?21:33;
 for(let i=0;i<n;i++){const a=tau*i/n,c=tau*(i+.92)/n,lobe=(1+Math.cos(3*(a+c)*.5))*.5,w=.045+.093*lobe*(1-.45*out);
  const u=floorPt(p,a,r,.045,sample),v=floorPt(p,a,r-w,.045,sample),y=floorPt(p,c,r-w,.045,sample),z=floorPt(p,c,r,.045,sample);if(!u||!v||!y||!z)continue;
  b.quad(u,v,y,z,i%3===0?'#a74c43':'#b85a48',f*.95);
  if(lobe>.68)b.quad(u.clone().lerp(v,.13),u.clone().lerp(v,.35),z.clone().lerp(y,.35),z.clone().lerp(y,.13),'#e9ad79',f*.92);}
 for(let j=0;j<3;j++){const a=.3+j*tau/3,o=floorPt(p,a,r*(.59+.15*out),.061,sample);if(o)leaf(b,o,v(Math.cos(a),0,-Math.sin(a)),v(Math.sin(a),0,Math.cos(a)),.13,'#aa5747','#ce7b57',f*.85);}
}
// Only drawn when actual airborne gliding has yielded two different actor positions.
export function glideWake(b:SkillInk,rails:readonly (readonly V[])[],camN:V){
 for(let side=0;side<rails.length;side++){const rail=rails[side];if(rail.length<2)continue;
  for(let j=1;j<rail.length;j++){const a=rail[j-1],d=rail[j],age=j/rail.length,step=a.distanceToSquared(d);if(step<.0009||step>1.0)continue;
   stroke(b,a,d,.017+.014*age,side?'#c1bb9e':'#b7c7ba',.12*age,camN,.35*age);}}}

import type {SeaShot} from '../game/campaign-types';
export function liveShot(b:SkillInk,q:SeaShot,camX:V,camY:V,camN:V,low:boolean,crowded:boolean){
 const radius=Math.max(.045,q.radius),o=v(q.x,q.y,q.z),yaw=Math.atan2(q.vx,q.vz),friend=q.reflected||q.source==='hero',n=crowded?6:low?9:13;
 if(q.kind==='bubble'){
  const at=(a:number,r:number)=>o.clone().addScaledVector(camX,Math.cos(a)*r).addScaledVector(camY,Math.sin(a)*r);
  const edge=friend?'#659f9c':'#594f70',lip=friend?'#ebefd6':'#c1bcd3';
  for(let i=0;i<n;i++){const a=tau*i/n,c=tau*(i+1)/n;b.quad(at(a,radius),at(a,radius*.77),at(c,radius*.77),at(c,radius),edge,.98);
   if(!crowded){if(i<n*.51)b.quad(at(a,radius*.97),at(a,radius*.89),at(c,radius*.89),at(c,radius*.97),lip,.91);
    if(i<n*.64)b.tri(o,at(a,radius*.77),at(c,radius*.77),friend?'#9ecdc0':'#a09ab5',.27);}}
  if(!crowded){const p=o.clone().addScaledVector(camX,-.25*radius).addScaledVector(camY,.27*radius),d=p.clone().addScaledVector(camX,.28*radius).addScaledVector(camY,.17*radius);stroke(b,p,d,Math.max(.018,radius*.105),'#e6e4d6',.9,camN);}
 }else{
  const wave=q.kind==='wave',color=friend?'#99ccc3':wave?'#b198bd':'#a8c4b3',edge=friend?'#54898b':wave?'#6b5479':'#687e71';
  const shape=(u:number,j:number)=>local(o,yaw,radius*(2*u-1),Math.sin(Math.PI*u)*radius*(wave?.72:.18)+j*.018,radius*(Math.sin(Math.PI*u)*.54+.12-j*.30));
  for(let j=0;j<(crowded?1:2);j++){let a=shape(0,j);for(let i=1;i<=n;i++){const u=i/n,c=shape(u,j);stroke(b,a,c,radius*(j?.102:.21),edge,.95,yAxis);if(!crowded){stroke(b,a,c,radius*(j?.05:.083),color,.95,yAxis);}a=c;}}
 }
 if(friend&&!crowded){const d=v(q.vx,0,q.vz).normalize(),tail=o.clone().addScaledVector(d,-radius*.73);stroke(b,tail,tail.clone().addScaledVector(d,-radius*.88),radius*.19,'#b6d0bb',.68,camN);}
}
export function touchedWick(b:SkillInk,p:P,cx:V,cy:V,camN:V,age:number){
 if(age>14)return;const f=peak(age,4,14),k=ease((age+.5)/8),o=v(p.x,p.y,p.z).addScaledVector(camN,.12),pt=(x:number,y:number)=>o.clone().addScaledVector(cx,x).addScaledVector(cy,y+.16*k);
 b.quad(pt(-.109,-.060),pt(.087,-.065),pt(.10,.066),pt(-.043,.207),'#9d5148',f);b.tri(pt(-.054,-.038),pt(.053,-.043),pt(-.029,.13),'#e0a36f',f);stroke(b,pt(.037,.12),pt(.088,.199),.019,'#d9bfa2',f*.78,camN);
}
