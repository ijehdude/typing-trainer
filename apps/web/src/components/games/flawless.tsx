"use client";

import { useRef, useState } from "react";
import { flawlessText } from "@typing-trainer/engine";
import { bestLine, RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { CapButton, CapLink, Loading, Stage } from "@/components/ui";
import { loadGame } from "@/lib/arcade";
import { legendOf } from "@/lib/format";
import { finishRun, type FinishedRun } from "@/lib/progress";
import type { TypingController } from "@/lib/typing/controller";
import { useLoad } from "@/lib/use-load";

const load = async () => {
  const g = await loadGame("flawless");
  return { ...g, text: flawlessText(g.seed) };
};

/** The first wrong key ends the run. */
export function Flawless() {
  const [data, reload] = useLoad(load);
  const [done, setDone] = useState<{ run: FinishedRun; slip: string } | null>(null);
  const count = useRef<HTMLSpanElement>(null);
  if (!data) return <Loading />;
  const { settings, goal } = data;

  if (done) {
    const { score } = done.run;
    return (
      <RunReport
        title="Flawless"
        big={String(score.chars)}
        unit="clean characters"
        line={`${done.slip} ${bestLine(score.chars, done.run.previousBest, "characters")}`}
        stats={[{ value: String(Math.round(score.wpm)), unit: "WPM", label: "speed" }]}
        trace={done.run.trace}
        board={done.run.board}
        layoutId={settings.layoutId}
        goal={goal}
        actions={
          <>
            <CapButton size="lg" enter arm autoFocus onClick={() => { setDone(null); reload(); }}>Go again</CapButton>
            <CapLink href="/play" kind="alt">Other games</CapLink>
          </>
        }
      />
    );
  }

  return (
    <Stage>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold">Flawless</h1>
          <p className="chrome max-w-xl text-dim">
            One wrong key ends the run. The text goes from plain words to sentences to full literary punctuation.
          </p>
        </div>
        <p className="text-right">
          <span ref={count} className="num block text-6xl font-bold leading-none">0</span>
          <span className="text-dim">{data.best !== null ? `best ${data.best}` : "no best yet"}</span>
        </p>
      </div>
      <RunStage
        text={data.text}
        layoutId={settings.layoutId}
        policy="sudden"
        onStroke={(_code, ok) => {
          if (ok && count.current) count.current.textContent = String(Number(count.current.textContent) + 1);
        }}
        onEnd={(c) => {
          const slip = slipLine(c);
          void finishRun([c], { kind: "flawless", rank: (s) => s.chars }).then((run) => setDone({ run, slip }));
        }}
      />
    </Stage>
  );
}

function slipLine(c: TypingController): string {
  if (c.failedIndex < 0) return "The whole text without an error.";
  const typed = c.getKeystrokes().at(-1)?.key ?? "";
  return `Ended on ${legendOf(typed)} where ${legendOf(c.targetText[c.failedIndex] ?? "")} was wanted.`;
}
