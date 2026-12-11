import * as T from 'three';
import {FIELD,RULE,WORLD,type CombatCue,type GameState,type Pawn,type Runtime} from '../game/contract.ts';
import {authoredWarningStrike,guideTip,warningGuideGLSL} from './warning-guide.ts';
import {chargeInk,releaseFraction,warningInkGLSL} from './warning-rim.ts';
import {chargeLanternSwirl,lanternSwirlGLSL} from './lantern-gust-ink.ts';

export type TelegraphDismissReason =
  | 'live'
  | 'inactive-mode'
  | 'no-foe-or-cue'
  | 'lane-cue'
  | 'foe-dead'
  | 'phase-ended'
  | 'strike-released';

export interface TelegraphLifecycleResult {
  visible: boolean;
  hot: boolean;
  arrived: boolean;
  first: number;
  last: number;
  reason: TelegraphDismissReason;
}

const YF = 0.027;
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

const VX = `varying vec2 vXZ;void main(){vec4 wp=modelMatrix*vec4(position,1.);vXZ=wp.xz; gl_Position=projectionMatrix*viewMatrix*wp;}`;
const FK = `varying vec2 vXZ;uniform vec2 uFoot,uDir,uSideSlope,uLanternSwirl;uniform vec4 uCharge;uniform float uRadius,uDisc,uActive,uSafeX,uRay,uLaunch,uGuide,uArrived;
${warningInkGLSL}
${warningGuideGLSL}
${lanternSwirlGLSL}
void main(){vec2 rel=vXZ-uFoot;float len=length(rel), fw=dot(rel,uDir),side=dot(rel,vec2(uDir.y,-uDir.x));
 float d=len-uRadius;if(uDisc<.5)d=max(d,abs(side)*uSideSlope.x-fw*uSideSlope.y);d=max(d,uSafeX-vXZ.x);
 // Antialias only on the inside: no paint lies in the nominal safe area.
 float aa=clamp(fwidth(d)*.86,.004,.022);if(d>=0.)discard;
 float clip=1.-smoothstep(-aa,0.,d);
 float travel=uGuide,front=warningGuide(len,travel,aa,0.);
 float flood=1.-smoothstep(travel-.032,travel+.032,len);
 float hatch=abs(fract((fw+side*.62)*2.65)-.5);
 // Launch-only sectors forecast travel; hatching can never read as a disk of
 // instant damage. The actual moving object is still painted by liveShot.
 float hint=1.-smoothstep(.052,.105,hatch);
 float base=mix(uCharge.y+.125*front*(1.-uCharge.y/.68),.77*(uCharge.y+.105*front)*hint,uLaunch);
 vec3 wash=mix(warningPigment(uCharge.w),vec3(.255,.031,.040),flood*.17*uCharge.w);
 wash=mix(wash,vec3(.99,.370,.089),front*.71);
 float under=1.-smoothstep(.033,.045+aa,abs(d+.049));
 float edge=1.-smoothstep(.008,.022+aa,abs(d+.027));
 float key=(1.-smoothstep(.008,.022+aa,abs(d+.108)))*smoothstep(.23,.32,fract((fw+side*.43)*2.4));
 vec3 col;
 float alpha;
 if(uActive>.5){
  col=vec3(.87,.189,.025);alpha=mix(.285,.04,uLaunch);
  if(uDisc<.5){float a=atan(side,fw);float ray=(1.-smoothstep(.235,.285,abs(a-uRay)))*smoothstep(.15,.44,len)*(1.-smoothstep(uRadius-.09,uRadius,len));col=mix(col,vec3(.94,.307,.043),ray*.50);alpha+=.15*ray;}
 }else{col=wash;alpha=base;}
 // Printed into this actual ground cue: no extra mesh, bright overlay or new warning radius.
 if(uLanternSwirl.x>0.){
  float curl=lanternPaperCurl(rel,len,uRadius,uLanternSwirl.y,aa)*uLanternSwirl.x;
  vec3 slate=mix(vec3(.245,.080,.052),vec3(.064,.122,.107),uCharge.w);
  col=mix(col,slate,curl);
  alpha=max(alpha,.87*curl);
 }
 col=mix(col,vec3(.211,.055,.036),under);
 vec3 brick=mix(vec3(.99,.403,.072),vec3(1.,.609,.165),uActive);
 // Two ivory/brick accents only on the fixed inside seam, not the wash.
 col=mix(col,mix(brick,vec3(1.,.93,.78),.72*uCharge.z*(1.-uActive)),edge);
 col=mix(col,vec3(.96,.410,.088),key*.65);
 alpha=max(alpha,max(.74*under,max(.94*edge,.43*key)));
 // A single copper stitch joins the fixed seam at the first actual release.
 // This is not a third ivory pre-attack pulse and stays inside the same footprint.
 if(uArrived>.5){
  float arrive=warningTurnover(len,uGuide,aa);
  col=mix(col,vec3(1.,.445,.102),arrive*.88);alpha=max(alpha,.82*arrive);
 }
 gl_FragColor=vec4(col,clamp(alpha,0.,1.)*clip);
 #include <colorspace_fragment>
}`;

const HIDDEN = (reason: TelegraphDismissReason, first = 0, last = 0): TelegraphLifecycleResult => ({
  visible: false,
  hot: false,
  arrived: false,
  first,
  last,
  reason,
});

/**
 * T-CHK-014: Authoritative dismissal gate for enemy/boss ground telegraph rings.
 * - Keeps windup progression untouched (T-CHK-011/012/013 stay owned by warning-rim.ts).
 * - Dismisses cleanly immediately after strike release (<= 1 arrival frame) so no
 *   semi-transparent ghost lingers on the floor.
 * - Immediately dismisses on foe death, stun/hurt/recover/phase switch, or scene/mode exit.
 */
export function evaluateTelegraphLifecycle(
  s: Pick<GameState, 'playing' | 'mode' | 'tick' | 'epoch' | 'events' | 'journey'>,
  foe: Pawn | null | undefined,
  cue: CombatCue | null | undefined,
): TelegraphLifecycleResult {
  if (!s.playing || s.mode !== 'arena' || (s.journey && s.journey.region !== 'arena')) {
    return HIDDEN('inactive-mode');
  }
  if (!foe || !cue) return HIDDEN('no-foe-or-cue');
  if (cue.lane) return HIDDEN('lane-cue');
  if (foe.hp <= 0 || foe.phase === 'dead') return HIDDEN('foe-dead');
  if (foe.phase !== 'windup' && foe.phase !== 'active') return HIDDEN('phase-ended');

  const floorStrike = cue.kind === 'slam';
  const first = cue.activeFirst ?? (floorStrike ? RULE.slamImpact : RULE.sweepFirst);
  const last = cue.activeLast ?? (floorStrike ? RULE.slamImpact : RULE.sweepLast);

  if (foe.phase === 'windup') {
    return {visible: true, hot: false, arrived: false, first, last, reason: 'live'};
  }

  const tt = foe.phaseT;
  if (floorStrike) {
    const landing = tt >= first;
    const hitAt = landing
      ? authoredWarningStrike(s.events, s.tick - (tt - first), s.epoch, 'slam', cue.target)
      : -1;
    const landed = hitAt === s.tick;
    if (landing && !landed && (hitAt >= 0 || (foe.grounded && foe.y < 0.07) || tt > last + 1)) {
      return HIDDEN('strike-released', first, last);
    }
    return {visible: true, hot: landed, arrived: landed, first, last, reason: 'live'};
  }

  // Non-slam strikes (e.g. sweep / ranged cone): keep at most the single release
  // arrival frame (tt === first), then dismiss crisply on tt >= first + 1.
  if (tt > first) {
    return HIDDEN('strike-released', first, last);
  }
  const released = tt === first;
  return {visible: true, hot: released, arrived: released, first, last, reason: 'live'};
}

/** Zero every opacity/charge/pulse uniform on a ground floorGauge material when dismissed. */
export function resetFloorGaugeUniforms(uniforms: Record<string, T.IUniform>): void {
  if (uniforms.uCharge?.value && typeof uniforms.uCharge.value.set === 'function') {
    uniforms.uCharge.value.set(0, 0, 0, 0);
  }
  if (uniforms.uLanternSwirl?.value && typeof uniforms.uLanternSwirl.value.set === 'function') {
    uniforms.uLanternSwirl.value.set(0, 0);
  }
  if (uniforms.uActive) uniforms.uActive.value = 0;
  if (uniforms.uArrived) uniforms.uArrived.value = 0;
  if (uniforms.uGuide) uniforms.uGuide.value = 0;
  if (uniforms.uProgress) uniforms.uProgress.value = 0;
  if (uniforms.uLaunch) uniforms.uLaunch.value = 0;
  if (uniforms.uRay) uniforms.uRay.value = 20;
}

/** Zero every opacity/charge/wave uniform on bellPaper material when dismissed. */
export function resetBellPaperUniforms(uniforms: Record<string, T.IUniform>): void {
  if (uniforms.uCharge?.value && typeof uniforms.uCharge.value.set === 'function') {
    uniforms.uCharge.value.set(0, 0, 0, 0);
  }
  if (uniforms.uWave) uniforms.uWave.value = 0;
  if (uniforms.uArrived) uniforms.uArrived.value = 0;
  if (uniforms.uGuide) uniforms.uGuide.value = 0;
  if (uniforms.uAge) uniforms.uAge.value = 0;
}

/** Zero every opacity/approach uniform on rollerPaper material when dismissed. */
export function resetRollerPaperUniforms(uniforms: Record<string, T.IUniform>): void {
  if (uniforms.uApproach) uniforms.uApproach.value = 0;
  if (uniforms.uHot) uniforms.uHot.value = 0;
  if (uniforms.uSolid) uniforms.uSolid.value = 0;
}

/**
 * Pooled ground telegraph mesh & ShaderMaterial used by FieldFX.
 * Calling `clear()` (or `draw(null, ...)`) immediately hides the mesh, zeroes all
 * opacity/pulse/fill uniforms, and resets windup tracking for clean next-cycle reuse.
 */
export function floorGauge() {
  const outline = WORLD.arena.outline;
  const shape = new T.Shape();
  outline.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  shape.closePath();
  const geo = new T.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mat = new T.ShaderMaterial({
    name: 'Moss · true amber ground footprint',
    uniforms: {
      uFoot: {value: new T.Vector2()},
      uSafeX: {value: FIELD.arenaSafeX},
      uRay: {value: 0},
      uLaunch: {value: 0},
      uGuide: {value: 0},
      uArrived: {value: 0},
      uDir: {value: new T.Vector2()},
      uSideSlope: {value: new T.Vector2()},
      uCharge: {value: new T.Vector4()},
      uLanternSwirl: {value: new T.Vector2()},
      uRadius: {value: 1},
      uHalf: {value: 1},
      uDisc: {value: 1},
      uProgress: {value: 0},
      uActive: {value: 0},
    },
    vertexShader: VX,
    fragmentShader: FK,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'fx.physical-ground-forewarning';
  mesh.position.y = YF;
  mesh.visible = false;
  mesh.renderOrder = 2;

  let windId = -1;
  let windSpan = 0;
  let ownerId = '';

  const clear = () => {
    mesh.visible = false;
    windId = -1;
    windSpan = 0;
    ownerId = '';
    resetFloorGaugeUniforms(mat.uniforms);
  };

  return {
    mesh,
    clear,
    draw(
      q: CombatCue | null,
      active: boolean,
      ray: number,
      launch = false,
      foe?: NonNullable<Runtime['state']['boss']>,
      first = 0,
      calm = false,
      arrived = false,
      lantern = false,
    ) {
      if (!q || !foe) {
        clear();
        return;
      }
      mesh.visible = true;
      const u = mat.uniforms;
      const disc = q.kind === 'slam';
      const c = disc ? q.target : q.origin;
      const foeKey = foe.id ?? '';
      if (foe.phase === 'windup') {
        ownerId = foeKey;
        windId = foe.actionId;
        windSpan = foe.phaseDuration;
      } else if (foeKey !== ownerId || foe.actionId !== windId + 1) {
        windSpan = 0;
      }
      const span = windSpan + first;
      const shown = foe.phase === 'windup' ? foe.phaseT : windSpan + foe.phaseT;
      const p = arrived || active ? 1 : !windSpan ? 0 : releaseFraction(Math.min(shown, span - 1), span);
      u.uArrived.value = arrived ? 1 : 0;
      u.uGuide.value = guideTip(p, 0, q.radius, arrived, 0.027);
      u.uFoot.value.set(c.x, c.z);
      u.uDir.value.set(Math.sin(q.yaw), Math.cos(q.yaw));
      u.uSideSlope.value.set(Math.cos(q.halfAngle), Math.sin(q.halfAngle));
      u.uRadius.value = Math.max(0.01, q.radius);
      u.uHalf.value = q.halfAngle;
      u.uDisc.value = disc ? 1 : 0;
      u.uActive.value = active ? 1 : 0;
      u.uLaunch.value = launch ? 1 : 0;
      u.uRay.value = ray;
      u.uProgress.value = cl(q.progress);
      chargeInk(p, calm, u.uCharge.value);
      if (lantern) chargeLanternSwirl(p, q.yaw, calm, u.uLanternSwirl.value);
      else u.uLanternSwirl.value.set(0, 0);
    },
    dispose() {
      clear();
      geo.dispose();
      mat.dispose();
    },
  };
}
