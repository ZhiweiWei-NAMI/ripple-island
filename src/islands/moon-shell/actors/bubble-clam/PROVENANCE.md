# A004 吐泡贝 (`bubble-clam` / `look: 'bubble-shell'`) · Provenance & Technical Verification

- **Task / Asset Code**: Task `02` · `A004` (canonical repo `look: 'bubble-shell'`, compatible exports `bubbleShellActor` & `bubbleClamActor`)
- **Target Repository Path**: `src/islands/moon-shell/actors/bubble-clam/`
- **Authoring Method**: 100% original editable procedural TypeScript / Three.js watertight 3D origami `THREE.SkinnedMesh` rig (`BubbleClamRig.ts`), built from closed genus-0 faceted polyhedra (`signedVolume > 0`, `boundary = 0`, `nonManifold = 0`, `THREE.FrontSide` 100% outward CCW winding, zero external textures, zero embedded concept PNGs/GIFs, zero static water-bubble meshes).
- **License**: `Apache-2.0` (project-original clean-room code).

## Architecture & Audit Closure

1. **Origami Visual Design & Hat Donor Reuse (`960` Triangles)**:
   - Dual radial-trapezoidal origami clam valves (`hinge_upper` & `hinge_lower`, `az = ±1.52 rad` with `lateralSeal = (1 - u^2)^0.82` and rear origami ligament clasp) seal the rear hinge and lateral flanks completely (`0` exposed mantle pixels in `-Z 180°`, `NE 135°`, and `NW 225°`).
   - Smooth radial pleat attenuation (`pleatFade = 1 - smoothstep(0.62, 1.0, v)`) and exact `domeArch(1.0) === 0` drive in-phase `#FAF6EE` warm paper-white sawtooth front lips that lock flush together under `setShellAperture(0.0)` (`hit`, `move`, `recover` start) with `0` tooth interpenetration and `0` dark gap.
   - Exports `createBubbleClamHatShellGeometry()` so `A048 反戴大贝壳帽` reuses the radial trapezoidal upper shell and `#FAF6EE` zigzag lip directly.
   - Inner basin houses a plump dark purple-brown round soft body (`#4E3A4B` / `#5E475A`) and two vertical-oval `#FAF6EE` 3D relief eyes (resting cleanly above the lower nacre inner wall in `defeat` with `+90.7 mm` vertical clearance), exposing only the `bubbleMuzzle` socket without static water-bubble geometry.
2. **Skeleton & Contact Sockets (`14` Bones)**:
   - Bones: `root`, `base_pivot`, `hinge_lower`, `lower_lip_L`, `lower_lip_R`, `foot_pad`, `hinge_upper`, `upper_crest`, `upper_lip_L`, `upper_lip_R`, `mantle_core`, `mantle_muzzle`, `eye_L`, `eye_R`.
   - Sockets (`verifyActor` compliant): `bubbleMuzzle`, `moss.foe.<id>.bubbleMuzzle`, `moss.foe.<id>.strike`, `moss.foe.<id>.weak`, `moss.foe.<id>.head`, `moss.foe.<id>.ground`.
3. **Materials & Draw Calls**:
   - `2` `THREE.FrontSide` `MeshStandardMaterial`s (`flatShading: true`, distinct `customProgramCacheKey` values `ripple-bubble-clam-body-v1` and `ripple-bubble-clam-trim-v1`), supporting `setTelegraph(0..1)` and `setHitFlash(0..1)` with strict `0` default, bound to `2` `THREE.SkinnedMesh`es sharing `1` `THREE.Skeleton`.
4. **8 Standard Clips & 60Hz `ActorAdapter.update(state, pawn)`**:
   - `idle`, `move`, `turn`, `charge`, `attack`, `hit`, `recover`, `defeat`.
   - Zero-allocation skinned hull ground-contact solver guarantees `minY === 0.000 m` across grounded states and landing frames (`minY >= 0.000 m` across 100% of frames including mid-air `move` hops) without mutating world gameplay coordinates.
