import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';
import { freshJourney } from '../src/game/campaign-types.ts';
import type { GameState } from '../src/game/contract.ts';
import {
  createSingleInteractDispatcher,
  resolveOverheadInteractLabel,
  scoreInteractCandidate,
  selectInteractTarget,
  type InteractCandidate,
} from '../src/game/interact-target.ts';
import { trackWorldInteraction } from '../src/game/pickup-receipt.ts';
import {
  listenProjection,
  placeLabel,
  publishFieldProjection,
  type SurfaceProjection,
} from '../src/presentation/projection.ts';

function makeCamera(): PerspectiveCamera {
  const cam = new PerspectiveCamera(45, 16 / 9, 0.1, 100);
  cam.position.set(0, 6.5, 9.5);
  cam.lookAt(0, 0.4, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

test('T-EDG-006 positive: facing angle + distance selects a single target and switches smoothly on turn (bench vs dewdrop, dock vs NPC)', () => {
  // Scenario A: Hero stands between bench (-X) and dewdrop (+X), inside both radii
  const bench: InteractCandidate = {
    id: 'rest',
    label: '歇脚补茶',
    detail: '长椅 · 补满生命与暖茶',
    x: -0.9,
    z: 0,
    y: 0.4,
    reach: 1.5,
  };
  const dewdrop: InteractCandidate = {
    id: 'resource',
    label: '采集晨露',
    detail: '晨苔岛 · 露珠',
    x: 0.9,
    z: 0,
    y: 0.35,
    reach: 1.5,
  };

  // Facing -X (yaw = -PI/2): strictly selects bench
  const facingBench = selectInteractTarget({ x: 0, z: 0, yaw: -Math.PI / 2 }, [bench, dewdrop]);
  assert.ok(facingBench);
  assert.equal(facingBench.target.id, 'rest');
  assert.ok(facingBench.facingAngleRad < 0.01);

  // Turning smoothly toward +X (yaw = +PI/2): switches cleanly to dewdrop
  const facingDew = selectInteractTarget(
    { x: 0, z: 0, yaw: Math.PI / 2 },
    [bench, dewdrop],
    { previousId: facingBench.target.id },
  );
  assert.ok(facingDew);
  assert.equal(facingDew.target.id, 'resource');
  assert.ok(facingDew.facingAngleRad < 0.01);

  // At exact bisector (yaw = 0, equal distance & equal 90 deg angle), hysteresis keeps previous target without jitter
  const bisectorHold = selectInteractTarget(
    { x: 0, z: 0, yaw: 0 },
    [bench, dewdrop],
    { previousId: 'resource' },
  );
  assert.ok(bisectorHold);
  assert.equal(bisectorHold.target.id, 'resource');

  // Scenario B: Dock vs NPC at same facing angle (+Z) -> closer target wins by distance weight
  const dock: InteractCandidate = {
    id: 'dock',
    label: '扬帆出港',
    detail: '晨苔岛 · 码头',
    x: 0,
    z: 0.6,
    reach: 1.6,
  };
  const npc: InteractCandidate = {
    id: 'trade',
    label: '与守摊岛民交谈',
    detail: '晨苔岛 · 小摊',
    x: 0,
    z: 1.35,
    reach: 1.6,
  };
  const closerWins = selectInteractTarget({ x: 0, z: 0, yaw: 0 }, [npc, dock]);
  assert.ok(closerWins);
  assert.equal(closerWins.target.id, 'dock');

  // Facing NPC directly (-Z) while dock is slightly behind (+Z): facing weight selects NPC
  const npcBehind: InteractCandidate = { ...npc, x: 0, z: -0.95 };
  const dockFront: InteractCandidate = { ...dock, x: 0, z: 0.75 };
  const facingNpc = selectInteractTarget({ x: 0, z: 0, yaw: Math.PI }, [dockFront, npcBehind]);
  assert.ok(facingNpc);
  assert.equal(facingNpc.target.id, 'trade');
  const dockScore = scoreInteractCandidate({ x: 0, z: 0, yaw: Math.PI }, dockFront)!;
  assert.ok(facingNpc.score > dockScore.score);
});

test('T-EDG-006 positive: 3D overhead label renders only for the unique highlighted target and updates on turn', () => {
  const cam = makeCamera();
  const view = { width: 1280, height: 720 };
  const bench: InteractCandidate = { id: 'rest', label: '歇脚补茶', x: -0.8, y: 0.45, z: 0, reach: 1.5 };
  const dewdrop: InteractCandidate = { id: 'resource', label: '采集晨露', x: 0.8, y: 0.35, z: 0, reach: 1.5 };

  let latest: SurfaceProjection | null = null;
  const off = listenProjection((p) => {
    latest = p;
  });

  try {
    // Facing bench -> overhead label belongs exclusively to bench
    const selBench = selectInteractTarget({ x: 0, z: 0, yaw: -Math.PI / 2 }, [bench, dewdrop])!;
    const overheadBench = resolveOverheadInteractLabel(selBench.target, true);
    assert.deepEqual(overheadBench, { id: 'rest', label: '歇脚补茶', x: -0.8, y: 0.45, z: 0 });

    publishFieldProjection(cam, view, {
      hero: { x: 0, y: 0, z: 0, phase: 'idle' },
      tick: 10,
      epoch: 1,
      context: { id: selBench.target.id, label: selBench.target.label, x: selBench.target.x, y: selBench.target.y, z: selBench.target.z },
    });
    assert.ok(latest?.target);
    assert.equal(latest.target.id, 'rest');
    assert.equal(latest.target.label, '歇脚补茶');
    const placedBench = placeLabel(latest.target, 120, 34, latest, [latest.hero]);
    assert.ok(placedBench, 'bench overhead label must have valid screen coordinates');

    // Turn toward dewdrop -> overhead label switches exclusively to dewdrop
    const selDew = selectInteractTarget({ x: 0, z: 0, yaw: Math.PI / 2 }, [bench, dewdrop], { previousId: 'rest' })!;
    publishFieldProjection(cam, view, {
      hero: { x: 0, y: 0, z: 0, phase: 'idle' },
      tick: 11,
      epoch: 1,
      context: { id: selDew.target.id, label: selDew.target.label, x: selDew.target.x, y: selDew.target.y, z: selDew.target.z },
    });
    assert.ok(latest?.target);
    assert.equal(latest.target.id, 'resource');
    assert.equal(latest.target.label, '采集晨露');
    const placedDew = placeLabel(latest.target, 120, 34, latest, [latest.hero]);
    assert.ok(placedDew, 'dewdrop overhead label must have valid screen coordinates');
    assert.notEqual(Math.round(placedDew.x), Math.round(placedBench.x), 'overhead label anchor shifts to the new 3D target');
  } finally {
    off();
  }
});

test('T-EDG-006 positive: single interact press dispatches strictly one event and blocks dual/reentrant triggers', () => {
  const dispatcher = createSingleInteractDispatcher();
  const bench: InteractCandidate = { id: 'rest', label: '歇脚补茶', x: -0.8, z: 0, reach: 1.5 };
  const dewdrop: InteractCandidate = { id: 'resource', label: '采集晨露', x: 0.8, z: 0, reach: 1.5 };
  const dock: InteractCandidate = { id: 'dock', label: '扬帆出港', x: -0.8, z: 0, reach: 1.5 };
  const npc: InteractCandidate = { id: 'trade', label: '与守摊岛民交谈', x: 0.8, z: 0, reach: 1.5 };

  const fired: string[] = [];
  const handlers = {
    rest: () => {
      fired.push('rest');
      // Attempt reentrant dispatch of second nearby target in same press -> must be blocked
      const nested = dispatcher.dispatch(1, 20, dewdrop, { resource: () => fired.push('resource') });
      assert.equal(nested.dispatched, false);
      assert.equal(nested.reason, 'already-dispatched');
    },
    resource: () => fired.push('resource'),
    dock: () => fired.push('dock'),
    trade: () => fired.push('trade'),
  };

  // Press interact once while facing bench (both bench & dewdrop in radius)
  const sel1 = selectInteractTarget({ x: 0, z: 0, yaw: -Math.PI / 2 }, [bench, dewdrop])!;
  const res1 = dispatcher.dispatch(1, 20, sel1.target, handlers);
  assert.equal(res1.dispatched, true);
  assert.equal(res1.targetId, 'rest');
  assert.deepEqual(fired, ['rest'], 'must only sit on bench, never also gather dewdrop');

  // Second interact attempt on the exact same tick is blocked
  const dup = dispatcher.dispatch(1, 20, dewdrop, handlers);
  assert.equal(dup.dispatched, false);
  assert.equal(dup.reason, 'already-dispatched');
  assert.deepEqual(fired, ['rest']);

  // Next tick: facing dock (both dock & NPC in radius) -> only sail, never also talk
  const sel2 = selectInteractTarget({ x: 0, z: 0, yaw: -Math.PI / 2 }, [dock, npc])!;
  const res2 = dispatcher.dispatch(1, 21, sel2.target, handlers);
  assert.equal(res2.dispatched, true);
  assert.equal(res2.targetId, 'dock');
  assert.deepEqual(fired, ['rest', 'dock'], 'must only sail from dock, never also open NPC dialogue');

  // Verify trackWorldInteraction reentrancy guard prevents nested double interaction
  const s = {
    tick: 30,
    epoch: 1,
    playing: true,
    paused: false,
    journey: freshJourney(),
    context: null,
  } as unknown as GameState;
  let outerCount = 0;
  let innerCount = 0;
  trackWorldInteraction(s, () => {
    outerCount++;
    trackWorldInteraction(s, () => {
      innerCount++;
    });
  });
  assert.equal(outerCount, 1);
  assert.equal(innerCount, 0, 'reentrant trackWorldInteraction must not execute a second event');
});

test('T-EDG-006 negative: no target in radius returns null, clears residual overhead label, and dispatches zero events', () => {
  const cam = makeCamera();
  const view = { width: 1280, height: 720 };
  const farBench: InteractCandidate = { id: 'rest', label: '歇脚补茶', x: 5.0, z: 0, reach: 1.5 };
  const farDew: InteractCandidate = { id: 'resource', label: '采集晨露', x: -4.5, z: 0, reach: 1.5 };

  const selected = selectInteractTarget({ x: 0, z: 0, yaw: 0 }, [farBench, farDew]);
  assert.equal(selected, null, 'out-of-range targets must return null');
  assert.equal(resolveOverheadInteractLabel(selected), null, 'null target must produce no overhead label');

  const dispatcher = createSingleInteractDispatcher();
  let calls = 0;
  const res = dispatcher.dispatch(1, 40, selected, {
    rest: () => calls++,
    resource: () => calls++,
  });
  assert.equal(res.dispatched, false);
  assert.equal(res.targetId, null);
  assert.equal(res.reason, 'no-target');
  assert.equal(calls, 0);

  let latest: SurfaceProjection | null = null;
  const off = listenProjection((p) => {
    latest = p;
  });
  try {
    // First show a valid target, then move out of range -> residual target must clear to null
    publishFieldProjection(cam, view, {
      hero: { x: 0, y: 0, z: 0, phase: 'idle' },
      tick: 41,
      epoch: 1,
      context: { id: 'rest', label: '歇脚补茶', x: 0.4, y: 0.4, z: 0 },
    });
    assert.equal(latest?.target?.id, 'rest');

    publishFieldProjection(cam, view, {
      hero: { x: 0, y: 0, z: 0, phase: 'idle' },
      tick: 42,
      epoch: 1,
      context: null,
    });
    assert.equal(latest?.target, null, 'leaving radius must clear residual overhead label');

    // During active attack animation, overhead label must also stay hidden
    publishFieldProjection(cam, view, {
      hero: { x: 0, y: 0, z: 0, phase: 'attack' },
      tick: 43,
      epoch: 1,
      context: { id: 'rest', label: '歇脚补茶', x: 0.4, y: 0.4, z: 0 },
    });
    assert.equal(latest?.target, null, 'active attack phase must suppress overhead label');
  } finally {
    off();
  }
});
