"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CONFIG, generate, keyWpm, practisableLetters, weakestKeys } from "@typing-trainer/engine";
import { RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { CapButton, CapLink, Loading, Stage } from "@/components/ui";
import { getSettings } from "@/lib/db";
import { legendOf, listOf, pct1 } from "@/lib/format";
import { finishRun, goalOf, loadBoard, loadCurriculum, type FinishedRun } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

/** One minute of real words chosen for one to three letters. */
async function load(asked: string) {
  const settings = await getSettings();
  const [{ stats, levels }, curriculum] = await Promise.all([loadBoard(settings), loadCurriculum()]);
  const goal = goalOf(settings);
  const known = curriculum.track === "foundations" ? curriculum.unlockedChars : null;
  const wanted = [...new Set(asked.toLowerCase().match(/[a-z]/g) ?? [])].slice(0, 3);
  const keys = wanted.length > 0
    ? wanted
    : weakestKeys(stats, goal, 3, { includeUnmeasured: true, ...(known ? { among: practisableLetters(known) } : {}) });
  const allowed = known && keys.every((k) => known.includes(k)) ? new Set([...known]) : undefined;
  const { text } = generate({
    stage: 2, targets: keys, length: CONFIG.live.fullTextChars, seed: Date.now() >>> 0,
    ...(allowed ? { allowedChars: allowed } : {}),
  });
  return { settings, levels, goal, keys, text };
}

export function Practice() {
  const asked = useSearchParams().get("k") ?? "";
  const [data, reload] = useLoad(() => load(asked), asked);
  const [done, setDone] = useState<FinishedRun | null>(null);
  if (!data) return <Loading />;
  const { settings, goal, keys } = data;
  const names = listOf(keys.map(legendOf));

  if (done) {
    const moves = keys.flatMap((k) => {
      const a = keyWpm(done.board.statsBefore[k]);
      const b = keyWpm(done.board.statsAfter[k]);
      if (b === null) return [];
      return [a === null
        ? `${legendOf(k)} measured for the first time: ${Math.round(b)} WPM.`
        : `${legendOf(k)} went from ${Math.round(a)} to ${Math.round(b)} WPM.`];
    });
    return (
      <RunReport
        title={`A minute on ${names}`}
        big={String(Math.round(done.score.wpm))}
        unit="WPM"
        line={moves.join(" ")}
        stats={[
          { value: pct1(done.score.accuracy), label: "accuracy" },
          { value: `${Math.round(done.score.consistency)}%`, label: "consistency" },
        ]}
        trace={done.trace}
        insight={done.insight && !keys.includes(done.insight.char) ? done.insight : null}
        board={done.board}
        layoutId={settings.layoutId}
        goal={goal}
        actions={
          <>
            <CapButton size="lg" enter arm autoFocus onClick={() => { setDone(null); reload(); }}>Another minute</CapButton>
            <CapLink href="/" kind="alt">Done</CapLink>
          </>
        }
      />
    );
  }

  return (
    <Stage>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold">A minute on {names}</h1>
        <p className="chrome text-dim">Aim for clean presses first. Speed follows accuracy, not the other way round.</p>
      </div>
      <RunStage
        text={data.text}
        layoutId={settings.layoutId}
        visibility="keyboard_visible"
        board="echo"
        levels={data.levels}
        budgetMs={60_000}
        live={settings.showHud}
        onEnd={(c) => void finishRun([c], { kind: "practice", ref: keys.join("") }).then(setDone)}
      />
    </Stage>
  );
}
