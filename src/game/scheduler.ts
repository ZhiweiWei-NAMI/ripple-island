// Browser monotonic-time driver. The R3F renderer only samples the simulation: a skipped
// paint does not drop a move, reset an opponent timer, or re-time a parry on the display.
import { DT } from "./simulation";
import type { Machine } from "./GameView";
import { sampleHUD } from "./ui-store";
// Read-only post-commit signal for HUD text. It neither schedules another timer
// nor changes/consumes inputs. An empty subscriber set costs no allocation.
const batchListeners=new Set<()=>void>();
export function listenSimulationBatch(f:()=>void){batchListeners.add(f);return ()=>{batchListeners.delete(f)};}
export function runFixedClock(m: Machine) {
  let last = performance.now(),
    acc = 0,
    version = -1,
    wasLive = false;
  const step = () => {
    const now = performance.now(),
      s = m.game.state,
      live = s.playing && !s.paused && !document.hidden;
    if (!live || !wasLive) {
      acc = 0;
      last = now;
    }
    if (live) {
      acc += Math.max(0, Math.min(0.25, (now - last) * 0.001));
      let steps = 0;
      while (acc + 1e-10 >= DT && steps++ < 15) {
        m.game.step(m.keys.frame());
        acc -= DT;
      }
      if (steps && ((s.tick & 3) === 0 || m.game.uiVersion !== version)) {
        sampleHUD(m.game, m.keys.modality);
        version = m.game.uiVersion;
      }
      if(steps && batchListeners.size)for(const sample of batchListeners){
        try{sample();}catch(err){ console.error("Field display sample failed",err); }
      }
      m.save();
    }
    last = now;
    wasLive = live;
    m.audio.sync(m.game);
  };
  const timer = window.setInterval(step, 8);
  return () => clearInterval(timer);
}
