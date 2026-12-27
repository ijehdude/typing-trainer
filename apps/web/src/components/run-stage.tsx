"use client";

import { useEffect, useRef } from "react";
import {
  chaserWpm, ghostPosition, newChaser, stepChaser, type KeyLevels, type VisibilityMode,
} from "@typing-trainer/engine";
import { Board, type BoardHandle } from "@/components/board";
import { TypingSurface } from "@/components/typing-surface";
import { play } from "@/lib/sound";
import type { InputPolicy, TypingController } from "@/lib/typing/controller";

export type RunEnd = "done" | "failed" | "caught";

export interface RunStageProps {
  text: string;
  layoutId: string;
  policy?: InputPolicy;
  visibility?: VisibilityMode;
  /** End at the first word boundary after this much active typing. */
  budgetMs?: number | undefined;
  /**
   * echo: the board mirrors your presses. guide: it also lights the next key.
   * none: just the passage.
   */
  board?: "none" | "echo" | "guide";
  levels?: KeyLevels | undefined;
  showAll?: boolean;
  fingers?: boolean;
  only?: string | undefined;
  /** Recorded run to race: active ms per character. */
  ghost?: readonly number[] | undefined;
  /** Outrun: the user's speed, which the chaser is scaled from. */
  chase?: number | undefined;
  /** Show speed and accuracy while typing. Off unless asked for (§18.5). */
  live?: boolean;
  onTick?: (controller: TypingController) => void;
  /** Runs on the rAF path; keep it cheap and never set state in it. */
  onStroke?: (code: string, ok: boolean, correction: boolean) => void;
  /** `elapsedMs` is time on the clock, idle gaps included, pauses not. */
  onEnd: (controller: TypingController, how: RunEnd, elapsedMs: number) => void;
  onController?: (controller: TypingController) => void;
}

/**
 * One passage, typed once: the surface, the board, sound, the clock and any
 * opponents. Everything that updates while typing is written straight to the
 * DOM from rAF; React renders this component once per passage.
 */
export function RunStage({
  text, layoutId, policy = "free", visibility = "keyboard_hidden", budgetMs, board = "none",
  levels, showAll, fingers, only, ghost, chase, live = false,
  onTick, onStroke, onEnd, onController,
}: RunStageProps) {
  const ctrl = useRef<TypingController | null>(null);
  const boardRef = useRef<BoardHandle>(null);
  const ghostEl = useRef<HTMLDivElement>(null);
  const chaserEl = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLElement>(null);
  const wpmEl = useRef<HTMLSpanElement>(null);
  const accEl = useRef<HTMLSpanElement>(null);
  const chaseEl = useRef<HTMLSpanElement>(null);
  const leadEl = useRef<HTMLSpanElement>(null);
  const run = useRef({ started: false, paused: false, caught: false, ended: false, elapsed: 0 });

  useEffect(() => {
    run.current = { started: false, paused: false, caught: false, ended: false, elapsed: 0 };
    const chaser = newChaser();
    let last = performance.now();
    let sinceTick = 0;
    let sinceHud = 0;
    let raf = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, now - last);
      last = now;
      const c = ctrl.current;
      const r = run.current;
      if (!c || c.isDone) return;

      sinceTick += dt;
      if (sinceTick >= 500) {
        sinceTick = 0;
        onTick?.(c);
      }
      if (!r.started || r.paused) return;
      r.elapsed += dt;

      if (ghost && ghostEl.current) c.moveTo(ghostEl.current, ghostPosition(ghost, r.elapsed));
      if (chase !== undefined && chaserEl.current) {
        stepChaser(chaser, dt, c.cursorIndex, chase);
        const lead = c.cursorIndex - chaser.pos;
        chaserEl.current.style.opacity = chaser.pos < 0 ? "0" : "1";
        c.moveTo(chaserEl.current, chaser.pos);
        c.markGone(chaser.pos);
        document.documentElement.style.setProperty("--danger", String(Math.max(0, 1 - lead / 16)));
        if (lead <= 0) {
          r.caught = true;
          c.stop();
        }
      }

      const typed = c.activeMs;
      if (budgetMs !== undefined && typed >= budgetMs) c.requestFinish();
      if (meter.current) {
        const p = budgetMs !== undefined ? typed / budgetMs : c.cursorIndex / c.targetLength;
        meter.current.style.transform = `scaleX(${Math.min(1, p)})`;
      }
      sinceHud += dt;
      if (sinceHud >= 250) {
        sinceHud = 0;
        if (wpmEl.current) wpmEl.current.textContent = typed > 1500 ? String(Math.round(c.liveWpm)) : "0";
        if (accEl.current) accEl.current.textContent = `${Math.round(c.liveAccuracy * 100)}%`;
        if (chase !== undefined && chaseEl.current && leadEl.current) {
          chaseEl.current.textContent = String(Math.round(chaserWpm(chaser.elapsedMs, chase)));
          leadEl.current.textContent = String(Math.max(0, Math.round(c.cursorIndex - chaser.pos)));
        }
      }
    };
    raf = requestAnimationFrame(frame);
    const root = document.documentElement;
    return () => {
      cancelAnimationFrame(raf);
      delete root.dataset["typing"];
      root.style.removeProperty("--danger");
    };
    // A new passage is a new run; nothing else restarts the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const showBoard = board !== "none" && visibility !== "keyboard_hidden";

  return (
    <div className="w-full">
      {chase !== undefined && <div className="danger" aria-hidden />}
      {chase !== undefined && (
        <div className="mb-6 flex items-baseline gap-10" aria-hidden>
          <Readout label="chaser, WPM"><span ref={chaseEl} className="text-err">{Math.round(chaserWpm(0, chase))}</span></Readout>
          <Readout label="characters ahead"><span ref={leadEl}>18</span></Readout>
        </div>
      )}
      {live && chase === undefined && (
        <div className="mb-6 flex items-baseline gap-10" aria-hidden data-testid="live-hud">
          <Readout label="WPM"><span ref={wpmEl}>0</span></Readout>
          <Readout label="accuracy"><span ref={accEl}>100%</span></Readout>
        </div>
      )}
      <TypingSurface
        targetText={text}
        policy={policy}
        visibility={visibility}
        onController={(c) => {
          ctrl.current = c;
          boardRef.current?.next(board === "guide" ? c.targetText[0] ?? null : null);
          onController?.(c);
        }}
        onStart={() => {
          run.current.started = true;
          document.documentElement.dataset["typing"] = "1";
        }}
        onPauseChange={(p) => {
          run.current.paused = p;
          if (p) delete document.documentElement.dataset["typing"];
          else if (run.current.started) document.documentElement.dataset["typing"] = "1";
        }}
        onStroke={(code, ok, correction) => {
          play(ok || correction ? (code === "Space" || code === "Enter" ? "space" : "key") : "miss");
          boardRef.current?.press(code, ok || correction);
          onStroke?.(code, ok, correction);
        }}
        onProgress={(typed) => {
          if (board === "guide") boardRef.current?.next(ctrl.current?.targetText[typed] ?? null);
        }}
        onComplete={(c) => {
          if (run.current.ended) return;
          run.current.ended = true;
          delete document.documentElement.dataset["typing"];
          onEnd(c, run.current.caught ? "caught" : c.failedIndex >= 0 ? "failed" : "done", run.current.elapsed);
        }}
      >
        {ghost && <div ref={ghostEl} className="tc-marker tc-ghost" aria-hidden />}
        {chase !== undefined && <div ref={chaserEl} className="tc-marker tc-chaser" style={{ opacity: 0 }} aria-hidden />}
      </TypingSurface>
      <div className="meter mt-6" aria-hidden><i ref={meter} /></div>
      {showBoard && (
        <div className={`mx-auto mt-10 max-w-3xl ${visibility === "keyboard_faded" ? "opacity-30" : ""}`}>
          <Board
            ref={boardRef}
            layoutId={layoutId}
            levels={levels}
            showAll={showAll ?? false}
            fingers={fingers ?? false}
            only={only}
            numbers={/[0-9!-&(-+@^_`={}|~]/.test(text)}
          />
        </div>
      )}
    </div>
  );
}

export function Readout({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="num text-4xl font-bold leading-none">{children}</div>
      <div className="mt-1 text-[0.9375rem] text-dim">{label}</div>
    </div>
  );
}
