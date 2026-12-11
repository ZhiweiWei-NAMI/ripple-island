import {BufferAttribute,Vector2,type BufferGeometry,type Material} from 'three';
import {siteChime} from '../fx/puzzle-chimes.ts';
import type {GameState} from '../game/contract.ts';

/** All three casts share a response. Peak before the next echo; then bare bronze again.
 * The numbered rail, post, rope and clapper are not part of the emitting surface. */
export const CHIME_FLASH_TICKS=23;
export function dissonantFlash(age:number){return age<0||age>=CHIME_FLASH_TICKS?0:age<=11?1:(CHIME_FLASH_TICKS-age)/12;}
export type ChimeHitPose={at:number;echo:boolean;dir:number};
export type ChimeNoteCue=(tick:number,index:number,id:string,echo:boolean,wrong:boolean)=>void;
/** Pure event-to-visual tracker shared by PurpleChimes and deterministic tests.
 * Always advances epoch resets and solved/red-flash age even across island transitions. */
export function createChimeStateTracker(ids:readonly string[]){
 let epoch=-1,cursor=-1,wrongAt=-Infinity;
 const hits:ChimeHitPose[]=ids.map(()=>({at:-1e6,echo:false,dir:1}));
 return {
  hits,
  step(s:GameState,onNote?:ChimeNoteCue){
   let epochChanged=false;
   if(s.epoch!==epoch){
    epoch=s.epoch;cursor=-1;wrongAt=-Infinity;epochChanged=true;
    for(const h of hits)h.at=-1e6;
   }
   const solved=!!s.journey?.flags.includes('puzzle:purple-bell');
   const onPurpleLand=s.journey?.island==='purple-bell'&&s.journey.region==='land';
   if(onPurpleLand){
    for(const e of s.events){
     if(e.epoch!==epoch||e.id<=cursor)continue;
     cursor=e.id;
     if(e.kind!=='chime-strike'&&e.kind!=='chime-recall')continue;
     const k=ids.indexOf(e.targetId??'');
     if(k<0||e.variant!==k||e.tick<s.tick-35)continue;
     const echo=e.kind==='chime-recall';
     if(echo?e.source!=='world':e.source!=='hero')continue;
     const tone=siteChime(e);
     const wrong=!echo&&tone==='chime_dissonant';
     if(wrong)wrongAt=e.tick;
     hits[k]={at:e.tick,echo,dir:e.nx<-.12?-1:1};
     if(tone&&(!echo||e.sourceId==='echo-chamber'))onNote?.(e.tick,k,ids[k],echo,wrong);
    }
   }
   const wrongAge=s.tick-wrongAt;
   return {onPurpleLand,epochChanged,solved,wrongAt,wrongAge,red:solved?0:dissonantFlash(wrongAge),gold:solved?1:0};
  },
 };
}
export function makeChimeFinish(geometry:BufferGeometry,ranges:readonly {copper:number;mid:number}[],base:Material){
 if(!geometry.hasAttribute('soundingBronze')){
  const mask=new Float32Array(geometry.getAttribute('position').count);
  for(const r of ranges)mask.fill(1,r.copper,r.mid);
  geometry.setAttribute('soundingBronze',new BufferAttribute(mask,1));
 }
 const strength={value:new Vector2()},material=base.clone();
 // Keep the selected tier's original paper shader, normal map, shadows and fog.
 // One material / one draw: only the real bronze triangles receive the extra light.
 material.customProgramCacheKey=()=>base.customProgramCacheKey()+'.chime-finish-1';
 material.onBeforeCompile=(s,r)=>{
  base.onBeforeCompile(s,r);
  s.uniforms.chimeStrength=strength;
  s.vertexShader='attribute float soundingBronze; varying float vSoundingBronze;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSoundingBronze=soundingBronze;');
  s.fragmentShader='varying float vSoundingBronze; uniform vec2 chimeStrength;\n'+s.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    float red=vSoundingBronze*chimeStrength.x, gold=vSoundingBronze*chimeStrength.y;
    float hammered=clamp(.32+1.35*dot(diffuseColor.rgb,vec3(.21,.72,.07)),.36,1.15);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.04,.009,.029)*hammered,red);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.36,.50,.028)*hammered,gold);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    totalEmissiveRadiance+=hammered*(red*vec3(.40,.002,.009)+gold*vec3(.45,.146,.005));`);
 };
 return {material,frame(age:number,solved:boolean){strength.value.set(solved?0:dissonantFlash(age),solved?1:0);}};
}
