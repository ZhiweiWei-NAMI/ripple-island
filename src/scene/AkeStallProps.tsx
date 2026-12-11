import {useEffect, useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Material} from 'three';
import type {Runtime} from '../game/contract';
import type {WorldPoint} from '../islands/world';
import {akeStallPaper} from './akeStallPaper';

export function AkeStallProps({
  runtime,
  site,
  material,
  emission,
  shadow = false,
  includeCanopy = false,
  standaloneGroundY,
}: {
  runtime: Runtime;
  site: WorldPoint;
  material: Material;
  emission: Material;
  shadow?: boolean;
  includeCanopy?: boolean;
  standaloneGroundY?: number;
}) {
  const art = useMemo(
    () => akeStallPaper(site, material, emission, {shadow, includeCanopy, standaloneGroundY}),
    [site, material, emission, includeCanopy, standaloneGroundY],
  );
  const calm = useMemo(
    () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null),
    [],
  );
  useEffect(() => {
    art.setShadow(shadow);
  }, [art, shadow]);
  const show = () => art.present(runtime.state, !!calm?.matches);
  useFrame(show, -3);
  useEffect(() => () => art.dispose(), [art]);
  show();
  return <primitive object={art.root} dispose={null} />;
}
