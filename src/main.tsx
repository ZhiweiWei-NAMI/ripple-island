import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { useStore } from "zustand";
import { createFieldAudio } from "./fx/audio";
import { GameView, type Machine } from "./game/GameView";
import { readyPhysics } from "./game/physics";
import { type Diary } from "./game/simulation";
import { Controls } from "./game/input";
import { hud, sampleHUD, type HUD } from "./game/ui-store";
import { readDiary, writeDiary } from "./game/save";
import { runFixedClock } from "./game/scheduler";
import "./base.css";
import { PaperPresentation } from "./presentation/PaperPresentation";
import "./presentation/rounded-typography.css";
import { CampaignGame } from "./game/campaign";
import { cancelKeeperReading } from "./game/npc-dialogue";

type Tool = Machine & {
  start: () => void;
  pause: () => void;
  store: () => Promise<void>;
  restore: (d: Diary) => Promise<void>;
};
const LOW = matchMedia("(max-width: 750px),(pointer: coarse)").matches;
function capability() {
  try {
    const el = document.createElement("canvas"),
      gl = el.getContext("webgl2");
    if (!gl) return { ok: false, software: false };
    const ext = gl.getExtension("WEBGL_debug_renderer_info"),
      name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    const software =
      /SwiftShader|llvmpipe|Software Raster|Microsoft Basic Render/i.test(name);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { ok: true, software };
  } catch {
    return { ok: false, software: false };
  }
}
let running: Tool | null = null;
async function boot(): Promise<Tool> {
  const gpu = capability();
  if (!gpu.ok)
    throw Error(
      "这里没有可用的 WebGL 2。请在支持 WebGL 2 的浏览器中打开本文件，并启用硬件加速。",
    );
  // Capture genuinely activated input even while the cover is waiting for
  // physics or IndexedDB. Audio assets and scene playback still await entry.
  const a = createFieldAudio();
  const [, saved] = await Promise.all([readyPhysics(), readDiary()]).catch(err => {
    a.destroy();
    throw err;
  });
  const g = new CampaignGame(LOW || gpu.software ? "low" : "high");
  const restored = saved.found ? g.load(saved.found) : false;
  a.setMuted(g.muted);
  const c = new Controls(
    () => hud.getState().panel === "playing",
    () => a.unlock(),
    () => tool.pause(),
    () => !document.hidden && cancelKeeperReading(g.state),
  );
  let persisted = 0,
    pending: Promise<void> | null = null,
    wanted: { d: Diary; rev: number } | null = null;
  const tool: Tool = {
    game: g,
    keys: c,
    audio: a,
    renderInfo: {},
    softwareRenderer: gpu.software,
    ready: () => {
      hud.setState({ loading: false });
    },
    save: () => {
      if (g.saveRevision !== persisted && !pending) void tool.store();
    },
    store: () => {
      wanted = { d: g.diary(), rev: g.saveRevision };
      if (!pending) {
        pending = (async () => {
          try {
            while (wanted) {
              const next = wanted;
              wanted = null;
              const storage = await writeDiary(next.d);
              hud.setState({ storage });
              persisted = next.rev;
            }
          } finally {
            pending = null;
          }
        })();
      }
      return pending;
    },
    start: () => {
      c.clear();
      g.start();
      a.setMuted(g.muted);
      a.unlock();
      hud.setState({ panel: "playing", feedback: "" });
      sampleHUD(g, c.modality);
    },
    pause: () => {
      const p = hud.getState().panel;
      if (p !== "playing") return;
      g.pause(true);
      c.clear();
      hud.setState({ panel: "pause", feedback: "" });
      a.sync(g);
      void tool.store();
    },
    restore: async (d) => {
      c.clear();
      if (!g.load(d)) throw Error("不是可恢复的群岛游记，原进度没有改变。");
      g.pause(true);
      a.setMuted(g.muted);
      hud.setState({
        resumed: true,
        panel: "pause",
        feedback: "游记已读入；现在可以继续旅程。",
      });
      sampleHUD(g, c.modality);
      await tool.store();
    },
  };
  hud.setState({
    resumed: restored,
    quality: g.quality,
    muted: g.muted,
    storage: saved.kind,
  });
  sampleHUD(g, c.modality);
  const lost = () => {
    if (document.hidden) tool.pause();
  };
  document.addEventListener("visibilitychange", lost);
  window.addEventListener("blur", () => tool.pause());
  window.addEventListener("pagehide", () => {
    if (g.state.playing) void tool.store();
  });
  // No diagnostic global in ordinary play, no setter/warp/clock exposure even in opt-in observation.
  if (location.hash === "#observe") {
    Object.defineProperty(window, "__TIDE_OBSERVE__", {
      value: () =>
        structuredClone({
          state: g.state,
          physics: g.physics,
          diary: g.diary(),
          hud: hud.getState(),
          render: tool.renderInfo,
          audio: a.inspect(),
        }),
      writable: false,
      configurable: false,
    });
  }
  runFixedClock(tool);
  return (running = tool);
}
class ViewBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: Error) {
    hud.setState({
      panel: "error",
      loading: false,
      error: "三维画面没有启动。" + err.message,
    });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
const qualityOf = (h: HUD) => h.quality;
function App() {
  const quality = useStore(hud, qualityOf),
    [m, setM] = useState<Tool | null>(null);
  useEffect(() => {
    let alive = true;
    boot()
      .then((t) => {
        if (alive) setM(t);
      })
      .catch((e) =>
        hud.setState({
          panel: "error",
          loading: false,
          error: String(e?.message || e),
        }),
      );
    return () => {
      alive = false;
    };
  }, []);
  return (
    <PaperPresentation
      machine={m}
      view={
        m ? (
          <ViewBoundary>
            <GameView machine={m} quality={quality} />
          </ViewBoundary>
        ) : null
      }
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
