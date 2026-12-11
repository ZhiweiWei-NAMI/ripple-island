import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { freshJourney } from "../src/game/campaign-types.ts";
import type { GameState } from "../src/game/contract.ts";
import { readReceipt, trackWorldInteraction } from "../src/game/pickup-receipt.ts";
import { exchange, gather } from "../src/game/progression.ts";
import {
  createPickupInbox,
  createPickupObserver,
  isSpecialtyOrTradeReceipt,
} from "../src/presentation/pickup-flow.ts";

function makeState(epoch = 1): GameState {
  const journey = freshJourney();
  return {
    mode: "approach",
    epoch,
    tick: 10,
    playing: true,
    paused: false,
    defeated: false,
    claimed: false,
    hero: {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: 0,
      facing: 0,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      phase: "idle",
      phaseT: 0,
      invuln: 0,
      combo: 0,
      hitFlash: 0,
      radius: 0.44,
    },
    boss: null,
    bossMove: "none",
    events: [],
    journey,
  } as unknown as GameState;
}

function sampleFrom(
  state: GameState,
  opts: Partial<{
    playing: boolean;
    reading: boolean;
    hidden: boolean;
    reduced: boolean;
  }> = {},
) {
  const j = state.journey;
  return {
    epoch: state.epoch,
    island: j?.island,
    region: j?.region,
    transfer: j?.transition?.kind,
    playing: opts.playing ?? (state.playing && !state.paused),
    statePlaying: state.playing,
    paused: state.paused,
    hidden: opts.hidden ?? false,
    reading: opts.reading ?? false,
    reduced: opts.reduced ?? false,
    receipt: readReceipt(state),
  };
}

test("T-CHK-037 positive: picking up a new specialty material or new trade item lights the backpack red dot immediately (normal & reduced-motion)", () => {
  for (const reduced of [false, true]) {
    const state = makeState(1);
    const inbox = createPickupInbox();
    const observe = createPickupObserver(inbox, {
      epoch: state.epoch,
      island: state.journey?.island,
      region: state.journey?.region,
      transfer: state.journey?.transition?.kind,
    });

    // Initial tick: no items picked up yet -> dot is OFF
    observe(sampleFrom(state, { reduced }));
    assert.equal(inbox.cue().unread, false, `initial unread must be false (reduced=${reduced})`);

    // Gather Morning Moss specialty material
    state.tick += 5;
    trackWorldInteraction(state, () => {
      assert.ok(gather(state.journey!, "morning-moss"));
    });
    const materialReceipt = readReceipt(state);
    assert.ok(materialReceipt, "material pickup should commit a receipt");
    assert.equal(isSpecialtyOrTradeReceipt(materialReceipt), true);

    observe(sampleFrom(state, { reduced }));
    assert.equal(
      inbox.cue().unread,
      true,
      `gathering new specialty material must light red dot immediately (reduced=${reduced})`,
    );

    // Open backpack -> red dot clears immediately
    state.paused = true;
    observe(sampleFrom(state, { playing: false, reading: true, reduced }));
    assert.equal(inbox.cue().unread, false, "opening backpack must clear red dot");

    // Close backpack -> red dot stays off
    state.paused = false;
    state.tick += 2;
    observe(sampleFrom(state, { playing: true, reading: false, reduced }));
    assert.equal(inbox.cue().unread, false, "closing backpack must not re-light red dot");

    // Obtain a new trade item via islander exchange -> red dot lights up again immediately
    state.tick += 5;
    trackWorldInteraction(state, () => {
      assert.ok(exchange(state.journey!, "morning-moss"));
    });
    const tradeReceipt = readReceipt(state);
    assert.ok(tradeReceipt, "trade exchange should commit a receipt");
    assert.equal(isSpecialtyOrTradeReceipt(tradeReceipt), true);

    observe(sampleFrom(state, { reduced }));
    assert.equal(
      inbox.cue().unread,
      true,
      `receiving new trade item must re-light red dot immediately (reduced=${reduced})`,
    );
  }
});

test("T-CHK-037 positive: open clears red dot and subsequent specialty/trade pickups re-light it reliably", () => {
  const state = makeState(2);
  const inbox = createPickupInbox();
  const observe = createPickupObserver(inbox);

  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // 1st pickup: specialty material on moon-shell
  state.journey!.island = "moon-shell";
  state.tick += 4;
  trackWorldInteraction(state, () => {
    assert.ok(gather(state.journey!, "moon-shell"));
  });
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, true);

  // Open pack -> clears dot
  state.paused = true;
  observe(sampleFrom(state, { playing: false, reading: true }));
  assert.equal(inbox.cue().unread, false);

  // Return to field -> stays cleared
  state.paused = false;
  state.tick += 4;
  observe(sampleFrom(state, { playing: true, reading: false }));
  assert.equal(inbox.cue().unread, false);

  // 2nd pickup: specialty material on purple-bell -> re-lights
  state.journey!.island = "purple-bell";
  state.tick += 4;
  trackWorldInteraction(state, () => {
    assert.ok(gather(state.journey!, "purple-bell"));
  });
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, true);

  // Open pack again -> clears dot again
  state.paused = true;
  observe(sampleFrom(state, { playing: false, reading: true }));
  assert.equal(inbox.cue().unread, false);
});

test("T-CHK-037 negative guard: fresh save starts off; combat, hurt, stamina spend, empty interact, and map/pause toggling never light red dot", () => {
  const state = makeState(1);
  const inbox = createPickupInbox();
  const observe = createPickupObserver(inbox);

  // Fresh save
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // Ordinary attack swing & stamina spend
  state.tick += 3;
  state.hero.phase = "attack";
  state.hero.stamina = 72;
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // Hero takes damage
  state.tick += 3;
  state.hero.phase = "hurt";
  state.hero.hp = 82;
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // Empty/failed world interaction (no item gained)
  state.tick += 3;
  trackWorldInteraction(state, () => {
    // No inventory mutation
  });
  assert.equal(readReceipt(state), null);
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // Open & close chart/pause menu (not backpack)
  state.paused = true;
  observe(sampleFrom(state, { playing: false, reading: false }));
  assert.equal(inbox.cue().unread, false);
  state.paused = false;
  state.tick += 3;
  observe(sampleFrom(state, { playing: true, reading: false }));
  assert.equal(inbox.cue().unread, false);
});

test("T-CHK-037 negative guard: island switching without unread items never lights dot; loading a save / new epoch clears stale unread dot", () => {
  const state = makeState(3);
  const inbox = createPickupInbox();
  const observe = createPickupObserver(inbox);

  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // Travel across sea & switch islands with zero pickups -> must remain false
  state.journey!.region = "sea";
  state.journey!.transition = { kind: "sail", t: 0, to: "moon-shell" } as never;
  state.tick += 2;
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  state.journey!.transition = undefined;
  state.journey!.region = "land";
  state.journey!.island = "moon-shell";
  state.tick += 4;
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, false);

  // Now pick up an item so unread is true, then simulate loading a save / starting a new game (epoch increments)
  state.tick += 4;
  trackWorldInteraction(state, () => {
    assert.ok(gather(state.journey!, "moon-shell"));
  });
  observe(sampleFrom(state));
  assert.equal(inbox.cue().unread, true);

  // Save load / new game changes epoch -> stale unread dot MUST reset to false
  state.epoch += 1;
  state.tick = 1;
  state.journey = freshJourney();
  observe(sampleFrom(state));
  assert.equal(
    inbox.cue().unread,
    false,
    "loading a save or starting a new game (new epoch) must clear stale unread red dot",
  );
});

test("T-CHK-037 UI & CSS contract: top-right backpack button is prominent, unclipped, accessible, and respects prefers-reduced-motion", () => {
  const presentation = readFileSync("src/presentation/PaperPresentation.tsx", "utf8");
  const pickupTsx = readFileSync("src/presentation/PickupReceipt.tsx", "utf8");
  const pickupCss = readFileSync("src/presentation/pickup-receipt.css", "utf8");
  const islandCss = readFileSync("src/presentation/island-paper-ui.css", "utf8");
  const capacityCss = readFileSync("src/presentation/field-capacity.css", "utf8");

  assert.match(presentation, /<PackEntryButton\b/, "PaperPresentation must render PackEntryButton in top-right tools");
  assert.match(pickupTsx, /data-pack-entry=""/, "PackEntryButton must preserve data-pack-entry anchor");
  assert.match(pickupTsx, /data-pack-unread=\{cue\.unread\?"true":undefined\}/, "PackEntryButton must expose data-pack-unread");
  assert.match(pickupTsx, /打开行囊（有新物品）/, "PackEntryButton must announce unread state in aria-label");
  assert.match(pickupTsx, /data-pickup-unread=""/, "PackPickupMark must render red dot element when unread");

  // High-contrast vermilion dot + reduced-motion disable + no clipping
  assert.match(pickupCss, /\.pf-pack-unread\s*\{[^}]*background:#d93829/s);
  assert.match(pickupCss, /\.pf-pack-unread\s*\{[^}]*border:2px solid #fffaf0/s);
  assert.match(pickupCss, /@media\(prefers-reduced-motion:reduce\)\s*\{[^}]*\.pf-pack-unread\{animation:none\}/s);
  assert.match(pickupCss, /\.pf-stage \.pf-overlay \.pf-pack-shortcut\s*\{[^}]*overflow:visible/s);
  assert.match(pickupCss, /\.pf-pack-picture > svg\[data-paper-satchel\]\s*\{[^}]*width:22px;\s*height:22px/s);

  // Island theme keeps prominent ink & touch badge styling (not muted with disabled tea)
  assert.match(islandCss, /\.pf-stage \.pf-overlay \.pf-pack-shortcut\s*\{\s*color:\s*#264236;\s*\}/);
  assert.match(islandCss, /\.pf-stage \.q-touch \.pf-pack-shortcut\[data-pack-unread="true"\]:before/);

  // Desktop & mobile safe-area layout rules remain intact
  assert.match(capacityCss, /\.pf-stage \.q-desktop \.q-desk-head \.pf-pack-shortcut\s*\{\s*min-inline-size:44px;\s*\}/);
  assert.match(capacityCss, /\.pf-stage \.q-touch \.q-pocket-head \.pf-pack-shortcut\s*\{\s*grid-column:1;\s*grid-row:1;/);
});
