/** Visual ink, not an attack solver. The window counts fixed simulation ticks to
 * the committed first release (including any start of active before contact).
 * A narrow edge carries the urgency; the floor never strobes with it. */
export const ink01=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>(v=ink01(v),v*v*(3-2*v));

export const CRITICAL_WARNING_THRESHOLD=0.9;

export function releaseFraction(elapsed:number,span:number){
  return ink01(elapsed/Math.max(1,span));
}

export function isCriticalWarning(p:number){
  return ink01(p)>=CRITICAL_WARNING_THRESHOLD;
}

/** High-frequency outer-rim pulse strictly gated at progress >= 0.90.
 * Returns 0 for all p < 0.90; in [0.90, 1.00] oscillates rapidly between
 * 0.28 and 1.00 (two crisp peaks) or smoothly strengthens in reduced-motion mode. */
export function warningRimPulse(p:number,calm:boolean){
  p=ink01(p);
  if(p<CRITICAL_WARNING_THRESHOLD)return 0;
  const late=ink01((p-CRITICAL_WARNING_THRESHOLD)/(1-CRITICAL_WARNING_THRESHOLD));
  if(calm)return .45+.55*smooth(late);
  const wave=.5-.5*Math.cos(late*Math.PI*4);
  return .28+.72*smooth(wave);
}

/** Outer-rim inset, half-width and peak opacity staying strictly inside d < 0. */
export function warningOuterRimGeometry(p:number,calm:boolean){
  const pulse=warningRimPulse(p,calm);
  return {
    pulse,
    inset:.027-.007*pulse,
    halfWidth:.022+.014*pulse,
    opacity:Math.min(1,.94+.06*pulse),
  };
}

/** CPU mirror of warningPigment(deep) for deterministic verification. */
export function warningPigmentRGB(deep:number):[number,number,number]{
  const t=ink01(deep/.80);
  const mr=1+(.680-1)*t,mg=.561+(.165-.561)*t,mb=.239+(.065-.239)*t;
  const crit=smooth((deep-.84)/(.92-.84));
  return [mr+(.540-mr)*crit,mg+(.018-mg)*crit,mb+(.042-mb)*crit];
}

export function chargeInk(p:number,calm:boolean,out:{set:(a:number,b:number,c:number,d:number)=>unknown}){
  p=ink01(p);
  const folded=smooth(p/.90);
  const rim=warningRimPulse(p,calm);
  const deep=p<CRITICAL_WARNING_THRESHOLD
    ? .76*(1-(1-ink01(p/CRITICAL_WARNING_THRESHOLD))*(1-ink01(p/CRITICAL_WARNING_THRESHOLD)))
    : .92+.08*ink01((p-CRITICAL_WARNING_THRESHOLD)/(1-CRITICAL_WARNING_THRESHOLD));
  out.set(p,.10+.58*folded,rim,deep);
}

/** Linear pigments; no postprocess or additive bloom. Shape clip belongs to the
 * true cue, not the advancing folded paper front. All geometry stays in world m. */
export const warningInkGLSL=/* glsl */`
vec3 warningPigment(float deep) {
  vec3 mid=mix(vec3(1.,.561,.239),vec3(.680,.165,.065),clamp(deep/.80,0.,1.));
  float crit=smoothstep(.84,.92,deep);
  return mix(mid,vec3(.540,.018,.042),crit);
}
`;
