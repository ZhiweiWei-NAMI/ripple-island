# A003 滚苔球 (`moss-roller`) · Provenance & Technical Verification

- **Task / Asset Code**: Task `02` · `A003` (`look: 'moss-roller'`)
- **Target Repository Path**: `src/islands/morning-moss/actors/moss-roller/`
- **Authoring Method**: 100% original editable procedural TypeScript / Three.js watertight 3D origami `THREE.SkinnedMesh` rig (`MossRollerRig.ts`), built from closed genus-0 faceted polyhedra (`signedVolume > 0`, `boundary = 0`, `nonManifold = 0`, `THREE.FrontSide` 100% outward CCW winding, zero external textures, zero embedded concept PNGs or GIFs).
- **License**: `Apache-2.0` (project-original clean-room code).

## Architecture & Audit Closure

1. **Origami Visual Design (`1,100` Triangles)**:
   - Calibrated soft deep-moss faceted spherical core (`#445C3C`–`#627F54`, rendering in WebGL2 visor slit at `#3C552D`–`#3F5A30` soft deep moss green) framed between densely shingled light-moss / olive-green pointed 3D origami scale leaves (`#ACBF60` sunlit crown down to `#50642D` lower skirt).
   - Cupped 6-leaf top crown (`el = 76°`, `r = 0.344`, `tiltOut = -21°`) + 6-leaf south-pole cap + wide lateral scales (`halfWidth = 0.172–0.175`) + curved bottom-skirt support moss leaves (`foot_L`, `foot_R`) deliver a pure spherical leaf-clad silhouette across all 8 directions and 360° rolling with zero exposed dark core gaps.
   - Two inward-tilted warm paper-white (`#FAF6EE`) 3D almond relief eyes inside the visor slit, synchronized with brow motion in `charge` and `hit` for `0` eye-leaf intersections across all 8 clips.
2. **Skeleton & Contact Sockets (`15` Bones)**:
   - Bones: `root`, `pelvis_lift`, `roll_spinner`, `core_body`, `eye_brow`, `crown_leaves`, `petal_front_upper`, `petal_front_lower`, `petal_left_upper`, `petal_right_upper`, `petal_left_lower`, `petal_right_lower`, `petal_back`, `foot_L`, `foot_R`.
   - Contract anchors (`verifyActor` compliant): `moss.foe.<id>.strike`, `moss.foe.<id>.weak`, `moss.foe.<id>.head`, `moss.foe.<id>.ground`.
3. **Materials & Draw Calls**:
   - `2` `THREE.FrontSide` `MeshStandardMaterial`s (`flatShading: true`, distinct `customProgramCacheKey` values `ripple-moss-roller-body-v1` and `ripple-moss-roller-trim-v1`), supporting `setTelegraph(0..1)` and `setHitFlash(0..1)` with strict `0` default, bound to `2` `THREE.SkinnedMesh`es sharing `1` `THREE.Skeleton`.
4. **8 Standard Clips & 60Hz `ActorAdapter.update(state, pawn)`**:
   - `idle`, `move`, `turn`, `charge`, `attack`, `hit`, `recover`, `defeat`.
   - Zero-allocation skinned hull ground-contact solver guarantees `minY === 0.000 m` across grounded & rolling clips without mutating world gameplay coordinates.
