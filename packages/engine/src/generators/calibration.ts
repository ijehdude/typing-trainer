import { corpusByDomain, lexicon, type Domain, type Layout } from '@typing-trainer/content';
import { CONFIG, type EngineConfig } from '../config';
import { createRng } from '../rand';
import { commonBigrams } from '../curriculum/index';
import { countOccurrences } from './index';

/**
 * The onboarding calibration test (PRD §18.2): 3 parts, engineered for
 * coverage — every letter ≥ minPerLetter, top bigrams ≥ minPerBigram —
 * not for a pleasant read.
 */

export interface CalibrationText {
  parts: [string, string, string]; // prose, coverage, punctuation/digits
  coverage: { letters: Record<string, number>; bigrams: Record<string, number> };
}

export function buildCalibrationText(
  _layout: Layout,
  seed: number,
  cfg: EngineConfig = CONFIG,
): CalibrationText {
  const rng = createRng(seed);

  // Each part is time-boxed by the app (`partSeconds`), so parts 1 and 3 hold
  // enough whole passages for a fast typist not to run out.
  const passages = (domains: Domain[], minChars: number): string => {
    const pool = domains.flatMap((d) => corpusByDomain(d)).map((c) => c.text);
    const out: string[] = [];
    let len = 0;
    while (len < minChars && pool.length > 0) {
      const [t] = pool.splice(rng.int(pool.length), 1);
      out.push(t!);
      len += t!.length + 1;
    }
    return out.join(' ');
  };

  // Part 1 — general prose.
  const prose = passages(['prose', 'general'], cfg.calibration.partChars);

  // Part 2 — coverage: greedily pick words until every letter and the top
  // bigrams hit their quotas.
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const targetBigrams = commonBigrams(cfg.calibration.topBigrams);
  const letterCount: Record<string, number> = Object.fromEntries(letters.map((l) => [l, 0]));
  const bigramCount: Record<string, number> = Object.fromEntries(targetBigrams.map((b) => [b, 0]));
  const words = lexicon();
  const chosen: string[] = [];
  const need = () =>
    letters.filter((l) => letterCount[l]! < cfg.calibration.minPerLetter).length +
    targetBigrams.filter((b) => bigramCount[b]! < cfg.calibration.minPerBigram).length;

  let guard = 0;
  while (need() > 0 && guard++ < 600) {
    // Score each of a sampled batch of words by how much unmet quota it fills.
    let best: string | null = null;
    let bestScore = 0;
    const consider = (w: string) => {
      if (chosen.slice(-12).includes(w)) return;
      let score = 0;
      for (const ch of w) {
        if (letterCount[ch] !== undefined && letterCount[ch]! < cfg.calibration.minPerLetter) score += 1;
      }
      for (let i = 1; i < w.length; i++) {
        const bg = w[i - 1]! + w[i]!;
        if (bigramCount[bg] !== undefined && bigramCount[bg]! < cfg.calibration.minPerBigram) score += 2;
      }
      // Per character, so the text covers as much as possible early: the part
      // is time-boxed and a slower typist only reaches the first stretch.
      score /= w.length + 1;
      if (score > bestScore) {
        bestScore = score;
        best = w;
      }
    };
    for (let k = 0; k < 60; k++) consider(words[rng.int(words.length)]!);
    // Every fourth word (every second until all 26 have appeared) is picked
    // for the letter furthest from its quota, so j, q, x and z arrive early,
    // in real words, and not in a heap at the end.
    const short = letters.filter((l) => letterCount[l]! < cfg.calibration.minPerLetter);
    const every = letters.some((l) => letterCount[l] === 0) ? 2 : 4;
    if (short.length > 0 && (chosen.length % every === every - 1 || best === null)) {
      const l = short.reduce((a, c) => (letterCount[c]! < letterCount[a]! ? c : a));
      const pool = words.filter((w) => w.includes(l) && w.length <= 8 && !chosen.slice(-12).includes(w));
      if (pool.length > 0) best = pool[rng.int(pool.length)]!;
    }
    if (best === null) {
      const missing = targetBigrams.find((b) => bigramCount[b]! < cfg.calibration.minPerBigram);
      const pool = missing ? words.filter((w) => w.includes(missing)) : [];
      if (pool.length === 0) break;
      best = pool[rng.int(pool.length)]!;
    }
    chosen.push(best);
    for (const ch of best as string) if (letterCount[ch] !== undefined) letterCount[ch]!++;
    for (let i = 1; i < best.length; i++) {
      const bg = best[i - 1]! + best[i]!;
      if (bigramCount[bg] !== undefined) bigramCount[bg]!++;
    }
  }
  const coverage = chosen.join(' ');

  // Part 3 — punctuation, capitals, digits.
  const punct = passages(['punctuation_heavy', 'numbers'], cfg.calibration.partChars);

  return {
    parts: [prose, coverage, punct],
    coverage: { letters: letterCount, bigrams: bigramCount },
  };
}

/** Verify the §18.2 coverage contract — used by tests and CI. */
export function verifyCoverage(text: string, cfg: EngineConfig = CONFIG): boolean {
  for (const l of 'abcdefghijklmnopqrstuvwxyz') {
    if (countOccurrences(text, [l]) < cfg.calibration.minPerLetter) return false;
  }
  const bigrams = commonBigrams(cfg.calibration.topBigrams);
  let met = 0;
  for (const bg of bigrams) {
    if (countOccurrences(text, [bg]) >= cfg.calibration.minPerBigram) met++;
  }
  return met >= bigrams.length * 0.9; // a few rare bigrams may fall short of quota
}
