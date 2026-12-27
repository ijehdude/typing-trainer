"use client";

import { useState } from "react";
import { chaserWpm, passageStream } from "@typing-trainer/engine";
import { bestLine, RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { CapButton, CapLink, Loading, Stage } from "@/components/ui";
import { loadGame } from "@/lib/arcade";
import { pct1 } from "@/lib/format";
import { finishRun, type FinishedRun } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

const load = async () => {
  const g = await loadGame("outrun");
  return { ...g, text: passageStream(g.seed, 4000) };
};

/** A second caret follows yours and never stops speeding up. */
export function Outrun() {
  const [data, reload] = useLoad(load);
  const [done, setDone] = useState<{ run: FinishedRun; ms: number; caught: boolean } | null>(null);
  if (!data) return <Loading />;
  const { settings, goal, wpm } = data;

  if (done) {
    const { run, ms, caught } = done;
    const { score } = run;
    return (
      <RunReport
        title="Outrun"
        big={String(score.chars)}
        unit="characters"
        line={`${caught ? "Caught after" : "Still ahead after"} ${Math.round(ms / 1000)} seconds, with the chaser at ${Math.round(chaserWpm(ms, wpm))} WPM. ${bestLine(score.chars, run.previousBest, "characters")}`}
        stats={[
          { value: String(Math.round(score.wpm)), unit: "WPM", label: "your speed" },
          { value: pct1(score.accuracy), label: "accuracy" },
        ]}
        trace={run.trace}
        insight={run.insight}
        board={run.board}
        layoutId={settings.layoutId}
        goal={goal}
        actions={
          <>
            <CapButton size="lg" enter arm autoFocus onClick={() => { setDone(null); reload(); }}>Run again</CapButton>
            <CapLink href="/play" kind="alt">Other games</CapLink>
          </>
        }
      />
    );
  }

  return (
    <Stage>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold">Outrun</h1>
        <p className="chrome text-dim">
          The red caret starts slow and passes your own {Math.round(wpm)} WPM in about 35 seconds. A wrong key does not move you, so
          accuracy is speed here.
        </p>
      </div>
      <RunStage
        text={data.text}
        layoutId={settings.layoutId}
        policy="strict"
        chase={wpm}
        onEnd={(c, how, ms) => {
          void finishRun([c], { kind: "outrun", rank: (s) => s.chars }).then((run) => setDone({ run, ms, caught: how === "caught" }));
        }}
      />
    </Stage>
  );
}
