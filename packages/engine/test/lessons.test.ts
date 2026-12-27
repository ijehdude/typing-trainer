import { describe, expect, it } from 'vitest';
import { getLayout, LAYOUTS, lexicon, PASSAGES, qwertyUs, typeableWords } from '@typing-trainer/content';
import {
  buildLessonPath, chaserWpm, CONFIG, dailyNumber, dailyPassage, Downpour, downpourMultiplier,
  flawlessText, initialCurriculumState, keyHint, leaveFoundations, lessonMarks, lessonSteps,
  newChaser, nextLesson, recordLesson, reflexSequence, shareText, sparkline, stepChaser,
  unlockLetters, violatesVoiceRules,
} from '../src/index';

describe('lesson path (§26.3)', () => {
  it('introduces every letter exactly once on every layout, with real words from lesson one', () => {
    const real = new Set(lexicon());
    for (const layout of Object.values(LAYOUTS)) {
      const path = buildLessonPath(layout);
      const keys = path.filter((l) => l.chapter === 'keys');
      expect(keys.flatMap((l) => l.newKeys).sort().join(''), layout.id).toBe('abcdefghijklmnopqrstuvwxyz');
      expect(new Set(path.map((l) => l.id)).size).toBe(path.length);
      for (const l of keys) {
        const allowed = new Set(l.allowed + ' ');
        for (const step of lessonSteps(l, 42)) {
          if (step.kind === 'meet') {
            for (const k of l.newKeys) expect(step.prompts.filter((p) => p === k).length).toBeGreaterThanOrEqual(2);
            continue;
          }
          expect(step.text.length, `${layout.id} ${l.id}`).toBeGreaterThan(60);
          for (const w of step.text.split(' ')) expect(real.has(w), `${layout.id} ${l.id}: ${w}`).toBe(true);
          expect([...step.text].every((c) => allowed.has(c))).toBe(true);
        }
        for (const k of l.newKeys) {
          // The home row alone allows no real word with a J; the board covers it.
          if (!typeableWords(new Set(l.allowed!)).some((w) => w.includes(k))) continue;
          const typed = lessonSteps(l, 42).flatMap((s) => (s.kind === 'type' ? [s.text] : [])).join(' ');
          expect(typed.includes(k), `${layout.id} ${l.id} practises ${k}`).toBe(true);
        }
      }
    }
  });

  it('every lesson has text, is deterministic, and varies by seed', () => {
    for (const l of buildLessonPath(qwertyUs)) {
      const a = lessonSteps(l, 7);
      expect(a.length).toBeGreaterThanOrEqual(2);
      expect(lessonSteps(l, 7)).toEqual(a);
      expect(lessonSteps(l, 8)).not.toEqual(a);
    }
  });

  it('describes where a key is', () => {
    expect(keyHint('w', qwertyUs)).toBe('left ring finger, up from S');
    expect(keyHint('g', qwertyUs)).toBe('left index finger, one step right of F');
    expect(keyHint('h', qwertyUs)).toBe('right index finger, one step left of J');
    expect(keyHint('n', qwertyUs)).toBe('right index finger, down from J');
    expect(keyHint('k', qwertyUs)).toBe('right middle finger, its resting key');
    expect(keyHint('w', getLayout('colemak'))).toBe('left ring finger, up from R');
  });

  it('marks accuracy only, and keeps the best result', () => {
    expect([0.89, 0.9, 0.95, 0.98].map((a) => lessonMarks(a))).toEqual([0, 1, 2, 3]);
    let p = recordLesson({}, 'keys-1', { accuracy: 0.96, wpm: 20, at: 1 });
    p = recordLesson(p, 'keys-1', { accuracy: 0.8, wpm: 25, at: 2 });
    expect(p['keys-1']).toMatchObject({ marks: 2, bestWpm: 25, bestAccuracy: 0.96 });
  });

  it('recommends the first unpassed lesson; touch typists skip the letters', () => {
    const path = buildLessonPath(qwertyUs);
    expect(nextLesson(path, {})?.id).toBe('keys-1');
    expect(nextLesson(path, {}, { skipKeys: true })?.id).toBe('capitals');
  });
});

describe('new keys get equal practice', () => {
  it('a rare letter is not drowned out by a common one', () => {
    const last = buildLessonPath(qwertyUs).filter((l) => l.chapter === 'keys').pop()!;
    expect(last.newKeys).toContain('q');
    const step = lessonSteps(last, 5)[1]!;
    const text = step.kind === 'type' ? step.text : '';
    for (const k of last.newKeys) expect([...text].filter((c) => c === k).length, k).toBeGreaterThanOrEqual(3);
  });
});

describe('leaving Foundations (§11.2)', () => {
  it('lessons unlock letters, and the last one ends the restriction', () => {
    let s = initialCurriculumState(qwertyUs, false);
    s = unlockLetters(s, ['o', 'n']);
    expect(s.track).toBe('foundations');
    expect(s.unlockedChars).toContain('o');
    s = unlockLetters(s, 'abcdefghijklmnopqrstuvwxyz'.split(''));
    expect(s.track).toBe('control');
    expect(leaveFoundations(s)).toBe(s);
  });
});

describe('arcade (§26.4)', () => {
  /** Seconds a steady typist lasts against the chaser. */
  const survive = (typed: number, measured: number) => {
    const s = newChaser();
    let ms = 0;
    while (s.pos < (typed / 12) * (ms / 1000) && ms < 600_000) {
      ms += 16;
      stepChaser(s, 16, Math.floor((typed / 12) * (ms / 1000)), measured);
    }
    return ms / 1000;
  };

  it('Outrun lasts about a minute at your own speed, whatever that speed is', () => {
    for (const wpm of [25, 60, 120]) {
      expect(survive(wpm, wpm), `${wpm} WPM`).toBeGreaterThan(40);
      expect(survive(wpm, wpm), `${wpm} WPM`).toBeLessThan(110);
    }
    expect(survive(66, 60)).toBeGreaterThan(survive(60, 60));
    expect(chaserWpm(0, 100)).toBeCloseTo(60, 5);
  });

  it('Downpour never shows two words that start alike, and gets harder', () => {
    const d = new Downpour(5, 60, ['q', 'z']);
    const onScreen = new Set<string>();
    let weak = 0;
    for (let i = 0; i < 200; i++) {
      const drop = d.next(1 + Math.floor(i / 20), onScreen)!;
      expect(onScreen.has(drop.word[0]!)).toBe(false);
      if (/[qz]/.test(drop.word)) weak++;
      onScreen.add(drop.word[0]!);
      if (onScreen.size > 6) onScreen.delete([...onScreen][0]!);
    }
    expect(weak).toBeGreaterThan(60);
    expect(d.requiredWpm(1)).toBeLessThanOrEqual(30); // opens at half their speed at most
    expect([0, 7_999, 8_000, 40_000].map((ms) => d.levelAt(ms))).toEqual([1, 1, 2, 6]); // time, not words
    expect(d.requiredWpm(9)).toBeGreaterThan(60);
    expect(downpourMultiplier(0)).toBe(1);
    expect(downpourMultiplier(1000)).toBe(CONFIG.arcade.downpour.maxMultiplier);
  });

  it('Reflex favours weak keys and never repeats one back to back', () => {
    const seq = reflexSequence(3, 'asdfghjkl', ['l'], 300);
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    expect(seq.filter((c) => c === 'l').length).toBeGreaterThan(seq.filter((c) => c === 'a').length);
  });

  it('Flawless opens on plain words', () => {
    expect(flawlessText(4).slice(0, 60)).toMatch(/^[a-z ]+$/);
    expect(flawlessText(4).length).toBeGreaterThan(5000);
  });
});

describe('the daily (§26.5)', () => {
  it('counts calendar days and shows every passage before repeating', () => {
    expect(dailyNumber(2026, 12, 27)).toBe(1);
    expect(dailyNumber(2027, 1, 1)).toBe(6);
    const ids = PASSAGES.map((_, i) => dailyPassage(i + 1).id);
    expect(new Set(ids).size).toBe(PASSAGES.length);
    expect(dailyPassage(12)).toBe(dailyPassage(12));
    expect(dailyPassage(0)).toBeDefined(); // a wrong clock must not crash the page
  });

  it('shares numbers and a trace, in the house voice', () => {
    const trace = [40, 60, 80, 70].map((wpm, t) => ({ t, wpm, errors: 0 }));
    expect(sparkline(trace, 10)).toBe('▁▅█▆');
    const text = shareText({ n: 3, wpm: 71.6, accuracy: 0.984, trace, url: 'https://x.test/daily' });
    expect(text).toContain('72 WPM, 98.4% accuracy');
    expect(violatesVoiceRules(text)).toBeNull();
  });
});

describe('nextLesson', () => {
  const path = buildLessonPath(qwertyUs);
  const done = (...ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, { marks: 1, accuracy: 0.92, wpm: 20, at: 0 }])) as never;

  it('goes on from the lesson just finished, then back for what was skipped', () => {
    expect(nextLesson(path, done('keys-7'), { after: 'keys-7' })?.id).toBe('keys-8');
    expect(nextLesson(path, done('keys-1'), {})?.id).toBe('keys-2');
    const allButFirst = done(...path.slice(1).map((l) => l.id));
    expect(nextLesson(path, allButFirst, { after: path[path.length - 1]!.id })?.id).toBe('keys-1');
  });
});
