"use client";

import { useRef, useState } from "react";
import { analyzeBlock, scoreRun } from "@typing-trainer/engine";
import { getLayout } from "@typing-trainer/content";
import { Board, type BoardHandle } from "@/components/board";
import { TypingSurface } from "@/components/typing-surface";
import { CapButton, CapLink } from "@/components/ui";
import { legendOf, listOf, pct1 } from "@/lib/format";
import { play } from "@/lib/sound";
import { syncConfigured } from "@/lib/sync";

/** Every letter of the alphabet but Z, which is the point. */
const LINE =
  "Every key you press here drops a cap into place. Just keep typing, fix nothing, and watch the empty board fill up quickly.";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

interface Result {
  wpm: number;
  accuracy: number;
  missing: string[];
}

/** The front page is the product: type the sentence, watch the board build. */
export function Landing({ layoutId }: { layoutId: string }) {
  const board = useRef<BoardHandle>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [run, setRun] = useState(0);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-16 pt-10 sm:px-8 sm:pt-[7vh]">
      <h1 className="display max-w-4xl text-[clamp(2.6rem,6.4vw,5rem)]">Build your keyboard, one fast key at a time.</h1>
      <div className="mt-8 min-h-56 sm:min-h-48">
        {result === null ? (
          <>
            <TypingSurface
              key={run}
              targetText={LINE}
              onStart={() => (document.documentElement.dataset["typing"] = "1")}
              onPauseChange={(p) => {
                if (p) delete document.documentElement.dataset["typing"];
              }}
              onStroke={(code, ok, correction) => {
                play(ok || correction ? (code === "Space" ? "space" : "key") : "miss");
                board.current?.press(code, ok || correction);
                if (ok) board.current?.cap(code);
              }}
              onComplete={(c) => {
                delete document.documentElement.dataset["typing"];
                const ks = c.getKeystrokes();
                const score = scoreRun(analyzeBlock(ks, getLayout(layoutId), c.targetText));
                const found = new Set(ks.filter((k) => k.correct).map((k) => k.expected.toLowerCase()));
                setResult({
                  wpm: score.wpm,
                  accuracy: score.accuracy,
                  missing: [...ALPHABET].filter((l) => !found.has(l)),
                });
              }}
            />
            <p className="mt-5 text-dim">
              Type the sentence. After that it is two minutes a day, and what you type stays in this browser
              {syncConfigured() ? " unless you sign in to sync it" : ""}.
            </p>
          </>
        ) : (
          <div className="rise" data-testid="landing-result">
            <p className="text-2xl font-semibold">
              <span className="num">{Math.round(result.wpm)}</span> WPM at <span className="num">{pct1(result.accuracy)}</span> accuracy.
            </p>
            <p className="mt-2 max-w-2xl text-lg text-dim">
              {26 - result.missing.length} of 26 letters found.{" "}
              {result.missing.length > 0 && result.missing.length <= 5 &&
                `${listOf(result.missing.map(legendOf))} ${result.missing.length === 1 ? "is" : "are"} still waiting. `}
              From here on, caps are earned: each one shows how fast and how accurately you type that key.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <CapLink href="/onboarding" size="lg" enter autoFocus>Set up my keyboard</CapLink>
              <CapButton kind="alt" onClick={() => { setResult(null); setRun((r) => r + 1); }}>Type it again</CapButton>
            </div>
          </div>
        )}
      </div>
      <div className="mt-8"><Board ref={board} key={run} layoutId={layoutId} numbers={false} /></div>
      {result === null && (
        <p className="chrome mt-8 text-dim">
          Rather not? <a className="quiet" href="/onboarding">Skip to set-up</a>
        </p>
      )}
    </main>
  );
}
