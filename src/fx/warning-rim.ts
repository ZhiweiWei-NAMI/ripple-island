/** Visual ink, not an attack solver. The window counts fixed simulation ticks to
 * the committed first release (including any start of active before contact).
 * A narrow edge carries the urgency; the floor never strobes with it. */
export const ink01=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>(v=ink01(v),v*v*(3-2*v));

export function releaseFraction(elapsed:number,span:number){
  return ink01(elapsed/Math.max(1,span));
}

export function chargeInk(p:number,calm:boolean,out:{set:(a:number,b:number,c:number,d:number)=>unknown}){
  p=ink01(p);
  const folded=smooth(p/.90),late=ink01((p-.85)/.15);
  // 88.75%, 96.25%. Motion-safe keeps a solid, strengthening marked edge
  // instead of taking useful timing away or flashing the whole ground.
  const cycle=late<.5?late*2:(late-.5)*2;
  const rim=calm?smooth(late*2.1):smooth(2*Math.min(cycle,1-cycle));
  out.set(p,.10+.58*folded,rim,folded);
}

/** Linear pigments; no postprocess or additive bloom. Shape clip belongs to the
 * true cue, not the advancing folded paper front. All geometry stays in world m. */
export const warningInkGLSL=/* glsl */`
vec3 warningPigment(float deep) {
  return mix(vec3(1.,.561,.239),vec3(.480,.026,.043),deep);
}
float warningFront(float at,float traveled,float px) {
  return (1.-smoothstep(.022,.062+px,abs(at-traveled)))*smoothstep(0.,.13,traveled);
}
`;
