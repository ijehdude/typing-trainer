import type { AnalyzedBlock } from '../capture/analyze';
import {
  consistencyScore, firstAttemptAccuracy, geometricMean, netWpm, perSecondWpm, rawWpm,
  settledCorrectChars,
} from '../metrics/index';
import type { Keystroke } from '../types';

/**
 * Scoring for anything typed outside the training session — lessons, the
 * daily, arcade modes, key practice. Same definitions as the session, so a
 * WPM means one thing everywhere in the product.
 */

export interface RunScore {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  activeMs: number;
  chars: number;
  errors: number;
}

export function scoreRun(block: AnalyzedBlock): RunScore {
  const typed = block.keystrokes.filter((k) => !k.isCorrection);
  return {
    wpm: netWpm(settledCorrectChars(block.keystrokes), block.activeMs),
    rawWpm: rawWpm(typed.length, block.activeMs),
    accuracy: firstAttemptAccuracy(block.keystrokes),
    consistency: consistencyScore(perSecondWpm(block)),
    activeMs: block.activeMs,
    chars: settledCorrectChars(block.keystrokes),
    errors: typed.filter((k) => !k.correct).length,
  };
}

export interface TracePoint {
  /** Active seconds since the first keystroke (pauses removed). */
  t: number;
  wpm: number;
  errors: number;
}

/** Maps a keystroke time to active milliseconds, with pauses collapsed. */
function activeClock(block: AnalyzedBlock): (t: number) => number {
  const starts: Array<{ startT: number; endT: number; base: number }> = [];
  let base = 0;
  for (const s of block.segments) {
    starts.push({ startT: s.startT, endT: s.endT, base });
    base += s.endT - s.startT;
  }
  return (t) => {
    for (let i = starts.length - 1; i >= 0; i--) {
      const s = starts[i]!;
      if (t >= s.startT) return s.base + Math.min(t, s.endT) - s.startT;
    }
    return 0;
  };
}

/**
 * Speed over the run: one point per `points` equal slices of active time,
 * each a trailing-window average wide enough not to jitter.
 */
export function speedTrace(block: AnalyzedBlock, points = 40): TracePoint[] {
  const total = block.activeMs;
  if (total < 2000 || block.keystrokes.length < 10) return [];
  const clock = activeClock(block);
  const strokes = block.keystrokes
    .filter((k) => !k.isCorrection)
    .map((k) => ({ t: clock(k.t), ok: k.correct }));
  const n = Math.min(points, Math.floor(total / 500));
  const window = Math.max(4000, (total / n) * 3);
  const out: TracePoint[] = [];
  for (let i = 1; i <= n; i++) {
    const end = (total * i) / n;
    const start = Math.max(0, end - window);
    const sliceStart = (total * (i - 1)) / n;
    let correct = 0;
    let errors = 0;
    for (const s of strokes) {
      if (s.t > start && s.t <= end && s.ok) correct++;
      if (!s.ok && s.t > sliceStart && s.t <= end) errors++;
    }
    out.push({ t: end / 1000, wpm: netWpm(correct, end - start), errors });
  }
  return out;
}

/**
 * When the caret first reached each position, in active ms — a recording that
 * the ghost caret replays. Index i is the time character i was first passed.
 */
export function ghostTimeline(block: AnalyzedBlock): number[] {
  const clock = activeClock(block);
  const out: number[] = [];
  for (const k of block.keystrokes) {
    if (k.isCorrection || k.index !== out.length) continue;
    out.push(Math.round(clock(k.t)));
  }
  return out;
}

/** Characters the ghost has passed at `ms`; binary search, allocation-free. */
export function ghostPosition(timeline: readonly number[], ms: number): number {
  let lo = 0;
  let hi = timeline.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid]! <= ms) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export interface KeyInsight {
  char: string;
  /** Geometric-mean time onto this key in the run, ms. */
  ms: number;
  /** The same over every key in the run. */
  overallMs: number;
  errors: number;
}

/** The key that cost the most in this run, or null when nothing stands out. */
export function slowestKey(block: AnalyzedBlock, minObs = 3): KeyInsight | null {
  const ikis = new Map<string, number[]>();
  const errors = new Map<string, number>();
  const all: number[] = [];
  for (const k of block.keystrokes) {
    if (!/^[a-z]$/.test(k.expected)) continue;
    if (k.errorType !== null) errors.set(k.expected, (errors.get(k.expected) ?? 0) + 1);
    if (k.iki === null || k.excludedFromTiming) continue;
    all.push(k.iki);
    const arr = ikis.get(k.expected);
    if (arr) arr.push(k.iki);
    else ikis.set(k.expected, [k.iki]);
  }
  if (all.length < 20) return null;
  const overallMs = geometricMean(all);
  let worst: KeyInsight | null = null;
  for (const [char, xs] of ikis) {
    if (xs.length < minObs) continue;
    const ms = geometricMean(xs);
    if (ms > overallMs * 1.15 && (!worst || ms > worst.ms)) {
      worst = { char, ms, overallMs, errors: errors.get(char) ?? 0 };
    }
  }
  return worst;
}

/** Longest stretch of consecutive correct keydowns. */
export function longestCleanRun(keystrokes: readonly Pick<Keystroke, 'correct' | 'isCorrection'>[]): number {
  let best = 0;
  let cur = 0;
  for (const k of keystrokes) {
    if (k.correct && !k.isCorrection) best = Math.max(best, ++cur);
    else cur = 0;
  }
  return best;
}
