import { PASSAGES, type Passage } from '@typing-trainer/content';
import { CONFIG, type EngineConfig } from '../config';
import { createRng } from '../rand';
import type { TracePoint } from '../runs/index';

/**
 * The daily passage (PRD §26.5): one literary excerpt per calendar day, the
 * same for everyone, with no server. Every passage is used once before any
 * repeats.
 */

/** Daily number for a local calendar date (month is 1-based). */
export function dailyNumber(y: number, m: number, d: number, cfg: EngineConfig = CONFIG): number {
  const [ey, em, ed] = cfg.daily.epoch;
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ey, em - 1, ed)) / 86_400_000) + 1;
}

export function dailyPassage(n: number, cfg: EngineConfig = CONFIG): Passage {
  const size = PASSAGES.length;
  const zero = n - 1;
  const cycle = Math.floor(zero / size);
  const slot = ((zero % size) + size) % size;
  const rng = createRng(cfg.daily.seed + cycle * 7919);
  const order = PASSAGES.map((_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return PASSAGES[order[slot]!]!;
}

const BARS = '▁▂▃▄▅▆▇█';

/** The speed trace as a line of block characters, scaled to its own range. */
export function sparkline(trace: readonly TracePoint[], bars: number): string {
  if (trace.length === 0) return '';
  const n = Math.min(bars, trace.length);
  const vals: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * trace.length) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * trace.length) / n));
    const slice = trace.slice(a, b);
    vals.push(slice.reduce((s, p) => s + p.wpm, 0) / slice.length);
  }
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  if (hi - lo < 1) return BARS[4]!.repeat(n);
  return vals.map((v) => BARS[Math.round(((v - lo) / (hi - lo)) * (BARS.length - 1))]!).join('');
}

export function shareText(
  args: { n: number; wpm: number; accuracy: number; trace: readonly TracePoint[]; url: string },
  cfg: EngineConfig = CONFIG,
): string {
  return [
    `Typing Trainer daily ${args.n}`,
    `${Math.round(args.wpm)} WPM, ${(args.accuracy * 100).toFixed(1)}% accuracy`,
    sparkline(args.trace, cfg.daily.shareBars),
    args.url,
  ].filter((l) => l !== '').join('\n');
}
