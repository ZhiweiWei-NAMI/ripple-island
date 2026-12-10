import {BufferAttribute,Vector2,type BufferGeometry,type Material} from 'three';

/** All three casts share a response. Peak before the next echo; then bare bronze again.
 * The numbered rail, post, rope and clapper are not part of the emitting surface. */
export function dissonantFlash(age:number){return age<0||age>=23?0:age<=11?1:(23-age)/12;}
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
