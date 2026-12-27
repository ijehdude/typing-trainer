"use client";

import { useState } from "react";
import { dailyNumber, dailyPassage, shareText } from "@typing-trainer/engine";
import { bestLine, CopyButton, RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { CapButton, CapLink, Loading, Stage } from "@/components/ui";
import { db, getSettings } from "@/lib/db";
import { pct1 } from "@/lib/format";
import { finishRun, goalOf, type FinishedRun } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

async function load() {
  const settings = await getSettings();
  const now = new Date();
  const n = dailyNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const runs = await db.runs.where("[kind+ref]").equals(["daily", String(n)]).toArray();
  const best = runs.reduce<(typeof runs)[number] | null>((m, r) => (m === null || r.score > m.score ? r : m), null);
  return { settings, n, passage: dailyPassage(n), best, tries: runs.length };
}

/** One literary passage a day, the same for everyone, raced against yourself. */
export function Daily() {
  const [data, reload] = useLoad(load);
  const [done, setDone] = useState<FinishedRun | null>(null);
  if (!data) return <Loading />;
  const { settings, n, passage, best } = data;
  const source = `${passage.author}, ${passage.title}, ${passage.year}`;

  if (done) {
    const { score } = done;
    return (
      <RunReport
        testId="daily-report"
        title={`Daily passage ${n}`}
        big={score.wpm.toFixed(1)}
        unit="WPM"
        line={done.previousBest === null ? "First try today. Go again and race this run." : bestLine(score.wpm, done.previousBest, "WPM", 1)}
        stats={[
          { value: pct1(score.accuracy), label: "accuracy" },
          { value: `${Math.round(score.consistency)}%`, label: "consistency" },
        ]}
        trace={done.trace}
        insight={done.insight}
        board={done.board}
        layoutId={settings.layoutId}
        goal={goalOf(settings)}
        actions={
          <>
            <CapButton size="lg" enter arm autoFocus onClick={() => { setDone(null); reload(); }}>Race your best</CapButton>
            <CopyButton text={shareText({ n, wpm: score.wpm, accuracy: score.accuracy, trace: done.trace, url: `${window.location.origin}/daily` })}>
              Copy result to share
            </CopyButton>
            <CapLink href="/" kind="alt">Done</CapLink>
          </>
        }
      >
        <p className="max-w-prose text-dim">From {source}. A new passage arrives at midnight.</p>
      </RunReport>
    );
  }

  return (
    <Stage>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold">Daily passage {n}</h1>
        <p className="chrome text-dim">
          {source}
          {best ? `. The grey caret is your best today, ${best.score.toFixed(1)} WPM.` : ""}
        </p>
      </div>
      <RunStage
        text={passage.text}
        layoutId={settings.layoutId}
        ghost={best?.ghost}
        live={settings.showHud}
        onEnd={(c) => void finishRun([c], { kind: "daily", ref: String(n), keepGhost: true }).then(setDone)}
      />
    </Stage>
  );
}
