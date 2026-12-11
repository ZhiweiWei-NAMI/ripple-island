import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type * as T from 'three';
import type {Runtime} from '../game/contract';
import {
  buildMoonShellArchGeometry,
  newMoonShellArchView,
  sectionedMoonShellArch,
  updateMoonShellArchCamera,
} from './moonShellArchCamera';

export function MoonShellArch({
  runtime,
  material,
  shadow,
}: {
  runtime: Runtime;
  material: T.Material;
  shadow: boolean;
}) {
  const arch = useMemo(() => sectionedMoonShellArch(buildMoonShellArchGeometry()), []);
  const meshRef = useRef<T.Mesh>(null);
  const viewRef = useRef(newMoonShellArchView());
  const last = useRef([NaN, NaN, NaN, NaN, NaN, NaN]);

  useEffect(() => () => arch.dispose(), [arch]);

  useFrame(({ camera }, dt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const s = runtime.state;
    const h = s.hero;
    const v = updateMoonShellArchCamera(viewRef.current, s, dt);
    if (!v.active) {
      if (mesh.geometry !== arch.source) mesh.geometry = arch.source;
      last.current[0] = NaN;
      mesh.userData.shellArchLook = { active: false, cutWeight: 0 };
      return;
    }
    const e = camera.matrixWorld.elements;
    const ls = last.current;
    if (
      Math.abs(h.x - ls[0]) < 0.002 &&
      Math.abs(h.y - ls[1]) < 0.002 &&
      Math.abs(h.z - ls[2]) < 0.002 &&
      Math.abs(e[8] - ls[3]) < 0.0002 &&
      Math.abs(e[9] - ls[4]) < 0.0002 &&
      Math.abs(v.cutWeight - ls[5]) < 0.003
    ) {
      return;
    }
    mesh.geometry = arch.cut(h, camera.matrixWorld, v.cutWeight);
    ls[0] = h.x;
    ls[1] = h.y;
    ls[2] = h.z;
    ls[3] = e[8];
    ls[4] = e[9];
    ls[5] = v.cutWeight;
    mesh.userData.shellArchLook = { active: true, cutWeight: v.cutWeight };
  }, -2.9);

  return (
    <mesh
      ref={meshRef}
      name="moon-shell/giant-shell-arcade"
      geometry={arch.source}
      material={material}
      receiveShadow
      castShadow={shadow}
    />
  );
}
