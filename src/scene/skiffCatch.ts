import * as T from 'three';
import type {GameState} from '../game/contract.ts';

const ease=(t:number)=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
let motion:MediaQueryList|undefined;
const reduced=()=>typeof matchMedia==='function'&&(motion??=matchMedia('(prefers-reduced-motion: reduce)')).matches;

/** An already-caught pilot eases down to the CURRENT deck. No second hull,
 * travel mode, input gate, save field, horizontal smoothing or camera target. */
export function skiffCatch(s:GameState, calm?:boolean){
  const j=s.journey;
  if(!j||j.region!=='sea'||j.travel!=='boat'||j.transition||s.hero.locomotion!=='helm')return null;
  for(let i=s.events.length-1;i>=0;i--){
    const e=s.events[i],age=s.tick-e.tick;
    if(e.epoch!==s.epoch||age<0||age>=24)return null;
    if(e.kind==='sail'||e.kind==='landfall'||e.kind==='glide-start')return null;
    if(e.kind!=='glide-end')continue;
    if(e.targetId!=='boat'||e.skiffCatchFromY===undefined)return null;
    const ticks=(calm??reduced())?18:24;
    if(age>=ticks)return null;
    const t=age/ticks,deck=s.hero.y,lift=Math.max(0,e.skiffCatchFromY-deck)*(1-ease(t));
    // The two quilted wings first crease around the spine; only then does the
    // narrow fan tuck into the courier's pack rather than blinking out in air.
    const tuck=ease((t-.45)/.55),fold=ease(t/.71)*(1-tuck);
    return {y:deck+lift,lift,t,fold,tuck};
  }
  return null;
}

/** Two sparse, GPU-blended poses of the existing sail AND all its bridles.
 * Colour/UV/topology are untouched. Neutral weights reproduce the original
 * geometry exactly. No per-frame vertex allocation, no global material edit. */
export function skiffCatchSail(g:T.BufferGeometry){
  const rest=g.getAttribute('position'),fold=new Float32Array(rest.count*3),stow=new Float32Array(rest.count*3);
  for(let i=0;i<rest.count;i++){
    const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i),k=i*3;
    // Tips bend down around the long centre rib. A grip low on the bridles
    // keeps its height, rather than clipping through a hand as the tips fold.
    const upper=ease((y-1.18)/.35),side=Math.abs(x);
    fold[k]=x*(.23+.42*(1-upper));fold[k+1]=y-.72*side*upper-.16*upper;
    fold[k+2]=z*(.76+.16*(1-upper))-.06*upper;
    // Final bundle is inside the back of the torso; the last visible frame
    // meets the pack before the existing umbrella group can be switched off.
    stow[k]=x*.028;stow[k+1]=.90+(fold[k+1]-1.35)*.14;stow[k+2]=-.105+z*.055;
  }
  const poses=[fold,stow].map(a=>new T.BufferAttribute(a,3));
  g.morphAttributes.position=poses;
  g.morphAttributes.normal=poses.map(p=>{const temp=new T.BufferGeometry();temp.setAttribute('position',p);temp.computeVertexNormals();return temp.getAttribute('normal') as T.BufferAttribute;});
  g.computeBoundingSphere();
  return g;
}
