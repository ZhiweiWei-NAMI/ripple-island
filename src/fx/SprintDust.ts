import * as T from "three";
import type { GameState, V2 } from "../game/contract.ts";
import { floorLegal, isSugar, surfaceHeight } from "../game/physics.ts";
import { hasGroundSprint } from "../game/sprint-observation.ts";
import { mapleSpringWetApron } from "../islands/world-data/maple-spring-rest.ts";
import { ARCHIPELAGO, groundHeight, siteOf, surfaceAt, walkable } from "../islands/world.ts";

type Vec3 = V2 & { readonly y: number };
export interface SprintFootfalls {
  readonly tick: number;
  readonly epoch: number;
  readonly mask: number;
  readonly points: readonly [Vec3, Vec3];
}
const CAPACITY = 8, NORMAL_LIFE = 20, QUIET_LIFE = 11;
function nearWet(p: V2, x: number, z: number, rx: number, rz: number) {
  return ((p.x - x) / rx) ** 2 + ((p.z - z) / rz) ** 2 < 1;
}
export function dustGround(s: GameState, p: V2): number | null {
  if (s.mode !== "approach") return null;
  const j = s.journey;
  if (!j) return !isSugar(p) && floorLegal("approach", p, .10) ? surfaceHeight("approach", p) : null;
  if (j.region !== "land" || j.travel !== "foot" || j.transition ||
      !walkable(j.island, p, .10, j.flags)) return null;
  const surface = surfaceAt(j.island, p, j.flags);
  if (surface === "shallows" || surface === "sugar" || surface === "timber" || surface === "updraft") return null;
  // Covers the *drawn* puddle's rough edge as well as the gameplay surface.
  // Conservative margin keeps the foremost little paper edge off the water.
  if (j.island === "moon-shell") {
    const q = siteOf(j.island, "puzzle");
    if (q && nearWet(p, q.x + .29, q.z + .35, 1.23, .93)) return null;
  } else if (j.island === "red-maple") {
    if (mapleSpringWetApron(p)) return null;
    const q = ARCHIPELAGO[j.island].landmarks.find(l => l.id === "mist")?.at;
    if (q && nearWet(p, q.x, q.z, 1.09, .72)) return null;
  }
  return groundHeight(j.island, p);
}

type Puff = {
  born: number; x: number; y: number; z: number; dx: number; dz: number;
  radius: number; mir: number; fx: number;
};
const make = (): Puff => ({ born: -1000, x: 0, y: 0, z: 0, dx: 0, dz: 0, radius: 0, mir: 1, fx: 0 });

/** One depth-tested, unlit mesh inside the already excluded reflection/cast group.
 * All positions are real scene positions. Nothing is painted over the HUD/camera. */
export class SprintDust {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly bank = Array.from({ length: CAPACITY }, make);
  private cursor = 0;
  private epoch = -1;
  private tick = -1;
  private live = 0;
  private readonly points = new Float32Array(CAPACITY * 4);
  private readonly styles = new Float32Array(CAPACITY * 3);
  private readonly worldAttr = new T.InstancedBufferAttribute(this.points, 4).setUsage(T.DynamicDrawUsage);
  private readonly styleAttr = new T.InstancedBufferAttribute(this.styles, 3).setUsage(T.DynamicDrawUsage);
  private readonly media?: MediaQueryList;
  private readonly reduced?: boolean;
  constructor(reduced?: boolean) {
    this.reduced = reduced;
    this.media = reduced === undefined && typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : undefined;
    const geo = new T.InstancedBufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    geo.setIndex([0,1,2, 0,2,3]);
    geo.setAttribute("aPuff", this.worldAttr);
    geo.setAttribute("aStyle", this.styleAttr);
    geo.instanceCount = 0;
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
      uniforms: { warm: { value: new T.Color("#F9E9CB") }, edge: { value: new T.Color("#CEAB7C") } },
      vertexShader: `
        attribute vec4 aPuff; attribute vec3 aStyle; varying vec2 vPaper; varying float vOpacity;
        void main() {
          vec4 p = viewMatrix * vec4(aPuff.xyz, 1.);
          p.xy += position.xy * aPuff.w * vec2(1.0,aStyle.y);
          gl_Position = projectionMatrix * p;
          vPaper = position.xy * vec2(aStyle.z, 1.);
          vOpacity = aStyle.x;
        }
      `,
      fragmentShader: `
        varying vec2 vPaper; varying float vOpacity; uniform vec3 warm; uniform vec3 edge;
        void main() {
          // Flat cut-paper shape: unequal three-part curve, not a luminous disc.
          vec2 p = vPaper;
          float d = min(length((p - vec2(-.46,-.13))*vec2(.92,1.10)) - .40,
                        min(length((p - vec2(.06,.15))*vec2(1.0,1.08)) - .55,
                            length((p - vec2(.53,-.10))*vec2(.96,1.20)) - .38));
          float aa = max(.034, fwidth(d));
          float mask = 1. - smoothstep(-aa, aa, d);
          if (mask * vOpacity < .015) discard;
          float inner = (1. - smoothstep(-.22,-.09,d)) * smoothstep(-.85,.36,p.y);
          gl_FragColor = vec4(mix(edge,warm,.49+.51*inner), vOpacity * mask);
          #include <colorspace_fragment>
        }
      `
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = "moss.sprint-foot-dust";
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.renderOrder = 2;
    this.mesh = mesh;
  }
  private clear() {
    if (this.live) for (const slot of this.bank) slot.born = -1000;
    this.mesh.visible = false;
    this.mesh.geometry.instanceCount = this.live = 0;
  }
  private add(born: number, foot: Vec3, lift: number, dx: number, dz: number, side: number, twin: boolean) {
    const p = this.bank[this.cursor++ % CAPACITY];
    const away = twin ? .245 : .125;
    const lateral = (twin ? -.076 : .048) * side;
    p.born = born; p.x = foot.x - dx * away + dz * lateral;
    p.z = foot.z - dz * away - dx * lateral;
    p.y = lift + (twin ? .085 : .112); p.dx = -dx; p.dz = -dz;
    p.radius = twin ? .110 : .202;
    p.mir = side * (twin ? -1 : 1);
    p.fx = twin ? 1 : 0;
  }
  sync(s: GameState, feet: SprintFootfalls | null) {
    if (s.epoch !== this.epoch) {
      this.clear(); this.epoch = s.epoch; this.tick = s.tick; return;
    }
    if (!hasGroundSprint(s) || !feet) {
      this.clear(); this.tick = s.tick; return;
    }
    if (s.tick === this.tick) return;
    this.tick = s.tick;
    if (dustGround(s, s.hero) === null) { this.clear(); return; }
    const reduced = this.reduced ?? this.media?.matches ?? false;
    const life = reduced ? QUIET_LIFE : NORMAL_LIFE;
    const h = s.hero;
    if (feet.tick === s.tick && feet.epoch === s.epoch) for (let i = 0; i < 2; i++) {
      if (!(feet.mask & (1 << i))) continue;
      const foot = feet.points[i], y = dustGround(s, foot);
      if (y === null || Math.abs(foot.y - y) > .14) continue;
      this.add(s.tick, foot, y, h.vx / h.speed, h.vz / h.speed, i ? -1 : 1, false);
      if (!reduced) this.add(s.tick, foot, y, h.vx / h.speed, h.vz / h.speed, i ? -1 : 1, true);
    }
    let count = 0;
    for (const p of this.bank) {
      const age = s.tick - p.born;
      if (age < 0 || age >= life || (reduced && p.fx !== 0)) { p.born = -1000; continue; }
      const a = age / life, out = 1 - a;
      const scale = p.radius * (.54 + a * .75) * (reduced ? .83 : 1);
      const opacity = (p.fx ? .72 : .89) * out ** 1.65 * (reduced ? .68 : 1);
      const drift = (.25 - .12 * p.fx) * a;
      const at = 4 * count, style = 3 * count++;
      this.points[at] = p.x + p.dx * drift;
      this.points[at+1] = p.y + (reduced ? .032 : .097) * a;
      this.points[at+2] = p.z + p.dz * drift;
      this.points[at+3] = scale;
      this.styles[style] = opacity;
      this.styles[style+1] = p.fx ? .64 : .72;
      this.styles[style+2] = p.mir;
    }
    this.mesh.visible = count > 0;
    this.mesh.geometry.instanceCount = this.live = count;
    if (count) {
      this.worldAttr.clearUpdateRanges(); this.worldAttr.addUpdateRange(0, count * 4); this.worldAttr.needsUpdate = true;
      this.styleAttr.clearUpdateRanges(); this.styleAttr.addUpdateRange(0, count * 3); this.styleAttr.needsUpdate = true;
    }
  }
  dispose() {
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}
