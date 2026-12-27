"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { KeyInsight, KeyLevels, LevelChange, TracePoint } from "@typing-trainer/engine";
import { Board, BoardLegend } from "@/components/board";
import { LineChart } from "@/components/line-chart";
import { Page, Stat } from "@/components/ui";
import { keyName, listOf } from "@/lib/format";
import type { BoardChange } from "@/lib/progress";
import { play } from "@/lib/sound";

/** "3 keys reached goal speed: E, T and A. 2 first caps: Q and Z." */
export function boardNews(ups: readonly LevelChange[], downs: readonly LevelChange[] = []): string | null {
  if (ups.length + downs.length === 0) return null;
  const at = (l: number) => ups.filter((u) => u.to === l).map((u) => keyName(u.char));
  const parts: string[] = [];
  const say = (keys: string[], one: string, many: string) => {
    if (keys.length === 0) return;
    const shown = keys.length > 8 ? "" : `: ${listOf(keys)}`;
    parts.push(`${keys.length} ${keys.length === 1 ? one : many}${shown}.`);
  };
  say(at(4), "key reached goal speed", "keys reached goal speed");
  say(at(3), "key is now quick", "keys are now quick");
  say(at(2), "key is now steady", "keys are now steady");
  say(at(1), "key earned its first cap", "keys earned their first cap");
  say(downs.map((d) => keyName(d.char)), "key slipped", "keys slipped");
  return parts.join(" ");
}

/**
 * The board after a run. Caps that moved up land one after another, with the
 * sound of a cap going onto a switch. This is the reward moment, and it is
 * made of measurements.
 */
export function BoardResult({ change, layoutId, goal }: { change: BoardChange; layoutId: string; goal: number }) {
  const drop = useMemo(() => change.ups.map((u) => u.char), [change]);
  const levels: KeyLevels = change.after;
  useEffect(() => {
    const timers = drop.slice(0, 26).map((_, i) => window.setTimeout(() => play("cap"), i * 90 + 260));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [drop]);
  const news = boardNews(change.ups, change.downs);
  return (
    <section aria-label="Your board">
      <p className="mb-4 text-lg font-medium" data-testid="board-news">
        {news ?? "No key changed level this time. Levels move with speed and accuracy on each key, not with time spent."}
      </p>
      <Board layoutId={layoutId} levels={levels} drop={drop} numbers={false} />
      <div className="mt-4"><BoardLegend goal={goal} /></div>
    </section>
  );
}

export function TraceChart({ trace }: { trace: readonly TracePoint[] }) {
  if (trace.length < 4) return null;
  const end = trace[trace.length - 1]!.t;
  return (
    <LineChart
      label="Speed over the run"
      unit="WPM"
      xStart="start"
      xEnd={`${Math.round(end)} s`}
      points={trace.map((p) => ({
        x: p.t,
        y: p.wpm,
        tip: `${p.t.toFixed(0)} s in`,
        flag: p.errors > 0 ? `${p.errors} error${p.errors === 1 ? "" : "s"}` : undefined,
      }))}
    />
  );
}

/** The one thing worth doing next, with the numbers behind it. */
export function Insight({ insight }: { insight: KeyInsight | null }) {
  if (!insight) return null;
  const k = keyName(insight.char);
  return (
    <p className="max-w-prose">
      Your slowest key was <strong>{k}</strong>: {Math.round(insight.ms)} ms to reach it, against {Math.round(insight.overallMs)} ms
      across all letters.{" "}
      <Link className="quiet" href={`/practice?k=${encodeURIComponent(insight.char)}`}>Practise {k} for a minute</Link>
    </p>
  );
}

/** Compares with the best so far, in the unit the mode is ranked by. */
export function bestLine(now: number, previous: number | null, unit: string, digits = 0, lowerWins = false): string {
  const f = (x: number) => x.toFixed(digits);
  if (previous === null) return "First result recorded.";
  const better = lowerWins ? now < previous : now > previous;
  if (f(now) === f(previous)) return `Level with your best of ${f(previous)} ${unit}.`;
  return better
    ? `New best, ${f(Math.abs(now - previous))} ${unit} better than ${f(previous)}.`
    : `Your best is ${f(previous)} ${unit}.`;
}

export function CopyButton({ text, children }: { text: string; children: React.ReactNode }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className="capbtn capbtn-alt"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => setState("copied"), () => setState("failed"));
      }}
    >
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Copying was blocked" : children}</span>
    </button>
  );
}

export interface RunReportProps {
  title: string;
  /** The number the mode is about. */
  big: string;
  unit: string;
  /** How it compares, already worded with numbers. */
  line: string;
  stats?: ReadonlyArray<{ value: string; unit?: string; label: string }>;
  trace?: readonly TracePoint[];
  insight?: KeyInsight | null;
  /** Beside the result, for runs without a trace. */
  aside?: React.ReactNode;
  board?: BoardChange;
  layoutId: string;
  goal: number;
  actions: React.ReactNode;
  /** Shown under the result line. */
  badge?: React.ReactNode;
  children?: React.ReactNode;
  /** Detail for the curious, after everything else worth reading. */
  more?: React.ReactNode;
  testId?: string;
}

/** Every finished run ends here, in the same order: result, next step, why. */
export function RunReport({
  title, big, unit, line, stats = [], trace, aside, insight = null, board, layoutId, goal, actions, badge, children, more, testId,
}: RunReportProps) {
  return (
    <Page>
      <div className="rise" data-testid={testId ?? "run-report"}>
        <h1 className="text-lg font-medium text-dim">{title}</h1>
        <div className="mt-3 grid gap-x-14 gap-y-8 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div>
            <p className="display num text-[clamp(4.5rem,11vw,8rem)] leading-[0.85]" data-testid="result-big">
              {big}<span className="ml-3 text-3xl tracking-normal text-dim">{unit}</span>
            </p>
            {badge && <div className="mt-6">{badge}</div>}
            <p className="mt-5 max-w-sm text-lg">{line}</p>
            {stats.length > 0 && (
              <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-5">
                {stats.map((s) => <Stat key={s.label} {...s} />)}
              </dl>
            )}
          </div>
          {aside && <div className="min-w-0 self-end lg:max-w-md">{aside}</div>}
          {trace && trace.length >= 4 && <div className="min-w-0 self-end"><TraceChart trace={trace} /></div>}
        </div>
        <div className="mt-9 flex flex-wrap items-center gap-4">{actions}</div>
        {(children || insight) && (
          <div className="mt-9 space-y-5">
            {children}
            <Insight insight={insight} />
          </div>
        )}
        {board && <div className="mt-12 max-w-4xl"><BoardResult change={board} layoutId={layoutId} goal={goal} /></div>}
        {more && <div className="mt-12">{more}</div>}
      </div>
    </Page>
  );
}
