import {moonTerraceLift} from '../islands/moon-shell/terrace';
import {newMapleFuseView,updateMapleFuseView} from '../scene/mapleFuseCamera';
import {vaneAge,vaneCameraWeight,VANE_CAMERA_YAW} from './wind-vane';
import {newTowerLook,updateTowerLook,towerSurvey} from '../scene/lighthouseLookout';
import { harbourLook } from "../scene/beaconFleet";
import { shiftMossStompCamera } from "../scene/mossStompShake";
import { applyDoorwayClipGuard, createDoorwayClipGuard } from "../scene/doorwayClipGuard";
import { CombatReceipts } from "../presentation/CombatReceipts";
import { QuestTrail } from "../presentation/QuestTrail";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import * as T from "three";
import { useRef, useLayoutEffect } from "react";
import { MossScene } from "../scene/MossScene";
import { cliffCourse, newCliffView, updateCliffView } from "../scene/cliffCourse";
import { MossActors } from "../actors/MossActors";
import { FieldFX } from "../fx/FieldFX";
import { shiftTideCamera } from "../fx/tide-ink";
import type { createFieldAudio } from "../fx/audio";
import { MossGame } from "./simulation";
import { Controls } from "./input";
import { hud } from "./ui-store";
import { publishFieldProjection } from "../presentation/projection";
import { clamp } from "./physics";
export type AudioLayer = ReturnType<typeof createFieldAudio>;
export interface Machine {
  game: MossGame;
  keys: Controls;
  audio: AudioLayer;
  softwareRenderer?: boolean;
  save: () => void;
  ready: () => void;
  renderInfo: Record<string, unknown>;
}
function Loop({ machine: m }: { machine: Machine }) {
  const epoch = useRef(-1),
    target = useRef(new T.Vector3()),
    vs = useRef(0),
    runway = useRef(newCliffView()),
    maple = useRef(newMapleFuseView()),
    tower = useRef(newTowerLook()), towerFocus = useRef(new T.Vector3()),
    doorwayClip = useRef(createDoorwayClipGuard()),
    oldFog = useRef<{fog:T.Fog,near:number,far:number}|null>(null),
    coarse = useRef<MediaQueryList | null>(null),
    calm = useRef<MediaQueryList | null>(null);
  const { gl, size, camera, scene } = useThree();
  const cam = camera as T.OrthographicCamera;
  useLayoutEffect(() => {
    coarse.current = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)") : null;
    calm.current = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    m.ready();
    return () => {};
  }, [m]);
  useFrame((_s, dt) => {
    const g = m.game,
      s = g.state,
      h = s.hero,
      primary = s.boss,
      secondary = s.adds?.find((q) => q.hp > 0),
      foes = [primary, secondary].filter(
        (q): q is NonNullable<typeof primary> => !!q && q.hp > 0,
      ),
      // A defeated primary must never hide the second independent combatant from the camera.
      b = foes.length
        ? {
            x: foes.reduce((a, q) => a + q.x, 0) / foes.length,
            z: foes.reduce((a, q) => a + q.z, 0) / foes.length,
            hp: 1,
          }
        : null,
      aspect = size.width / Math.max(1, size.height),
      near = aspect < 0.83;
    // Keep both threats in view where useful without paying the wide-shot cost in close combat.
    const sep = b && b.hp > 0 ? Math.hypot(b.x - h.x, b.z - h.z) : 0;
    const pull = b && b.hp > 0 ? clamp((sep - 1.4) * 0.11, 0.14, 0.45) : 0;
    const tx =
      s.mode === "approach"
        ? h.x + (near ? 0.5 : 1.35)
        : h.x + (b ? b.x - h.x : 0) * pull;
    const tz =
      s.mode === "approach" ? h.z - 0.2 : h.z + (b ? b.z - h.z : 0) * pull;
    const hgt = s.mode === "arena" ? 1.11 : 0.46,
      focus = new T.Vector3(tx, hgt, tz);
    // Only the five-seal wind-cliff launch gets a ground establishing shot.
    // Keep the pilot and the real first sea hoop together; all other cameras
    // (including boats and the lighthouse's own updraft) keep their old path.
    const cv=updateCliffView(runway.current,s.journey,h,s.epoch,dt);
    // The phone's right thumb owns the lower corner. Leave the pilot inland
    // of the controls without moving, shrinking or blocking either thumb rail.
    const thumbDeck=size.width<=1000&&aspect>1.25&&coarse.current?.matches;
    if(cv.compose>0){
      focus.x += (h.x+(cliffCourse.ring.x-h.x)*(thumbDeck ? .55 : .635)-focus.x)*cv.compose;
      focus.z += (h.z+(cliffCourse.ring.z-h.z)*.60-focus.z)*cv.compose;
    }
    focus.y += .36*cv.rise+moonTerraceLift(s);
    const minW = near
      ? s.mode === "arena"
        ? 7.4
        : 7.3
      : s.mode === "arena"
        ? 11.8
        : 12.1;
    const wide =
      b && b.hp > 0
        ? Math.min(
            near ? 10.8 : 16.5,
            Math.max(h.x, ...foes.map((q) => q.x)) -
              Math.min(h.x, ...foes.map((q) => q.x)) +
              5.05,
          )
        : 0;
    const normalWidth = Math.max(
      minW,
      wide,
      minW + (Math.max(minW,cliffCourse.length*(thumbDeck?1.75:1.53),aspect*7.6)-minW)*cv.padView,
      aspect * (s.mode === "arena" ? 7.25 : 6.35),
      s.journey?.region === "sea" ? (near ? 15.5 : 25.5) : 0,
    );
    const want = harbourLook(s,focus,normalWidth,aspect,!!calm.current?.matches);
    if (
      vs.current === 0 ||
      (epoch.current !== s.epoch &&
        (!s.journey ||
          s.mode === "arena" ||
          target.current.distanceTo(focus) > 14))
    ) {
      target.current.copy(focus);
      vs.current = want;
      epoch.current = s.epoch;
    }
    epoch.current = s.epoch;
    const k = 1 - Math.exp(-Math.min(0.15, dt) * 5.7);
    target.current.lerp(focus, k);
    vs.current = T.MathUtils.lerp(vs.current, want, k * 0.72);
    const look=updateTowerLook(tower.current,s);
    // Maintain the native follow pose underneath this one local pull-back.
    // Leave the screen-space direction of movement unchanged throughout.
    const overview=!!thumbDeck, mid=towerFocus.current.copy(target.current);
    const vane=vaneCameraWeight(vaneAge(s));
    // Clear the right mitten and wooden grip without a cut, camera-target reset,
    // or steering change outside the locked animation.
    if(vane){mid.x+=(h.x+.62-mid.x)*vane;mid.y+=(h.y+.84-mid.y)*vane;mid.z+=(h.z-.20-mid.z)*vane;}
    let frameWidth=(vs.current+(towerSurvey.width(aspect,overview)-vs.current)*look)*(1-.12*vane);
    if(look){mid.x+=(towerSurvey.x-(overview?8.8:0)-mid.x)*look;mid.z+=(towerSurvey.z-(overview?1.5:0)-mid.z)*look;mid.y+=(.20-mid.y)*look;}
    // The real ember receipt may borrow this one scene camera; keep the live
    // follow target/current aspect underneath it so the player can take it back.
    const mapleView=updateMapleFuseView(maple.current,s,aspect,!!calm.current?.matches,!document.hidden);
    if(mapleView.weight){const q=mapleView.focus,w=mapleView.weight;mid.x+=(q.x-mid.x)*w;mid.y+=(q.y-mid.y)*w;mid.z+=(q.z-mid.z)*w;
      frameWidth+=(mapleView.width-frameWidth)*w;}
    cam.userData.towerLook=look;cam.userData.mapleLook=mapleView.weight;cam.userData.nearFollowWidth=vs.current;
    cam.left = -frameWidth / 2;
    cam.right = frameWidth / 2;
    cam.top = frameWidth / (aspect * 2);
    cam.bottom = -cam.top;
    cam.zoom = 1;
    const back=1+4.7*look; // Pull back along the SAME sightline to bring the southern shore inside the near plane.
    const reveal=VANE_CAMERA_YAW*vane;
    cam.position.copy(mid);cam.position.y+=mapleView.backY*back;cam.position.x+=11.15*back*Math.sin(reveal);cam.position.z+=11.15*back*Math.cos(reveal);
    cam.far=110+68*look;
    if(look&&scene.fog instanceof T.Fog) {
      if(!oldFog.current||oldFog.current.fog!==scene.fog)oldFog.current={fog:scene.fog,near:scene.fog.near,far:scene.fog.far};
      scene.fog.near=oldFog.current.near+67*look;scene.fog.far=oldFog.current.far+127*look;
    } else if(oldFog.current){const f=oldFog.current;f.fog.near=f.near;f.fog.far=f.far;oldFog.current=null;}
    cam.position.y += cv.rise*.99;
    applyDoorwayClipGuard(doorwayClip.current, cam, mid, s, dt, {
      bypass:
        s.journey?.region === "sea" ||
        s.mode === "arena" ||
        look > 0 ||
        mapleView.weight > 0 ||
        vane > 0,
    });
    cam.lookAt(mid);
    shiftTideCamera(cam, s, vs.current / Math.max(1, size.width), !!calm.current?.matches);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    publishFieldProjection(cam, size, s);
    shiftMossStompCamera(cam, s, size, {
      reducedMotion: !!calm.current?.matches,
      coarsePointer: !!coarse.current?.matches,
    });
    if (location.hash === "#observe") {
      const context = gl.getContext() as WebGL2RenderingContext;
      let skins = 0,
        bones = 0;
      scene.traverse((n) => {
        if ("isSkinnedMesh" in n) skins++;
        if (n.type === "Bone") bones++;
      });
      const ri = gl.info.render;
      m.renderInfo = {
        frame: ri.frame,
        calls: ri.calls,
        triangles: ri.triangles,
        webgl2:
          typeof WebGL2RenderingContext !== "undefined" &&
          context instanceof WebGL2RenderingContext,
        renderer: context.getParameter(context.RENDERER),
        skins,
        bones,
        camera: {
          x: cam.position.x,
          y: cam.position.y,
          z: cam.position.z,
          stompShakeY: cam.userData.mossStompShakeY ?? 0,
          width: frameWidth,
          maple: mapleView.stage,
          center: [mid.x,mid.y,mid.z],
        },
        width: size.width,
        height: size.height,
        pixelRatio: gl.getPixelRatio(),
        memory: gl.info.memory.geometries,
      };
    }
  }, -90);
  return null;
}
export function GameView({
  machine,
  quality,
}: {
  machine: Machine;
  quality: "high" | "low";
}) {
  const g = machine.game;
  return (
    <Canvas
      id="sea-canvas"
      orthographic
      camera={{ position: [0, 8.2, 11.15], near: 0.1, far: 110, zoom: 1 }}
      shadows={quality === "high" ? { type: T.PCFSoftShadowMap } : false}
      dpr={
        quality === "low"
          ? Math.min(machine.softwareRenderer ? 0.7 : 1, devicePixelRatio || 1)
          : Math.min(1.4, devicePixelRatio || 1)
      }
      gl={(cfg) => {
        const c = cfg.canvas as HTMLCanvasElement;
        const gl = c.getContext("webgl2", {
          alpha: false,
          antialias: quality === "high",
          powerPreference: "high-performance",
          depth: true,
          stencil: false,
        });
        if (!gl) throw new Error("未找到 WebGL 2。");
        const r = new T.WebGLRenderer({
          canvas: c,
          context: gl,
          alpha: false,
          antialias: quality === "high",
          powerPreference: "high-performance",
        });
        r.outputColorSpace = T.SRGBColorSpace;
        r.toneMapping = T.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.04;
        return r;
      }}
      onCreated={({ gl }) => {
        const c = gl.domElement;
        c.setAttribute("aria-label", "可操作的三维纸岛");
        c.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          g.pause(true);
          hud.setState({
            panel: "error",
            error: "显卡连接已中断。重新打开这个文件即可从最近保存的岔路继续。",
          });
        });
      }}
    >
      <Loop machine={machine} />
      <MossScene runtime={g} />
      <QuestTrail runtime={g} />
      <MossActors runtime={g} />
      <FieldFX runtime={g} />
      <CombatReceipts runtime={g} />
    </Canvas>
  );
}
