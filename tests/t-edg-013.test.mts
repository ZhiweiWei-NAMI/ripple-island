import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { Controls } from "../src/game/input.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { RULE, type Feedback } from "../src/game/contract.ts";
import { breakFlashAge, heldBreak, readyBreakAge } from "../src/fx/break-charge.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import { button, goSite, input } from "./route-tools.ts";

await readyPhysics();

const breakBossDiary = JSON.parse(
  readFileSync(new URL("./fixtures/earned-break-wind-gate.json", import.meta.url), "utf8"),
);
const windPracticeDiary = JSON.parse(
  readFileSync(new URL("./fixtures/earned-wind-practice-entry.json", import.meta.url), "utf8"),
);

type MockListener = (ev: any) => void;

function withMockWindow<T>(fn: (fire: (type: string, ev?: any) => void) => T): T {
  const listeners = new Map<string, Set<MockListener>>();
  const prevWindow = (globalThis as any).window;
  const prevHTMLInput = (globalThis as any).HTMLInputElement;
  const prevHTMLTextarea = (globalThis as any).HTMLTextAreaElement;
  const prevHTMLButton = (globalThis as any).HTMLButtonElement;
  class StubElement {}
  (globalThis as any).HTMLInputElement = StubElement;
  (globalThis as any).HTMLTextAreaElement = StubElement;
  (globalThis as any).HTMLButtonElement = StubElement;
  (globalThis as any).window = {
    performance: globalThis.performance,
    addEventListener(type: string, cb: MockListener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: MockListener) {
      listeners.get(type)?.delete(cb);
    },
  };
  const fire = (type: string, ev: any = {}) => {
    const payload = {
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      defaultPrevented: false,
      repeat: false,
      target: null,
      preventDefault() {
        this.defaultPrevented = true;
      },
      ...ev,
    };
    for (const cb of [...(listeners.get(type) ?? [])]) cb(payload);
  };
  try {
    return fn(fire);
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).HTMLInputElement = prevHTMLInput;
    (globalThis as any).HTMLTextAreaElement = prevHTMLTextarea;
    (globalThis as any).HTMLButtonElement = prevHTMLButton;
  }
}

function openBreakArena() {
  const g = new CampaignGame("low");
  assert.ok(g.load(breakBossDiary));
  g.start();
  assert.ok(g.journey.skills.includes("break"));
  assert.equal(g.state.context?.id, "boss");
  button(g, "interact");
  assert.equal(g.journey.region, "arena");
  return g;
}

function collectEvents(g: CampaignGame) {
  const seen = new Map<number, Feedback>();
  const sync = () => {
    for (const e of g.state.events) seen.set(e.id, e);
  };
  return {
    sync,
    all: () => [...seen.values()],
  };
}

test("T-EDG-013 positive: keyboard KeyK during full heavy charge cancels charge, clears FX/aim/speed-lock and rolls immediately", () => {
  for (const keepHoldingJ of [true, false]) {
    const g = openBreakArena();
    try {
    withMockWindow((fire) => {
      const ctrl = new Controls(
        () => true,
        () => {},
        () => {},
      );
      const log = collectEvents(g);
      try {
        // Hold J + move right to reach full charge and observe charge speed lock.
        fire("keydown", { code: "KeyD" });
        fire("keydown", { code: "KeyJ" });
        let chargeSpeed = 0;
        for (let i = 0; i < 26; i++) {
          g.step(ctrl.frame());
          log.sync();
          if (i === 25) chargeSpeed = g.state.hero.speed;
        }

        const h = g.state.hero;
        assert.equal(h.phase, "charge");
        assert.equal(g.chargeStatus?.ready, true);
        assert.ok(g.state.chargeAim !== null);
        assert.ok(readyBreakAge(g, heldBreak(g)) >= 0);
        assert.ok(chargeSpeed < 0.7, `expected charge speed lock (<0.7), got ${chargeSpeed}`);

        const beforePos = { x: h.x, z: h.z };
        const beforeStamina = h.stamina;

        // Press KeyK (optionally releasing KeyJ on the exact same tick) while steering left.
        fire("keyup", { code: "KeyD" });
        fire("keydown", { code: "KeyA" });
        if (!keepHoldingJ) fire("keyup", { code: "KeyJ" });
        fire("keydown", { code: "KeyK" });

        g.step(ctrl.frame());
        log.sync();

        assert.equal(h.phase, "dodge");
        assert.equal(g.chargeStatus, null);
        assert.equal(g.state.chargeAim, null);
        assert.equal(readyBreakAge(g, heldBreak(g)), -1);
        assert.equal(breakFlashAge(g, heldBreak(g)), -1);
        assert.ok(
          h.speed > 5.0,
          `expected dodge speed immediately unlocked (>5.0), got ${h.speed}`,
        );
        const expectedCost = g.journey.tone === "wind" ? 16 : 19;
        assert.ok(
          Math.abs(beforeStamina - h.stamina - expectedCost) < 0.6,
          `expected dodge stamina cost (~${expectedCost}), delta=${beforeStamina - h.stamina}`,
        );

        // Advance through full roll + tail while keeping the same J state: never fires heavy.
        for (let i = 0; i < RULE.dodge + 25; i++) {
          g.step(ctrl.frame());
          log.sync();
        }
        const totalRollDisp = Math.hypot(h.x - beforePos.x, h.z - beforePos.z);
        assert.ok(totalRollDisp > 1.2, `expected real roll displacement (>1.2m), got ${totalRollDisp}`);

        const events = log.all();
        assert.equal(events.filter((e) => e.kind === "dodge" && e.source === "hero").length, 1);
        assert.equal(events.filter((e) => e.kind === "heavy-start").length, 0);
        assert.equal(events.filter((e) => e.kind === "heavy-impact").length, 0);

        // Release J, then hold J again to verify normal heavy charge still works afterward.
        fire("keyup", { code: "KeyK" });
        fire("keyup", { code: "KeyA" });
        if (keepHoldingJ) fire("keyup", { code: "KeyJ" });
        g.step(ctrl.frame());
        log.sync();

        fire("keydown", { code: "KeyJ" });
        for (let i = 0; i < 24; i++) {
          g.step(ctrl.frame());
          log.sync();
        }
        assert.equal(g.state.hero.phase, "charge");
        assert.equal(g.chargeStatus?.ready, true);
        fire("keyup", { code: "KeyJ" });
        for (let i = 0; i < 18; i++) {
          g.step(ctrl.frame());
          log.sync();
        }
        const afterEvents = log.all();
        assert.equal(afterEvents.filter((e) => e.kind === "heavy-start").length, 1);
        assert.equal(afterEvents.filter((e) => e.kind === "heavy-impact").length, 1);
      } finally {
        ctrl.dispose();
      }
    });
    } finally {
      g.dispose();
    }
  }
});

test("T-EDG-013 positive: mobile touch dodge via PointerSlots cancels charge at pre-ready (15f), threshold (23f), and full-charge (30f)", () => {
  for (const stageTicks of [15, 22, 30] as const) {
    for (const liftAttackSameTick of [false, true]) {
      const g = openBreakArena();
      try {
      withMockWindow(() => {
        const ctrl = new Controls(
          () => true,
          () => {},
          () => {},
        );
        const slots = new PointerSlots(ctrl);
        const log = collectEvents(g);
        try {
          slots.startStick(99);
          slots.moveStick(99, 1, 0);
          assert.ok(slots.startButton(1, "attack", "touch"));

          for (let i = 0; i < stageTicks; i++) {
            g.step(ctrl.frame());
            log.sync();
          }

          const actionIdBeforeDodge = g.state.hero.actionId;
          if (stageTicks === 30) {
            assert.equal(g.state.hero.phase, "charge");
            assert.equal(g.chargeStatus?.ready, true);
            assert.ok(g.state.chargeAim !== null);
          } else {
            assert.notEqual(g.state.hero.phase, "charge");
            assert.equal(g.chargeStatus?.heldTicks, stageTicks);
          }

          // Tap mobile dodge button (either multi-touch while holding attack, or lifting attack on the same tick).
          slots.moveStick(99, -1, 0);
          if (liftAttackSameTick) slots.end(1);
          assert.ok(slots.startButton(2, "dodge", "touch"));

          g.step(ctrl.frame());
          log.sync();

          const h = g.state.hero;
          assert.equal(h.phase, "dodge", `stage=${stageTicks} lift=${liftAttackSameTick}`);
          assert.ok(
            h.actionId > actionIdBeforeDodge,
            `stage=${stageTicks} lift=${liftAttackSameTick} must commit a fresh dodge action`,
          );
          assert.equal(g.chargeStatus, null);
          assert.equal(g.state.chargeAim, null);
          assert.equal(readyBreakAge(g, heldBreak(g)), -1);
          assert.ok(h.speed > 5.0);

          slots.end(2);
          for (let i = 0; i < 30; i++) {
            g.step(ctrl.frame());
            log.sync();
          }
          const events = log.all();
          assert.equal(events.filter((e) => e.kind === "dodge" && e.source === "hero").length, 1);
          assert.equal(events.filter((e) => e.kind === "heavy-start").length, 0);
          assert.equal(events.filter((e) => e.kind === "heavy-impact").length, 0);
        } finally {
          slots.clear();
          ctrl.dispose();
        }
      });
      } finally {
        g.dispose();
      }
    }
  }
});

test("T-EDG-013 positive: cancelling full charge into dodge uses real i-frames to evade incoming Boss attack", () => {
  // First run without dodging while charging to find the exact tick a Boss hit lands on the charging hero.
  const probe = openBreakArena();
  let hitTick = -1;
  try {
    const startTick = probe.state.tick;
    const hp0 = probe.state.hero.hp;
    // Walk close toward Boss and hold charge.
    for (let i = 0; i < 40; i++) probe.step(input({ x: 1, z: 0, run: true }));
    for (let i = 0; i < 240; i++) {
      probe.step(
        input({
          heldAttack: true,
          edges: i === 0 ? new Set(["attack"]) : new Set(),
        }),
      );
      if (probe.state.hero.hp < hp0) {
        hitTick = probe.state.tick - startTick;
        break;
      }
    }
    assert.ok(hitTick > 65, `expected Boss to hit charging hero during probe, got hitTick=${hitTick}`);
  } finally {
    probe.dispose();
  }

  // Second run: replay identically, but press K inside the i-frame window before the Boss hit lands.
  const evade = openBreakArena();
  const log = collectEvents(evade);
  try {
    const startTick = evade.state.tick;
    const hp0 = evade.state.hero.hp;
    const dodgeAtRel = hitTick - 6; // age 6 is right in the middle of RULE.iframeFirst(3)..RULE.iframeLast(12)
    let sawChargeBeforeDodge = false;

    for (let i = 0; i < 40; i++) {
      evade.step(input({ x: 1, z: 0, run: true }));
      log.sync();
    }
    for (let i = 0; i < 240; i++) {
      const nextRel = evade.state.tick - startTick + 1;
      if (nextRel === dodgeAtRel) {
        assert.equal(evade.state.hero.phase, "charge");
        assert.equal(evade.chargeStatus?.ready, true);
        sawChargeBeforeDodge = true;
      }
      const pressDodge = nextRel === dodgeAtRel;
      evade.step(
        input({
          x: pressDodge ? -1 : 0,
          heldAttack: nextRel <= dodgeAtRel,
          heldDodge: pressDodge,
          edges: new Set(
            i === 0 ? ["attack"] : pressDodge ? ["dodge"] : [],
          ),
        }),
      );
      log.sync();
      if (nextRel >= hitTick + 10) break;
    }

    assert.ok(sawChargeBeforeDodge, "hero must have been actively charging before pressing dodge");
    assert.equal(evade.state.hero.hp, hp0, "dodge-cancel from charge must evade Boss attack without taking damage");
    const events = log.all();
    assert.equal(events.filter((e) => e.kind === "dodge" && e.source === "hero").length, 1);
    assert.equal(events.filter((e) => e.kind === "heavy-start").length, 0);
    assert.equal(events.filter((e) => e.kind === "hurt" && e.target === "hero").length, 0);
  } finally {
    evade.dispose();
  }
});

test("T-EDG-013 negative: already-dodging, low-stamina denial, paused, hurt, non-charging, and normal heavy release", () => {
  // 1) Already dodging: pressing K mid-roll (before rollInputTail) does not reset or double-trigger dodge.
  {
    const g = openBreakArena();
    const log = collectEvents(g);
    try {
      g.step(input({ x: -1, heldDodge: true, edges: new Set(["dodge"]) }));
      log.sync();
      assert.equal(g.state.hero.phase, "dodge");
      const firstActionId = g.state.hero.actionId;
      for (let i = 0; i < 6; i++) {
        g.step(
          input({
            x: 1,
            heldDodge: i === 2,
            edges: i === 2 ? new Set(["dodge"]) : new Set(),
          }),
        );
        log.sync();
      }
      assert.equal(g.state.hero.actionId, firstActionId);
      assert.equal(log.all().filter((e) => e.kind === "dodge" && e.source === "hero").length, 1);
    } finally {
      g.dispose();
    }
  }

  // 2) Low-stamina (< MIN_STAMINA.dodge) while charging: emits dodge-denied, never illegally rolls.
  {
    const g = new CampaignGame("low");
    const log = collectEvents(g);
    try {
      assert.ok(g.load(windPracticeDiary));
      g.start();
      goSite(g, "skirmish");
      button(g, "interact");
      assert.equal(g.journey.region, "arena");
      assert.ok(g.journey.skills.includes("break"));

      // Drain stamina with 5 wind dodges (5 * 16 = 80 -> 20 left), then hold J (arena cut costs 8 -> 12 left).
      // At tick 15 of the hold (dodgePhaseReady === true, stamina === 12 < MIN_STAMINA.dodge = 19),
      // pressing K must emit a truthful dodge-denied and must not illegally roll.
      for (let n = 1; n <= 101; n++) {
        const k = (n - 1) % 20 === 0 && n <= 81;
        g.step(input({ x: k ? -1 : 0, heldDodge: k, edges: k ? new Set(["dodge"]) : new Set() }));
        log.sync();
      }
      for (let i = 0; i < 15; i++) {
        g.step(input({ heldAttack: true, edges: i === 0 ? new Set(["attack"]) : new Set() }));
        log.sync();
      }
      assert.ok(g.state.hero.stamina < 15, `expected low stamina (<15), got ${g.state.hero.stamina}`);
      assert.equal(g.chargeStatus?.heldTicks, 15);

      const dodgesBefore = log.all().filter((e) => e.kind === "dodge" && e.source === "hero").length;
      g.step(input({ x: -1, heldAttack: true, heldDodge: true, edges: new Set(["dodge"]) }));
      log.sync();
      assert.notEqual(g.state.hero.phase, "dodge");
      assert.equal(log.all().filter((e) => e.kind === "dodge" && e.source === "hero").length, dodgesBefore);
      assert.equal(log.all().filter((e) => e.kind === "dodge-denied").length, 1);
    } finally {
      g.dispose();
    }
  }

  // 3) Paused state: pressing K during pause does not advance or trigger dodge.
  {
    const g = openBreakArena();
    const log = collectEvents(g);
    try {
      for (let i = 0; i < 24; i++) {
        g.step(input({ heldAttack: true, edges: i === 0 ? new Set(["attack"]) : new Set() }));
        log.sync();
      }
      assert.equal(g.state.hero.phase, "charge");
      const staminaBefore = g.state.hero.stamina;
      const tickBefore = g.state.tick;
      g.pause(true);
      g.step(input({ x: -1, heldAttack: true, heldDodge: true, edges: new Set(["dodge"]) }));
      log.sync();
      assert.equal(g.state.tick, tickBefore);
      assert.equal(g.state.hero.phase, "charge");
      assert.equal(g.state.hero.stamina, staminaBefore);
      assert.equal(log.all().filter((e) => e.kind === "dodge").length, 0);
    } finally {
      g.dispose();
    }
  }

  // 4) Hurt state: when Boss interrupts charge into hurt, pressing K during hurt stun cannot override hurt.
  {
    const g = openBreakArena();
    const log = collectEvents(g);
    try {
      for (let i = 0; i < 40; i++) g.step(input({ x: 1, z: 0, run: true }));
      let gotHurt = false;
      for (let i = 0; i < 240; i++) {
        g.step(input({ heldAttack: true, edges: i === 0 ? new Set(["attack"]) : new Set() }));
        log.sync();
        if (g.state.hero.phase === "hurt") {
          gotHurt = true;
          break;
        }
      }
      assert.ok(gotHurt, "expected hero to enter hurt state when eating Boss hit");
      g.step(input({ x: -1, heldDodge: true, edges: new Set(["dodge"]) }));
      log.sync();
      assert.equal(g.state.hero.phase, "hurt");
      assert.equal(log.all().filter((e) => e.kind === "dodge" && e.source === "hero").length, 0);
    } finally {
      g.dispose();
    }
  }

  // 5) Non-charging normal dodge & normal heavy release remain intact.
  {
    const g = openBreakArena();
    const log = collectEvents(g);
    try {
      // Non-charging dodge from idle.
      const x0 = g.state.hero.x;
      g.step(input({ x: -1, heldDodge: true, edges: new Set(["dodge"]) }));
      log.sync();
      assert.equal(g.state.hero.phase, "dodge");
      for (let i = 0; i < RULE.dodge + 5; i++) {
        g.step(input());
        log.sync();
      }
      assert.ok(Math.abs(g.state.hero.x - x0) > 1.2);
      assert.equal(log.all().filter((e) => e.kind === "dodge" && e.source === "hero").length, 1);

      // Normal 23-tick charge and release without dodge triggers heavy-start and heavy-impact.
      for (let i = 0; i < 23; i++) {
        g.step(input({ heldAttack: true, edges: i === 0 ? new Set(["attack"]) : new Set() }));
        log.sync();
      }
      assert.equal(g.state.hero.phase, "charge");
      assert.equal(g.chargeStatus?.ready, true);
      const spBefore = g.state.hero.stamina;
      g.step(input({ heldAttack: false }));
      log.sync();
      assert.equal(g.state.hero.stamina, spBefore - 18);
      for (let i = 0; i < 16; i++) {
        g.step(input());
        log.sync();
      }
      assert.equal(log.all().filter((e) => e.kind === "heavy-start").length, 1);
      assert.equal(log.all().filter((e) => e.kind === "heavy-impact").length, 1);
    } finally {
      g.dispose();
    }
  }
});
