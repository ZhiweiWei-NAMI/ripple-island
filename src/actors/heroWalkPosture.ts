/**
 * Upright, stretched walking & jogging posture calibration for the hero courier (T-CHK-025).
 * Pure math module: keeps torso forward pitch within [0°, 8°] (<= 0.14 rad),
 * counter-pitches the head so gaze remains level-to-slightly-lifted (>= 0° world elevation),
 * maintains a tall pelvis carriage, and preserves natural counter-twist, breathing, and open arm swing.
 */

const TAU = Math.PI * 2;
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const sm = (v: number) => {
  const t = cl(v);
  return t * t * (3 - 2 * t);
};

export const HERO_UPRIGHT_WALK_BOUNDS = {
  minTorsoPitchDeg: 0,
  maxTorsoPitchDeg: 8,
  maxTorsoPitchRad: (8 * Math.PI) / 180,
  minHeadElevationDeg: 0,
  maxHeadElevationDeg: 6,
} as const;

export interface HeroUprightPostureInput {
  speed: number;
  phase: number;
  breath: number;
  turn: number;
  yaw: number;
}

export interface HeroArmPosture {
  arm: [number, number, number];
  elbow: [number, number, number];
  hand: [number, number, number];
}

export interface HeroUprightPosture {
  walk: number;
  run: number;
  torsoPitchDeg: number;
  hipsOffset: [number, number, number];
  hipsRot: [number, number, number];
  spineRot: [number, number, number];
  chestRot: [number, number, number];
  headRot: [number, number, number];
  armL: HeroArmPosture;
  armR: HeroArmPosture;
}

export function computeHeroUprightPosture(input: HeroUprightPostureInput): HeroUprightPosture {
  const walk = sm(input.speed / 2.65);
  const run = sm((input.speed - 3.22) / 1.17);
  const step = Math.cos(TAU * input.phase);
  const wave = Math.sin(TAU * input.phase);
  const rotor = step + 0.12 * wave;
  const trough = -Math.cos(4 * Math.PI * (input.phase - 0.01));
  const br = input.breath;
  const turn = cl(input.turn, -1, 1);

  // Tall, buoyant pelvis carriage over the bearing heel (no crouch/slump).
  const hipsOffset: [number, number, number] = [
    0.015 * walk * wave,
    -0.020 - 0.014 * walk - 0.030 * run + (0.010 + 0.006 * run) * walk * trough,
    0,
  ];

  // Upright, naturally stretched spine: ~1.0° in walk, ~5.35° (±0.35° breath) in full sprint.
  const hipsX = 0.35 + 0.95 * run;
  const spineX = 0.35 + 2.15 * run;
  const chestX = 0.30 + 1.25 * run + 0.35 * br;
  const torsoPitchDeg = hipsX + spineX + chestX;

  const hipsRot: [number, number, number] = [hipsX, 4.8 * walk * step, 1.6 * walk * wave];
  const spineRot: [number, number, number] = [spineX, -4.6 * walk * step, 0.85 * walk * wave - 1.15 * turn];
  const chestRot: [number, number, number] = [chestX, -4.2 * walk * step, 1.35 * turn - 0.48 * walk * wave];

  // Counter-pitch head against torso lean so world gaze stays level-to-slightly-lifted (+1.4° ~ +2.0°).
  const headX = -torsoPitchDeg - 1.45 - 0.30 * walk * trough - 0.25 * run;
  const headY = -Math.sign(Math.sin(input.yaw)) * Math.abs(Math.sin(input.yaw)) ** 3 * 7 + 1.6 * walk * step;
  const headZ = 0.7 * turn - 0.5 * walk * wave + 0.35 * breathSafe(br);
  const headRot: [number, number, number] = [headX, headY, headZ];

  const makeArm = (g: 1 | -1): HeroArmPosture => ({
    // Arms hang and swing openly past the hip rather than tucking in front of the chest.
    arm: [14 + g * (28 + 10 * run) * rotor * walk - 2 * run, g * 1.2 * walk, g * (8.0 + 1.5 * walk)],
    elbow: [-8 - 4 * walk - 14 * run + g * (4 + 6 * run) * walk * step, g * 1.6 * walk, 0],
    hand: [-2 - 2.2 * walk, g * 2 * walk, 0],
  });

  return {
    walk,
    run,
    torsoPitchDeg,
    hipsOffset,
    hipsRot,
    spineRot,
    chestRot,
    headRot,
    armL: makeArm(1),
    armR: makeArm(-1),
  };
}

function breathSafe(br: number): number {
  return Number.isFinite(br) ? br : 0;
}
