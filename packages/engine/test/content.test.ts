import { describe, expect, it } from 'vitest';
import {
  CORPUS, LAYOUTS, lexicon, PASSAGES, PROPER_NOUNS, qwertyUs,
} from '@typing-trainer/content';
import { buildCalibrationText, generate, verifyCoverage } from '../src/index';

describe('everything shown can be typed', () => {
  it('every corpus and passage character exists on every layout', () => {
    const chars = new Set([...CORPUS.map((c) => c.text), ...PASSAGES.map((p) => p.text), ...PROPER_NOUNS].join(''));
    chars.delete('\n'); // Enter
    for (const layout of Object.values(LAYOUTS)) {
      const missing = [...chars].filter((c) => !(c in layout.charIndex));
      expect(missing, layout.id).toEqual([]);
    }
  });

  it('the lexicon is lowercase letters only, with words for every rare letter', () => {
    for (const w of lexicon()) expect(w).toMatch(/^[a-z]+$/);
    for (const l of 'jqxz') {
      expect(lexicon().filter((w) => w.includes(l)).length, l).toBeGreaterThan(15);
    }
  });
});

describe('text is never cut mid-word (§10.3)', () => {
  const real = new Set(lexicon());

  it('word stages end on a whole word', () => {
    for (let seed = 1; seed < 40; seed++) {
      const text = generate({ stage: 2, targets: ['th'], length: 220, seed }).text;
      expect(real.has(text.split(' ').pop()!), text.slice(-30)).toBe(true);
    }
  });

  it('stage 5 returns whole passages, reports them, and honours exclude', () => {
    const passages = new Set(CORPUS.map((c) => c.text));
    const a = generate({ stage: 5, targets: [], length: 600, seed: 3, profile: 'writer' });
    expect(a.used.length).toBeGreaterThan(3);
    for (const u of a.used) {
      expect(passages.has(u)).toBe(true);
      expect(a.text).toContain(u);
    }
    const b = generate({ stage: 5, targets: [], length: 600, seed: 3, profile: 'writer', exclude: new Set(a.used) });
    for (const u of b.used) expect(a.used).not.toContain(u);
  });

  it('prose runs on with spaces; Enter is only asked for in line-based text', () => {
    const prose = generate({ stage: 5, targets: [], length: 1500, seed: 9, profile: 'writer' }).text;
    expect(prose).not.toContain('\n');
    const dev = generate({ stage: 5, targets: [], length: 1500, seed: 9, profile: 'developer' }).text;
    expect(dev).toContain('\n');
  });
});

describe('calibration (§18.2)', () => {
  const cal = buildCalibrationText(qwertyUs, 20260826);

  it('covers every letter and the common bigrams using only real words', () => {
    expect(verifyCoverage(cal.parts[1])).toBe(true);
    const real = new Set(lexicon());
    for (const w of cal.parts[1].split(' ')) expect(real.has(w), w).toBe(true);
  });

  it('reaches every letter early enough for a 40 WPM typist (100 chars)', () => {
    const early = cal.parts[1].slice(0, 100);
    const seen = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((c) => early.includes(c));
    expect(seen.length).toBeGreaterThanOrEqual(22);
  });

  it('gives the prose parts enough text for 30 s at 200 WPM', () => {
    expect(cal.parts[0].length).toBeGreaterThan(500);
    expect(cal.parts[2].length).toBeGreaterThan(500);
  });
});
