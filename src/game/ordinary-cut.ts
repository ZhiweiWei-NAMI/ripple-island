import {WORLD,type GameState,type Pawn} from './contract.ts';
import {standardBodyCut} from './cut-contact.ts';
import {fieldBlade,isMossPractice,nativeMossBodyCut} from './moss-field-cut.ts';
import {practiceSurface} from './practice-surfaces.ts';
import {isPaperKiteField,paperKiteContact,practiceBladeContact,storySkin} from '../actors/fieldContactCast.ts';
import {MELEE_OCCLUDER_MIN_HEIGHT,ORDINARY_CUT,ordinaryInFront,ordinarySliceAge,ordinarySliceCount,ordinarySteel,bladeBlock,meleeSightBlocked,type CutImpact,type SteelCover,type SteelRay} from './ordinary-geometry.ts';
import {ARCHIPELAGO,groundHeight,siteOf} from '../islands/world.ts';
import {falseWallSteelCover} from './purple-wall-contact.ts';

import {preMoveSkin,nativeMoonRematch,storySurface,storyCoverRoot} from './story-surfaces.ts';
import {storyBladeContact,storyBetween} from '../actors/storySkinContact.ts';

function cutPaperKite(s:GameState,h:Pawn,l:SteelRay,b:Pawn,limit:number,covers:readonly SteelCover[]){
 if(b.hp<=0||b.phase==='dead'||!ordinaryInFront(h,b))return null;
 return paperKiteContact(s,b,l,limit,p=>{
  // A paper-soft lateral scrape needs a clear ray to the actual sheet, not
  // just the central blade line missing a rock by the scrape tolerance.
  if(!covers.length)return true;
  const dx=p.x-l.x,dy=p.y-l.y,dz=p.z-l.z,d=Math.hypot(dx,dy,dz);
  const edge=d>1e-8?bladeBlock({...l,dx:dx/d,dy:dy/d,dz:dz/d},covers,.024):null;
  return !edge||edge.hit.span>=d-1e-7;
 });
}

function resolveEffectiveCovers(s:GameState,bodies:readonly(Pawn|null|undefined)[],covers:readonly SteelCover[]):readonly SteelCover[]{
 if(s.mode==='arena'||covers.length||!s.journey||!bodies.some(b=>!!b&&b.hp>0&&b.phase!=='dead'))return covers;
 const j=s.journey,extra:SteelCover[]=[];
 if(j.island==='purple-bell'&&!j.flags.includes('purple-wall-open')){
  const site=siteOf('purple-bell','puzzle'),wallCover=site?falseWallSteelCover(site,false):null;
  if(wallCover)extra.push(wallCover);
 }
 const island=ARCHIPELAGO[j.island];
 if(island)for(let k=0;k<island.colliders.length;k++){
  const c=island.colliders[k];
  if(c.h>=MELEE_OCCLUDER_MIN_HEIGHT)extra.push({id:`${j.island}-collider-${k}`,x:c.x,z:c.z,r:c.r,h:c.h,baseY:groundHeight(j.island,c)});
 }
 return extra.length?extra:covers;
}

/** Return every independently exposed enemy touched by this step of the same visible blade.
 * Adjacent rays within 1/6 tick fill the short gaps between integer poses. A rock only masks
 * rays through itself; another truly exposed target in the sector is never suppressed. */
export function ordinaryContacts(s:GameState,h:Pawn,age:number,bodies:readonly(Pawn|null|undefined)[],covers:readonly SteelCover[],already:ReadonlySet<Pawn>):CutImpact[] {
 // The extra pawn's vertical bound matches ArenaBody.addExtra(.65,.46).
 const out:CutImpact[]=[],field=isMossPractice(s),samples=ordinarySliceCount(age);
 const activeCovers=resolveEffectiveCovers(s,bodies,covers);
 const root=storyCoverRoot(s,h);
 // Prefer the true integer pose's contacts first. Only supplement the preceding continuous interval.
 for(let i=0;i<samples;i++){
  const at=ordinarySliceAge(age,i),l=field?fieldBlade(h,at):ordinarySteel(h,at),clip=root?{...l,x:l.x+root.x-h.x,y:l.y+root.y-h.y,z:l.z+root.z-h.z}:l,block=bladeBlock(clip,activeCovers,field?.012:.024),limit=block?.hit.span??ORDINARY_CUT.radius;
  for(const b of bodies){
   if(!b||already.has(b)||out.some(v=>v.type==='body'&&v.who===b)||meleeSightBlocked(h,b,activeCovers))continue;
   const hit=field?nativeMossBodyCut(s,h,l,b,limit):isPaperKiteField(s,b)?cutPaperKite(s,h,l,b,limit,activeCovers)
    :(storySurface(s,b)||nativeMoonRematch(s,b))?storyBladeContact(s,h,at,l,b,activeCovers,storySkin(s,b))
    :practiceSurface(s,b)==='skin'?practiceBladeContact(s,h,at,l,b,activeCovers,storySkin(s,b))
    :s.journey?.region==='arena'&&s.journey.encounter==='field'?null
    :standardBodyCut(h,l,b,limit,b===s.boss?WORLD.metrics.bossHeight:2*(.65+.46));
   if(hit)out.push({type:'body',who:b,hit,age:at,l});
  }
  if(block&&!out.find(v=>v.type==='cover'&&v.id===block.id))out.push({type:'cover',...block,age:at,l:clip});
 }
 if(preMoveSkin(s)&&age>ORDINARY_CUT.activeFirst){const b=s.boss!;if(!already.has(b)&&!out.some(v=>v.type==='body'&&v.who===b)&&!meleeSightBlocked(h,b,activeCovers)){const hit=storyBetween(s,h,age,b,activeCovers,storySkin(s,b));if(hit)out.push({type:'body',who:b,...hit});}}
 if(age>ORDINARY_CUT.activeFirst)for(const b of bodies){if(!b||already.has(b)||out.some(v=>v.type==='body'&&v.who===b)||practiceSurface(s,b)!=='skin'||meleeSightBlocked(h,b,activeCovers))continue;
  const result=storyBetween(s,h,age,b,activeCovers,storySkin(s,b),practiceBladeContact);if(result)out.push({type:'body',who:b,...result});}
 return out;
}
