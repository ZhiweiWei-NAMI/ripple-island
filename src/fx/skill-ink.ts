import type {Vector3} from 'three';
import type {Feedback} from '../game/contract.ts';
import type {SeaShot} from '../game/campaign-types';
import {isMapleGoldGust,mapleGoldGustArc,MAPLE_GOLD_GUST_BLADE} from '../game/maple-gold-gust.ts';
import {makeInkPoints,type InkStroke,type SkillInk} from './frame-ink.ts';
import {lanternGust,LANTERN_GUST_EDGE} from './lantern-gust-ink.ts';
export type {SkillInk} from './frame-ink.ts';

/* Reusable ink recipes only. These functions neither discover targets nor authorize skills.
   Radii, heading, tick age, real charge count, live position and contact come from the
   simulation adapter. They reuse the main triangle stream; zero extra draw calls. */
export type FloorProbe=(x:number,z:number)=>number|null;type V=Vector3;type P=Readonly<{x:number;y:number;z:number}>;
const signs=[-1,1] as const;
const CRAB_RETURN_BLUE='#347cbb',CRAB_RETURN_GOLD='#ffd77d';
// Moon's arena only emits this HP receipt for the Crab King's returned shot.
export function crabReturnContact(e:Feedback,island:string|undefined,region:string|undefined){
 return island==='moon-shell'&&region==='arena'&&e.kind==='reflect-contact'&&
  e.source==='hero'&&e.target==='boss'&&e.targetId==='crab-king'&&
  (!e.sourceId||e.sourceId==='crab-king')&&e.health?.owner==='crab-king'&&
  e.health.before>e.health.after&&e.crabBubbleReturnId!==undefined;
}

/** Only adjacent recorded endpoints: a longer path is not reconstructed from a guess. */
export function crabReturnOrigin(hit:Feedback,events:readonly Feedback[]){
 if(hit.crabBubbleReturnId===undefined||!crabReturnContact(hit,'moon-shell','arena'))return;
 return events.find(e=>e.epoch===hit.epoch&&e.id<hit.id&&e.tick===hit.tick-1&&
  e.kind==='reflect'&&e.source==='hero'&&e.target==='boss'&&e.crabBubbleReturnId===hit.crabBubbleReturnId);
}
export function createSkillInk(stroke:InkStroke){
 // One independent bank per scene. The longest guard packet keeps fewer
 // than 24 named points; a shot rewinds at each ring segment.
 const work=makeInkPoints(32),{set:v,copy}=work;
 const ground=makeInkPoints(1),yAxis=ground.set(0,1,0);
 const edge:V[]=new Array(5),inside:V[]=new Array(5);
const sat=(x:number)=>Math.max(0,Math.min(1,x)),ease=(x:number)=>(x=sat(x),x*x*(3-2*x)),tau=Math.PI*2;
const local=(p:P,yaw:number,side:number,up:number,fwd:number)=>v(p.x+Math.cos(yaw)*side+Math.sin(yaw)*fwd,p.y+up,p.z-Math.sin(yaw)*side+Math.cos(yaw)*fwd);
const peak=(age:number,hold:number,end:number)=>1-ease((age-hold)/(end-hold));
// Triggered only by a landed wind-contact. This crease appears on the contacted
// character, never just because the release overlaps its screen silhouette.
function pluckedCut(b:SkillInk,p:P,cx:V,cy:V,normal:V,age:number,direction:P){
 if(age<0||age>=14)return;work.rewind();const f=peak(age,3,14),motion=ease((age+.6)/9),g=v(direction.x,0,direction.z);
 const dir=copy(cx).multiplyScalar(g.dot(cx)).addScaledVector(cy,g.dot(cy));if(dir.lengthSq()<.01)dir.copy(cx);dir.normalize();
 const side=v().crossVectors(normal,dir).normalize(),o=v(p.x,p.y,p.z).addScaledVector(normal,.24);
 const at=(x:number,y:number,sign:number)=>copy(o).addScaledVector(dir,x+.09*motion).addScaledVector(side,y*sign);
 const saved=work.mark();
 for(const sign of signs){
  work.rewind(saved);
  const I=at(-.07,.03,sign),P=at(.10,.112,sign),Z=at(.31+.13*motion,.24+.07*motion,sign),K=at(.095,.057,sign);
  b.quad(I,P,Z,K,'#144b57',f);b.tri(at(-.036,.036,sign),at(.125,.102,sign),at(.294+.10*motion,.216+.07*motion,sign),'#fbefb5',f);
 }
}
// Local pressure on the *defender*. This is the near lip of the same folded sheet as
// the courier’s shield, not an icon hovering on the enemy. Every vertex is in physical shield
// depth. Camera is used ONLY to choose which side of the sheet is visible, never to
// translate a hit towards the lens. The field's normal opaque scene depth hides it.
function heldGuardLip(b:SkillInk,foot:P,yaw:number,grips:readonly (P|null)[],towardEye:P,age:number,point:P){
 if(age< -1||age>13)return;work.rewind();const ready=age===-1;
 const fx=Math.sin(yaw),fz=Math.cos(yaw),sx=Math.cos(yaw),sz=-Math.sin(yaw);
 const nj=towardEye.x*sx+towardEye.z*sz,side=nj<0?-1:1;
 // One actual defending palm is the strap. Limit the fitted sheet offset; a foreign
 // replacement animation must not let it drift or leap to the enemy collider.
 let hand:P|null=null,depth=-Infinity;
 for(const q of grips){if(!q)continue;const d=(q.x-foot.x)*towardEye.x+(q.z-foot.z)*towardEye.z;
  if(d>depth){hand=q;depth=d}}
 const fe=hand?Math.max(-.065,Math.min(.065,(hand.x-foot.x)*fx+(hand.z-foot.z)*fz-.285)):0,
  sd=hand?Math.max(-.045,Math.min(.045,(hand.x-foot.x)*sx+(hand.z-foot.z)*sz-side*.245)):0,
  ud=hand?Math.max(-.10,Math.min(.10,hand.y-(foot.y+.90))):0;
 const q=v(foot.x+fx*fe+sx*sd,foot.y+ud,foot.z+fz*fe+sz*sd);
 const press=ready?0:ease((age+.64)/2.9)*(1-ease((age-4.4)/7.5)),fade=ready?.64:.64+.36*(1-ease((age-7.6)/5.3));
 const impactSide=(point.x-foot.x)*sx+(point.z-foot.z)*sz;
 const high=Math.max(-.075,Math.min(.075,(point.y-foot.y-.77)*.16));
 const map=(u:number,h:number,f:number)=>local(q,yaw,side*u,h+high,f);
 // Three fixed folds make a broad, recognizably *closed* compressed buckler edge.
 // The load travels BACK to the grip, never out into the cyan perfect-parry fork.
 const top=map(.29,1.145,.175),upper=map(.387,1.043,.152-.055*press),
  notch=map(.430+.025*press,.912,.145-.108*press),low=map(.370,.782,.142-.071*press),
  toe=map(.299,.676,.151-.022*press),strap=map(.228,.883,.178);
 inside[0]=map(.203,1.151,.265);inside[1]=map(.263,1.045,.255-.077*press);
 inside[2]=map(.302,.911,.267-.128*press);inside[3]=map(.251,.791,.246-.080*press);inside[4]=map(.208,.686,.226-.022*press);
 edge[0]=top;edge[1]=upper;edge[2]=notch;edge[3]=low;edge[4]=toe;
 const nearNormal=v(sx*side*.78+fx*.22,.19,sz*side*.78+fz*.22).normalize(),F=fade*(.87+.11*press);
 const ink='#314741',paper='#d3c498',fold='#928d6b',seam='#e1d5aa';
 // A real return panel folds 75° BACK around the camera-side knuckle. Without it a
 // shield seen from either flank is a <3px sliver at the bell. Back corners remain
 // on the hero's own shoulder side of the contact and still pass normal depth.
 const rearTop=map(.342,1.055,-.115+.035*press),rearMid=map(.408+.034*press,.916,-.151+.054*press),rearToe=map(.339,.750,-.067+.024*press);
 b.quad(top,upper,rearMid,rearTop,'#a2a080',F);b.tri(upper,notch,rearMid,paper,F);
 b.quad(rearMid,notch,low,rearToe,'#b4b08b',F);b.tri(rearToe,low,toe,'#9a9678',F);
 const nearFace=v(sx*side,.10,sz*side).normalize();
 let a=top;
 for(let i=0;i<4;i++){
  const z=i===0?rearTop:i===1?rearMid:i===2?rearToe:toe;
  stroke(b,a,z,.066,ink,F,nearFace);stroke(b,a,z,.025,seam,F*.96,nearFace);a=z;
 }
 const spine=map(.446+.027*press,.908,-.020+.006*press);
 stroke(b,upper,spine,.057,ink,F,nearFace);stroke(b,spine,low,.054,ink,F,nearFace);
 stroke(b,rearTop,spine,.030,seam,F*.96,nearFace);stroke(b,spine,rearToe,.028,'#e0c99b',F*.94,nearFace);
 for(let i=0;i<4;i++)b.quad(edge[i],edge[i+1],inside[i+1],inside[i],i%2?paper:fold,F);
 b.tri(inside[1],inside[2],strap,'#777c62',F);b.tri(inside[2],inside[3],strap,'#bdb18c',F);
 for(let i=0;i<4;i++){stroke(b,edge[i],edge[i+1],.058,ink,F,nearNormal);stroke(b,edge[i],edge[i+1],.022,seam,F,nearNormal);}
 // Two pressed paper ridges, never a hit star. The converging notch shifts 9–13cm
 // towards the physical elbow then opens back to its original position.
 for(let i=0;i<4;i++)stroke(b,inside[i],inside[i+1],.032,ink,F*.93,nearNormal);
 stroke(b,inside[1],notch,.036,ink,F,nearNormal);stroke(b,notch,inside[3],.031,seam,F,nearNormal);
 // A tiny crease at the ACTUAL low or off-centre intercepted shot is separate from
 // the on-body load response. It stays in world depth, and is absent after four ticks.
 if(!ready&&age<4.1&&Math.abs(impactSide)<.65){const hit=v(point.x,point.y,point.z),A=copy(hit).add(v(-sx*.048,.042,-sz*.048)),Z=copy(hit).add(v(sx*.066,.012,sz*.066));stroke(b,A,Z,.023,fold,(1-age/4.15)*.83,nearNormal);}
}
function splitMaterial(b:SkillInk,p:P,toward:V,up:V,normal:V,age:number){
 if(age<0||age>19)return;work.rewind();const f=peak(age,5,19),gap=.025+.20*ease((age+.5)/7);
 const o=v(p.x,p.y,p.z).addScaledVector(normal,.20),at=(x:number,y:number,k:number)=>copy(o).addScaledVector(toward,x).addScaledVector(up,k*(gap+y));
 const saved=work.mark();
 for(const k of signs){work.rewind(saved);const a=at(-.31,.008,k),c=at(-.10,-.046,k),d=at(.019,.017,k),e=at(.27,.025,k);
   b.quad(a,c,d,at(-.13,.071,k),k===1?'#715e79':'#a797aa',f);b.tri(c,d,e,'#5d5067',f);stroke(b,a,c,.022,'#d5c7be',f,normal);stroke(b,c,d,.020,'#ccbfbb',f,normal);}
}
// Only drawn when actual airborne gliding has yielded two different actor positions.
function glideWake(b:SkillInk,rails:readonly (readonly V[])[],camN:V){
 for(let side=0;side<rails.length;side++){const rail=rails[side];if(rail.length<2)continue;
  for(let j=1;j<rail.length;j++){const a=rail[j-1],d=rail[j],age=j/rail.length,step=a.distanceToSquared(d);if(step<.0009||step>1.0)continue;
   stroke(b,a,d,.017+.014*age,side?'#c1bb9e':'#b7c7ba',.12*age,camN,.35*age);}}}

function billboard(o:V,X:V,Y:V,a:number,r:number){
 return copy(o).addScaledVector(X,Math.cos(a)*r).addScaledVector(Y,Math.sin(a)*r);
}
function liveShot(b:SkillInk,q:SeaShot,camX:V,camY:V,camN:V,low:boolean,crowded:boolean){
 work.rewind();
 const radius=Math.max(.045,q.radius),o=v(q.x,q.y,q.z),yaw=Math.atan2(q.vx,q.vz),friend=q.reflected||q.source==='hero',n=crowded?6:low?9:MAPLE_GOLD_GUST_BLADE.facets;
 const saved=work.mark();
 // The actual returning Crab King bubble carries its own foil on the live disk.
 const crabReturn=q.kind==='bubble'&&q.source==='crab-king'&&q.reflected;
 if(q.kind==='bubble'){
  const edge=crabReturn?CRAB_RETURN_BLUE:friend?'#659f9c':'#594f70',lip=crabReturn?CRAB_RETURN_GOLD:friend?'#ebefd6':'#c1bcd3';
  for(let i=0;i<n;i++){
   work.rewind(saved);
   const a=tau*i/n,c=tau*(i+1)/n;
   const ao=billboard(o,camX,camY,a,radius),ai=billboard(o,camX,camY,a,radius*.77);
   const ci=billboard(o,camX,camY,c,radius*.77),co=billboard(o,camX,camY,c,radius);
   b.quad(ao,ai,ci,co,crabReturn&&crowded&&i<n*.34?lip:edge,.98);
   if(!crowded){if(i<n*.51)b.quad(billboard(o,camX,camY,a,radius*.97),billboard(o,camX,camY,a,radius*.89),billboard(o,camX,camY,c,radius*.89),billboard(o,camX,camY,c,radius*.97),lip,.91);
    if(i<n*.64)b.tri(o,ai,ci,crabReturn?'#a1d7ff':friend?'#9ecdc0':'#a09ab5',.27);}
  }
  work.rewind(saved);
  if(!crowded){const p=copy(o).addScaledVector(camX,-.25*radius).addScaledVector(camY,.27*radius),d=copy(p).addScaledVector(camX,.28*radius).addScaledVector(camY,.17*radius);stroke(b,p,d,Math.max(.018,radius*.105),'#e6e4d6',.9,camN);}
 }else{
  const wave=q.kind==='wave',echo=wave&&q.source==='echo-bat',color=friend?'#99ccc3':echo?'#d7a6f6':wave?'#b198bd':'#a8c4b3',edge=friend?'#54898b':echo?'#523168':wave?'#6b5479':'#687e71';
  // Maple twin wind keeps the sage front arc; the trailing fold catches warm gold.
  const goldGust=isMapleGoldGust(q);
  // Keep the gaps and both existing folds. Only the leading thin rim goes
  // darker against the sea lantern's pale coat; returning shots keep their own colors.
  const lantern=lanternGust(q);
  const a=v(),c=v(),sin=Math.sin(yaw),cos=Math.cos(yaw);
  for(let j=0;j<(crowded?1:2);j++){
   shotPoint(a,o,sin,cos,radius,wave,0,j,goldGust);
   for(let i=1;i<=n;i++){
    shotPoint(c,o,sin,cos,radius,wave,i/n,j,goldGust);
    // In the one-arc crowd budget the central facets carry the gilding instead.
    const foil=goldGust&&(j===1||(crowded&&i>n*.25&&i<=n*.75));
    const width=goldGust?(j?MAPLE_GOLD_GUST_BLADE.backStrokeWidth:MAPLE_GOLD_GUST_BLADE.frontStrokeWidth):j?.102:.21;
    stroke(b,a,c,radius*width,foil?'#d5ad48':lantern&&j===0?LANTERN_GUST_EDGE:edge,.95,yAxis);
    if(!crowded)stroke(b,a,c,radius*(foil?.124:j?.05:.083),foil?'#f9dc78':color,.95,yAxis);
    a.copy(c);
   }
  }
 }
 work.rewind(saved);
 if(friend&&!crowded){const d=v(q.vx,0,q.vz).normalize(),tail=copy(o).addScaledVector(d,-radius*.73);stroke(b,tail,copy(tail).addScaledVector(d,-radius*.88),radius*.19,'#b6d0bb',.68,camN);}
}
function shotPoint(out:V,o:V,sin:number,cos:number,r:number,wave:boolean,u:number,j:number,goldGust:boolean){
 const canonical=goldGust?mapleGoldGustArc(u,j):null;
 const side=r*(canonical?.s??2*u-1),arch=Math.sin(Math.PI*u),up=arch*r*(wave?.72:.18)+j*.018,fwd=r*(canonical?.f??arch*.54+.12-j*.30);
 return out.set(o.x+cos*side+sin*fwd,o.y+up,o.z-sin*side+cos*fwd);
}
function overlapsLiveInk(a:V,z:V,shot:SeaShot,width:number,cx:V,cy:V){
  const dx=(z.x-a.x)*cx.x+(z.y-a.y)*cx.y+(z.z-a.z)*cx.z;
  const dy=(z.x-a.x)*cy.x+(z.y-a.y)*cy.y+(z.z-a.z)*cy.z;
  const x=(shot.x-a.x)*cx.x+(shot.y-a.y)*cx.y+(shot.z-a.z)*cx.z;
  const y=(shot.x-a.x)*cy.x+(shot.y-a.y)*cy.y+(shot.z-a.z)*cy.z;
  const f=sat((x*dx+y*dy)/(dx*dx+dy*dy));
  const r=Math.max(.045,shot.radius)+width+.008;
  return (x-f*dx)**2+(y-f*dy)**2<=r*r;
 }
// These four open contact stitches replace the old ones. There is no
// filled bubble, live position, independent moving trail or collision.
function crabContactInk(b:SkillInk,p:P,cx:V,cy:V,normal:V,age:number,calm:boolean,live:readonly SeaShot[]){
 if(age<0||age>=20)return;
 work.rewind();const f=peak(age,14,20),o=copy(p).addScaledVector(normal,.23);
 const r=.121+(calm?0:.010*Math.min(age,8));
 for(const sg of signs){
  const ca=copy(o).addScaledVector(cy,sg*r),a=copy(ca).addScaledVector(cx,-.13),
   q=copy(ca).addScaledVector(cy,sg*.06),c=copy(ca).addScaledVector(cx,.112);
  // Respect more dangerous live bubbles' real billboard radius. Low-profile
  // ink retains the entire color pair or leaves the lane clear.
  let clear=true;
  for(const shot of live){
   if(shot.ttl<=0)continue;
   if(overlapsLiveInk(a,q,shot,.026,cx,cy)||overlapsLiveInk(q,c,shot,.024,cx,cy)){clear=false;break;}
  }
  if(!clear)continue;
  stroke(b,a,q,.052,CRAB_RETURN_GOLD,f,normal);
  stroke(b,q,c,.048,CRAB_RETURN_BLUE,f,normal);
 }
}
function touchedWick(b:SkillInk,p:P,cx:V,cy:V,camN:V,age:number){
 if(age>14)return;work.rewind();const f=peak(age,4,14),k=ease((age+.5)/8),o=v(p.x,p.y,p.z).addScaledVector(camN,.12),pt=(x:number,y:number)=>copy(o).addScaledVector(cx,x).addScaledVector(cy,y+.16*k);
 b.quad(pt(-.109,-.060),pt(.087,-.065),pt(.10,.066),pt(-.043,.207),'#9d5148',f);b.tri(pt(-.054,-.038),pt(.053,-.043),pt(-.029,.13),'#e0a36f',f);stroke(b,pt(.037,.12),pt(.088,.199),.019,'#d9bfa2',f*.78,camN);
}

return {pluckedCut,heldGuardLip,splitMaterial,glideWake,liveShot,crabContactInk,touchedWick};
}
