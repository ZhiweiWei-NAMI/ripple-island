import type {ShaderMaterial} from 'three';
/** Distance filtering for the actual navigable ocean. At this exceptional
 * footprint the native one-metre ripples alias into diagonal stripes. Keep its
 * world-space bathymetry, live time and shoreline instead of drawing a card. */
export function prepareLookoutWater(sea:ShaderMaterial){
  sea.uniforms.lookoutWater={value:0};
  const marker='#include <tonemapping_fragment>';
  sea.fragmentShader='uniform float lookoutWater;\n'+sea.fragmentShader.replace(marker,`
  if(lookoutWater>0.0) {
    vec2 w=vW.xz;
    float shelf=texture2D(depthField,clamp((w-depthMap.xy)/depthMap.zw,.002,.998)).r*1.8;
    float broad=.50+.21*sin(w.x*.067+w.y*.115+sin(w.y*.092)*.68-time*.086)
                        +.13*sin(w.x*.126-w.y*.041+time*.061)
                        +.065*sin(w.y*.18-w.x*.043+time*.098);
    vec3 blue=mix(vec3(.044,.159,.204),vec3(.081,.237,.261),broad);
    blue=mix(blue,vec3(.169,.360,.332),(1.-smoothstep(.09,1.24,shelf))*.73);
    blue=mix(blue,vec3(.56,.62,.50),(1.-smoothstep(.07,.24,shelf))*.60);
    // Sparse, elongated glints break in and out on long swells; no tiny, tiled waves.
    float flick=smoothstep(.945,.999,sin(w.y*.97+w.x*.11+.35*sin(w.x*.6)-time*.27))*
                smoothstep(.87,.98,sin(w.x*.36-w.y*.13+sin(w.y*.17)))*(.55+.40*broad);
    blue+=vec3(.034,.042,.035)*flick;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,blue,lookoutWater);
  }
  `+marker);
}
