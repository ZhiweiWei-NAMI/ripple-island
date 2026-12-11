// The same cut silhouette and inks are printed in the field guide and drawn by the actual Ember effect.
export const EMBER_LEAF=[[-.07,-1.02],[-.29,-.45],[-.79,-.30],[-.57,-.02],[-.93,.39],[-.51,.32],
 [-.50,.73],[-.22,.54],[0,1.13],[.23,.56],[.54,.75],[.48,.30],[.94,.38],[.58,-.01],[.78,-.30],[.29,-.45]] as const;

/** Bipolar origami ember palette:
 * - `seedEdge` provides a deep char-ink backing silhouette against bright amber, sugar, and sunlit maple leaves.
 * - `seedSpine` and `seedCore` provide a bright cream-gold spine and incandescent cream-white heart on full 3-spark charge,
 *   guaranteeing high luminance contrast even against saturated Red-Maple crimson/russet foliage and court stone. */
export const EMBER_COLORS={
 seedEdge:'#1c0a11',
 seedRed:'#e84c3d',
 seedFold:'#9e2430',
 seedRidge:'#ff8a3d',
 seedSpine:'#ffebad',
 seedCore:'#fffdf0',
 seedStem:'#f0a849',
 soot:'#602337',coal:'#932e37',red:'#dd413b',verm:'#ed5e3c',lick:'#ffa84f',tip:'#ffe08a',
 ash:'#9b423e',spark:'#ffd078',sparkFold:'#db6b41',
} as const;

function parseHexRgb(hex:string):[number,number,number]{
 const clean=hex.startsWith('#')?hex.slice(1):hex;
 if(!/^[0-9a-fA-F]{6}$/.test(clean))throw new Error(`Invalid 6-digit hex color: ${hex}`);
 const n=parseInt(clean,16);
 return [(n>>16)&255,(n>>8)&255,n&255];
}

const srgbChannelToLinear=(channel8:number)=>{
 const s=channel8/255;
 return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
};

/** WCAG 2.1 relative luminance Y in [0, 1] for an sRGB hex swatch. */
export function relativeLuminance(hex:string):number{
 const [r,g,b]=parseHexRgb(hex);
 return .2126*srgbChannelToLinear(r)+.7152*srgbChannelToLinear(g)+.0722*srgbChannelToLinear(b);
}

/** WCAG 2.1 luminance contrast ratio in [1, 21]. */
export function wcagContrast(hexA:string,hexB:string):number{
 const l1=relativeLuminance(hexA),l2=relativeLuminance(hexB);
 return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
}

/** D65 CIELAB Euclidean perceptual color difference (Delta E*ab). */
export function cielabDeltaE(hexA:string,hexB:string):number{
 const toLab=(hex:string):[number,number,number]=>{
  const [r,g,b]=parseHexRgb(hex).map(srgbChannelToLinear);
  const x=(r*.4124564+g*.3575761+b*.1804375)/.95047;
  const y=r*.2126729+g*.7151522+b*.0721750;
  const z=(r*.0193339+g*.1191920+b*.9503041)/1.08883;
  const f=(t:number)=>t>.008856?Math.cbrt(t):7.787*t+16/116;
  const fx=f(x),fy=f(y),fz=f(z);
  return [116*fy-16,500*(fx-fy),200*(fy-fz)];
 };
 const a=toLab(hexA),b=toLab(hexB);
 return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
}

export interface SparkContrastSampleResult{
 readonly name:string;
 readonly backgroundHex:string;
 readonly coreContrast:number;
 readonly rimContrast:number;
 readonly effectiveContrast:number;
 readonly effectiveDeltaE:number;
 readonly pass:boolean;
}

export interface SparkContrastGateReport{
 readonly pass:boolean;
 readonly minContrast:number;
 readonly minDeltaE:number;
 readonly failures:readonly string[];
 readonly samples:readonly SparkContrastSampleResult[];
}

/** Evaluates whether a spark's bright core + optional dark backing rim maintain hard graphical
 * contrast (`>= minContrast`, default 3.5:1) and perceptual Delta E (`>= minDeltaE`, default 28)
 * across every sampled background swatch. */
export function evaluateSparkContrastGate(
 spark:{readonly coreHex:string;readonly rimHex?:string|null},
 backgrounds:Readonly<Record<string,string>>,
 minContrast=3.5,
 minDeltaE=28,
):SparkContrastGateReport{
 const samples:SparkContrastSampleResult[]=[];
 const failures:string[]=[];
 let worstContrast=Infinity,worstDeltaE=Infinity;
 for(const [name,bg] of Object.entries(backgrounds)){
  const coreContrast=wcagContrast(spark.coreHex,bg);
  const rimContrast=spark.rimHex?wcagContrast(spark.rimHex,bg):0;
  const effectiveContrast=Math.max(coreContrast,rimContrast);
  const coreDe=cielabDeltaE(spark.coreHex,bg);
  const rimDe=spark.rimHex?cielabDeltaE(spark.rimHex,bg):0;
  const effectiveDeltaE=Math.max(coreDe,rimDe);
  const ok=effectiveContrast>=minContrast&&effectiveDeltaE>=minDeltaE;
  if(!ok)failures.push(name);
  worstContrast=Math.min(worstContrast,effectiveContrast);
  worstDeltaE=Math.min(worstDeltaE,effectiveDeltaE);
  samples.push({name,backgroundHex:bg,coreContrast,rimContrast,effectiveContrast,effectiveDeltaE,pass:ok});
 }
 return {pass:failures.length===0&&samples.length>0,minContrast:worstContrast,minDeltaE:worstDeltaE,failures,samples};
}
