import {WORLD,type Pawn} from './contract.ts';
import {COMBO2_CLOSE_CORE,ORDINARY_CUT,ordinaryInFront,ordinarySteel,ordinaryGrip,stableTilt,bladeBlock,steelImpact,type SteelCover,type SteelRay,type SteelContact} from './ordinary-geometry.ts';
export const STANDARD_CUT_BODY=WORLD.metrics.bossRadius*.91;
const EDGE=.06,RAD=Math.PI/180;
type BodyContact={type:'body';who:Pawn}&SteelContact;
type CoverContact={type:'cover';id:string}&SteelContact;
export function standardCutHeight(foot:number,age:number,span:number){return foot+ordinaryGrip(age)+Math.tan(stableTilt(age)*RAD)*span;}
/** The currently authored coarse body shell, NOT a foot-center damage range. Native Morning uses posed triangles. */
function rayBodyCut(h:Pawn,l:SteelRay,b:Pawn,limit:number,height:number):SteelContact|null{
 const c=Math.hypot(l.dx,l.dz);
 if(c<=1e-9)return null;
 const u=l.dx/c,v=l.dz/c,dx=b.x-l.x,dz=b.z-l.z,along=dx*u+dz*v,cross=Math.abs(dx*v-dz*u);
 if(cross>=STANDARD_CUT_BODY+EDGE||along<=0)return null;
 const raw=along-Math.sqrt(Math.max(0,STANDARD_CUT_BODY*STANDARD_CUT_BODY-cross*cross));
 let span=Math.max(.14,raw)/c;if(span>=limit)return null;
 if(h.normalCut==='rising'||h.normalCut==='cleave'){
  // Clip the same ray against the body's vertical extent. Keep the existing
  // planar shell/edge allowance for distance; don't award an overhead hit.
  let end=Math.min(limit,(along+Math.sqrt(Math.max(0,STANDARD_CUT_BODY*STANDARD_CUT_BODY-cross*cross)))/c);
  const low=b.y-.024,high=b.y+height+.024;
  if(Math.abs(l.dy)<1e-9){if(l.y<low||l.y>high)return null;}
  else{
   const a=(low-l.y)/l.dy,z=(high-l.y)/l.dy;
   span=Math.max(span,Math.min(a,z));end=Math.min(end,Math.max(a,z));
  }
  if(span>end+1e-9||span>=limit)return null;
 }
 return steelImpact(l,span,b);
}
/** T-CHK-002: Combo-2 (rising backhand) close-range core & symmetric start-arc guard.
 * Eliminates the forward hilt-offset hole (dist 0..0.46m) and balances left/right sweep symmetry. */
function combo2FallbackCut(h:Pawn,l:SteelRay,b:Pawn,limit:number,height:number):SteelContact|null{
 if(h.normalCut!=='rising')return null;
 const low=b.y-.024,high=b.y+height+.024;
 const dxH=b.x-h.x,dzH=b.z-h.z,distH=Math.hypot(dxH,dzH);
 if(distH<=COMBO2_CLOSE_CORE.hugRadius&&limit>.05&&distH<limit+STANDARD_CUT_BODY){
  // Close-range torso/hilt core: accept if blade height at hilt passes through the body's vertical span.
  if(l.y>=low&&l.y<=high){
   const span=Math.min(Math.max(.02,distH),Math.max(.02,limit-1e-4));
   return steelImpact(l,span,b);
  }
 }
 // Symmetric backhand start-arc ray: balances the -0.68..+1.02 rad offset on the low start beat.
 if(l.dy<0){
  const c=Math.hypot(l.dx,l.dz),s=h.variant?1:-1;
  const mirrorYaw=h.attackYaw-s*COMBO2_CLOSE_CORE.symmetricHalfAngle;
  const mirrorRay:SteelRay={x:l.x,y:l.y,z:l.z,dx:Math.sin(mirrorYaw)*c,dy:l.dy,dz:Math.cos(mirrorYaw)*c};
  const mirrored=rayBodyCut(h,mirrorRay,b,limit,height);
  if(mirrored)return mirrored;
 }
 return null;
}
export function standardBodyCut(h:Pawn,l:SteelRay,b:Pawn,limit:number,height:number=WORLD.metrics.bossHeight):SteelContact|null{
 if(b.hp<=0||b.phase==='dead'||b.y>=.86||!ordinaryInFront(h,b))return null;
 return rayBodyCut(h,l,b,limit,height)??combo2FallbackCut(h,l,b,limit,height);
}
/** Diagnostic: nearest individual ray witness (legacy tests), not the game’s target-selection policy. */
export function firstCutContact(h:Pawn,age:number,bodies:readonly(Pawn|null|undefined)[],covers:readonly SteelCover[],preferred:Pawn|null):BodyContact|CoverContact|null{
 const l=ordinarySteel(h,age),obstacle=bladeBlock(l,covers,.024),limit=obstacle?.hit.span??ORDINARY_CUT.radius;
 let best:BodyContact|null=null;
 for(const b of bodies){if(!b)continue;const hit=standardBodyCut(h,l,b,limit);if(!hit)continue;
  if(!best||hit.span<best.span-1e-7||Math.abs(hit.span-best.span)<=1e-7&&b===preferred)best={type:'body',who:b,...hit};
 }
 const chosen=best??(obstacle?{type:'cover' as const,id:obstacle.id,...obstacle.hit}:null);
 // Retain the diagnostic's historically planar span; runtime reports 3D hilt separately.
 if(chosen)chosen.span*=Math.hypot(l.dx,l.dz);
 return chosen;
}
