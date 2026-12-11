import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { GameState } from "../game/contract";
import { listenSimulationBatch } from "../game/scheduler";
import {
  BANNER_ANIMATION_FAILSAFE_MS,
  BANNER_HOLD_MS,
  createLandfallBannerTracker,
  resolveIslandBannerEntry,
  type LandfallBannerTracker,
  type LandfallTicket,
} from "./landfall-banner-model";
import "./landfall-banner.css";

export function LandfallBanner({ state }: { state: GameState }) {
  const [ticket, setTicket] = useState<LandfallTicket | null>(null);
  const trackerRef = useRef<LandfallBannerTracker | null>(null);
  if (!trackerRef.current) trackerRef.current = createLandfallBannerTracker();

  // Object identity matters: an old timer cannot dismiss a newer crossing,
  // even after a diary reset that happens to reuse the same island or epoch.
  const clear = useCallback((only?: LandfallTicket) => {
    if (trackerRef.current?.clear(only)) {
      setTicket(null);
    }
  }, []);

  useLayoutEffect(() => {
    const tracker = trackerRef.current!;
    tracker.reset(state);
    setTicket(null);

    const onVisibility = () => {
      if (document.hidden) {
        tracker.reset();
        setTicket(null);
      }
    };

    const stop = listenSimulationBatch(() => {
      const next = tracker.observe(state, document.hidden);
      if (next.changed) {
        setTicket(next.ticket);
      }
    });

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [state]);

  return ticket ? (
    <PrintedLanding
      key={ticket.epoch + ":" + ticket.island}
      ticket={ticket}
      done={clear}
    />
  ) : null;
}

function PrintedLanding({
  ticket,
  done,
}: {
  ticket: LandfallTicket;
  done: (t: LandfallTicket) => void;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const motion = useRef(window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [phase, setPhase] = useState<"enter" | "hold" | "exit">(() =>
    motion.current.matches ? "hold" : "enter",
  );

  useLayoutEffect(() => {
    const media = motion.current;
    const finish = () => {
      if (phase === "enter") setPhase("hold");
      else if (phase === "exit") done(ticket);
    };
    const changed = () => {
      if (media.matches) finish();
    };
    media.addEventListener("change", changed);

    // The readable interval starts after the animation really finished, not
    // at the simulation tick: the world swap may delay its first paint.
    // A browser/embedded stylesheet can suppress animations without changing
    // the media query. Also bound a lost animationend to avoid a stuck banner:
    // these 1.6s fail-safes don't set or shorten the measured readable hold.
    const hasAnimation =
      paper.current && getComputedStyle(paper.current).animationName !== "none";
    const timer =
      phase === "hold"
        ? window.setTimeout(() => {
            if (media.matches) done(ticket);
            else setPhase("exit");
          }, BANNER_HOLD_MS)
        : window.setTimeout(finish, hasAnimation ? BANNER_ANIMATION_FAILSAFE_MS : 0);

    return () => {
      media.removeEventListener("change", changed);
      window.clearTimeout(timer);
    };
  }, [phase, ticket, done]);

  const entry = resolveIslandBannerEntry(ticket.island);
  return (
    <div className="lf-journal" aria-live="polite" aria-atomic="true" role="status">
      <div
        ref={paper}
        className="lf-paper"
        data-landfall-banner={entry.id}
        data-landfall-via={ticket.via}
        data-paper-phase={phase}
        onAnimationEnd={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.animationName === "lf-arrive" && phase === "enter") setPhase("hold");
          else if (e.animationName === "lf-depart" && phase === "exit") done(ticket);
        }}
        style={{ "--lf-ink": entry.ink, "--lf-wash": entry.wash } as CSSProperties}
      >
        <svg
          className="lf-seal"
          data-island-seal={entry.id}
          aria-hidden="true"
          viewBox="0 0 44 44"
          focusable="false"
        >
          <circle
            cx="22"
            cy="22"
            r="19.3"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="var(--lf-wash)"
          />
          <circle
            cx="22"
            cy="22"
            r="16.7"
            stroke="currentColor"
            strokeWidth=".8"
            strokeDasharray="2.2 1.8"
            fill="none"
          />
          <path
            transform="translate(9 8.5) scale(.80)"
            d={entry.shape}
            fill="currentColor"
            fillRule="evenodd"
          />
        </svg>
        <div className="lf-type">
          <span className="lf-kicker">登岛手记</span>
          <strong>{entry.title}</strong>
          <small>天气 · {entry.weather}</small>
        </div>
        <i className="lf-binding" aria-hidden="true" />
      </div>
    </div>
  );
}
