import * as T from 'three';
import type { GameState } from '../game/contract.ts';
import { foldWallRoot, PURPLE_FOLD_WALL } from '../islands/world-data/purple-fold-wall.ts';
import { groundHeight, PURPLE_SHORTCUT, type WorldSite } from '../islands/world.ts';
import { Paper, box } from './paperGeometry.ts';

export const PURPLE_FOLD_BRIDGE = {
  openGroup: 'purple.fold-bridge',
  deck: 'purple.fold.bridge-deck',
  closedGroup: 'purple.fold-wall',
  wallSlab: 'purple.fold.wall-slab',
  restingCrease: 'purple.fold.wall-resting-crease',
} as const;

export function purpleFoldBridgeOpen(state: Pick<GameState, 'journey'>) {
  return !!state.journey?.flags.includes('purple-wall-open');
}

export function buildPurpleFoldBridgeGeometry() {
  const b = new Paper(),
    p = PURPLE_SHORTCUT.points;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      c = p[i],
      dx = c.x - a.x,
      dz = c.z - a.z,
      len = Math.hypot(dx, dz),
      yaw = -Math.atan2(dx, dz),
      N = Math.ceil(len / 0.32);
    for (let k = 0; k < N; k++) {
      const t = (k + 0.5) / N,
        q = { x: a.x + dx * t, z: a.z + dz * t };
      box(
        b,
        q.x,
        groundHeight('purple-bell', q) - 0.062,
        q.z,
        1.63,
        0.078,
        len / N - 0.018,
        k % 3 ? '#867586' : '#978495',
        k % 2 ? '#a69a9f' : '#ab9ca1',
        yaw,
      );
    }
  }
  return b.geom();
}

export function createPurpleFoldBridgeScene(site: WorldSite) {
  const root = new T.Group(),
    openGroup = new T.Group(),
    closedGroup = new T.Group(),
    deckGeo = buildPurpleFoldBridgeGeometry(),
    slabGeo = new T.BoxGeometry(
      PURPLE_FOLD_WALL.width,
      PURPLE_FOLD_WALL.height,
      PURPLE_FOLD_WALL.depth,
    ),
    deckMat = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
    slabMat = new T.MeshBasicMaterial({ side: T.DoubleSide, color: '#e3d8c7' }),
    deck = new T.Mesh(deckGeo, deckMat),
    wallSlab = new T.Mesh(slabGeo, slabMat),
    wall = foldWallRoot(site),
    baseY = groundHeight('purple-bell', site);

  openGroup.name = PURPLE_FOLD_BRIDGE.openGroup;
  deck.name = PURPLE_FOLD_BRIDGE.deck;
  openGroup.add(deck);

  closedGroup.name = PURPLE_FOLD_BRIDGE.closedGroup;
  closedGroup.position.set(wall.x, baseY, wall.z);
  closedGroup.rotation.set(0, PURPLE_FOLD_WALL.yaw, 0);
  wallSlab.name = PURPLE_FOLD_BRIDGE.wallSlab;
  wallSlab.position.set(0, PURPLE_FOLD_WALL.midY, 0);
  closedGroup.add(wallSlab);

  root.add(openGroup, closedGroup);
  const sync = (opened: boolean) => {
    openGroup.visible = opened;
    closedGroup.visible = !opened;
    root.updateMatrixWorld(true);
  };
  sync(false);

  return {
    root,
    openGroup,
    closedGroup,
    deck,
    wallSlab,
    sync,
    dispose() {
      deckGeo.dispose();
      slabGeo.dispose();
      deckMat.dispose();
      slabMat.dispose();
    },
  };
}
