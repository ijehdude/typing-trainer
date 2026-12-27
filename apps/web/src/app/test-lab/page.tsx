"use client";

import { useCallback, useState } from "react";
import { qwertyUs } from "@typing-trainer/content";
import { analyzeBlock, backspaceRate, scoreRun, type RunScore } from "@typing-trainer/engine";
import { TypingSurface } from "@/components/typing-surface";
import { CapButton, Stage, Stat } from "@/components/ui";
import type { TypingController } from "@/lib/typing/controller";

/**
 * A bare typing surface with no session machinery. Exists for the Appendix B
 * timing-fidelity harness, which needs stable markup, and as a quick manual
 * smoke test. Not linked from anywhere.
 */

const TEXT =
  "The window was open and the evening air moved through the room, carrying the sound of traffic and the smell of rain on warm pavement. She set the letter down and read it again from the beginning.";

export default function TestLabPage() {
  const [results, setResults] = useState<(RunScore & { backspaces: number }) | null>(null);
  const [run, setRun] = useState(0);

  const handleComplete = useCallback((controller: TypingController) => {
    const block = analyzeBlock(controller.getKeystrokes(), qwertyUs, controller.targetText);
    setResults({ ...scoreRun(block), backspaces: backspaceRate(block.keystrokes) });
  }, []);

  return (
    <Stage>
      <h1 className="mb-8 text-2xl font-semibold">Test lab</h1>
      {results === null ? (
        <TypingSurface key={run} targetText={TEXT} onComplete={handleComplete} />
      ) : (
        <section data-testid="results">
          <dl className="flex flex-wrap gap-x-10 gap-y-6">
            <Stat value={results.wpm.toFixed(1)} unit="WPM" label="net speed" />
            <Stat value={results.rawWpm.toFixed(1)} unit="WPM" label="raw speed" />
            <Stat value={`${(results.accuracy * 100).toFixed(1)}%`} label="accuracy" />
            <Stat value={`${results.consistency.toFixed(0)}%`} label="consistency" />
            <Stat value={results.backspaces.toFixed(1)} label="backspaces per 100" />
          </dl>
          <div className="mt-8"><CapButton onClick={() => { setResults(null); setRun((r) => r + 1); }}>Go again</CapButton></div>
        </section>
      )}
    </Stage>
  );
}
