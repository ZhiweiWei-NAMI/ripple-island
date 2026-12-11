import {MAPLE_BURN_TICKS,MAPLE_OPEN} from "./maple-fuse.ts";
import { ISLAND_IDS } from "../islands/contract.ts";
import { OUTER, SKILLS, ITEMS, outer, type Journey } from "./campaign-types.ts";
const finite = (n: unknown, min: number, max: number) =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const whole = (n: unknown, min: number, max: number) =>
  Number.isInteger(n) && finite(n, min, max);
const strings = (a: unknown, allowed?: readonly string[], max = 500) =>
  Array.isArray(a) &&
  a.length <= max &&
  new Set(a).size === a.length &&
  a.every(
    (s) =>
      typeof s === "string" &&
      s.length <= 96 &&
      (!allowed || allowed.includes(s)),
  );
export function savedJourney(x: unknown): x is Journey {
  if (!x || typeof x !== "object") return false;
  const j = x as Journey;
  try {
    return (
      j.transition === undefined &&
      j.mooring === undefined &&
      j.encounter == null &&
      Number.isFinite(j.wind.x) &&
      Number.isFinite(j.wind.z) &&
      ISLAND_IDS.includes(j.island) &&
      ["land", "sea"].includes(j.region) &&
      ["foot", "boat"].includes(j.travel) &&
      (j.region === "land") === (j.travel === "foot") &&
      j.gliding === false &&
      strings(j.keys, OUTER, 5) &&
      j.keys.every((k, i) => k === OUTER[i]) &&
      strings(j.clears, OUTER, 5) &&
      j.clears.every((k) => OUTER.indexOf(k) <= j.keys.length) &&
      j.keys.every((k) => j.clears.includes(k)) &&
      strings(j.skills, SKILLS, 5) &&
      j.skills.length === j.keys.length &&
      j.skills.every((k, i) => k === SKILLS[i]) &&
      (j.windBeat === undefined ||
        (whole(j.windBeat, 0, 2) && (j.windBeat === 0 || j.skills.includes("wind")))) &&
      (j.ordinaryBeat === undefined ||
        (whole(j.ordinaryBeat, 0, 2) && (j.ordinaryBeat === 0 || j.skills.includes("wind")))) &&
      strings(j.visited, ISLAND_IDS) &&
      j.visited.includes(j.island) &&
      (j.keeperTalk === undefined ||
        (j.keeperTalk != null &&
          typeof j.keeperTalk === "object" && !Array.isArray(j.keeperTalk) &&
          typeof j.keeperTalk.fromStart === "boolean" &&
          strings(j.keeperTalk.spokenTo, OUTER, OUTER.length) &&
          Array.from(j.keeperTalk.spokenTo).every(id => j.visited.includes(id)))) &&
      (j.keys.length === 5 || !j.visited.includes("lighthouse-center")) &&
      strings(j.flags) &&
      strings(j.gathered) &&
      whole(j.tradeStep, 0, 6) &&
      (!j.flags.includes("sugar:red-maple") ||
        (j.tradeStep >= 4 && j.flags.includes("trade:3"))) &&
      (j.bellParcelGuide === undefined ||
        (j.bellParcelGuide != null && typeof j.bellParcelGuide === "object" && !Array.isArray(j.bellParcelGuide) &&
          (("island" in j.bellParcelGuide)
            ? (j.bellParcelGuide.side === "field" || j.bellParcelGuide.side === "secret") &&
              ISLAND_IDS.includes(j.bellParcelGuide.island)
            : ["auto", "main", "trade"].includes(j.bellParcelGuide.side)))) &&
      ["unlit", "lit", "postcard"].includes(j.ending) &&
      (j.ending === "unlit" || j.keys.length === 5) &&
      [null, "boat", "moss"].includes(j.postcard) &&
      (j.ending === "postcard") === (j.postcard !== null) &&
      typeof j.room === "string" &&
      j.room.length <= 80 &&
      whole(j.crystals, 0, 9999) &&
      OUTER.every(
        (k) =>
          whole(j.materials[k], 0, 99) &&
          whole(j.puzzles[k] ?? 0, 0, 100) &&
          whole(j.attempts[k] ?? 0, 0, 999999),
      ) &&
      (Object.keys(ITEMS) as (keyof typeof ITEMS)[]).every(
        (s) =>
          Array.isArray(j.owned[s]) &&
          new Set(j.owned[s]).size === j.owned[s].length &&
          j.owned[s].every((i) => whole(i, 0, ITEMS[s].length - 1)) &&
          ((s === "hat" && j.equipment[s] === -1) ||
            j.owned[s].includes(j.equipment[s])),
      ) &&
      typeof j.awakened === "boolean" &&
      (!j.awakened || j.owned.charm.includes(3)) &&
      j.teaMax === (j.awakened ? 3 : 2) &&
      ["wind", "tide"].includes(j.tone) &&
      typeof j.assist === "boolean" &&
      whole(j.blessing, 0, 3) &&
      whole(j.ember, 0, 2) &&
      (j.mapleFuse === undefined || (whole(j.mapleFuse,0,MAPLE_BURN_TICKS-1) &&
        j.skills.includes("ember") && !j.flags.includes(MAPLE_OPEN))) &&
      finite(j.volume, 0, 1) &&
      finite(j.boat.x, -1e4, 1e4) &&
      finite(j.boat.z, -1e4, 1e4) &&
      finite(j.boat.yaw, -1e4, 1e4) &&
      j.boat.speed === 0 &&
      j.glideAltitude === 0 &&
      Array.isArray(j.projectiles) &&
      !j.projectiles.length
    );
  } catch {
    return false;
  }
}
