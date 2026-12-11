import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import {ISLAND_IDS} from '../src/islands/contract.ts';
import {
  MAX_SOFT_RIM_OPACITY,
  MIN_SOFT_RIM_OPACITY,
  SPECIALTY_ISLAND_IDS,
  SPECIALTY_RIM_GLOW,
  SPECIALTY_RIM_GLOW_NAME,
  createSpecialtyRimGlow,
  getSharedRimGeometryRefCount,
  getSpecialtyRimGlowSpec,
  isSpecialtyHarvested,
  isSpecialtyIsland,
  sampleSpecialtyRimOpacity,
} from '../src/scene/specialtyRimGlow.ts';

test('T-EDG-004: all 5 island specialties define distinct soft rim glow presets', () => {
  const expectedIds = ISLAND_IDS.filter((id) => id !== 'lighthouse-center');
  assert.deepEqual([...SPECIALTY_ISLAND_IDS].sort(), [...expectedIds].sort());
  assert.equal(SPECIALTY_ISLAND_IDS.length, 5);

  const colors = new Set<string>();
  for (const id of SPECIALTY_ISLAND_IDS) {
    const spec = getSpecialtyRimGlowSpec(id);
    assert.ok(spec, `missing rim glow spec for ${id}`);
    assert.equal(spec.id, id);
    assert.ok(spec.baseOpacity >= MIN_SOFT_RIM_OPACITY, `${id} baseOpacity too dim`);
    assert.ok(
      spec.baseOpacity + spec.pulseAmplitude <= MAX_SOFT_RIM_OPACITY,
      `${id} peak opacity must stay soft and not overexpose papercraft`,
    );
    assert.ok(spec.fresnelPower >= 1.8 && spec.fresnelPower <= 3.5, `${id} fresnelPower out of soft rim range`);
    colors.add(spec.color.toLowerCase());
  }
  assert.equal(colors.size, 5, 'each of the 5 island specialties should have a distinct soft rim hue');
});

test('T-EDG-004: rim glow shader bypasses fog/shadow darkening and stays soft across pulse cycle', () => {
  const handles = SPECIALTY_ISLAND_IDS.map((id) => createSpecialtyRimGlow(id));
  try {
    for (const h of handles) {
      assert.equal(h.material.fog, false, `${h.spec.id} rim glow must stay readable in fog`);
      assert.equal(h.material.transparent, true);
      assert.equal(h.material.depthWrite, false);
      assert.equal(h.material.toneMapped, false, `${h.spec.id} rim glow must stay readable in shadow`);
      assert.equal(h.mesh.name, `${SPECIALTY_RIM_GLOW_NAME}.${h.spec.id}`);

      let minSeen = Infinity;
      let maxSeen = -Infinity;
      for (let t = 0; t <= 8; t += 0.25) {
        h.update(t, false, false);
        assert.equal(h.mesh.visible, true);
        const opacity = h.material.uniforms.uOpacity.value as number;
        minSeen = Math.min(minSeen, opacity);
        maxSeen = Math.max(maxSeen, opacity);
      }
      assert.ok(minSeen >= MIN_SOFT_RIM_OPACITY, `${h.spec.id} min opacity ${minSeen} below floor`);
      assert.ok(maxSeen <= MAX_SOFT_RIM_OPACITY, `${h.spec.id} max opacity ${maxSeen} overexposed`);
      assert.ok(maxSeen - minSeen > 0.05, `${h.spec.id} should have gentle breathing motion`);
    }
  } finally {
    handles.forEach((h) => h.dispose());
  }
});

test('T-EDG-004: post-harvest turns rim glow off cleanly so empty sockets do not mislead', () => {
  for (const id of SPECIALTY_ISLAND_IDS) {
    const h = createSpecialtyRimGlow(id);
    try {
      const before = {gathered: [] as typeof SPECIALTY_ISLAND_IDS[number][]};
      assert.equal(isSpecialtyHarvested(before, id), false);
      h.update(1.5, isSpecialtyHarvested(before, id), false);
      assert.equal(h.mesh.visible, true);
      assert.ok((h.material.uniforms.uOpacity.value as number) >= MIN_SOFT_RIM_OPACITY);

      const after = {gathered: [id]};
      assert.equal(isSpecialtyHarvested(after, id), true);
      h.update(1.5, isSpecialtyHarvested(after, id), false);
      assert.equal(h.mesh.visible, false, `${id} rim glow must hide immediately after harvest`);
      assert.equal(h.material.uniforms.uOpacity.value, 0, `${id} rim opacity must zero out after harvest`);
    } finally {
      h.dispose();
    }
  }
});

test('T-EDG-004: prefers-reduced-motion keeps rim glow steady without pulsing or scale breathing', () => {
  const h = createSpecialtyRimGlow('morning-moss');
  try {
    const base = SPECIALTY_RIM_GLOW['morning-moss'].baseOpacity;
    const [sx, sy, sz] = SPECIALTY_RIM_GLOW['morning-moss'].scale;
    for (const t of [0, 0.7, 1.9, 3.3, 6.2]) {
      h.update(t, false, true);
      assert.equal(h.mesh.visible, true);
      assert.equal(h.material.uniforms.uOpacity.value, base);
      assert.equal(h.mesh.scale.x, sx);
      assert.equal(h.mesh.scale.y, sy);
      assert.equal(h.mesh.scale.z, sz);
    }
  } finally {
    h.dispose();
  }
});

test('T-EDG-004: shared rim geometry pool reuses single geometry and releases cleanly on dispose', () => {
  assert.equal(getSharedRimGeometryRefCount(), 0);
  const handles = SPECIALTY_ISLAND_IDS.map((id) => createSpecialtyRimGlow(id));
  assert.equal(getSharedRimGeometryRefCount(), 5);

  const firstGeo = handles[0].geometry;
  for (const h of handles) {
    assert.equal(h.geometry, firstGeo, 'all specialty rim glows must share one pooled geometry');
    assert.equal(h.mesh.geometry, firstGeo);
    // Decorative rim must not hijack raycast clicks aimed at the resource/socket.
    const hits: T.Intersection[] = [];
    h.mesh.raycast(new T.Raycaster(new T.Vector3(0, 0, 3), new T.Vector3(0, 0, -1)), hits);
    assert.equal(hits.length, 0);
  }

  handles.forEach((h) => h.dispose());
  assert.equal(getSharedRimGeometryRefCount(), 0);

  // Calling dispose twice or update after dispose is a safe no-op.
  handles[0].dispose();
  handles[0].update(2.0, false, false);
  assert.equal(getSharedRimGeometryRefCount(), 0);
});

test('T-EDG-004: negative guards reject non-specialty islands, null journey, and non-finite elapsed time', () => {
  assert.equal(isSpecialtyIsland('lighthouse-center'), false);
  assert.equal(isSpecialtyIsland('unknown-island'), false);
  assert.equal(isSpecialtyIsland(null), false);
  assert.equal(isSpecialtyIsland(undefined), false);
  assert.equal(getSpecialtyRimGlowSpec('lighthouse-center'), null);

  assert.equal(isSpecialtyHarvested(null, 'morning-moss'), false);
  assert.equal(isSpecialtyHarvested(undefined, 'moon-shell'), false);
  assert.equal(isSpecialtyHarvested({gathered: ['morning-moss']}, 'lighthouse-center'), false);

  assert.equal(sampleSpecialtyRimOpacity('lighthouse-center', 1.2, false), 0);
  assert.equal(sampleSpecialtyRimOpacity('morning-moss', 1.2, true), 0);
  assert.ok(sampleSpecialtyRimOpacity('red-maple', Number.NaN, false) >= MIN_SOFT_RIM_OPACITY);
  assert.ok(sampleSpecialtyRimOpacity('red-maple', Number.POSITIVE_INFINITY, false) >= MIN_SOFT_RIM_OPACITY);
  assert.ok(sampleSpecialtyRimOpacity('red-maple', -100, false) >= MIN_SOFT_RIM_OPACITY);
});

test('T-EDG-004: all 3 scene resource render paths mount SpecialtyRimGlow', () => {
  const campaignScene = readFileSync(new URL('../src/scene/CampaignScene.tsx', import.meta.url), 'utf8');
  const purpleCrystal = readFileSync(new URL('../src/scene/PurpleSoundCrystal.tsx', import.meta.url), 'utf8');
  const windSand = readFileSync(new URL('../src/scene/WindSandVessel.tsx', import.meta.url), 'utf8');

  assert.match(campaignScene, /<SpecialtyRimGlow\s+id=\{id\}\s+runtime=\{runtime\}\s*\/>/);
  assert.match(purpleCrystal, /<SpecialtyRimGlow\s+id="purple-bell"\s+runtime=\{runtime\}/);
  assert.match(windSand, /<SpecialtyRimGlow\s+id="wind-lantern"\s+runtime=\{runtime\}/);
});
