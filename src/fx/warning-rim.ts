/** Visual ink, not an attack solver. The window counts fixed simulation ticks to
 * the committed first release (including any start of active before contact).
 * A narrow edge carries the urgency; the floor never strobes with it. */
export const ink01=(v:number)=>{
  if(typeof v!=='number'||Number.isNaN(v))return 0;
  return v<=0?0:v>=1?1:v;
};
const smooth=(v:number)=>(v=ink01(v),v*v*(3-2*v));

export function releaseFraction(elapsed:number,span:number){
  if(typeof elapsed!=='number'||Number.isNaN(elapsed))return 0;
  if(elapsed===Infinity)return 1;
  if(elapsed<=0)return 0;
  if(typeof span!=='number'||Number.isNaN(span))return 0;
  if(span===Infinity)return 0;
  return ink01(elapsed/Math.max(1,span));
}

export type WarningRgb=readonly [number,number,number];

const PIGMENT_MID_STOP=.55;
const PIGMENT_EARLY:WarningRgb=[1,.561,.239];
const PIGMENT_MID:WarningRgb=[.760,.145,.045];
const PIGMENT_LATE:WarningRgb=[.480,.026,.043];

const STROKE_EARLY:WarningRgb=[1,.620,.220];
const STROKE_MID:WarningRgb=[.920,.220,.050];
const STROKE_LATE:WarningRgb=[.680,.045,.055];

function mixRgb(a:WarningRgb,b:WarningRgb,t:number):[number,number,number]{
  const k=ink01(t);
  return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
}

/** Three-stage deepening curve: warm amber at onset, unmistakable mid-danger
 * orange-red by 50% charge, and deep crimson headroom for 90% release. */
export function chargeDeepening(p:number):number{
  const u=ink01(ink01(p)/.90);
  return ink01(u*(1.12-.12*u));
}

export function warningPigmentColor(deep:number):[number,number,number]{
  const d=ink01(deep);
  return d<PIGMENT_MID_STOP
    ? mixRgb(PIGMENT_EARLY,PIGMENT_MID,d/PIGMENT_MID_STOP)
    : mixRgb(PIGMENT_MID,PIGMENT_LATE,(d-PIGMENT_MID_STOP)/(1-PIGMENT_MID_STOP));
}

export function warningStrokeColor(deep:number):[number,number,number]{
  const d=ink01(deep);
  return d<PIGMENT_MID_STOP
    ? mixRgb(STROKE_EARLY,STROKE_MID,d/PIGMENT_MID_STOP)
    : mixRgb(STROKE_MID,STROKE_LATE,(d-PIGMENT_MID_STOP)/(1-PIGMENT_MID_STOP));
}

export function chargeInk(p:number,calm:boolean,out:{set:(a:number,b:number,c:number,d:number)=>unknown}){
  p=ink01(p);
  const folded=smooth(p/.90),late=ink01((p-.85)/.15);
  // 88.75%, 96.25%. Motion-safe keeps a solid, strengthening marked edge
  // instead of taking useful timing away or flashing the whole ground.
  const cycle=late<.5?late*2:(late-.5)*2;
  const rim=calm?smooth(late*2.1):smooth(2*Math.min(cycle,1-cycle));
  out.set(p,.10+.58*folded,rim,chargeDeepening(p));
}

/** Linear pigments; no postprocess or additive bloom. Shape clip belongs to the
 * true cue, not the advancing folded paper front. All geometry stays in world m. */
export const warningInkGLSL=/* glsl */`
vec3 warningPigment(float deep) {
  float d=clamp(deep,0.,1.);
  vec3 early=vec3(1.,.561,.239);
  vec3 mid=vec3(.760,.145,.045);
  vec3 late=vec3(.480,.026,.043);
  return d<.55?mix(early,mid,d/.55):mix(mid,late,(d-.55)/.45);
}
vec3 warningStroke(float deep) {
  float d=clamp(deep,0.,1.);
  vec3 early=vec3(1.,.620,.220);
  vec3 mid=vec3(.920,.220,.050);
  vec3 late=vec3(.680,.045,.055);
  return d<.55?mix(early,mid,d/.55):mix(mid,late,(d-.55)/.45);
}
`;
