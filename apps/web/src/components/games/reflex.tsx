"use client";

import { useEffect, useRef, useState } from "react";
import { getLayout } from "@typing-trainer/content";
import { CONFIG, keyHint, reflexSequence } from "@typing-trainer/engine";
import { Board, type BoardHandle } from "@/components/board";
import { bestLine } from "@/components/run-report";
import { CapButton, CapLink, Loading, Page, Stage, Stat } from "@/components/ui";
import { loadGame } from "@/lib/arcade";
import { legendOf } from "@/lib/format";
import { storeSimpleRun } from "@/lib/progress";
import { play } from "@/lib/sound";
import { useLoad } from "@/lib/use-load";

const load = async () => {
  const g = await loadGame("reflex");
  return { ...g, prompts: reflexSequence(g.seed, g.letters, g.weak, CONFIG.arcade.reflex.prompts) };
};

interface Hit { char: string; ms: number; misses: number }
interface Result { median: number; hits: Hit[]; previous: number | null }

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/** One letter at a time on a blank board: how fast do your hands know it? */
export function Reflex() {
  const [data, reload] = useLoad(load);
  const [result, setResult] = useState<Result | null>(null);
  if (!data) return <Loading />;
  const { settings } = data;

  if (result) {
    const clean = result.hits.filter((h) => h.misses === 0).length;
    const slow = [...result.hits].sort((a, b) => b.ms - a.ms).slice(0, 3);
    return (
      <Page>
        <div className="rise" data-testid="run-report">
          <h1 className="text-lg font-medium text-dim">Reflex</h1>
          <p className="display num mt-3 text-[clamp(4.5rem,11vw,8rem)] leading-[0.85]" data-testid="result-big">
            {Math.round(result.median)}<span className="ml-3 text-3xl tracking-normal text-dim">ms, median</span>
          </p>
          <p className="mt-5 text-lg">{bestLine(result.median, result.previous, "ms", 0, true)}</p>
          <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-5">
            <Stat value={`${clean} of ${result.hits.length}`} label="right first time" />
          </dl>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <CapButton size="lg" enter arm autoFocus onClick={() => { setResult(null); reload(); }}>Again</CapButton>
            <CapLink href="/play" kind="alt">Other games</CapLink>
          </div>
          <h2 className="mt-12 text-xl font-semibold">Slowest to find</h2>
          <ul className="mt-3 max-w-2xl divide-y divide-line border-y border-line">
            {slow.map((h, i) => (
              <li key={i} className="flex items-baseline gap-6 py-3">
                <strong className="w-8 text-2xl">{legendOf(h.char)}</strong>
                <span className="flex-1 text-dim">{keyHint(h.char, getLayout(settings.layoutId))}</span>
                <span className="num">{Math.round(h.ms)} ms</span>
              </li>
            ))}
          </ul>
        </div>
      </Page>
    );
  }

  return (
    <Stage>
      <Hunt
        key={data.seed}
        prompts={data.prompts}
        layoutId={settings.layoutId}
        onDone={(hits) => {
          const m = median(hits.map((h) => h.ms));
          const misses = hits.reduce((s, h) => s + h.misses, 0);
          void storeSimpleRun({
            kind: "reflex", score: Math.round(m), wpm: null,
            accuracy: hits.length / (hits.length + misses),
            chars: hits.length, activeMs: Math.round(hits.reduce((s, h) => s + h.ms, 0)),
          }).then((previous) => setResult({ median: m, hits, previous }));
        }}
      />
    </Stage>
  );
}

function Hunt({ prompts, layoutId, onDone }: { prompts: readonly string[]; layoutId: string; onDone: (hits: Hit[]) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<BoardHandle>(null);
  const [at, setAt] = useState(-1); // -1: waiting for the first press
  const [away, setAway] = useState(false);
  const shownAt = useRef(0);
  const misses = useRef(0);
  const hits = useRef<Hit[]>([]);
  const want = at >= 0 ? prompts[at] : undefined;

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  // The clock starts on the frame that shows the letter, not on the state change.
  useEffect(() => {
    if (at < 0) return;
    misses.current = 0;
    const raf = requestAnimationFrame((t) => (shownAt.current = t));
    return () => cancelAnimationFrame(raf);
  }, [at]);

  return (
    <div
      ref={root}
      tabIndex={0}
      role="application"
      aria-label="Reflex. Press the letter that appears. Press Escape then Tab to leave."
      className="keyarea"
      data-testid="reflex"
      data-want={want}
      onFocus={() => {
        setAway(false);
        shownAt.current = performance.now();
      }}
      onBlur={() => setAway(true)}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.repeat) return;
        e.preventDefault();
        if (want === undefined) {
          if (at < 0 && e.key === " ") {
            play("space");
            setAt(0);
          }
          return;
        }
        const ok = e.key.toLowerCase() === want;
        board.current?.press(e.code, ok);
        play(ok ? "key" : "miss");
        if (!ok) {
          misses.current++;
          return;
        }
        hits.current.push({ char: want, ms: e.timeStamp - shownAt.current, misses: misses.current });
        if (at + 1 === prompts.length) {
          setAt(prompts.length);
          play("done");
          onDone(hits.current);
        } else setAt(at + 1);
      }}
    >
      <h1 className="text-2xl font-semibold">Reflex</h1>
      <p className="text-dim">{prompts.length} letters, one at a time, on a board with no labels. Your weaker keys come up more often.</p>
      <div className="my-9 flex min-h-40 items-center gap-7" aria-live="assertive">
        {want !== undefined ? (
          <>
            <span key={at} className="big-cap"><i>{legendOf(want)}</i></span>
            <span className="num text-xl text-dim">{away ? "Click here to carry on" : `${at + 1} of ${prompts.length}`}</span>
          </>
        ) : (
          at < 0 && <p className="text-3xl font-semibold">{away ? "Click here, then press space" : "Hands on the home row. Press space to start."}</p>
        )}
      </div>
      <Board ref={board} layoutId={layoutId} showAll blank numbers={false} />
    </div>
  );
}
