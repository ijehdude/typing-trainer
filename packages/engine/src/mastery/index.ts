import { typeableWords, type Layout } from '@typing-trainer/content';
import type { AnalyzedBlock } from '../capture/analyze';
import { CONFIG, type EngineConfig } from '../config';
import { wpmFromMeanIkiMs } from '../metrics/index';

/**
 * Key mastery (PRD §26.2): the keyboard is the progress bar. Every key starts
 * as a bare switch and earns a keycap from measured speed and accuracy on
 * that key, relative to the user's own goal. Nothing is awarded for time
 * spent; every cap can be explained by two numbers.
 */

export interface KeyStat {
  /** Clean timing observations so far. */
  n: number;
  /** EWMA of log inter-key interval onto this key. */
  logIki: number;
  /** EWMA of first-attempt correctness, 0..1. */
  acc: number;
  /** First attempts so far. */
  attempts: number;
  lastSeen: number;
}

/** Keyed by the unshifted character on the physical key. */
export type KeyStats = Record<string, KeyStat>;

/** 0 bare switch, 1 measured, 2 steady, 3 quick, 4 at goal. */
export type KeyLevel = 0 | 1 | 2 | 3 | 4;

/** Fold a finished block into the stats. Pure: returns a new object. */
export function updateKeyStats(
  stats: Readonly<KeyStats>,
  block: AnalyzedBlock,
  layout: Layout,
  now: number,
  cfg: EngineConfig = CONFIG,
): KeyStats {
  const next: KeyStats = { ...stats };
  const touched = new Set<string>();
  const alpha = (n: number) => Math.max(cfg.mastery.ewmaAlpha, 1 / (n + 1));
  const seen = new Set<number>();

  for (const k of block.keystrokes) {
    if (k.isCorrection || seen.has(k.index)) continue;
    seen.add(k.index);
    const entry = layout.charIndex[k.expected];
    // Shifted characters time the shift as much as the key, so they are left out.
    if (!entry || entry.shifted || k.expected === ' ') continue;
    const ch = k.expected;
    if (!touched.has(ch)) {
      touched.add(ch);
      next[ch] = next[ch] ? { ...next[ch]! } : { n: 0, logIki: 0, acc: 1, attempts: 0, lastSeen: now };
    }
    const s = next[ch]!;
    s.acc += alpha(s.attempts) * ((k.correct ? 1 : 0) - s.acc);
    s.attempts++;
    s.lastSeen = now;
    if (k.iki !== null && !k.excludedFromTiming) {
      s.logIki += alpha(s.n) * (Math.log(k.iki) - s.logIki);
      s.n++;
    }
  }
  return next;
}

export function keyWpm(stat: KeyStat | undefined): number | null {
  if (!stat || stat.n === 0) return null;
  return wpmFromMeanIkiMs(Math.exp(stat.logIki));
}

export function keyLevel(
  stat: KeyStat | undefined,
  goalWpm: number,
  cfg: EngineConfig = CONFIG,
): KeyLevel {
  return levelFor(stat, goalWpm, 0, 1, cfg);
}

function levelFor(
  stat: KeyStat | undefined, goalWpm: number, accSlack: number, speedShare: number, cfg: EngineConfig,
): KeyLevel {
  if (!stat || stat.n < cfg.mastery.minObs) return 0;
  if (stat.n < cfg.mastery.minObsRanked) return 1;
  const ratio = keyWpm(stat)! / Math.max(1, goalWpm);
  let level: KeyLevel = 1;
  cfg.mastery.levelBars.forEach(([acc, speed], i) => {
    if (stat.acc >= acc - accSlack && ratio >= speed * speedShare) level = (i + 2) as KeyLevel;
  });
  return level;
}

export type KeyLevels = Record<string, KeyLevel>;

export function keyLevels(stats: Readonly<KeyStats>, goalWpm: number, cfg: EngineConfig = CONFIG): KeyLevels {
  const out: KeyLevels = {};
  for (const [ch, s] of Object.entries(stats)) out[ch] = keyLevel(s, goalWpm, cfg);
  return out;
}

/**
 * Levels after new typing, holding on to what was earned: a key drops only
 * when it is clearly below the bar, not merely under it. `prev` must have
 * been measured against the same goal.
 */
export function settleLevels(
  prev: Readonly<KeyLevels>, stats: Readonly<KeyStats>, goalWpm: number, cfg: EngineConfig = CONFIG,
): KeyLevels {
  const m = cfg.mastery;
  const out: KeyLevels = {};
  for (const [ch, s] of Object.entries(stats)) {
    const now = keyLevel(s, goalWpm, cfg);
    const held = Math.min(prev[ch] ?? 0, levelFor(s, goalWpm, m.keepAccuracySlack, m.keepSpeedShare, cfg));
    out[ch] = Math.max(now, held) as KeyLevel;
  }
  return out;
}

export interface LevelChange {
  char: string;
  from: KeyLevel;
  to: KeyLevel;
}

/** Keys whose level rose between two readings, biggest jump first. */
export function levelUps(before: KeyLevels, after: KeyLevels): LevelChange[] {
  return Object.entries(after)
    .map(([char, to]) => ({ char, from: before[char] ?? (0 as KeyLevel), to }))
    .filter((c) => c.to > c.from)
    .sort((a, b) => b.to - b.from - (a.to - a.from) || a.char.localeCompare(b.char));
}

/** Keys that lost a level, biggest drop first. */
export function levelDowns(before: KeyLevels, after: KeyLevels): LevelChange[] {
  return levelUps(after, before).map((c) => ({ char: c.char, from: c.to, to: c.from }));
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export interface BoardSummary {
  /** Letters per level, index = level. Sums to 26. */
  counts: [number, number, number, number, number];
  /** Letters with any cap. */
  capped: number;
  /** Letters at goal. */
  atGoal: number;
}

export function boardSummary(levels: KeyLevels): BoardSummary {
  const counts: BoardSummary['counts'] = [0, 0, 0, 0, 0];
  for (const ch of LETTERS) counts[levels[ch] ?? 0]++;
  return { counts, capped: 26 - counts[0], atGoal: counts[4] };
}

/**
 * The letters furthest from goal: lowest level first, then slowest. Bare
 * switches only count when `includeUnmeasured`, since "we have not seen you
 * type q yet" is a different message from "q is slow".
 */
export function weakestKeys(
  stats: Readonly<KeyStats>,
  goalWpm: number,
  n: number,
  opts: { includeUnmeasured?: boolean; among?: string } = {},
  cfg: EngineConfig = CONFIG,
): string[] {
  return [...(opts.among ?? LETTERS)]
    .map((ch) => ({ ch, level: keyLevel(stats[ch], goalWpm, cfg), wpm: keyWpm(stats[ch]) ?? 0 }))
    .filter((k) => k.level < 4 && (opts.includeUnmeasured || k.level > 0))
    .sort((a, b) => a.level - b.level || a.wpm - b.wpm || a.ch.localeCompare(b.ch))
    .slice(0, n)
    .map((k) => k.ch);
}

/**
 * The letters worth asking for when only some are known: J is no use to
 * someone whose other letters make no word with a J in it.
 */
export function practisableLetters(known: string): string {
  const seen = new Set(typeableWords(new Set(known)).join(''));
  return [...known].filter((c) => /[a-z]/.test(c) && seen.has(c)).join('');
}

/** A goal a little out of reach: measured speed plus a step, rounded to 5. */
export function suggestGoal(wpm: number, cfg: EngineConfig = CONFIG): number {
  return Math.min(200, Math.max(20, Math.ceil((wpm + cfg.mastery.goalStepWpm) / 5) * 5));
}
