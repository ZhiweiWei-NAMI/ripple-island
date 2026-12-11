import {useEffect, useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Runtime} from '../game/contract';
import type {IslandId} from '../islands/contract';
import {
  createSpecialtyRimGlow,
  isSpecialtyHarvested,
  isSpecialtyIsland,
  type SpecialtyIslandId,
} from './specialtyRimGlow';

interface SpecialtyRimGlowProps {
  id: IslandId;
  runtime: Runtime;
  position?: readonly [number, number, number];
}

function SpecialtyRimGlowActive({
  id,
  runtime,
  position,
}: {
  id: SpecialtyIslandId;
  runtime: Runtime;
  position?: readonly [number, number, number];
}) {
  const handle = useMemo(() => createSpecialtyRimGlow(id), [id]);
  const reduced = useMemo(
    () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null),
    [],
  );

  const sync = () => {
    const state = runtime.state;
    const harvested = isSpecialtyHarvested(state.journey, id);
    handle.update(state.elapsed, harvested, !!reduced?.matches);
  };

  useFrame(sync, -3);
  useEffect(() => () => handle.dispose(), [handle]);
  sync();

  if (position) {
    return (
      <group position={[position[0], position[1], position[2]]} dispose={null}>
        <primitive object={handle.mesh} dispose={null} />
      </group>
    );
  }
  return <primitive object={handle.mesh} dispose={null} />;
}

export function SpecialtyRimGlow({id, runtime, position}: SpecialtyRimGlowProps) {
  if (!isSpecialtyIsland(id)) return null;
  return <SpecialtyRimGlowActive id={id} runtime={runtime} position={position} />;
}
