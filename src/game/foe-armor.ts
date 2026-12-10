import type { ArmorBreakReceipt, FoeArmor, Pawn, V2 } from "./contract.ts";

const FRONT = Math.cos(0.95);

export function newFoeArmor(material: FoeArmor["material"]):FoeArmor {
  const max=material==="crab-shell"?2:1;
  return {material,max,layers:max};
}

/** The compact rigs already raise the skirt/shield during windup. Wait until
 * that same motion has actually moved away from rest. No second guard clock,
 * no separate attack state, and no change to ordinary damage. */
export function foeArmorRaised(p:Pawn):boolean {
  const a=p.foeArmor;
  return !!a && a.layers>0 && p.hp>0 && p.phase!=="dead" &&
    (a.material==="crab-shell" ||
      (p.phase==="windup" && p.phaseT*4>=p.phaseDuration));
}

/** Call only with the strike's existing accepted contact, after range/cover
 * have succeeded. Its direction identifies the actual forward part of the
 * equipment, not the hero aiming arrow or the enemy's visual hit-blink. */
export function chipFoeArmor(p:Pawn, contact:V2, actionId:number, impactEventId:number):ArmorBreakReceipt | undefined {
  const a=p.foeArmor;
  if(!a || !foeArmorRaised(p) || a.layers===0)return;
  const x=contact.x-p.x,z=contact.z-p.z,d=Math.hypot(x,z);
  const yaw=p.phase==="windup"||p.phase==="active"?p.attackYaw:p.yaw;
  if(d<1e-8 || x*Math.sin(yaw)+z*Math.cos(yaw)<d*FRONT)return;
  const before=a.layers,after=before===2?1:0;
  a.layers=after;
  return {material:a.material,before,after,actionId,impactEventId,cause:"heavy"};
}
