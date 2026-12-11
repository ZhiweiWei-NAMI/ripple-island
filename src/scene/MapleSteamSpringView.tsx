import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Runtime } from '../game/contract';
import { activeMapleRest } from '../game/maple-spring-rest';
import { groundHeight } from '../islands/world';
import {
  MAPLE_SPRING_POOL,
  MAPLE_SPRING_REST,
} from '../islands/world-data/maple-spring-rest';
import { createMapleSteamSpring } from '../islands/red-maple/assets/environment/maple-steam-spring/MapleSteamSpring';

export function MapleSteamSpringView({ runtime }: { runtime: Runtime }) {
  const asset = useMemo(() => createMapleSteamSpring(), []);
  const mediaRef = useRef<MediaQueryList | undefined>(
    typeof matchMedia === 'function'
      ? matchMedia('(prefers-reduced-motion: reduce)')
      : undefined,
  );
  const baseY = useMemo(
    () => groundHeight('red-maple', MAPLE_SPRING_POOL),
    [],
  );

  useEffect(() => () => asset.dispose(), [asset]);

  useFrame((_, dt) => {
    const s = runtime.state;
    const j = s.journey;
    const visible = Boolean(j && j.island === 'red-maple' && j.region === 'land');
    asset.root.visible = visible;
    if (!visible) return;
    asset.setReducedMotion(mediaRef.current?.matches ?? false);
    const seated = activeMapleRest(s)?.seatedTick !== undefined &&
      s.hero.phaseT < s.hero.phaseDuration - MAPLE_SPRING_REST.standTicks;
    asset.setResting(seated);
    asset.update(dt, s.elapsed);
  });

  return (
    <primitive
      object={asset.root}
      position={[MAPLE_SPRING_POOL.x, baseY, MAPLE_SPRING_POOL.z]}
      rotation={[0, MAPLE_SPRING_REST.standYaw, 0]}
      scale={MAPLE_SPRING_POOL.modelScale}
    />
  );
}
