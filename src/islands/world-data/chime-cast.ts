// Faceted bronze, in metres relative to the base, before the native size is applied.
// Independent art, blade geometry and suspended-body motion all use this profile.
export const CHIME_CAST = {
 heights:[.40,.44,.51,.71,.84,.89], radii:[.32,.35,.28,.22,.12,.06], sides:10, seam:.12,
 axis:[.23,0,-.9732] as const,
} as const;
export function chimeEnergy(size:number,age:number,echo:boolean,direction:number){
 const duration=echo?24:35;
 if(age<0||age>=duration)return 0;
 const envelope=Math.pow(1-age/duration,echo?1.14:1.3);
 return direction*(echo?Math.min(.84,.65/size):1)*envelope;
}
export const chimeSwing=(size:number,age:number,energy:number)=>energy*.260*Math.sin((age+.67)*(.34-.035*size));
