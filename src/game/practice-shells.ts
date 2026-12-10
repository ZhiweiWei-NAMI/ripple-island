import type {GameState,Pawn} from './contract.ts';
/** Only canonical native practice shells use this registered contact surface.
 * No island coordinate, progression flag, boss role, armour or visual surrogate selects it. */
export function isPracticeShell(s:GameState,b:Pawn|null|undefined){
 return !!b&&b.id===b.look&&(b.look==='bubble-shell'||b.look==='scissor-crab')&&
  s.journey?.region==='arena'&&s.journey.encounter==='field';
}
export function hasPracticeShell(s:GameState){return isPracticeShell(s,s.boss)||!!s.adds?.some(b=>isPracticeShell(s,b));}
/** A live clam keeps the existing low-cut precedence in a crowd. A lone live
 * crab can receive the same physical pitch, whether it was primary or an add.
 * With two live opponents, a missed clam heading never snaps to the crab. */
export function lowShellCandidate(s:GameState):Pawn|undefined{
 if(!hasPracticeShell(s))return;
 let count=0,only:Pawn|undefined,clam:Pawn|undefined;
 for(const b of [s.boss,...s.adds??[]]){
  if(!b||b.hp<=0||b.phase==='dead')continue;
  count++;only=b;if(b.look==='bubble-shell'&&isPracticeShell(s,b))clam=b;
 }
 return clam??(count===1&&only?.look==='scissor-crab'&&isPracticeShell(s,only)?only:undefined);
}
