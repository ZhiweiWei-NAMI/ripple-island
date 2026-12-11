/** Visual ink, not an attack solver. The window counts fixed simulation ticks to
 * the committed first release (including any start of active before contact).
 * A narrow edge carries the urgency; the floor never strobes with it. */
export const ink01=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>(v=ink01(v),v*v*(3-2*v));

/** Soft initial fill opacity for ground telegraph windups (p = 0..0.1):
 * clearly readable on both sunlit grass and dark stone without hiding floor detail. */
export const TELEGRAPH_INITIAL_FILL_ALPHA=0.15;
export const TELEGRAPH_PEAK_FILL_ALPHA=0.68;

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
  // Deposit the dark pigment earlier than the opaque paper layer. Tying them
  // made the first quarter visibly brighten olive, wet sand and violet stone.
  const blank=1-ink01(p/.90),b2=blank*blank;
  const fill=TELEGRAPH_INITIAL_FILL_ALPHA+(TELEGRAPH_PEAK_FILL_ALPHA-TELEGRAPH_INITIAL_FILL_ALPHA)*folded;
  out.set(p,fill,rim,1-b2*b2*blank);
}

/** Linear pigments; no postprocess or additive bloom. Shape clip belongs to the
 * true cue, not the advancing folded paper front. All geometry stays in world m. */
export const warningInkGLSL=/* glsl */`
vec3 warningPigment(float deep) {
  return mix(vec3(1.,.561,.239),vec3(.480,.026,.043),deep);
}
`;
