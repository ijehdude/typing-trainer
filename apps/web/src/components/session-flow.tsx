"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CONFIG, sessionCloseMessage, type KeyLevels, type PlannedBlock } from "@typing-trainer/engine";
import { RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { SkillBars } from "@/components/skill-bars";
import { CapButton, CapLink, Loading, Page, Stage } from "@/components/ui";
import { capture } from "@/lib/analytics";
import { completedSessions, kvSet } from "@/lib/db";
import { formatDuration, legendOf, pct1, wpm1 } from "@/lib/format";
import { goalOf, loadBoard, speedTests } from "@/lib/progress";
import { SessionRunner, type BlockOutcome, type SessionOutcome } from "@/lib/session-runner";
import { drainSync } from "@/lib/sync";
import type { TypingController } from "@/lib/typing/controller";

type Phase =
  | { name: "loading" }
  | { name: "open" }
  | { name: "block"; text: string; index: number; block: PlannedBlock; budgetMs: number }
  | { name: "boundary"; outcome: BlockOutcome }
  | { name: "analyzing" }
  | { name: "report"; outcome: SessionOutcome; note: string };

export function SessionFlow() {
  const params = useSearchParams();
  // Session length is fixed by the engine; there is deliberately no way to
  // request a different one, including via the URL.
  // e2e escape hatch: cap each block's active-time budget (seconds).
  const blockSec = params.get("blockSec");

  const runnerRef = useRef<SessionRunner | null>(null);
  const batchFromRef = useRef(0);
  // The runner is mutable; `phase` transitions are what re-render, and we
  // mirror it into state so render never reads a ref.
  const [runner, setRunner] = useState<SessionRunner | null>(null);
  const [levels, setLevels] = useState<KeyLevels>({});
  const [phase, setPhase] = useState<Phase>({ name: "loading" });

  useEffect(() => {
    const r = new SessionRunner();
    if (blockSec) r.blockBudgetMsOverride = Number(blockSec) * 1000;
    runnerRef.current = r;
    let cancelled = false;
    void (async () => {
      try {
        await r.init();
        const board = await loadBoard(r.settings);
        if (cancelled) return;
        setLevels(board.levels);
        setRunner(r);
        setPhase({ name: "open" });
      } catch (err) {
        if (!cancelled) setPhase(() => { throw err; });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blockSec]);

  const startNextBlock = useCallback(() => {
    const r = runnerRef.current!;
    batchFromRef.current = 0;
    const text = r.blockInitialText();
    setPhase({ name: "block", text, index: r.completedCount, block: r.currentBlock!, budgetMs: r.blockBudgetMs });
  }, []);

  const handleEnd = useCallback((controller: TypingController) => {
    const r = runnerRef.current!;
    r.completeBlock(controller).then(
      (outcome) => {
        if (!r.isSessionDone) {
          setPhase({ name: "boundary", outcome });
          return;
        }
        // Straight from the test to its result; nothing to confirm in between.
        setPhase({ name: "analyzing" });
        void finish(r, setPhase);
      },
      (err: unknown) => setPhase(() => { throw err; }),
    );
  }, []);

  if (phase.name === "loading" || !runner) return <Loading />;

  if (phase.name === "open") {
    return (
      <Page narrow>
        <div data-testid="session-open">
          <h1 className="display text-5xl">{runner.plan.minutes} minutes, two parts.</h1>
          <p className="mt-5 max-w-prose whitespace-pre-line text-lg text-dim">{runner.openMessage}</p>
          <ol className="mt-8 divide-y divide-line border-y border-line">
            {runner.plan.blocks.map((b) => (
              <li key={b.ordinal} className="flex items-baseline justify-between gap-8 py-3.5">
                <span className="text-lg font-medium">{b.label}</span>
                <span className="num whitespace-nowrap text-dim">{formatDuration(b.minutes)}</span>
              </li>
            ))}
          </ol>
          <div className="mt-9">
            <CapButton size="lg" enter autoFocus onClick={startNextBlock}>Start</CapButton>
          </div>
          <p className="mt-6 text-[0.9375rem] text-dim">The clock runs only while you type. Escape then Tab leaves the text.</p>
        </div>
      </Page>
    );
  }

  if (phase.name === "block") {
    const { block } = phase;
    return (
      <Stage>
        <div className="mb-8">
          <h1 className="text-2xl font-semibold">{block.label}</h1>
          <p className="chrome text-dim">Part {phase.index + 1} of {runner.totalBlocks}, {formatDuration(block.minutes)}</p>
        </div>
        <RunStage
          key={phase.index}
          text={phase.text}
          layoutId={runner.layoutId}
          policy={block.policy}
          visibility={block.visibility}
          budgetMs={phase.budgetMs}
          board="guide"
          levels={levels}
          live={runner.settings.showHud}
          onTick={(c) => {
            batchFromRef.current = runner.tick(c, batchFromRef.current);
          }}
          onEnd={handleEnd}
        />
      </Stage>
    );
  }

  if (phase.name === "boundary") {
    const { outcome } = phase;
    return (
      <Stage>
        <div className="rise" data-testid="block-boundary">
          <h1 className="text-lg font-medium text-dim">{outcome.block.label}</h1>
          <p className="display num mt-3 text-7xl">
            {wpm1(outcome.wpmNet)}<span className="ml-3 text-2xl tracking-normal text-dim">WPM at {pct1(outcome.accuracy)} accuracy</span>
          </p>
          {outcome.coachMessage && <p className="mt-6 max-w-prose whitespace-pre-line text-lg">{outcome.coachMessage}</p>}
          {outcome.microRest && <MicroRest />}
          <div className="mt-8">
            <CapButton key={outcome.block.ordinal} size="lg" enter arm autoFocus onClick={startNextBlock}>
              On to the speed test
            </CapButton>
          </div>
        </div>
      </Stage>
    );
  }

  if (phase.name === "analyzing") {
    return <Stage><p className="text-lg text-dim" role="status">Reading your keystrokes</p></Stage>;
  }

  return <Report runner={runner} outcome={phase.outcome} note={phase.note} />;
}

async function finish(runner: SessionRunner, setPhase: React.Dispatch<React.SetStateAction<Phase>>): Promise<void> {
  try {
    const outcome = await runner.finishSession();
    const tests = speedTests(await completedSessions()).map((s) => s.speedTestWpm);
    const rate = tests.length >= 4 ? (tests[tests.length - 1]! - tests[0]!) / (tests.length - 1) : null;
    const goal = runner.settings.goalWpm;
    const closeMessage = sessionCloseMessage({
      snapshot: outcome.snapshot,
      speedTestWpm: outcome.speedTestWpm,
      prevSpeedTestWpm: outcome.prevWpm,
      nextMilestoneWpm: goal ?? nextSpeedMilestone(outcome.speedTestWpm),
      wpmPerSession: rate,
    });
    // The first line states the test result, which the headline already shows.
    const note = outcome.speedTestWpm !== null ? closeMessage.split("\n").slice(1).join("\n") : closeMessage;
    setPhase({ name: "report", outcome, note });
    void capture("session_completed", {
      minutes: runner.plan.minutes,
      wpmNet: outcome.snapshot.sessionMetrics.wpmNet,
      speedTestWpm: outcome.speedTestWpm,
      findings: outcome.snapshot.findings.length,
    });
    void drainSync();
    // LLM narration is an optional enhancement over the template (§19.6):
    // if the route has a key and the output validates, swap the prose in.
    void fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "session",
        snapshot: {
          sessionMetrics: outcome.snapshot.sessionMetrics,
          findings: outcome.snapshot.findings,
          speedTestWpm: outcome.speedTestWpm,
          prevWpm: outcome.prevWpm,
          goal,
        },
        templateText: closeMessage,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { text: string | null } | null) => {
        if (data?.text) {
          setPhase((p) => (p.name === "report" ? { ...p, note: data.text! } : p));
        }
      })
      .catch(() => {});
  } catch (err) {
    setPhase(() => { throw err; });
  }
}

function Report({ runner, outcome, note }: { runner: SessionRunner; outcome: SessionOutcome; note: string }) {
  const snap = outcome.snapshot;
  const goal = goalOf(runner.settings);
  const speed = outcome.speedTestWpm;
  return (
    <RunReport
      testId="session-report"
      title="Speed test"
      big={speed !== null ? wpm1(speed) : "–"}
      unit="WPM"
      line={compareTests(speed, outcome.prevWpm)}
      stats={[
        ...(outcome.speedTestAccuracy !== null ? [{ value: pct1(outcome.speedTestAccuracy), label: "accuracy in the test" }] : []),
        { value: `${Math.round(snap.sessionMetrics.consistency)}%`, label: "consistency" },
        { value: String(goal), unit: "WPM", label: "goal" },
      ]}
      trace={outcome.trace}
      insight={outcome.insight}
      board={outcome.board}
      layoutId={runner.layoutId}
      goal={goal}
      actions={
        <>
          <CapLink href="/" size="lg" enter autoFocus>Done</CapLink>
          <CapLink href="/play" kind="alt">Play a round</CapLink>
        </>
      }
      more={
        <details className="max-w-3xl">
          <summary className="quiet cursor-pointer">Why: findings and skill profile</summary>
          <div className="mt-5 space-y-8">
            {snap.findings.length > 0 && (
              <ul className="divide-y divide-line border-y border-line">
                {snap.findings.slice(0, 3).map((f) => (
                  <li key={f.cause} className="flex items-baseline justify-between gap-6 py-3">
                    <span>{f.evidence}</span>
                    <span className="num whitespace-nowrap">costs {f.estWpmCost.toFixed(1)} WPM</span>
                  </li>
                ))}
              </ul>
            )}
            <SkillBars profile={snap.skillProfile} />
            <Rating outcome={outcome} />
          </div>
        </details>
      }
    >
      {note && <p className="max-w-prose whitespace-pre-line text-lg">{note}</p>}
      {outcome.unlocked && (
        <p className="max-w-prose text-lg">
          Every letter you know meets the bar, so <strong>{legendOf(outcome.unlocked)}</strong> joins your practice text next time.
        </p>
      )}
      {snap.habits[0] && <p className="max-w-prose text-lg">Possible habit: {snap.habits[0].evidence}</p>}
    </RunReport>
  );
}

/** Speed test against speed test, never anything else (§12.2). */
function compareTests(now: number | null, prev: number | null): string {
  if (now === null) return "No speed test in this session, so there is nothing to compare.";
  if (prev === null) return "Your first speed test. Every later one is compared with this.";
  const d = now - prev;
  if (Math.abs(d) < 0.5) return `Level with last time, ${wpm1(prev)} WPM.`;
  return d > 0
    ? `Up ${wpm1(d)} from ${wpm1(prev)} last time.`
    : `Last time it was ${wpm1(prev)}. One test is noise, not a trend.`;
}

function Rating({ outcome }: { outcome: SessionOutcome }) {
  const [rated, setRated] = useState(false);
  const rate = (rating: 1 | -1) => {
    void kvSet(`diagnosisRating:${outcome.sessionId}`, rating);
    void capture("diagnosis_rated", { rating }); // §4.3 diagnosis usefulness
    setRated(true);
  };
  return rated ? (
    <p className="text-dim" role="status">Recorded.</p>
  ) : (
    <div className="flex flex-wrap items-center gap-3 text-dim">
      Was this useful?
      <CapButton kind="alt" size="sm" onClick={() => rate(1)}>Yes</CapButton>
      <CapButton kind="alt" size="sm" onClick={() => rate(-1)}>No</CapButton>
    </div>
  );
}

function nextSpeedMilestone(wpm: number | null): number | null {
  if (wpm === null) return null;
  return CONFIG.progress.speedMilestones.find((m) => wpm < m) ?? null;
}

function MicroRest() {
  const [left, setLeft] = useState(CONFIG.planner.microRestSeconds as number);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <p className="mt-5 text-lg">
      Your speed is dipping. {left > 0 ? `Take ${left} seconds to shake out your hands.` : "Rested. Carry on when ready."}
    </p>
  );
}
