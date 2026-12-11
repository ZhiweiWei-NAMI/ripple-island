import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Runtime } from "../game/contract";
import { isResourceGathered } from "../islands/morning-moss/moss-dew-nodes";
import { createMossDewMesh } from "../islands/morning-moss/assets/items/moss-dew/MossDewMesh";
import { groundHeight, type WorldSite } from "../islands/world";

export function MorningMossDew({
  runtime,
  site,
}: {
  runtime: Runtime;
  site: WorldSite;
}) {
  const dew = useMemo(
    () => createMossDewMesh({ low: runtime.quality === "low" }),
    [],
  );
  const calm = useMemo(
    () =>
      typeof matchMedia === "function"
        ? matchMedia("(prefers-reduced-motion: reduce)")
        : null,
    [],
  );
  const tracked = useRef({
    epoch: -1,
    depleted: false,
    lastElapsed: 0,
  });

  const paint = () => {
    const s = runtime.state,
      j = s.journey;
    const depleted = isResourceGathered(j, "morning-moss", site.id);
    const y = groundHeight("morning-moss", site);
    const yaw = ((site.order ?? 1) * 2.399963) % (Math.PI * 2);

    dew.root.name = `morning-moss.dew.${site.id}`;
    dew.root.userData.siteId = site.id;
    dew.root.userData.order = site.order ?? 1;
    dew.root.userData.kind = "moss-dew";
    dew.root.visible = true;
    dew.root.position.set(site.x, y, site.z);
    dew.root.rotation.set(0, yaw, 0);
    dew.setLowQuality(runtime.quality === "low");

    const u = tracked.current;
    if (u.epoch !== s.epoch) {
      u.epoch = s.epoch;
      u.depleted = depleted;
      u.lastElapsed = s.elapsed;
      dew.setDepleted(depleted);
      dew.playClip("idle");
    } else if (u.depleted !== depleted) {
      u.depleted = depleted;
      dew.setDepleted(depleted);
      if (depleted && !calm?.matches) {
        dew.playClip("harvest_pop");
      }
    }

    const dt = Math.max(0, s.elapsed - u.lastElapsed);
    u.lastElapsed = s.elapsed;
    if (!calm?.matches && dt > 0) {
      dew.update(dt);
    }
  };

  useFrame(paint, -3);
  useEffect(() => () => dew.dispose(), [dew]);
  paint();

  return <primitive object={dew.root} dispose={null} />;
}
