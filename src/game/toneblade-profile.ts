/** Native A027 paper-strip measurements in metres; both the fitted mesh and
 * the closed-chamber moving-surface contact use the same authored widths. */
export const FORK={scale:.788,fold:[.017,.010,.718] as const,tip:[.058,.018,1.498] as const,
 offset:.042,body:.12,at:.245,rails:[{width:.034,height:.340,depth:.028},{width:.038,height:.346,depth:.014}]} as const;
export function bladeBank(style:string|undefined,variant:number,t:number){
 const s=variant?1:-1;
 if(style==='rising')return -.56+.08*s;
 if(style==='cleave')return .17+.11*s;
 const smooth=(v:number)=>v*v*(3-2*v);
 return s*(t<=8?.64-.91*smooth((t-5)/3):-.27-.42*smooth((t-8)/4));
}
