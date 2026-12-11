import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {gather} from '../src/game/progression.ts';
import {len,readyPhysics} from '../src/game/physics.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {gatherClaimBatch,gatherClaimVoice,gatheringLand,isGatherPickup} from '../src/fx/gather-claim.ts';
import {ISLAND_IDS,type IslandId} from '../src/islands/contract.ts';
import {ARCHIPELAGO,groundHeight,roomAt} from '../src/islands/world.ts';
import {
  MOON_NACRE_CLOSED_RAD,
  MOON_NACRE_ISLAND,
  MOON_NACRE_NODES,
  MOON_NACRE_OPEN_RAD,
  MOON_NACRE_PEARL_FLIGHT_TICKS,
  MOON_NACRE_SITE,
  isMoonNacreResourceSite,
  moonNacreFrame,
  moonNacreFull,
  moonNacrePaper,
} from '../src/scene/moonNacrePaper.ts';
import {input,route,goSite} from './route-tools.ts';

await readyPhysics();

const baseMoonDiary = JSON.parse(
  readFileSync(new URL('./fixtures/earned-moon-before-sluice.json', import.meta.url), 'utf8'),
);

function makeFreshMoonDiary() {
  const book = JSON.parse(JSON.stringify(baseMoonDiary));
  book.journey.gathered = book.journey.gathered.filter((id: string) => id !== 'moon-shell');
  book.journey.materials['moon-shell'] = 0;
  return book;
}

const start = (book = makeFreshMoonDiary()) => {
  const g = new CampaignGame('low');
  assert.ok(g.load(book));
  g.start();
  return g;
};

const E = () => input({edges: new Set(['interact'])});

function approachMoonNacre(g: CampaignGame) {
  route(g, {x: MOON_NACRE_SITE.x - 0.55, z: MOON_NACRE_SITE.z - 0.12}, 0.14);
  for (let i = 0; i < 6; i++) g.step(input());
}

test('positive: intact Moon Nacre renders parted luminous bivalve model at moon-shell resource site', () => {
  const g = start();
  const shellMat = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide});
  const glowMat = new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, toneMapped: false});
  const paper = moonNacrePaper(shellMat, glowMat);
  try {
    const s = g.state;
    assert.equal(roomAt(MOON_NACRE_ISLAND, MOON_NACRE_SITE), '涨落潮谜阵');
    assert.equal(moonNacreFull(g.journey), true);
    assert.deepEqual(paper.root.position.toArray(), [
      MOON_NACRE_SITE.x,
      groundHeight(MOON_NACRE_ISLAND, MOON_NACRE_SITE),
      MOON_NACRE_SITE.z,
    ]);

    // Dedicated bivalve hierarchy (not generic crystal cluster)
    assert.equal(paper.root.getObjectByName(MOON_NACRE_NODES.sandBed), paper.sandBed);
    assert.equal(paper.root.getObjectByName(MOON_NACRE_NODES.lowerShell), paper.lowerShell);
    assert.equal(paper.root.getObjectByName(MOON_NACRE_NODES.upperHinge), paper.upperHinge);
    assert.equal(paper.root.getObjectByName(MOON_NACRE_NODES.upperShell), paper.upperShell);
    assert.equal(paper.root.getObjectByName(MOON_NACRE_NODES.pearlGlow), paper.pearlGlow);

    assert.equal(paper.lowerShell.material, shellMat);
    assert.equal(paper.upperShell.material, shellMat);
    assert.equal(paper.pearlGlow.material, glowMat);

    // Rich paper-cut geometry for both valves and luminous pearl
    assert.ok(paper.lowerShell.geometry.getAttribute('position').count > 200);
    assert.ok(paper.upperShell.geometry.getAttribute('position').count > 200);
    assert.ok(paper.pearlGlow.geometry.getAttribute('position').count > 150);

    const fCalm = paper.present(s, true);
    assert.equal(fCalm.state, 'intact');
    assert.equal(fCalm.gathered, false);
    assert.equal(fCalm.lidAngle, MOON_NACRE_OPEN_RAD);
    assert.ok(paper.upperHinge.rotation.x < -0.5, 'upper valve must be visibly parted open');
    assert.equal(paper.lowerShell.visible, true);
    assert.equal(paper.upperShell.visible, true);
    assert.equal(paper.pearlGlow.visible, true);

    // Live breathing motion in intact state
    const angle0 = paper.present(s, false).lidAngle;
    for (let i = 0; i < 18; i++) g.step(input());
    const angle1 = paper.present(s, false).lidAngle;
    assert.notEqual(angle0, angle1, 'intact bivalve should gently breathe when motion is enabled');
  } finally {
    paper.dispose();
    shellMat.dispose();
    glowMat.dispose();
    g.dispose();
  }
});

test('positive: harvesting launches pearl toward hero, smoothly closes empty shell pedestal, awards +8 crystals / +12 moon-nacre, and persists', () => {
  const g = start();
  const shellMat = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide});
  const glowMat = new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, toneMapped: false});
  const paper = moonNacrePaper(shellMat, glowMat);
  try {
    const s = g.state;
    const j = g.journey;
    const crystalsBefore = j.crystals;
    const matBefore = j.materials['moon-shell'];
    assert.equal(matBefore, 0);
    assert.equal(j.gathered.includes('moon-shell'), false);

    approachMoonNacre(g);
    assert.ok(len(s.hero, MOON_NACRE_SITE) <= MOON_NACRE_SITE.reach);
    assert.equal(s.context?.id, 'resource');
    assert.equal(s.context?.label, '采集月贝母');

    // Trigger harvest
    const tickBefore = s.tick;
    g.step(E());
    const pickupEvt = s.events.at(-1)!;
    const batch = gatherClaimBatch(s, tickBefore, s.epoch, gatheringLand(s)!);
    assert.ok(isGatherPickup(pickupEvt));
    assert.deepEqual([pickupEvt.x, pickupEvt.z], [MOON_NACRE_SITE.x, MOON_NACRE_SITE.z]);
    assert.equal(gatherClaimVoice(s, pickupEvt, batch), 'claim');

    // Exact reward & receipt verification
    assert.equal(j.gathered.includes('moon-shell'), true);
    assert.equal(j.materials['moon-shell'], matBefore + 12);
    assert.equal(j.crystals, crystalsBefore + 8);
    assert.deepEqual(readReceipt(s)?.lines, [
      {item: {kind: 'material', island: 'moon-shell'}, quantity: 12},
      {item: {kind: 'crystal'}, quantity: 8},
    ]);

    // Verify pearl flies toward hero along an elevated arc while upper shell smoothly closes
    const heroChest = () => new T.Vector3(s.hero.x, s.hero.y + 0.72, s.hero.z);
    const pearlWorld = new T.Vector3();

    const fStart = paper.present(s, false);
    assert.equal(fStart.state, 'harvesting');
    assert.equal(paper.pearlGlow.visible, true);
    paper.root.updateMatrixWorld(true);
    paper.pearlGlow.getWorldPosition(pearlWorld);
    const distStart = pearlWorld.distanceTo(heroChest());
    const startY = pearlWorld.y;

    // Mid-flight sample
    for (let i = 0; i < 13; i++) g.step(input());
    const fMid = paper.present(s, false);
    assert.equal(fMid.state, 'harvesting');
    assert.equal(paper.pearlGlow.visible, true);
    paper.root.updateMatrixWorld(true);
    paper.pearlGlow.getWorldPosition(pearlWorld);
    const midY = pearlWorld.y;
    const distMid = pearlWorld.distanceTo(heroChest());
    assert.ok(midY > startY + 0.25, 'pearl should arc upward during flight');
    assert.ok(distMid < distStart, 'pearl should move closer to hero mid-flight');
    assert.ok(
      fMid.lidAngle > MOON_NACRE_OPEN_RAD && fMid.lidAngle < MOON_NACRE_CLOSED_RAD,
      'upper shell valve should be mid-closing',
    );

    // Near arrival sample (last visible flight tick)
    for (let i = 0; i < MOON_NACRE_PEARL_FLIGHT_TICKS - 15; i++) g.step(input());
    const fNearEnd = paper.present(s, false);
    assert.equal(paper.pearlGlow.visible, true);
    paper.root.updateMatrixWorld(true);
    paper.pearlGlow.getWorldPosition(pearlWorld);
    const distNearEnd = pearlWorld.distanceTo(heroChest());
    assert.ok(distNearEnd < 0.12, `pearl should converge onto hero chest (got ${distNearEnd.toFixed(3)}m)`);

    // Finish flight & closing transition -> settled closed empty shell pedestal
    for (let i = 0; i < 10; i++) g.step(input());
    const fDone = paper.present(s, false);
    assert.equal(fDone.state, 'depleted');
    assert.equal(fDone.lidAngle, MOON_NACRE_CLOSED_RAD);
    assert.equal(paper.upperHinge.rotation.x, MOON_NACRE_CLOSED_RAD);
    assert.equal(paper.pearlGlow.visible, false);
    assert.equal(paper.sandBed.visible, true);
    assert.equal(paper.lowerShell.visible, true);
    assert.equal(paper.upperShell.visible, true);

    // Cold reload persistence check
    const saved = JSON.parse(JSON.stringify(g.diary()));
    const reloaded = start(saved);
    try {
      assert.equal(reloaded.journey.gathered.includes('moon-shell'), true);
      assert.equal(reloaded.journey.materials['moon-shell'], matBefore + 12);
      assert.equal(reloaded.journey.crystals, crystalsBefore + 8);
      const fReload = paper.present(reloaded.state, false);
      assert.equal(fReload.state, 'depleted');
      assert.equal(fReload.lidAngle, MOON_NACRE_CLOSED_RAD);
      assert.equal(paper.pearlGlow.visible, false);
      assert.equal(paper.lowerShell.visible, true);
      assert.equal(paper.upperShell.visible, true);
    } finally {
      reloaded.dispose();
    }
  } finally {
    paper.dispose();
    shellMat.dispose();
    glowMat.dispose();
    g.dispose();
  }
});

test('negative: depleted moon-shell node cannot be re-harvested in-session or after cold reload', () => {
  const g = start();
  try {
    approachMoonNacre(g);
    g.step(E());
    const matAfter = g.journey.materials['moon-shell'];
    const cryAfter = g.journey.crystals;
    const pickupCount = g.state.events.filter(isGatherPickup).length;
    const receiptId = readReceipt(g.state)?.id;

    // Context prompt disappears immediately and repeated E does nothing
    assert.notEqual(g.state.context?.id, 'resource');
    for (let i = 0; i < 5; i++) g.step(E());
    assert.equal(g.journey.materials['moon-shell'], matAfter);
    assert.equal(g.journey.crystals, cryAfter);
    assert.equal(g.state.events.filter(isGatherPickup).length, pickupCount);
    assert.equal(readReceipt(g.state)?.id, receiptId);

    // Direct progression guard also rejects duplicate gather
    assert.equal(gather(g.journey, 'moon-shell'), null);
    assert.equal(g.journey.materials['moon-shell'], matAfter);
    assert.equal(g.journey.crystals, cryAfter);

    // Cold reload of depleted diary also blocks re-harvest
    const q = start(JSON.parse(JSON.stringify(g.diary())));
    try {
      assert.notEqual(q.state.context?.id, 'resource');
      for (let i = 0; i < 4; i++) q.step(E());
      assert.equal(q.journey.materials['moon-shell'], matAfter);
      assert.equal(q.journey.crystals, cryAfter);
      assert.equal(q.state.events.filter(isGatherPickup).length, 0);
      assert.equal(readReceipt(q.state), null);
    } finally {
      q.dispose();
    }
  } finally {
    g.dispose();
  }
});

test('negative: other island resource sites are never replaced by Moon Nacre and keep their own behavior', () => {
  // Routing predicate strictly matches ONLY moon-shell + resource
  for (const island of ISLAND_IDS) {
    assert.equal(
      isMoonNacreResourceSite(island, 'resource'),
      island === 'moon-shell',
      `island ${island} resource routing mismatch`,
    );
    for (const site of ARCHIPELAGO[island].sites) {
      const expected = island === 'moon-shell' && site.kind === 'resource';
      assert.equal(
        isMoonNacreResourceSite(island, site.kind),
        expected,
        `site ${island}/${site.id} (${site.kind}) routing mismatch`,
      );
    }
  }

  // Verify scene source retains dedicated/generic branches for all other islands
  const sceneSrc = readFileSync(new URL('../src/scene/CampaignScene.tsx', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes("isMoonNacreResourceSite(id,s.kind)"), 'MoonNacreShell branch must be gated');
  assert.ok(sceneSrc.includes('<PurpleSoundCrystal'), 'purple-bell resource must remain intact');
  assert.ok(sceneSrc.includes('<WindSandVessel'), 'wind-lantern resource must remain intact');
  assert.ok(sceneSrc.includes('geometry={geo.resource}'), 'generic crystal fallback for other islands must remain intact');

  // Verify harvesting morning-moss resource awards morning-moss dew without depleting moon-shell
  const g = new CampaignGame('low');
  g.start();
  try {
    goSite(g, 'resource');
    assert.equal(g.state.context?.label, '采集晨苔露珠');
    g.step(E());
    assert.equal(g.journey.materials['morning-moss'], 12);
    assert.equal(g.journey.materials['moon-shell'], 0);
    assert.equal(g.journey.gathered.includes('morning-moss'), true);
    assert.equal(g.journey.gathered.includes('moon-shell'), false);
    // Moon Nacre remains intact even when another island's resource is gathered
    assert.equal(moonNacreFrame(g.state, true).state, 'intact');
  } finally {
    g.dispose();
  }
});
