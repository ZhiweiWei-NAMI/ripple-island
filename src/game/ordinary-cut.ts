import {WORLD,type GameState,type Pawn} from './contract.ts';
import {standardBodyCut} from './cut-contact.ts';
import {fieldBlade,isMossPractice,nativeMossBodyCut} from './moss-field-cut.ts';
import {ORDINARY_CUT,ordinarySliceAge,ordinarySliceCount,ordinarySteel,bladeBlock,type CutImpact,type SteelCover} from './ordinary-geometry.ts';

/** Return every independently exposed enemy touched by this step of the same visible blade.
 * Adjacent rays within 1/6 tick fill the short gaps between integer poses. A rock only masks
 * rays through itself; another truly exposed target in the sector is never suppressed. */
export function ordinaryContacts(s:GameState,h:Pawn,age:number,bodies:readonly(Pawn|null|undefined)[],covers:readonly SteelCover[],already:ReadonlySet<Pawn>):CutImpact[] {
 // The extra pawn's vertical bound matches ArenaBody.addExtra(.65,.46).
 const out:CutImpact[]=[],field=isMossPractice(s),samples=ordinarySliceCount(age);
 // Prefer the true integer pose's contacts first. Only supplement the preceding continuous interval.
 for(let i=0;i<samples;i++){
  const at=ordinarySliceAge(age,i),l=field?fieldBlade(h,at):ordinarySteel(h,at),block=bladeBlock(l,covers,field?.012:.024),limit=block?.hit.span??ORDINARY_CUT.radius;
  for(const b of bodies){
   if(!b||already.has(b)||out.some(v=>v.type==='body'&&v.who===b))continue;
   const hit=field?nativeMossBodyCut(s,h,l,b,limit):standardBodyCut(h,l,b,limit,b===s.boss?WORLD.metrics.bossHeight:2*(.65+.46));
   if(hit)out.push({type:'body',who:b,hit,age:at,l});
  }
  if(block&&!out.find(v=>v.type==='cover'&&v.id===block.id))out.push({type:'cover',...block,age:at,l});
 }
 return out;
}
