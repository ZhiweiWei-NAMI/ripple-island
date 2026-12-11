import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import type { Vector3 } from "three";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { type Diary } from "../src/game/simulation.ts";
import { RULE } from "../src/game/contract.ts";
import {
  createTideInk,
  isTideParry,
  TIDE_PARRY_GOLD_HEX,
  tideReflect,
} from "../src/fx/tide-ink.ts";
import type { SkillInk } from "../src/fx/skill-ink.ts";
import { input } from "./route-tools.ts";

await readyPhysics();

const loadFixture = (name: string): Diary =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

const earnedVestibule = () => loadFixture("earned-purple-west-vestibule");
const earnedBellGate = () => loadFixture("earned-two-seal-great-bell-gate");

interface RecordedPrim {
  kind: "tri" | "quad";
  color: string;
  pts: Array<{ x: number; y: number; z: number }>;
}

function makeRecorderInk() {
  const prims: RecordedPrim[] = [];
  const snap = (v: Vector3) => ({ x: v.x, y: v.y, z: v.z });
  const ink = {
    tri(a: Vector3, b: Vector3, c: Vector3, color: string) {
      prims.push({ kind: "tri", color, pts: [snap(a), snap(b), snap(c)] });
    },
    quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: string) {
      prims.push({ kind: "quad", color, pts: [snap(a), snap(b), snap(c), snap(d)] });
    },
  } as unknown as SkillInk;
  return { ink, prims };
}

function makeGame(diary: Diary) {
  const game = new CampaignGame("low");
  assert.ok(game.load(diary), "fixture must load cleanly");
  game.start();
  return game;
}

async function withAudioHarness(
  fn: (ctx: {
    createFieldAudio: typeof import("../src/fx/audio.ts").createFieldAudio;
    voice: typeof import("../src/fx/audio.ts").voice;
    sounds: Array<{ pcm: string | null; rate: number; gain: number; pan: number }>;
    pcmOf: (k: Parameters<typeof import("../src/fx/audio.ts").voice>[0]) => string;
    triggerUserGesture: () => void;
    finishVoiceLoads: () => void;
  }) => void | Promise<void>,
) {
  const sounds: Array<{ pcm: string | null; rate: number; gain: number; pan: number }> = [];
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  const queue: Array<()=>void> = [];
  const digest = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

  class Howl {
    pcm: string | null;
    active = false;
    gain = 0.7;
    constructor(o: { src: string[] }) {
      const u = o.src[0];
      this.pcm = u.startsWith("data:audio/wav;base64,")
        ? digest(Buffer.from(u.split(",")[1], "base64").subarray(44))
        : null;
    }
    state() {
      return "loaded";
    }
    playing() {
      return this.active;
    }
    play() {
      this.active = true;
      sounds.push({ pcm: this.pcm, rate: 1, gain: this.gain, pan: 0 });
      return sounds.length;
    }
    volume(gain?: number, id?: number) {
      if (gain !== undefined) {
        this.gain = gain;
        if (id) sounds[id - 1].gain = gain;
      }
      return this.gain;
    }
    rate(rate: number, id: number) {
      sounds[id - 1].rate = rate;
    }
    stereo(pan: number, id: number) {
      sounds[id - 1].pan = pan;
    }
    stop() {
      this.active = false;
    }
    mute() {}
    unload() {}
    fade() {}
  }

  const shim = {
    Howl,
    Howler: {
      ctx: { state: "running", resume: () => Promise.resolve() },
      masterGain: {},
      usingWebAudio: true,
      volume() {
        return 0.75;
      },
    },
  };

  const globals = {
    __chk017AudioShim: shim,
    window: {
      performance: globalThis.performance,
      setTimeout(fn:()=>void) {
        // Default path intentionally does not advance optional audio work.
        queue.push(fn); return queue.length;
      },
      clearTimeout() {},
      addEventListener(k: string, f: (e: unknown) => void) {
        if (!listeners.has(k)) listeners.set(k, new Set());
        listeners.get(k)!.add(f);
      },
      removeEventListener(k: string, f: (e: unknown) => void) {
        listeners.get(k)?.delete(f);
      },
    },
    document: { hidden: false },
    navigator: { userActivation: { isActive: true } },
  };

  const undo = Object.keys(globals).map(
    (k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const,
  );
  for (const [k, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  }
  const moduleUrl =
    "data:text/javascript," +
    encodeURIComponent(`export const {Howl,Howler}=globalThis.__chk017AudioShim;/*${Date.now()}_${Math.random()}*/`);
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      if (spec === "howler") return { url: moduleUrl, shortCircuit: true };
      try {
        return next(spec, ctx);
      } catch (e) {
        if (spec.startsWith(".") && !/\.[\w]+$/.test(spec)) {
          return next(spec + ".ts", ctx);
        }
        throw e;
      }
    },
  });

  try {
    const mod = await import(`../src/fx/audio.ts?chk017=${Date.now()}`);
    hook.deregister();
    const pcmOf = (k: Parameters<typeof mod.voice>[0]) => {
      const { channels } = mod.voice(k);
      const samples = channels[0].length;
      const ch = channels.length;
      const raw = new Uint8Array(samples * ch * 2);
      const view = new DataView(raw.buffer);
      for (let j = 0, off = 0; j < samples; j++) {
        for (let c = 0; c < ch; c++, off += 2) {
          const f = Math.max(-1, Math.min(1, channels[c][j]));
          view.setInt16(off, (f < 0 ? 32768 : 32767) * f, true);
        }
      }
      return digest(raw);
    };
    const triggerUserGesture = () => {
      for (const f of listeners.get("keydown") ?? []) {
        f({ type: "keydown", isTrusted: true, repeat: false });
      }
    };
    await fn({
      createFieldAudio: mod.createFieldAudio,
      voice: mod.voice,
      sounds,
      pcmOf,
      triggerUserGesture,
      finishVoiceLoads(){let cap=255;while(queue.length&&cap-->0)queue.shift()!();assert.ok(cap>0);},
    });
  } finally {
    hook.deregister();
    for (const [k, desc] of undo) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete (globalThis as Record<string, unknown>)[k];
    }
  }
}

/** Drive the live Great Bell encounter up to the first sonic lane impact (tick 122). */
function runLiveBellEncounter(
  game: CampaignGame,
  audio: ReturnType<typeof import("../src/fx/audio.ts").createFieldAudio>,
  guardStartFrame: number,
  guardReleaseFrame: number,
) {
  // Enter Great Bell arena via interact edge
  game.step(input({ edges: new Set(["interact"]) }));
  audio.sync(game);
  assert.equal(game.journey.region, "arena");
  assert.equal(game.state.boss?.id, "great-bell");

  let contactTick = -1;
  for (let i = 1; i <= 135; i++) {
    const moveX = i >= 1 && i < 106 ? 1 : 0;
    const guardEdge = i === guardStartFrame;
    const heldGuard = i >= guardStartFrame && i < guardReleaseFrame;
    game.step(
      input({
        x: moveX,
        heldGuard,
        edges: guardEdge ? new Set(["guard"]) : new Set(),
      }),
    );
    audio.sync(game);
    const hasContact = game.state.events.some(
      (e) =>
        e.tick === game.state.tick &&
        (e.kind === "tide-parry" || e.kind === "block" || e.kind === "hurt"),
    );
    if (hasContact && contactTick < 0) {
      contactTick = game.state.tick;
    }
  }
  return contactTick;
}

test("T-CHK-017 positive: live projectile perfect Tide Parry triggers golden splash burst & reflect crisp SFX on the exact same frame", async () => {
  await withAudioHarness(({ createFieldAudio, sounds, pcmOf, triggerUserGesture }) => {
    const game = makeGame(earnedBellGate());
    try {
      const audio = createFieldAudio();
      triggerUserGesture();
      audio.unlock();
      assert.equal(audio.inspect().unlocked, true, "audio must unlock after trusted gesture");
      audio.sync(game);

      // Raise guard at frame 115 so impact arrives inside RULE.parry (age < 9)
      const contactTick = runLiveBellEncounter(game, audio, 115, 130);
      assert.ok(contactTick > 0, "live Great Bell lane must reach hero guard");

      const s = game.state;
      const parryEvent = s.events.find((e) => e.tick === contactTick && isTideParry(e));
      assert.ok(parryEvent, "perfect guard inside RULE.parry must emit tide-parry on contact tick");
      const reflectEvent = tideReflect(s.events, parryEvent);
      assert.ok(reflectEvent, "perfect projectile parry must pair a reflect event on the exact same tick");

      // Verify golden splash burst geometry on frame 0 (age === 0) anchored at contact point
      const tide = createTideInk();
      const { ink, prims } = makeRecorderInk();
      tide.counter(ink, parryEvent, reflectEvent, 0, false);

      const goldSet = new Set<string>(TIDE_PARRY_GOLD_HEX);
      const goldPrims = prims.filter((p) => goldSet.has(p.color));
      assert.ok(
        goldPrims.length >= 6,
        `age=0 perfect parry must emit high-contrast golden splash burst (got ${goldPrims.length} golden primitives)`,
      );
      for (const gp of goldPrims) {
        for (const pt of gp.pts) {
          const d = Math.hypot(pt.x - parryEvent.x, pt.y - parryEvent.y, pt.z - parryEvent.z);
          assert.ok(
            d < 1.35,
            `golden splash vertex must radiate from parry contact point (dist=${d.toFixed(3)}m)`,
          );
        }
      }

      // Reduced-motion (calm=true) still emits fixed golden crest on frame 0
      const calmRec = makeRecorderInk();
      tide.counter(calmRec.ink, parryEvent, reflectEvent, 0, true);
      const calmGold = calmRec.prims.filter((p) => goldSet.has(p.color));
      assert.ok(calmGold.length >= 4, "calm mode must still render golden contact crest on frame 0");

      // Verify 'reflect' crisp SFX and 'tide' SFX both played on the exact same tick (once each)
      const starts = audio.inspect().starts.filter((st) => st.tick === parryEvent.tick);
      const reflectStarts = starts.filter((st) => st.kind === "reflect");
      const tideStarts = starts.filter((st) => st.kind === "tide");
      assert.equal(reflectStarts.length, 1, "reflect crisp SFX must play exactly once on perfect parry tick");
      assert.equal(tideStarts.length, 1, "tide SFX must play once on perfect parry tick");
      assert.equal(tideStarts[0].id,parryEvent.id);
      assert.equal(reflectStarts[0].id,parryEvent.id);
      assert.ok(
        sounds.some((snd) => snd.pcm === pcmOf("reflect")),
        "played audio buffer must include the real synthesized 'reflect' PCM waveform",
      );

      audio.destroy();
    } finally {
      game.dispose();
    }
  });
});

test("T-CHK-017 positive: melee Tide Parry (without separate reflect event) also triggers golden splash & reflect SFX", async () => {
  await withAudioHarness(({ createFieldAudio, sounds, pcmOf, triggerUserGesture }) => {
    const book = JSON.parse(readFileSync(new URL("./fixtures/guard-019-field.json", import.meta.url),"utf8"))["wind-practice-unraised-hit"].book;
    const game = makeGame(book);
    try {
      const s = game.state;
      const audio = createFieldAudio();
      triggerUserGesture();
      audio.unlock();
      assert.equal(audio.inspect().unlocked, true);
      audio.sync(game);

      // Existing earned Wind Lamp skirmish archive. Only ordinary axes and L change.
      game.step(input({edges:new Set(["interact"])}));audio.sync(game);
      assert.equal(game.journey.region,"arena");assert.equal(s.boss?.id,"paper-kite");assert.ok(s.adds?.some(q=>q.id==="wind-guard"));
      assert.ok(s.journey?.skills.includes("tide"));
      const contactAt = s.tick + 112;
      for(let r=1;r<=115;r++){
        const diagonal = r>84&&r<102;
        game.step(input({x:r<=84?1:diagonal?Math.SQRT1_2:0,z:diagonal?Math.SQRT1_2:r>=102&&r<110?-1:0,
          heldGuard:r>=110,edges:r===110?new Set(["guard"]):new Set()}));
        audio.sync(game);audio.sync(game);
      }
      const meleeParry=s.events.find(e=>e.tick===contactAt&&isTideParry(e));
      assert.ok(meleeParry,"the real Paper Kite strike must meet the early guard");
      assert.ok(s.events.some(e=>e.tick===contactAt&&e.kind==="slam"&&e.source==="boss"&&e.target==="world"));
      assert.equal(s.hero.hp,100);
      assert.equal(s.events.some(e=>e.tick===contactAt&&(e.kind==="reflect"||e.kind==="reflect-contact"||e.kind==="hurt")),false);
      assert.equal(tideReflect(s.events,meleeParry),null);
      const starts = audio.inspect().starts.filter((st) => st.tick === meleeParry.tick);
      assert.equal(
        starts.filter((st) => st.kind === "reflect").length,
        1,
        "melee tide-parry must also play reflect crisp SFX on the same tick",
      );
      assert.equal(
        starts.filter((st) => st.kind === "tide").length,
        1,
        "melee tide-parry must play tide SFX once on the same tick",
      );
      assert.ok(
        sounds.some((snd) => snd.pcm === pcmOf("reflect")),
        "played audio buffer must include the real synthesized 'reflect' PCM waveform",
      );

      const tide = createTideInk();
      const { ink, prims } = makeRecorderInk();
      tide.counter(ink, meleeParry, null, 0, false);
      const goldSet = new Set<string>(TIDE_PARRY_GOLD_HEX);
      assert.ok(prims.filter((p) => goldSet.has(p.color)).length >= 6);

      audio.destroy();
    } finally {
      game.dispose();
    }
  });
});

test("T-CHK-017 negative: ordinary block past RULE.parry window plays block only — never golden splash or reflect", async () => {
  await withAudioHarness(({ createFieldAudio, triggerUserGesture }) => {
    const game = makeGame(earnedBellGate());
    try {
      const audio = createFieldAudio();
      triggerUserGesture();
      audio.unlock();
      audio.sync(game);

      // Raise guard early at frame 107 so impact arrives past RULE.parry (age >= 9)
      const contactTick = runLiveBellEncounter(game, audio, 107, 130);
      assert.ok(contactTick > 0, "live Great Bell lane must reach hero guard");

      const s = game.state;
      assert.ok(RULE.parry === 9);
      const blockEv = s.events.find((e) => e.tick === contactTick && e.kind === "block");
      assert.ok(blockEv, "guard past parry window must emit ordinary block");
      assert.equal(
        s.events.some((e) => e.tick === contactTick && (e.kind === "tide-parry" || e.kind === "reflect")),
        false,
        "ordinary block must NOT emit tide-parry or reflect",
      );

      // counter() must reject ordinary block events completely
      const tide = createTideInk();
      const { ink, prims } = makeRecorderInk();
      tide.counter(ink, blockEv, null, 0, false);
      assert.equal(prims.length, 0, "ordinary block must emit 0 golden splash primitives");

      // Audio must play 'block' only — never 'reflect' or 'tide'
      const starts = audio.inspect().starts.filter((st) => st.tick === blockEv.tick);
      assert.equal(starts.filter((st) => st.kind === "block").length, 1);
      assert.equal(starts.filter((st) => st.kind === "reflect").length, 0);
      assert.equal(starts.filter((st) => st.kind === "tide").length, 0);

      audio.destroy();
    } finally {
      game.dispose();
    }
  });
});

test("T-CHK-017 negative: empty guard (raise/hold/release with no attack) never triggers golden splash or reflect", async () => {
  await withAudioHarness(({ createFieldAudio, triggerUserGesture }) => {
    const game = makeGame(earnedVestibule());
    try {
      const s = game.state;
      const audio = createFieldAudio();
      triggerUserGesture();
      audio.unlock();
      audio.sync(game);

      // Raise & hold guard for 15 frames with no incoming attacks, then release for 10 frames
      for (let f = 0; f < 15; f++) {
        game.step(
          input({
            heldGuard: true,
            edges: f === 0 ? new Set(["guard"]) : new Set(),
          }),
        );
        assert.equal(s.hero.phase, "guard", `hero must actually be holding Tide Shield on frame ${f}`);
        audio.sync(game);
      }
      for (let f = 0; f < 10; f++) {
        game.step(input({ heldGuard: false }));
        audio.sync(game);
      }

      assert.equal(
        s.events.some((e) => e.kind === "tide-parry" || e.kind === "reflect" || e.kind === "block"),
        false,
        "empty guard must emit no parry, reflect, or block events",
      );
      const starts = audio.inspect().starts;
      assert.equal(
        starts.some((st) => st.kind === "reflect" || st.kind === "tide" || st.kind === "block"),
        false,
        "empty guard must never play reflect, tide, or block SFX",
      );

      audio.destroy();
    } finally {
      game.dispose();
    }
  });
});

test("reverse-ordered crab projectile keeps the canonical crest, one reflect, then the old pearl contact; unlearned shield plays neither",async()=>{
  const books=JSON.parse(readFileSync(new URL("./fixtures/guard-019-moon.json",import.meta.url),"utf8"));
  for(const [name,learned] of [["moon-two-plates",true],["moon-first-ordinary-block",false]] as const)
    await withAudioHarness(({createFieldAudio,triggerUserGesture,finishVoiceLoads,pcmOf,sounds})=>{
      const game=makeGame(books[name].book),s=game.state,audio=createFieldAudio();
      try{
        assert.equal(game.journey.skills.includes("tide"),learned);
        triggerUserGesture();audio.unlock();finishVoiceLoads();audio.sync(game);
        game.step(input({edges:new Set(["interact"])}));audio.sync(game);
        assert.equal(s.boss?.id,"crab-king");
        const origin=s.tick;
        for(let r=1;r<=120;r++){
          game.step(input({x:r<=110?1:0,run:true,heldGuard:r>=109,edges:r===109?new Set(["guard"]):new Set()}));
          audio.sync(game);audio.sync(game);
        }
        const at=origin+110,events=s.events.filter(e=>e.tick===at),starts=audio.inspect().starts;
        if(!learned){
          assert.equal(events.some(isTideParry),false);
          assert.ok(!starts.some(q=>q.kind==="tide"||q.kind==="reflect"||q.kind==="pearl"));
          assert.ok(!sounds.some(q=>q.pcm===pcmOf("reflect"))); return;
        }
        const catchEvent=events.find(isTideParry);assert.ok(catchEvent);
        const outgoing=tideReflect(events,catchEvent);assert.ok(outgoing&&outgoing.id<catchEvent.id);
        const impact=s.events.find(e=>e.tick===at+1&&e.kind==="reflect-contact");assert.ok(impact);
        assert.deepEqual(impact.health,{owner:"crab-king",before:120,after:97});
        for(const channel of ["tide","reflect"] as const){
          assert.deepEqual(starts.filter(q=>q.kind===channel).map(q=>[q.tick,q.id]),[[at,catchEvent.id]]);
          assert.equal(sounds.filter(q=>q.pcm===pcmOf(channel)).length,1);
        }
        assert.deepEqual(starts.filter(q=>q.kind==="pearl").map(q=>[q.tick,q.id]),[[at+1,impact.id]]);
        assert.equal(sounds.filter(q=>q.pcm===pcmOf("pearl")).length,1);
      }finally{audio.destroy();game.dispose();}
    });
});
