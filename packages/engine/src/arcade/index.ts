import { lexicon, PASSAGES } from '@typing-trainer/content';
import { CONFIG, type EngineConfig } from '../config';
import { generate } from '../generators/index';
import { createRng, type Rng } from '../rand';

/**
 * Arcade modes (PRD §26.4). Each one isolates a single skill and scales from
 * the user's measured speed, so a 30 WPM typist and a 110 WPM typist both get
 * a run that ends in about a minute. All pure and seeded: the app owns the
 * clock and the drawing.
 */

export type ArcadeMode = 'outrun' | 'downpour' | 'flawless' | 'reflex';

// --- Outrun: hold speed under pressure -------------------------------------

export interface ChaserState {
  /** Characters covered. Starts negative: the head start. */
  pos: number;
  elapsedMs: number;
}

export const newChaser = (cfg: EngineConfig = CONFIG): ChaserState => ({
  pos: -cfg.arcade.outrun.headStartChars,
  elapsedMs: 0,
});

/** The chaser's speed at a moment: climbs through the user's own and past it. */
export function chaserWpm(elapsedMs: number, userWpm: number, cfg: EngineConfig = CONFIG): number {
  const o = cfg.arcade.outrun;
  const t = Math.max(0, elapsedMs - o.graceMs) / 1000;
  return userWpm * (o.startRatio + ((1 - o.startRatio) * t) / o.rampSeconds);
}

/** Advance the chaser in place (called every frame, so it must not allocate). */
export function stepChaser(
  s: ChaserState, dtMs: number, cursor: number, userWpm: number, cfg: EngineConfig = CONFIG,
): void {
  s.elapsedMs += dtMs;
  if (s.elapsedMs > cfg.arcade.outrun.graceMs) {
    s.pos += (chaserWpm(s.elapsedMs, userWpm, cfg) / 12) * (dtMs / 1000);
  }
  s.pos = Math.max(s.pos, cursor - cfg.arcade.outrun.maxLeadChars);
}

/** Running text for Outrun: real passages, back to back, no repeats. */
export function passageStream(seed: number, minChars: number): string {
  const rng = createRng(seed);
  const pool = PASSAGES.map((p) => p.text);
  let out = '';
  while (out.length < minChars && pool.length > 0) {
    const [t] = pool.splice(rng.int(pool.length), 1);
    out += (out === '' ? '' : ' ') + t!;
  }
  return out;
}

// --- Flawless: accuracy with something to lose -----------------------------

/** Starts on plain words, then sentences, then full literary punctuation. */
export function flawlessText(seed: number, cfg: EngineConfig = CONFIG): string {
  const [a, b] = cfg.arcade.flawlessSteps as [number, number];
  const words = generate({ stage: 2, targets: [], length: a, seed }, cfg).text;
  const sentences = generate({ stage: 4, targets: [], length: b - a, seed: seed + 1 }, cfg).text;
  return `${words} ${sentences} ${passageStream(seed + 2, 6000)}`;
}

// --- Reflex: find the key without reading the board ------------------------

export function reflexSequence(
  seed: number, chars: string, weak: readonly string[], n: number, cfg: EngineConfig = CONFIG,
): string[] {
  const rng = createRng(seed);
  const pool = [...chars];
  if (pool.length === 0) return [];
  const weights = pool.map((c) => (weak.includes(c) ? cfg.arcade.reflex.weakWeight : 1));
  const out: string[] = [];
  while (out.length < n) {
    const c = pool[rng.weightedIndex(weights)]!;
    if (pool.length > 1 && c === out[out.length - 1]) continue;
    out.push(c);
  }
  return out;
}

// --- Downpour: read ahead and switch targets -------------------------------

export interface Drop {
  word: string;
  /** Horizontal lane, 0..1. */
  x: number;
  fallMs: number;
  /** Wait before the next drop. */
  gapMs: number;
}

export class Downpour {
  private readonly rng: Rng;
  private readonly recent: string[] = [];
  private lastX = 0.5;

  constructor(
    seed: number,
    private readonly userWpm: number,
    private readonly weak: readonly string[],
    private readonly allowed: ReadonlySet<string> | null = null,
    private readonly cfg: EngineConfig = CONFIG,
  ) {
    this.rng = createRng(seed);
  }

  levelAt(elapsedMs: number): number {
    return 1 + Math.floor(elapsedMs / 1000 / this.cfg.arcade.downpour.levelSeconds);
  }

  /** The typing speed a level asks for, if every word is to be cleared. */
  requiredWpm(level: number): number {
    const d = this.cfg.arcade.downpour;
    return this.userWpm * (d.startRatio + d.levelStep * (level - 1));
  }

  /**
   * The next word. Never shares a first letter with a word on screen: the
   * first keystroke has to pick a target, so it must be unambiguous.
   */
  next(level: number, initialsOnScreen: ReadonlySet<string>): Drop | null {
    const d = this.cfg.arcade.downpour;
    const minLen = 3;
    const maxLen = Math.min(10, 4 + level);
    const pool = lexicon().filter(
      (w) =>
        w.length >= minLen && w.length <= maxLen &&
        !initialsOnScreen.has(w[0]!) && !this.recent.includes(w) &&
        (!this.allowed || [...w].every((c) => this.allowed!.has(c))),
    );
    if (pool.length === 0) return null;
    const weakPool = pool.filter((w) => this.weak.some((c) => w.includes(c)));
    const source = weakPool.length > 0 && this.rng.next() < d.weakShare ? weakPool : pool;
    const word = source[this.rng.int(source.length)]!;
    this.recent.push(word);
    if (this.recent.length > 40) this.recent.shift();

    // Keep consecutive drops apart so words do not land on top of each other.
    let x = this.rng.next();
    if (Math.abs(x - this.lastX) < 0.25) x = (x + 0.4) % 1;
    this.lastX = x;

    return {
      word,
      x,
      fallMs: Math.max(d.fallMsMin, d.fallMsStart - d.fallMsStep * (level - 1)),
      gapMs: ((word.length + 1) * 12_000) / this.requiredWpm(level),
    };
  }
}

export function downpourMultiplier(combo: number, cfg: EngineConfig = CONFIG): number {
  const d = cfg.arcade.downpour;
  return Math.min(d.maxMultiplier, 1 + Math.floor(combo / d.comboPerStep));
}

export function downpourPoints(word: string, combo: number, cfg: EngineConfig = CONFIG): number {
  return word.length * 10 * downpourMultiplier(combo, cfg);
}
