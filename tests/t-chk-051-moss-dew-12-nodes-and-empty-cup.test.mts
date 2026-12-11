import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { existsSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import * as THREE from "three";
import { advance, createRoot, extend } from "@react-three/fiber";
import {
  gatherClaimBatch,
  gatherClaimIsCurrent,
  gatherClaimVoice,
  gatheringLand,
  isGatherPickup,
} from "../src/fx/gather-claim.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD } from "../src/game/contract.ts";
import { forageWalkway } from "../src/game/forage-reach.ts";
import { len, readyPhysics } from "../src/game/physics.ts";
import { readReceipt } from "../src/game/pickup-receipt.ts";
import { exportDiary, parseDiary } from "../src/game/save.ts";
import { createMossDewMesh } from "../src/islands/morning-moss/assets/items/moss-dew/MossDewMesh.ts";
import {
  MOSS_DEW_CRYSTALS_PER_NODE,
  MOSS_DEW_ISLAND,
  MOSS_DEW_MATERIAL_PER_NODE,
  MOSS_DEW_NODE_COUNT,
  gatheredMossDewCount,
  isResourceGathered,
  mossDewSites,
} from "../src/islands/morning-moss/moss-dew-nodes.ts";
import {
  ARCHIPELAGO,
  dist,
  groundHeight,
  roomAt,
  signedLand,
  siteOf,
  walkable,
} from "../src/islands/world.ts";
import { createPickupInbox } from "../src/presentation/pickup-flow.ts";
import { button, fight, goSite, input, route } from "./route-tools.ts";

// Transform TSX scene & presentation modules on the fly via Vite's bundled esbuild,
// identical to t-chk-082-maple-sugar-persist.test.mts.
const require = createRequire(import.meta.resolve("vite"));
const { transformSync } = require("esbuild");
const srcPrefix = new URL("../src/", import.meta.url).href;
const hook = registerHooks({
  resolve(spec, ctx, next) {
    if (
      ctx.parentURL?.startsWith(srcPrefix) &&
      spec.startsWith(".") &&
      !/\.[a-z]+$/i.test(spec)
    ) {
      for (const ext of [".ts", ".tsx"]) {
        const candidate = new URL(spec + ext, ctx.parentURL);
        if (existsSync(candidate)) return next(candidate.href, ctx);
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(srcPrefix) || !url.endsWith(".tsx")) {
      return next(url, ctx);
    }
    const code = readFileSync(new URL(url), "utf8");
    return {
      format: "module",
      shortCircuit: true,
      source: transformSync(code, {
        loader: "tsx",
        jsx: "automatic",
        format: "esm",
      }).code,
    };
  },
});

const [{ MossScene }, { interactionGlyph }] = await Promise.all([
  import(new URL("../src/scene/MossScene.tsx", import.meta.url).href),
  import(
    new URL("../src/presentation/interaction-crest.tsx", import.meta.url).href
  ),
]).finally(() => hook.deregister());

await readyPhysics();
extend(THREE);

if (typeof globalThis.document === "undefined") {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement(tag: string) {
        if (tag === "canvas") {
          return {
            width: 0,
            height: 0,
            getContext() {
              return {
                textAlign: "",
                textBaseline: "",
                lineJoin: "",
                font: "",
                lineWidth: 1,
                strokeStyle: "",
                fillStyle: "",
                strokeText() {},
                fillText() {},
                beginPath() {},
                moveTo() {},
                lineTo() {},
                fill() {},
              };
            },
          };
        }
        return { href: "", download: "", click() {}, remove() {} };
      },
      body: { appendChild() {} },
    },
  });
}

const DEW_MESH_NAMES = [
  "suspended_teardrop_dew",
  "cradle_dew_large",
  "cradle_dew_medium",
  "cradle_dew_small",
] as const;

const INTACT_ONLY_MESH_NAMES = [
  "moss_cradle_intact",
  "arch_tip_leaf_intact",
  ...DEW_MESH_NAMES,
] as const;

const DEPLETED_BASE_MESH_NAMES = [
  "moss_stone_pedestal",
  "moss_cradle_depleted",
  "arch_tender_stem",
  "arch_tip_leaf_depleted",
  "depleted_dry_amber_trace",
] as const;

interface NodeVisualSnapshot {
  siteId: string;
  rootPresent: boolean;
  rootVisible: boolean;
  visibleMeshNames: string[];
  dewVisibleCount: number;
  baseVisibleCount: number;
  minY: number;
  maxY: number;
  groundY: number;
  castShadowCount: number;
  receiveShadowCount: number;
}

async function mountMossScene(runtime: CampaignGame) {
  const scene = new THREE.Scene();
  let renders = 0;
  const renderer = {
    setSize() {},
    setPixelRatio() {},
    getRenderTarget() {
      return null;
    },
    setRenderTarget() {},
    clear() {},
    getClearAlpha() {
      return 1;
    },
    getClearColor(target: THREE.Color) {
      return target.set(0x000000);
    },
    setClearColor() {},
    clippingPlanes: [] as THREE.Plane[],
    autoClear: true,
    shadowMap: { autoUpdate: true },
    xr: {
      addEventListener() {},
      removeEventListener() {},
      isPresenting: false,
      enabled: false,
    },
    render(s: THREE.Scene) {
      assert.equal(s, scene);
      renders++;
    },
  };
  const canvas = { width: 128, height: 96 };
  const root = createRoot(canvas as unknown as HTMLCanvasElement);
  await root.configure({
    gl: renderer as unknown as THREE.WebGLRenderer,
    scene,
    frameloop: "never",
    dpr: 1,
    size: { width: 128, height: 96, top: 0, left: 0 },
  });
  const store = root.render(createElement(MossScene, { runtime }));

  function stepFrame(): THREE.Scene {
    const before = renders;
    advance((renders + 1) / 60, false, store.getState());
    assert.equal(renders, before + 1, "expected one R3F render pass");
    scene.updateMatrixWorld(true);
    return scene;
  }

  function inspectNode(siteId: string): NodeVisualSnapshot {
    const site = mossDewSites().find((s) => s.id === siteId)!;
    const groundY = groundHeight(MOSS_DEW_ISLAND, site);
    const obj = scene.getObjectByName(`morning-moss.dew.${siteId}`);
    if (!obj) {
      return {
        siteId,
        rootPresent: false,
        rootVisible: false,
        visibleMeshNames: [],
        dewVisibleCount: 0,
        baseVisibleCount: 0,
        minY: Number.NaN,
        maxY: Number.NaN,
        groundY,
        castShadowCount: 0,
        receiveShadowCount: 0,
      };
    }
    const drawn = new Set<THREE.Object3D>();
    scene.traverseVisible((o) => drawn.add(o));
    const visibleMeshes: THREE.Mesh[] = [];
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && drawn.has(child)) {
        visibleMeshes.push(child as THREE.Mesh);
      }
    });
    const box = new THREE.Box3();
    for (const m of visibleMeshes) {
      box.expandByObject(m);
    }
    const visibleMeshNames = visibleMeshes.map((m) => m.name);
    return {
      siteId,
      rootPresent: true,
      rootVisible: drawn.has(obj) && obj.visible,
      visibleMeshNames,
      dewVisibleCount: DEW_MESH_NAMES.filter((n) =>
        visibleMeshNames.includes(n),
      ).length,
      baseVisibleCount: DEPLETED_BASE_MESH_NAMES.filter((n) =>
        visibleMeshNames.includes(n),
      ).length,
      minY: box.min.y,
      maxY: box.max.y,
      groundY,
      castShadowCount: visibleMeshes.filter((m) => m.castShadow).length,
      receiveShadowCount: visibleMeshes.filter((m) => m.receiveShadow).length,
    };
  }

  function inspectMistVisible(): boolean {
    const coast = scene.getObjectByName("coast/morning-moss");
    assert.ok(coast, "coast/morning-moss group must be mounted");
    const drawn = new Set<THREE.Object3D>();
    scene.traverseVisible((o) => drawn.add(o));
    let mistPlanes = 0;
    coast.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.renderOrder === 2 && drawn.has(m)) mistPlanes++;
    });
    return mistPlanes > 0;
  }

  return {
    scene,
    stepFrame,
    inspectNode,
    inspectMistVisible,
    close() {
      root.unmount();
    },
  };
}

async function exportDiaryJson(game: CampaignGame): Promise<string> {
  let blobUrl = "";
  const anchor = {
    href: "",
    download: "",
    click() {
      blobUrl = this.href;
    },
    remove() {},
  };
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => anchor,
      body: { appendChild() {} },
    },
  });
  try {
    exportDiary(game.diary());
  } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev);
    else Reflect.deleteProperty(globalThis, "document");
  }
  assert.match(anchor.download, /\.json$/);
  assert.ok(blobUrl);
  const blob = resolveObjectURL(blobUrl);
  assert.ok(blob);
  try {
    return await blob.text();
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

test("T-CHK-051 static contract: exact 12 reachable Morning Moss dew sites, SVG symbol & translucent/depleted A051 mesh spec", () => {
  const space = ARCHIPELAGO[MOSS_DEW_ISLAND];
  const sites = mossDewSites();
  assert.equal(sites.length, MOSS_DEW_NODE_COUNT);
  assert.equal(sites.length, 12);

  const orders = sites.map((s) => s.order);
  assert.deepEqual(orders, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

  const roomsCovered = new Set<string>();
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    assert.equal(s.label, "晨苔露珠");
    assert.equal(s.reach, 0.9);
    assert.equal(interactionGlyph(s.id), "gather");
    const sd = signedLand(space, s);
    assert.ok(sd <= -0.68, `${s.id} signedLand=${sd} must sit safely inland`);
    assert.ok(
      walkable(MOSS_DEW_ISLAND, s, WORLD.metrics.heroRadius),
      `${s.id} must be walkable for hero capsule`,
    );
    for (const col of space.colliders) {
      const gap = Math.hypot(s.x - col.x, s.z - col.z) - col.r;
      assert.ok(
        gap >= 1.0,
        `${s.id} collider clearance ${gap.toFixed(3)}m must avoid rock/tree trap`,
      );
    }
    for (let j = i + 1; j < sites.length; j++) {
      const pairDist = dist(s, sites[j]);
      assert.ok(
        pairDist >= 2.8,
        `${s.id} and ${sites[j].id} spacing ${pairDist.toFixed(2)}m must stay distinct`,
      );
    }
    roomsCovered.add(roomAt(MOSS_DEW_ISLAND, s));
  }
  for (const expectedRoom of [
    "码头营地",
    "苔林广场",
    "苔风练习洼地",
    "纸雾小径",
    "瀑布密室",
  ]) {
    assert.ok(
      roomsCovered.has(expectedRoom),
      `12 moss-dew nodes must cover ${expectedRoom}`,
    );
  }

  // SVG pickup symbol exists and contains valid <svg> markup.
  const svgRaw = readFileSync(
    new URL("../src/content/shared/item-symbols/moss-dew.svg", import.meta.url),
    "utf8",
  );
  assert.match(svgRaw, /<svg[\s>]/);

  // Mesh budget, translucency + harvest shimmer, and low/high quality shadow toggle.
  const mesh = createMossDewMesh({ low: false });
  try {
    assert.deepEqual(mesh.getBudgetStats(), {
      triangles: 300,
      bones: 5,
      materials: 2,
      meshes: 11,
    });
    for (const dewName of DEW_MESH_NAMES) {
      const m = mesh.root.getObjectByName(dewName) as THREE.Mesh;
      assert.ok(m && m.visible);
      const mat = m.material as THREE.MeshStandardMaterial;
      assert.equal(mat.transparent, true);
      assert.ok(mat.opacity >= 0.75 && mat.opacity <= 0.92);
      assert.ok(mat.emissiveIntensity > 0.1);
    }
    mesh.setDepleted(true);
    assert.equal(mesh.root.visible, true);
    for (const hiddenName of INTACT_ONLY_MESH_NAMES) {
      assert.equal(mesh.root.getObjectByName(hiddenName)?.visible, false);
    }
    for (const baseName of DEPLETED_BASE_MESH_NAMES) {
      assert.equal(mesh.root.getObjectByName(baseName)?.visible, true);
    }
  } finally {
    mesh.dispose();
  }
});

test("T-CHK-051 end-to-end walk: all 12 moss-dew nodes harvestable (+96 crystals, +12 dew), waterfall secret chamber via Wind Slash, permanent empty moss-leaf bases in high/low & cold save reload", async (t) => {
  const g = new CampaignGame("high");
  g.start();
  t.after(() => g.dispose());

  const view = await mountMossScene(g);
  t.after(() => view.close());

  const inbox = createPickupInbox();
  const sites = [...mossDewSites()].sort((a, b) => a.order! - b.order!);
  assert.equal(sites.length, 12);

  // 1) Initial 3D scene audit before any harvest (quality = "high", low = false).
  view.stepFrame();
  assert.equal(
    view.inspectMistVisible(),
    true,
    "waterfall paper mist starts closed before Wind Slash",
  );
  for (const s of sites) {
    const snap = view.inspectNode(s.id);
    assert.equal(snap.rootPresent, true, `${s.id} mounted in MossScene`);
    assert.equal(snap.rootVisible, true, `${s.id} root visible intact`);
    assert.equal(snap.dewVisibleCount, 4, `${s.id} all 4 translucent dewdrops visible`);
    assert.equal(snap.visibleMeshNames.length, 8, `${s.id} 8 intact meshes visible`);
    assert.ok(
      snap.visibleMeshNames.includes("moss_cradle_intact") &&
        !snap.visibleMeshNames.includes("moss_cradle_depleted"),
    );
    assert.ok(
      Math.abs(snap.minY - snap.groundY) < 1e-4,
      `${s.id} intact minY=${snap.minY} must sit flush on groundY=${snap.groundY}`,
    );
    assert.ok(
      snap.maxY - snap.groundY > 0.24 && snap.maxY - snap.groundY < 0.36,
      `${s.id} intact height must match spec without floating`,
    );
    assert.equal(snap.castShadowCount, 8, `${s.id} casts shadow on high tier`);
  }

  // 2) Negative guard: out-of-range E press (> 1.50 m even with default clover charm) never harvests.
  const firstDockDew = sites.find((s) => s.id === "moss-dew-02")!;
  const farStand = { x: firstDockDew.x - 1.68, z: firstDockDew.z + 0.05 };
  assert.ok(walkable(MOSS_DEW_ISLAND, farStand, WORLD.metrics.heroRadius));
  route(g, farStand, 0.05);
  for (let i = 0; i < 4; i++) g.step(input());
  assert.ok(len(g.state.hero, firstDockDew) > 1.55);
  assert.equal(g.state.context, null);
  const crystalsAtStart = g.journey.crystals;
  const dewAtStart = g.journey.materials[MOSS_DEW_ISLAND];
  assert.equal(dewAtStart, 0);
  button(g, "interact");
  assert.equal(g.journey.crystals, crystalsAtStart);
  assert.equal(g.journey.materials[MOSS_DEW_ISLAND], 0);
  assert.equal(readReceipt(g.state), null);
  assert.equal(g.state.events.filter(isGatherPickup).length, 0);
  view.stepFrame();
  assert.equal(view.inspectNode(firstDockDew.id).dewVisibleCount, 4);

  const walkSequence = [2, 3, 4, 1, 5, 6, 7, 12, 8, 9, 10];
  const measuredTable: Array<{
    order: number;
    id: string;
    room: string;
    x: number;
    z: number;
    groundY: number;
    heroDist: number;
    crystalsDelta: number;
    dewAfter: number;
    depletedMinY: number;
    depletedMeshes: number;
  }> = [];

  let totalDewCrystalsEarned = 0;

  async function walkAndHarvestOne(order: number) {
    const site = sites.find((s) => s.order === order)!;
    const reached = goSite(g, "resource", order);
    assert.equal(reached.id, site.id);

    const heroDist = len(g.state.hero, site);
    assert.ok(heroDist <= site.reach, `${site.id} heroDist=${heroDist} <= ${site.reach}`);
    assert.equal(
      forageWalkway(MOSS_DEW_ISLAND, g.state.hero, site, g.journey.flags),
      true,
      `${site.id} must have unobstructed grounded forageWalkway`,
    );
    assert.equal(g.state.context?.id, site.id);
    assert.equal(g.state.context?.label, "采集晨苔露珠");
    assert.equal(interactionGlyph(g.state.context?.id), "gather");

    const beforeTick = g.state.tick;
    const beforeEpoch = g.state.epoch;
    const beforeCrystals = g.journey.crystals;
    const beforeDew = g.journey.materials[MOSS_DEW_ISLAND];
    const beforePickups = g.state.events.filter(isGatherPickup).length;

    // Commit real harvest interaction.
    g.step(input({ edges: new Set(["interact"]) }));

    const deltaCrystals = g.journey.crystals - beforeCrystals;
    const deltaDew = g.journey.materials[MOSS_DEW_ISLAND] - beforeDew;
    assert.equal(deltaCrystals, MOSS_DEW_CRYSTALS_PER_NODE);
    assert.equal(deltaCrystals, 8);
    assert.equal(deltaDew, MOSS_DEW_MATERIAL_PER_NODE);
    assert.equal(deltaDew, 1);
    totalDewCrystalsEarned += deltaCrystals;

    // Verify 'claim' audio token & SVG pickup receipt transaction.
    const pickupEvents = g.state.events.filter(isGatherPickup);
    assert.equal(pickupEvents.length, beforePickups + 1);
    const ev = pickupEvents.at(-1)!;
    const batch = gatherClaimBatch(
      g.state,
      beforeTick,
      beforeEpoch,
      gatheringLand(g.state)!,
    );
    assert.ok(batch && gatherClaimIsCurrent(g.state, ev, batch));
    assert.equal(gatherClaimVoice(g.state, ev, batch), "claim");

    const receipt = readReceipt(g.state);
    assert.ok(receipt);
    assert.equal(receipt.tick, ev.tick);
    assert.equal(receipt.verb, "采集");
    assert.deepEqual(receipt.lines, [
      { item: { kind: "material", island: "morning-moss" }, quantity: 1 },
      { item: { kind: "crystal" }, quantity: 8 },
    ]);
    inbox.receive(receipt, "field", false);
    assert.equal(inbox.card()?.id, receipt.id);
    inbox.finish(receipt.id, true);

    // Verify 3D empty curled moss-leaf base on high tier (low = false) AND low tier (low = true)!
    g.setQuality("high");
    view.stepFrame();
    const highSnap = view.inspectNode(site.id);
    assert.equal(highSnap.rootPresent, true);
    assert.equal(
      highSnap.rootVisible,
      true,
      `${site.id} root MUST remain visible after harvest`,
    );
    assert.equal(
      highSnap.dewVisibleCount,
      0,
      `${site.id} upper translucent dewdrops & shimmer must hide after harvest`,
    );
    assert.equal(
      highSnap.baseVisibleCount,
      5,
      `${site.id} all 5 empty curled moss-leaf base meshes must remain visible`,
    );
    assert.equal(highSnap.visibleMeshNames.length, 5);
    assert.ok(
      Math.abs(highSnap.minY - highSnap.groundY) < 1e-4,
      `${site.id} depleted high-tier minY=${highSnap.minY} must sit flush on groundY=${highSnap.groundY}`,
    );
    assert.equal(highSnap.castShadowCount, 5);
    assert.equal(highSnap.receiveShadowCount, 5);

    g.setQuality("low");
    view.stepFrame();
    const lowSnap = view.inspectNode(site.id);
    assert.equal(lowSnap.rootVisible, true);
    assert.equal(lowSnap.dewVisibleCount, 0);
    assert.equal(lowSnap.baseVisibleCount, 5);
    assert.ok(Math.abs(lowSnap.minY - lowSnap.groundY) < 1e-4);
    assert.equal(lowSnap.castShadowCount, 0, "low tier disables castShadow");
    assert.equal(lowSnap.receiveShadowCount, 5);

    g.setQuality("high");
    view.stepFrame();

    // Negative guard: pressing E repeatedly on the depleted empty moss-leaf base gives +0 crystals, +0 dew, 0 audio/receipt, and keeps the empty base visible!
    assert.equal(g.state.context, null);
    const receiptIdBeforeRepeat = readReceipt(g.state)?.id;
    const repeatTick = g.state.tick;
    for (let r = 0; r < 3; r++) {
      g.step(input({ edges: new Set(["interact"]) }));
    }
    assert.equal(g.journey.crystals, beforeCrystals + 8);
    assert.equal(g.journey.materials[MOSS_DEW_ISLAND], beforeDew + 1);
    assert.equal(g.state.events.filter(isGatherPickup).length, beforePickups + 1);
    assert.equal(
      gatherClaimBatch(g.state, repeatTick, beforeEpoch, MOSS_DEW_ISLAND),
      undefined,
    );
    assert.equal(readReceipt(g.state)?.id, receiptIdBeforeRepeat);
    assert.match(g.message, /已采尽/);

    view.stepFrame();
    const afterRepeatSnap = view.inspectNode(site.id);
    assert.equal(afterRepeatSnap.rootVisible, true);
    assert.equal(afterRepeatSnap.baseVisibleCount, 5);
    assert.equal(afterRepeatSnap.dewVisibleCount, 0);

    measuredTable.push({
      order,
      id: site.id,
      room: roomAt(MOSS_DEW_ISLAND, site),
      x: site.x,
      z: site.z,
      groundY: Number(highSnap.groundY.toFixed(4)),
      heroDist: Number(heroDist.toFixed(3)),
      crystalsDelta: deltaCrystals,
      dewAfter: g.journey.materials[MOSS_DEW_ISLAND],
      depletedMinY: Number(highSnap.minY.toFixed(4)),
      depletedMeshes: highSnap.baseVisibleCount,
    });
  }

  // Harvest the 11 open-island nodes on foot first.
  for (const ord of walkSequence) {
    await walkAndHarvestOne(ord);
  }
  assert.equal(gatheredMossDewCount(g.journey), 11);
  assert.equal(g.journey.materials[MOSS_DEW_ISLAND], 11);
  assert.equal(totalDewCrystalsEarned, 88);
  assert.equal(g.journey.gathered.includes(MOSS_DEW_ISLAND), false);

  // 3) Challenge Moss King in arena to earn Wind Slash ('wind'), return to Paper Mist Trail,
  // blow open the waterfall paper mist, and walk into Waterfall Secret Chamber ('瀑布密室') for node #11!
  goSite(g, "boss");
  button(g, "interact");
  assert.equal(g.journey.region, "arena");
  view.stepFrame();

  fight(g);
  for (let i = 0; i < 44; i++) g.step(input());
  assert.ok(g.journey.clears.includes(MOSS_DEW_ISLAND));
  route(g, WORLD.arena.reward, 0.4);
  button(g, "interact");
  assert.ok(g.journey.skills.includes("wind"));
  route(g, WORLD.arena.exit, 0.36);
  button(g, "interact");
  assert.equal(g.journey.region, "land");

  view.stepFrame();
  for (const s of sites) {
    const snap = view.inspectNode(s.id);
    assert.equal(snap.rootVisible, true);
    if (s.order === 11) {
      assert.equal(snap.dewVisibleCount, 4, "moss-dew-11 still unpicked");
    } else {
      assert.equal(
        snap.dewVisibleCount,
        0,
        `${s.id} stays depleted after arena round-trip`,
      );
      assert.equal(snap.baseVisibleCount, 5);
    }
  }

  // Walk to waterfall paper mist puzzle and perform 3rd-swing Wind Slash to blow open the mist!
  const puzzleSite = siteOf(MOSS_DEW_ISLAND, "puzzle")!;
  const slashStand = Array.from({ length: 16 }, (_, k) => ({
    x: puzzleSite.x + Math.sin((k * Math.PI) / 8),
    z: puzzleSite.z + Math.cos((k * Math.PI) / 8),
  })).find((p) => walkable(MOSS_DEW_ISLAND, p, 0.36, g.journey.flags))!;
  assert.ok(slashStand);
  route(g, slashStand, 0.1);
  for (
    let swing = 0;
    swing < 8 && !g.journey.flags.includes("puzzle:morning-moss");
    swing++
  ) {
    const dx = puzzleSite.x - g.state.hero.x;
    const dz = puzzleSite.z - g.state.hero.z;
    const d = Math.hypot(dx, dz);
    g.step(
      input({
        x: dx / d,
        z: dz / d,
        edges: new Set(["attack"]),
        heldAttack: true,
      }),
    );
    for (let k = 0; k < 35; k++) g.step(input());
  }
  assert.ok(
    g.journey.flags.includes("puzzle:morning-moss"),
    "3rd-swing Wind Slash blows open the waterfall paper mist",
  );
  view.stepFrame();
  assert.equal(
    view.inspectMistVisible(),
    false,
    "waterfall paper mist hides once blown open",
  );

  // Now walk physically into Waterfall Secret Chamber ('瀑布密室') and harvest node #11 ('moss-dew-11')!
  await walkAndHarvestOne(11);
  assert.equal(g.journey.room, "瀑布密室");

  // Verify cumulative 12-node totals: 12 * +8 = +96 crystals from dew, +12 Morning Moss Dew!
  assert.equal(gatheredMossDewCount(g.journey), 12);
  assert.equal(g.journey.materials[MOSS_DEW_ISLAND], 12);
  assert.equal(totalDewCrystalsEarned, 96);
  assert.equal(
    g.journey.crystals,
    crystalsAtStart + 96 + 8,
  );
  assert.ok(
    g.journey.gathered.includes(MOSS_DEW_ISLAND),
    "all 12 gathered also stamps island completion key",
  );
  for (const s of sites) {
    assert.equal(isResourceGathered(g.journey, MOSS_DEW_ISLAND, s.id), true);
  }

  // Walk across rooms (瀑布密室 -> 纸雾小径 -> 码头营地) and confirm all 12 empty bases stay visible & grounded.
  goSite(g, "dock");
  assert.equal(g.journey.room, "码头营地");
  view.stepFrame();
  for (const s of sites) {
    const snap = view.inspectNode(s.id);
    assert.equal(snap.rootVisible, true);
    assert.equal(snap.dewVisibleCount, 0);
    assert.equal(snap.baseVisibleCount, 5);
    assert.ok(Math.abs(snap.minY - snap.groundY) < 1e-4);
  }

  // 4) Cold diary export -> parseDiary -> fresh CampaignGame load persistence (high & low).
  const rawJson = await exportDiaryJson(g);
  const parsed = parseDiary(rawJson);
  assert.ok(parsed, "exported diary with 12 moss-dew keys passes parseDiary");

  for (const tier of ["high", "low"] as const) {
    const reloaded = new CampaignGame(tier);
    t.after(() => reloaded.dispose());
    assert.ok(reloaded.load(parsed));
    reloaded.setQuality(tier);
    reloaded.start();
    assert.equal(reloaded.journey.materials[MOSS_DEW_ISLAND], 12);
    assert.equal(gatheredMossDewCount(reloaded.journey), 12);

    const reloadView = await mountMossScene(reloaded);
    t.after(() => reloadView.close());
    reloadView.stepFrame();

    for (const s of sites) {
      const snap = reloadView.inspectNode(s.id);
      assert.equal(
        snap.rootVisible,
        true,
        `reload (${tier}) ${s.id} empty moss-leaf base remains visible`,
      );
      assert.equal(snap.dewVisibleCount, 0);
      assert.equal(snap.baseVisibleCount, 5);
      assert.ok(Math.abs(snap.minY - snap.groundY) < 1e-4);
      assert.equal(snap.castShadowCount, tier === "high" ? 5 : 0);
    }

    const checkSite = sites[0];
    route(reloaded, checkSite, 0.12);
    for (let i = 0; i < 4; i++) reloaded.step(input());
    assert.equal(reloaded.state.context, null);
    const cBefore = reloaded.journey.crystals;
    button(reloaded, "interact");
    assert.equal(reloaded.journey.crystals, cBefore);
    assert.equal(reloaded.journey.materials[MOSS_DEW_ISLAND], 12);
    assert.equal(readReceipt(reloaded.state), null);
    reloadView.stepFrame();
    assert.equal(reloadView.inspectNode(checkSite.id).baseVisibleCount, 5);
  }

  measuredTable.sort((a, b) => a.order - b.order);
  console.log("T-CHK-051_MEASURED_NODES=" + JSON.stringify(measuredTable));
});
