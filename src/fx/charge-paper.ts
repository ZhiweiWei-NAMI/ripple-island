/** Only the enemy's ground ink reads these. No lights, particles, extra passes or allocation:
 * the supplied progress comes from the fixed-step attack state, never a visual clock.
 * Coordinates and hit tests are the caller's. In particular a predicted roll/propagating
 * sound is open hatching until the physical body/wave arrives, not a solid instant hit.
 * All colour constants are linear RGB (THREE colours are converted once by the shader). */
export const enemyChargePaper = /* glsl */`
float chargeFold(float progress) {
  float t=clamp(progress,0.,1.);
  return mix(t,t*t*(3.-2.*t),.70);
}
// The lighter paper becomes vermilion, rather than simply adding a brighter glowy outline.
// The lacquer front only adds coverage after it reaches a point and cannot blink off.
float chargeWet(float fold,float location) {
  float ragged=smoothstep(max(0.,location-.15),min(1.,location+.15),fold);
  return .81*fold+.19*ragged;
}
vec3 chargeColour(float w) {
  // Choose the direction in display colour space. Interpolating these two inks
  // linearly in light (rather than in pigment) formerly made the early wash
  // BRIGHTER while its rising alpha overtook the very slow initial darkening.
  float shade=w*(1.45-.45*w);
  vec3 ink=mix(vec3(1.,.857,.665),vec3(.735,.161,.095),shade);
  // Display sRGB -> linear working colour; the normal framebuffer conversion
  // below occurs exactly once. This cubic avoids three per-pixel pow calls.
  return ink*(ink*(ink*.305306011+.682171111)+.012522878);
}
float chargeCover(float w) { return .365+.35*w*w; }
`;
