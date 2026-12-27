"use client";

import { useEffect, useRef, useState } from "react";
import { CONFIG, Downpour as Rain, downpourMultiplier, downpourPoints, type KeyLevels } from "@typing-trainer/engine";
import { Board, type BoardHandle } from "@/components/board";
import { bestLine } from "@/components/run-report";
import { CapButton, CapLink, Loading, Page, Stat } from "@/components/ui";
import { loadGame } from "@/lib/arcade";
import { pct1 } from "@/lib/format";
import { storeSimpleRun } from "@/lib/progress";
import { play } from "@/lib/sound";
import { useLoad } from "@/lib/use-load";

const load = () => loadGame("downpour");

interface Outcome {
  points: number;
  words: number;
  chars: number;
  level: number;
  bestCombo: number;
  hits: number;
  misses: number;
  ms: number;
}

/** Words fall; the first letter picks a word, the rest clear it. */
export function Downpour() {
  const [data, reload] = useLoad(load);
  const [done, setDone] = useState<(Outcome & { previous: number | null }) | null>(null);
  if (!data) return <Loading />;

  if (done) {
    const wpm = done.ms > 0 ? done.chars / 5 / (done.ms / 60_000) : 0;
    return (
      <Page>
        <div className="rise" data-testid="run-report">
          <h1 className="text-lg font-medium text-dim">Downpour</h1>
          <p className="display num mt-3 text-[clamp(4.5rem,11vw,8rem)] leading-[0.85]" data-testid="result-big">
            {done.points.toLocaleString("en-US")}<span className="ml-3 text-3xl tracking-normal text-dim">points</span>
          </p>
          <p className="mt-5 text-lg">{bestLine(done.points, done.previous, "points")}</p>
          <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-5">
            <Stat value={String(done.words)} label="words cleared" />
            <Stat value={String(done.level)} label="level reached" />
            <Stat value={String(done.bestCombo)} label="longest combo" />
            <Stat value={String(Math.round(wpm))} unit="WPM" label="cleared per minute" />
            <Stat value={pct1(done.hits / Math.max(1, done.hits + done.misses))} label="accuracy" />
          </dl>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <CapButton size="lg" enter arm autoFocus onClick={() => { setDone(null); reload(); }}>Play again</CapButton>
            <CapLink href="/play" kind="alt">Other games</CapLink>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Arena
      key={data.seed}
      seed={data.seed}
      wpm={data.wpm}
      weak={data.weak}
      allowed={data.letters.length < 26 ? new Set([...data.letters]) : null}
      layoutId={data.settings.layoutId}
      levels={data.levels}
      onDone={(o) => {
        void storeSimpleRun({
          kind: "downpour", score: o.points, wpm: o.ms > 0 ? o.chars / 5 / (o.ms / 60_000) : null,
          accuracy: o.hits / Math.max(1, o.hits + o.misses), chars: o.chars, activeMs: Math.round(o.ms),
        }).then((previous) => setDone({ ...o, previous }));
      }}
    />
  );
}

interface Falling {
  word: string;
  el: HTMLDivElement;
  typed: number;
  /** 0 at the top edge, 1 on the ground. */
  y: number;
  perMs: number;
}

interface ArenaProps {
  seed: number;
  wpm: number;
  weak: readonly string[];
  allowed: ReadonlySet<string> | null;
  layoutId: string;
  levels: KeyLevels;
  onDone: (o: Outcome) => void;
}

/** React draws the frame once; words and scores are moved by the game loop. */
function Arena({ seed, wpm, weak, allowed, layoutId, levels, onDone }: ArenaProps) {
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const board = useRef<BoardHandle>(null);
  const pointsEl = useRef<HTMLSpanElement>(null);
  const comboEl = useRef<HTMLSpanElement>(null);
  const levelEl = useRef<HTMLSpanElement>(null);
  const livesEl = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<"ready" | "on" | "away">("ready");

  useEffect(() => {
    const area = root.current!;
    const field = sky.current!;
    const cfg = CONFIG.arcade.downpour;
    const rain = new Rain(seed, wpm, weak, allowed);
    const words: Falling[] = [];
    let target: Falling | null = null;
    let running = false;
    let begun = false;
    let over = false;
    let lives: number = cfg.lives;
    let combo = 0;
    let gap = 0;
    let last = 0;
    let raf = 0;
    const o: Outcome = { points: 0, words: 0, chars: 0, level: 1, bestCombo: 0, hits: 0, misses: 0, ms: 0 };

    const hud = () => {
      pointsEl.current!.textContent = o.points.toLocaleString("en-US");
      comboEl.current!.textContent = `×${downpourMultiplier(combo)}`;
      levelEl.current!.textContent = String(o.level);
      livesEl.current!.dataset["n"] = String(lives);
      livesEl.current!.setAttribute("aria-label", `${lives} of ${cfg.lives} lives`);
    };
    const paint = (w: Falling) => {
      (w.el.firstChild as HTMLElement).textContent = w.word.slice(0, w.typed);
      (w.el.lastChild as HTMLElement).textContent = w.word.slice(w.typed);
    };
    const remove = (w: Falling, how: "cleared" | "landed") => {
      words.splice(words.indexOf(w), 1);
      if (target === w) target = null;
      w.el.dataset["end"] = how;
      window.setTimeout(() => w.el.remove(), 260);
    };
    const spawn = () => {
      const d = rain.next(o.level, new Set(words.map((w) => w.word[0]!)));
      if (!d) {
        gap = 400;
        return;
      }
      const el = document.createElement("div");
      el.className = "drop";
      el.append(document.createElement("b"), document.createElement("span"));
      const w: Falling = { word: d.word, el, typed: 0, y: 0, perMs: 1 / d.fallMs };
      paint(w);
      field.append(el);
      el.style.left = `${d.x * Math.max(0, field.clientWidth - el.offsetWidth)}px`;
      words.push(w);
      gap = d.gapMs;
    };
    const lowest = (initial: string): Falling | null =>
      words.reduce<Falling | null>((m, w) => (w.word[0] === initial && (!m || w.y > m.y) ? w : m), null);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(50, now - last);
      last = now;
      if (!running || over) return;
      o.ms += dt;
      gap -= dt;
      const level = rain.levelAt(o.ms);
      if (level !== o.level) {
        o.level = level;
        hud();
      }
      // Never leave the player with nothing to type.
      if (gap <= 0 || words.length === 0) spawn();
      const h = field.clientHeight;
      for (const w of [...words]) {
        w.y += w.perMs * dt;
        w.el.style.transform = `translateY(${w.y * (h - 40)}px)`;
        w.el.toggleAttribute("data-low", w.y > 0.7);
        if (w.y < 1) continue;
        remove(w, "landed");
        lives--;
        combo = 0;
        play("miss");
        hud();
        if (lives === 0) {
          over = true;
          play("done");
          window.setTimeout(() => onDone(o), 500);
          return;
        }
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (over || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key === "Backspace") {
        // Let go of a word to take another.
        e.preventDefault();
        if (target) {
          target.typed = 0;
          target.el.removeAttribute("data-target");
          paint(target);
          target = null;
        }
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();
      if (!begun) {
        if (e.key !== " ") return;
        begun = true;
        running = true;
        document.documentElement.dataset["typing"] = "1";
        setPhase("on");
        play("space");
        return;
      }
      const k = e.key.toLowerCase();
      if (k === " ") return; // the habit of space after a word costs nothing
      if (!target) {
        target = lowest(k);
        target?.el.setAttribute("data-target", "");
      }
      const ok = target !== null && target.word[target.typed] === k;
      board.current?.press(e.code, ok);
      if (!ok) {
        o.misses++;
        combo = 0;
        play("miss");
        hud();
        return;
      }
      o.hits++;
      target!.typed++;
      paint(target!);
      if (target!.typed < target!.word.length) {
        play("key");
        return;
      }
      const w = target!;
      remove(w, "cleared");
      play("cap");
      o.points += downpourPoints(w.word, combo);
      combo++;
      o.bestCombo = Math.max(o.bestCombo, combo);
      o.words++;
      o.chars += w.word.length + 1;
      hud();
    };
    const pause = () => {
      if (!begun || over) return;
      running = false;
      delete document.documentElement.dataset["typing"];
      setPhase("away");
    };
    const resume = () => {
      if (!begun || over) return;
      running = true;
      document.documentElement.dataset["typing"] = "1";
      setPhase("on");
    };

    area.addEventListener("keydown", onKey);
    area.addEventListener("blur", pause);
    area.addEventListener("focus", resume);
    hud();
    area.focus({ preventScroll: true });
    raf = requestAnimationFrame((t) => {
      last = t;
      frame(t);
    });
    // Read by the e2e driver to know what to type.
    (window as unknown as Record<string, unknown>).__downpour = {
      wanted: () => {
        const w = target ?? words.reduce<Falling | null>((m, x) => (!m || x.y > m.y ? x : m), null);
        return w ? w.word.slice(w.typed) : null;
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      over = true;
      area.removeEventListener("keydown", onKey);
      area.removeEventListener("blur", pause);
      area.removeEventListener("focus", resume);
      field.replaceChildren();
      delete document.documentElement.dataset["typing"];
    };
    // One arena is one game; the parent remounts it with a new key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-10 pt-8 sm:px-8">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
        <h1 className="mr-auto text-2xl font-semibold">Downpour</h1>
        <p><span className="text-dim">Lives </span><span ref={livesEl} role="img" className="lives"><i /><i /><i /></span></p>
        <p className="num"><span className="text-dim">Level </span><span ref={levelEl} className="text-xl font-bold">1</span></p>
        <p className="num"><span className="text-dim">Combo </span><span ref={comboEl} className="text-xl font-bold">×1</span></p>
        <p className="num text-right text-4xl font-bold leading-none"><span ref={pointsEl}>0</span></p>
      </div>
      <div
        ref={root}
        tabIndex={0}
        role="application"
        aria-label="Downpour. Type the falling words. Press Escape then Tab to leave."
        className="relative mt-5 flex flex-1 flex-col keyarea"
        data-testid="downpour"
      >
        <div ref={sky} className="sky" />
        {phase !== "on" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <p className="text-3xl font-semibold">{phase === "ready" ? "Press space to start" : "Paused. Click here to carry on"}</p>
            {phase === "ready" && (
              <p className="mt-3 max-w-lg text-dim">
                Type a word before it lands. Its first letter picks it, Backspace lets it go. Every {CONFIG.arcade.downpour.comboPerStep} words
                without a slip raise the multiplier.
              </p>
            )}
          </div>
        )}
      </div>
      <div className="mx-auto mt-6 hidden w-full max-w-xl [@media(min-height:760px)]:block">
        <Board ref={board} layoutId={layoutId} levels={levels} numbers={false} />
      </div>
    </main>
  );
}
