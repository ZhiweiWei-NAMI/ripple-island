import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Euler, OrthographicCamera, Scene, Vector3, type Object3D} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {parseDiary} from '../src/game/save.ts';
import {BELL_BREATH, BellBreathGate} from '../src/game/bell-parcel.ts';
import {resolveNpcDialogue, closeKeeperSpeech, keeperSpeech} from '../src/game/npc-dialogue.ts';
import {STAMP_TICKS, keeperStampTrack, resolveKeeperStampVisual, showKeeperStamp} from '../src/presentation/keeper-emote.ts';
import {readPack} from '../src/presentation/pack-ledger.ts';
import {publishSpeakerScreen, watchSpeaker, type ScreenSpeaker} from '../src/presentation/npc-sight.ts';
import {ARCHIPELAGO, dist, siteOf} from '../src/islands/world.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {StallKeepers} from '../src/actors/stallKeepers.ts';
import {button, input} from './route-tools.ts';

const books = JSON.parse(
  fs.readFileSync(new URL('./fixtures/earned-bell-parcel.json', import.meta.url), 'utf8'),
);
await readyPhysics();

const xyz = (o: Object3D) => o.getWorldPosition(new Vector3());
const gap = (a: Object3D, b: Object3D) => xyz(a).distanceTo(xyz(b));
const eulerOf = (o: Object3D) => new Euler().setFromQuaternion(o.quaternion, 'YXZ');
const avg = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const span = (xs: readonly number[]) => Math.max(...xs) - Math.min(...xs);

function fakeStampHost() {
  const props = new Map<string, string>();
  return {
    hidden: true,
    dataset: {} as Record<string, string | undefined>,
    style: {
      transform: '',
      setProperty(k: string, v: string) {
        props.set(k, v);
      },
      getPropertyValue(k: string) {
        return props.get(k) ?? '';
      },
    },
  } as unknown as HTMLSpanElement;
}

function mountBellScene(book: 'empty' | 'carrying') {
  const g = new CampaignGame('low');
  assert.ok(g.load(books[book].diary));
  g.start();
  const s = g.state;
  const scene = new Scene();
  const hero = makeCourier();
  const anim = new CourierPose(hero);
  const palm =
    hero.world.getObjectByName('moss.hero.palm.L') ??
    hero.world.getObjectByName('moss.hero.travel.helm.L');
  assert.ok(palm, 'hero receiving palm must exist');
  const keepers = new StallKeepers(palm);
  scene.add(hero.world, keepers.group);
  const gate = new BellBreathGate();
  const audio: number[] = [];

  const draw = () => {
    anim.update(s);
    hero.world.updateMatrixWorld(true);
    keepers.update(s);
    if (gate.take(s, keeperSpeech(s)?.id, true)) audio.push(s.tick);
  };
  const step = (n = 1) => {
    while (n-- > 0) {
      g.step(input());
      draw();
    }
  };
  const interact = () => {
    button(g, 'interact');
    draw();
  };
  const finishSpeech = () => {
    let guard = 0;
    while (keeperSpeech(s) && guard++ < 16) interact();
    assert.equal(keeperSpeech(s), null);
    step(10);
  };
  const node = (name: string, root: Object3D = keepers.group) => {
    const found = root.getObjectByName(name);
    assert.ok(found, `missing 3D node ${name}`);
    return found;
  };
  const tradeBag = () =>
    readPack(g.journey, g.tea)
      .filter(x => x.group === '换物')
      .map(x => x.name);

  step(6);
  return {
    g,
    s,
    scene,
    keepers,
    palm,
    audio,
    draw,
    step,
    interact,
    finishSpeech,
    node,
    tradeBag,
    speakerScreen(): ScreenSpeaker {
      const anchor = keepers.speakerAnchor();
      assert.ok(anchor, 'bell speaker gaze anchor must be mounted');
      return {
        line: keeperSpeech(s),
        anchor,
        epoch: s.epoch,
        name: '音痴钟壳兽',
        asset: 'bell',
        tint: '#837099',
        prompt: false,
        reachable: true,
        x: 420,
        y: 210,
        w: 844,
        h: 390,
      };
    },
    sampleRigWindow(ticks: number) {
      const headPitch: number[] = [];
      const headRoll: number[] = [];
      const lidPitch: number[] = [];
      const bodyY: number[] = [];
      const bodyPitch: number[] = [];
      const shellPitch: number[] = [];
      const shellRoll: number[] = [];
      const clapperSpread: number[] = [];
      const soleL: number[] = [];
      const soleR: number[] = [];
      const head = node('moss.trader.bell.head.look');
      const lidL = node('moss.trader.bell.lid.L');
      const body = node('moss.trader.bell.body.core');
      const shell = node('moss.trader.bell.shell.swing');
      const r0 = node('moss.trader.bell.ringer.0');
      const r1 = node('moss.trader.bell.ringer.1');
      const r2 = node('moss.trader.bell.ringer.2');
      const footL = node('moss.trader.bell.anchor.sole.L');
      const footR = node('moss.trader.bell.anchor.sole.R');

      for (let i = 0; i < ticks; i++) {
        step(1);
        const eh = eulerOf(head);
        const eb = eulerOf(body);
        const es = eulerOf(shell);
        const c0 = eulerOf(r0).z;
        const c1 = eulerOf(r1).z;
        const c2 = eulerOf(r2).z;
        headPitch.push(eh.x);
        headRoll.push(eh.z);
        lidPitch.push(eulerOf(lidL).x);
        bodyY.push(body.position.y);
        bodyPitch.push(eb.x);
        shellPitch.push(es.x);
        shellRoll.push(es.z);
        clapperSpread.push(Math.max(c0, c1, c2) - Math.min(c0, c1, c2));
        soleL.push(xyz(footL).y);
        soleR.push(xyz(footR).y);
      }
      const actorRoot = node('moss.trader.bell');
      return {
        motion: actorRoot.userData.motion as Record<string, unknown>,
        meanHeadPitch: avg(headPitch),
        minHeadPitch: Math.min(...headPitch),
        meanHeadRoll: avg(headRoll),
        headRollSpan: span(headRoll),
        meanLidPitch: avg(lidPitch),
        meanBodyY: avg(bodyY),
        bodyYSpan: span(bodyY),
        meanBodyPitch: avg(bodyPitch),
        meanShellPitch: avg(shellPitch),
        shellRollSpan: span(shellRoll),
        meanClapperSpread: avg(clapperSpread),
        soleDrift: Math.max(span(soleL), span(soleR)),
      };
    },
    dispose() {
      keepers.dispose();
      hero.dispose();
      g.dispose();
    },
  };
}

test('T-CHK-075: echo-wing Bell Keeper dialogue, emote cues, and 3D posture clearly distinguish before, during, and after conch delivery', () => {
  // Verify Purple Bell echo-wing placement.
  const tradeSite = siteOf('purple-bell', 'trade')!;
  const echoWing = ARCHIPELAGO['purple-bell'].rooms.find(r => r.id === 'echo-wing')!;
  assert.ok(tradeSite && echoWing);
  assert.equal(tradeSite.label, '音痴钟壳兽');
  assert.ok(dist(tradeSite, echoWing.at) < echoWing.r, 'Bell Keeper must reside in echo-wing');

  // 1. BEFORE CONCH DELIVERY (empty-handed in echo-wing)
  const pre = mountBellScene('empty');
  let beforeIdle: ReturnType<typeof pre.sampleRigWindow>;
  try {
    assert.equal(pre.g.journey.island, 'purple-bell');
    assert.equal(pre.g.journey.tradeStep, 0);

    beforeIdle = pre.sampleRigWindow(140);
    assert.equal(beforeIdle.motion.bellStage, 'offkey-before');
    assert.equal(beforeIdle.motion.cycleRate, 0.43);
    assert.ok(beforeIdle.meanHeadPitch > 0.16, `expected downcast pre-trade head pitch, got ${beforeIdle.meanHeadPitch}`);
    assert.ok(beforeIdle.meanHeadRoll > 0.13, `expected troubled head tilt before trade, got ${beforeIdle.meanHeadRoll}`);
    assert.ok(beforeIdle.meanLidPitch > 0.10, 'expected worried drooped eyelids before trade');
    assert.ok(beforeIdle.meanShellPitch > 0.10, 'expected drooped bell shell before trade');
    assert.ok(beforeIdle.meanClapperSpread > 0.08, 'expected discordant out-of-phase clappers before trade');
    assert.ok(beforeIdle.soleDrift < 0.002, `expected planted soles before trade, drift=${beforeIdle.soleDrift}`);

    // Both first-meet and revisit before conch delivery express off-key distress & confused '?' emote.
    for (const contact of ['first', 'repeat', 'unknown'] as const) {
      const beat = resolveNpcDialogue('purple-bell', null, 0, contact);
      const joined = beat.pages.join(' ');
      assert.match(joined, /跑调/);
      assert.match(joined, /月贝岛.*青蛙.*走音的小海螺/);
      const vis = resolveKeeperStampVisual(
        {island: 'purple-bell', asset: 'bell', emotion: beat.emotion, bellStage: 'offkey-before'},
        6,
      );
      assert.equal(vis.cut, 'request');
      assert.equal(vis.bellCue, 'confused');
    }

    // Live interaction before having the conch: confused stamp, distressed dialogue, zero item/prop trigger.
    pre.interact();
    const preLine = keeperSpeech(pre.s)!;
    assert.ok(preLine);
    assert.equal(preLine.bellStage, 'offkey-before');
    assert.match(preLine.text, /跑调/);
    assert.match(preLine.text, /走音的小海螺/);
    assert.equal(pre.g.journey.tradeStep, 0);
    assert.deepEqual(pre.tradeBag(), []);

    const preTrack = keeperStampTrack();
    const preHost = fakeStampHost();
    const preStamp = preTrack.sample(pre.s, pre.speakerScreen(), [])!;
    assert.ok(preStamp);
    assert.equal(preStamp.cut, 'request');
    assert.equal(preStamp.bellCue, 'confused');
    showKeeperStamp(preHost, preStamp);
    assert.equal(preHost.dataset.emotion, 'request');
    assert.equal(preHost.dataset.bellCue, 'confused');

    const beforeTalk = pre.sampleRigWindow(40);
    assert.equal(beforeTalk.motion.bellStage, 'offkey-before');
    assert.ok(beforeTalk.meanHeadPitch > 0.15);
    assert.equal(pre.node('bell-parcel.A043').visible, false);
    assert.equal(pre.node('bell-parcel.A044').visible, false);
    assert.deepEqual(pre.audio, []);
  } finally {
    pre.dispose();
  }

  // 2. CONCH DELIVERY PERFORMANCE & 3. POST-DELIVERY REVISIT + SAVE/LOAD
  const run = mountBellScene('carrying');
  try {
    assert.deepEqual(run.tradeBag(), ['走音的小海螺']);
    assert.equal(run.g.journey.tradeStep, 2);
    // Even while carrying the conch, before pressing interact the keeper is still in offkey-before idle.
    assert.equal((run.node('moss.trader.bell').userData.motion as Record<string, unknown>).bellStage, 'offkey-before');

    const handR = run.node('moss.trader.bell.mount.hand.R');
    const lip = run.node('bell-parcel.native-lip');
    const conch = run.node('bell-parcel.A043');
    const jar = run.node('bell-parcel.A044');
    const tip = run.node('bell-parcel.conch-blowing-tip');
    const clasp = run.node('bell-parcel.conch-clasp');
    const jarEdge = run.node('bell-parcel.jar-contact');
    const head = run.node('moss.trader.bell.head.look');
    const shell = run.node('moss.trader.bell.shell.swing');

    const crystalsBefore = run.g.journey.crystals;
    run.interact();
    const t0 = run.s.tick;
    const tradeLine = keeperSpeech(run.s)!;
    assert.ok(tradeLine);
    assert.equal(tradeLine.emotion, 'thanks');
    assert.equal(tradeLine.bellStage, 'conch-duet');
    assert.match(tradeLine.text, /海螺.*同一个调/);
    assert.match(tradeLine.text, /紫钟蜂糖罐/);
    assert.match(tradeLine.text, /赤枫岛/);

    // Atomic bag swap: 走音的小海螺 -> 紫钟蜂糖罐
    assert.equal(run.g.journey.tradeStep, 3);
    assert.ok(run.g.journey.flags.includes('trade:2'));
    assert.deepEqual(run.tradeBag(), ['紫钟蜂糖罐']);
    assert.equal(run.g.journey.crystals, crystalsBefore);

    // Emote transitions from surprise ('hello') before BELL_BREATH to musical note ('chat') once conch sounds.
    const duetTrack = keeperStampTrack();
    const duetHost = fakeStampHost();
    const openingStamp = duetTrack.sample(run.s, run.speakerScreen(), [])!;
    assert.equal(openingStamp.emotion, 'thanks');
    assert.equal(openingStamp.cut, 'hello');
    assert.equal(openingStamp.bellCue, 'surprise');
    showKeeperStamp(duetHost, openingStamp);
    assert.equal(duetHost.dataset.emotion, 'hello');
    assert.equal(duetHost.dataset.bellCue, 'surprise');

    const duetHeadPitches: number[] = [];
    const duetShellRolls: number[] = [];
    let resonanceStampChecked = false;

    for (let age = 1; age <= 138; age++) {
      run.step(1);
      if (age >= 28 && age <= 63) {
        assert.equal(conch.visible, true);
        assert.equal(jar.visible, false);
        assert.ok(gap(tip, lip) < 0.008, `conch tip must stay at lips at age=${age}`);
        assert.ok(gap(clasp, handR) < 0.008, `right hand must clasp conch at age=${age}`);
        duetHeadPitches.push(eulerOf(head).x);
        duetShellRolls.push(eulerOf(shell).z);
      }
      if (age === BELL_BREATH + 2 && age < STAMP_TICKS) {
        const noteStamp = duetTrack.sample(run.s, run.speakerScreen(), [])!;
        assert.ok(noteStamp);
        assert.equal(noteStamp.emotion, 'thanks');
        assert.equal(noteStamp.cut, 'chat');
        assert.equal(noteStamp.bellCue, 'resonance-note');
        showKeeperStamp(duetHost, noteStamp);
        assert.equal(duetHost.dataset.emotion, 'chat');
        assert.equal(duetHost.dataset.bellCue, 'resonance-note');
        resonanceStampChecked = true;
      }
      if (age === 134) {
        assert.equal(conch.visible, false);
        assert.equal(jar.visible, true);
        assert.ok(gap(jarEdge, run.palm) < 0.008, 'jar must reach hero receiving palm');
      }
    }
    assert.equal(resonanceStampChecked, true);
    assert.deepEqual(run.audio, [t0 + BELL_BREATH]);
    assert.ok(
      avg(duetHeadPitches) < -0.10,
      `expected chin-up conch blowing head pitch < -0.10, got ${avg(duetHeadPitches)}`,
    );
    assert.ok(
      beforeIdle.meanHeadPitch - avg(duetHeadPitches) > 0.28,
      'conch blowing chin-up pitch must clearly contrast with pre-trade downcast pitch',
    );
    assert.ok(
      span(duetShellRolls) > beforeIdle.shellRollSpan * 1.8,
      `expected resonant shell swing (${span(duetShellRolls)}) > 1.8x pre-trade (${beforeIdle.shellRollSpan})`,
    );

    // Finish trade dialogue and verify post-trade idle + revisit dialogue.
    run.finishSpeech();

    const afterIdle = run.sampleRigWindow(140);
    assert.equal(afterIdle.motion.bellStage, 'tuned-after');
    assert.equal(afterIdle.motion.cycleRate, 0.76);
    assert.ok(afterIdle.motion.cycleRate > (beforeIdle.motion.cycleRate as number));
    assert.ok(afterIdle.meanHeadPitch < -0.09, `expected uplifted post-trade head pitch, got ${afterIdle.meanHeadPitch}`);
    assert.ok(
      beforeIdle.meanHeadPitch - afterIdle.meanHeadPitch > 0.28,
      `expected >0.28 rad head pitch separation, got ${beforeIdle.meanHeadPitch - afterIdle.meanHeadPitch}`,
    );
    assert.ok(
      Math.abs(afterIdle.meanHeadRoll) < 0.025,
      `expected centered symmetric post-trade head roll, got ${afterIdle.meanHeadRoll}`,
    );
    assert.ok(afterIdle.meanLidPitch < -0.04, 'expected bright open eyelids after trade');
    assert.ok(
      afterIdle.meanBodyY > beforeIdle.meanBodyY + 0.018,
      `expected taller buoyant torso after trade (${afterIdle.meanBodyY} vs ${beforeIdle.meanBodyY})`,
    );
    assert.ok(afterIdle.meanShellPitch < -0.07, 'expected lifted bell shell after trade');
    assert.ok(
      afterIdle.shellRollSpan > beforeIdle.shellRollSpan * 1.45,
      `expected wider harmonic shell swing after trade (${afterIdle.shellRollSpan} vs ${beforeIdle.shellRollSpan})`,
    );
    assert.ok(
      afterIdle.meanClapperSpread < 0.005,
      `expected synchronized clappers after trade, spread=${afterIdle.meanClapperSpread}`,
    );
    assert.ok(afterIdle.soleDrift < 0.002, `expected planted soles after trade, drift=${afterIdle.soleDrift}`);

    // Revisit conversation immediately after trade: upbeat chat + Red Maple pointer, no repeat distressed lines or gift.
    run.interact();
    const revisitLine = keeperSpeech(run.s)!;
    assert.ok(revisitLine);
    assert.equal(revisitLine.emotion, 'chat');
    assert.equal(revisitLine.bellStage, 'tuned-after');
    assert.match(revisitLine.text, /找到音准/);
    assert.match(revisitLine.text, /赤枫岛/);
    assert.doesNotMatch(revisitLine.text, /跑调|敲反|苦恼|愁人|他们就笑|是不是又低了/);
    assert.doesNotMatch(revisitLine.text, /谢你啦|归你|拿，「/);
    assert.equal(run.g.journey.tradeStep, 3);
    assert.deepEqual(run.tradeBag(), ['紫钟蜂糖罐']);

    const afterTrack = keeperStampTrack();
    const afterHost = fakeStampHost();
    const afterStamp = afterTrack.sample(run.s, run.speakerScreen(), [])!;
    assert.equal(afterStamp.emotion, 'chat');
    assert.equal(afterStamp.cut, 'chat');
    assert.equal(afterStamp.bellCue, 'in-tune');
    showKeeperStamp(afterHost, afterStamp);
    assert.equal(afterHost.dataset.emotion, 'chat');
    assert.equal(afterHost.dataset.bellCue, 'in-tune');
    assert.equal(conch.visible, false);
    assert.equal(jar.visible, false);
    assert.equal(run.audio.length, 1);

    // Save/load round-trip: tuned-after dialogue, emote, and 3D posture all persist without replaying gift.
    closeKeeperSpeech(run.s);
    const saved = parseDiary(JSON.stringify(run.g.diary()));
    assert.ok(saved);
    assert.ok(!JSON.stringify(saved).includes('bellStage'));
    assert.ok(run.g.load(saved));
    run.step(6);

    const reloadedIdle = run.sampleRigWindow(140);
    assert.equal(reloadedIdle.motion.bellStage, 'tuned-after');
    assert.equal(reloadedIdle.motion.cycleRate, 0.76);
    assert.ok(reloadedIdle.meanHeadPitch < -0.09);
    assert.ok(Math.abs(reloadedIdle.meanHeadRoll) < 0.025);
    assert.ok(reloadedIdle.shellRollSpan > beforeIdle.shellRollSpan * 1.45);

    run.interact();
    const reloadedLine = keeperSpeech(run.s)!;
    assert.equal(reloadedLine.emotion, 'chat');
    assert.equal(reloadedLine.bellStage, 'tuned-after');
    assert.equal(reloadedLine.text, revisitLine.text);
    assert.equal(run.g.journey.tradeStep, 3);
    assert.deepEqual(run.tradeBag(), ['紫钟蜂糖罐']);
    assert.equal(run.node('bell-parcel.A043').visible, false);
    assert.equal(run.node('bell-parcel.A044').visible, false);
    assert.equal(run.audio.length, 1);
  } finally {
    run.dispose();
  }
});

test('reduced true keeper keeps contrasting readable poses without continued imaginary performance',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
 Object.defineProperty(globalThis,'matchMedia',{value:()=>({matches:true}),configurable:true});
 const r=mountBellScene('carrying');
 try{
  const calm=r.sampleRigWindow(90);
  assert.equal(calm.motion.bellStage,'offkey-before');
  assert.ok(calm.shellRollSpan<.005 && calm.bodyYSpan<.005);
  assert.equal(r.tradeBag()[0],'走音的小海螺');
  assert.deepEqual(r.audio,[]);
  r.interact();
  const t0=r.s.tick,line=keeperSpeech(r.s)!;
  assert.equal(line.pages.length,3);
  assert.equal(line.bellStage,'conch-duet');
  assert.equal(r.g.journey.tradeStep,3);
  r.step(36);
  assert.equal((r.node('moss.trader.bell').userData.motion as Record<string,unknown>).bellStage,'conch-duet');
  assert.ok(r.node('bell-parcel.A043').visible);
  assert.ok(gap(r.node('bell-parcel.conch-blowing-tip'),r.node('bell-parcel.native-lip'))<.008);
  r.step(102);
  assert.equal(keeperSpeech(r.s)?.id,line.id,'deliberately leave original delivery pages open');
  assert.equal(r.node('bell-parcel.exchange').visible,false);
  const tuned=r.sampleRigWindow(80);
  assert.equal(tuned.motion.bellStage,'tuned-after');
  assert.ok(tuned.shellRollSpan<.005 && tuned.bodyYSpan<.005);
  assert.ok(calm.meanHeadPitch>tuned.meanHeadPitch+.22);
  assert.deepEqual(r.audio,[t0+BELL_BREATH]);
  assert.deepEqual(r.tradeBag(),['紫钟蜂糖罐']);
 }finally{
  r.g.dispose();r.keepers.dispose();
  if(previous)Object.defineProperty(globalThis,'matchMedia',previous);
  else Reflect.deleteProperty(globalThis,'matchMedia');
 }
});


for(const {w,h,half,reduced} of [{w:568,h:320,half:6.05,reduced:false},{w:568,h:320,half:6.05,reduced:true},{w:844,h:390,half:6.87102564102564,reduced:false}]){
test('the real Bell performance has a safe '+w+'px '+(reduced?'reduced':'normal')+' cue without covering performers, controls or receipts', t => {
  const media=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
  if(reduced)Object.defineProperty(globalThis,'matchMedia',{value:()=>({matches:true}),configurable:true});
  const run=mountBellScene('carrying'), track=keeperStampTrack();
  const hh=half*h/w;
  // Camera & CSS envelopes recorded from exact 20fa133b, real t77...137 paid page.
  // The world envelope and projected anchor are not fixtures: production reprojects
  // the actual acting rigs/props every sample from the earned parcel interaction.
  const cam=new OrthographicCamera(-half,half,hh,-hh,.1,200);
  cam.position.set(40.58805621780008,8.66,-68.07624909358807);
  cam.quaternion.set(-.31176890478324004,0,0,.9501579605572216);cam.updateMatrixWorld(true);
  const narrow=w===568;
  const boxes=narrow?[
    {l:213.99,r:354.01,t:6,b:89.75}, // receipt
    {l:512,r:556,t:6,b:50}, // pause
    {l:471.50,r:533.90,t:231.77,b:294.17}, // actual attack
    {l:37.33,r:114.45,t:216.24,b:293.36}, // actual stick
    {l:237.59,r:291,t:239.81,b:294}, // actual close
    {l:290,r:344,t:239.81,b:294}, // actual next
    {l:313.71,r:341.78,t:211.91,b:231.55}, // actual folio
  ]:[
    {l:351.99,r:492.01,t:6,b:89.75},
    {l:788,r:832,t:6,b:50},
    {l:713.62,r:789.66,t:283.54,b:359.59},
    {l:61.30,r:155.29,t:264.54,b:358.52},
    {l:463.98,r:531,t:214.31,b:267.62},
    {l:519.98,r:592.86,t:214.31,b:267.62},
    {l:570.44,r:593.88,t:118.60,b:139.55},
  ];
  const paper=narrow?{l:117.87,r:349.95,t:184.04,b:309.63}:{l:446.66,r:602.06,t:92.85,b:271.62};
  const tail=narrow?{l:0,r:0,t:0,b:0}:{l:437,r:451,t:162,b:188};
  let observed:ScreenSpeaker|null=null;
  const unwatch=watchSpeaker(run.s,e=>{observed=e;},()=>false);
  try{
    run.interact();
    const l=keeperSpeech(run.s)!;assert.equal(l.bellStage,'conch-duet');
    let last:{x:number;y:number;slot:number}|null=null;
    for(const age of [6,17,28,36,64]){
      run.step(l.openedAt+age-run.s.tick);
      publishSpeakerScreen(run.s,run.keepers.speakerAnchor(),cam,run.scene,{width:w,height:h},run.keepers.workEnvelope());
      const e=observed as ScreenSpeaker|null;
      assert.ok(e?.bellStage,'the native work envelope must be projected from real props');
      const p=track.sample(run.s,e,[...boxes,e.bellStage],()=>[paper,tail]);
      assert.ok(p, 'no paper cue at paid age '+age+' with actual projected envelope '+JSON.stringify(e.bellStage));
      assert.equal(p.line,l.id);assert.equal(p.bellCue,age<28?'surprise':'resonance-note');
      const painted={l:p.x-5,r:p.x+35,t:p.y-5,b:p.y+35};
      assert.ok(painted.l>=8&&painted.r<=w-8&&painted.t>=8&&painted.b<=h-8);
      for(const b of [...boxes,paper,tail,e.bellStage])assert.ok(painted.r<=b.l||painted.l>=b.r||painted.b<=b.t||painted.t>=b.b);
      if(last){
        assert.equal(p.slot,last.slot,'the animated performer must not switch sides during a real cue');
        assert.ok(Math.abs(p.x-last.x)<=3&&Math.abs(p.y-last.y)<=3,'no visible anchor jump');
      }
      last=p;
      if(age===6||age===36)t.diagnostic(JSON.stringify({age,projected:[e.x,e.y],work:e.bellStage,short:{x:p.x,y:p.y,slot:p.slot}}));
    }
    assert.deepEqual(run.tradeBag(),['紫钟蜂糖罐']);
    run.g.pause(true);
    assert.equal(track.sample(run.s,observed as unknown as ScreenSpeaker,boxes),null);
  }finally{
    unwatch();run.dispose();
    if(reduced){if(media)Object.defineProperty(globalThis,'matchMedia',media);else Reflect.deleteProperty(globalThis,'matchMedia');}
  }
});
}
