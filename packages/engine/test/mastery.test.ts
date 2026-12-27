import { describe, expect, it } from 'vitest';
import { qwertyUs } from '@typing-trainer/content';
import {
  analyzeBlock, boardSummary, CONFIG, firstAttemptAccuracy, ghostPosition, ghostTimeline,
  keyLevel, keyLevels, keyWpm, levelDowns, levelUps, practisableLetters, settleLevels, longestCleanRun, milestones, scoreRun, sessionAccuracy,
  settledCorrectChars, slowestKey, speedTrace, suggestGoal, updateKeyStats, weakestKeys,
  weekProgress, dayIndex, type Keystroke, type KeyStats,
} from '../src/index';

/** Script a stream: plain characters type themselves, '<' is a backspace. */
function stream(target: string, script: string, iki: number | ((ch: string) => number) = 100): Keystroke[] {
  const out: Keystroke[] = [];
  let cursor = 0;
  let t = 1000;
  for (const ch of script) {
    const isCorrection = ch === '<';
    const index = isCorrection ? cursor - 1 : cursor;
    const expected = target[index]!;
    t += typeof iki === 'number' ? iki : iki(ch);
    out.push({
      t, tUp: null, code: '', key: isCorrection ? 'Backspace' : ch, expected, index,
      correct: !isCorrection && ch === expected, isCorrection, repeat: false, modifiers: 0,
    });
    cursor += isCorrection ? -1 : 1;
  }
  return out;
}
const block = (target: string, script = target, iki: number | ((ch: string) => number) = 100) =>
  analyzeBlock(stream(target, script, iki), qwertyUs, target);

describe('net WPM counts what stands, not what was pressed', () => {
  it('does not credit deleted and retyped letters twice', () => {
    expect(settledCorrectChars(stream('hello', 'hello'))).toBe(5);
    expect(settledCorrectChars(stream('hello', 'hel<<<hello'))).toBe(5);
    expect(settledCorrectChars(stream('hello', 'hezlo'))).toBe(4);
    expect(settledCorrectChars(stream('hello', 'hez<llo'))).toBe(5);
  });

  it('session accuracy covers every block, not just the first', () => {
    const clean = block('aaaaaaaaaa');
    const messy = block('aaaaaaaaaa', 'abababaaaa');
    expect(sessionAccuracy([clean, messy])).toBeCloseTo(0.85, 10);
    // The old shortcut concatenated blocks, whose positions collide.
    expect(firstAttemptAccuracy([...clean.keystrokes, ...messy.keystrokes])).toBe(1);
  });
});

describe('key mastery (§26.2)', () => {
  const text = 'the quick brown fox jumps over the lazy dog '.repeat(12).trim();
  const fast = updateKeyStats({}, block(text, text, 100), qwertyUs, 1); // 120 WPM
  const slowQ = updateKeyStats({}, block(text, text, (c) => (c === 'q' ? 400 : 100)), qwertyUs, 1);

  it('recovers a key speed from its intervals', () => {
    expect(keyWpm(fast['e'])).toBeCloseTo(120, 0);
    expect(keyWpm(slowQ['q'])).toBeCloseTo(30, 0);
  });

  it('a key stays a bare switch until it has been measured', () => {
    expect(keyLevel(undefined, 80)).toBe(0);
    expect(keyLevel({ n: CONFIG.mastery.minObs - 1, logIki: Math.log(60), acc: 1, attempts: 7, lastSeen: 0 }, 80)).toBe(0);
  });

  it('levels need both speed and accuracy, relative to the goal', () => {
    const at = (wpm: number, acc: number) => ({ n: 50, logIki: Math.log(12_000 / wpm), acc, attempts: 50, lastSeen: 0 });
    expect(keyLevel(at(80.1, 0.98), 80)).toBe(4);
    expect(keyLevel(at(80.1, 0.95), 80)).toBe(3);
    expect(keyLevel(at(66, 0.99), 80)).toBe(3);
    expect(keyLevel(at(50, 0.99), 80)).toBe(2);
    expect(keyLevel(at(30, 0.99), 80)).toBe(1);
    expect(keyLevel(at(120, 0.5), 80)).toBe(1);
    expect(keyLevel(at(80.1, 0.98), 120)).toBe(2); // raising the goal raises the bar
  });

  it('is pure and reports rises, weakest keys and totals', () => {
    const before: KeyStats = {};
    updateKeyStats(before, block(text), qwertyUs, 1);
    expect(before).toEqual({});
    const levels = keyLevels(slowQ, 90);
    expect(weakestKeys(slowQ, 90, 3)[0]).toBe('q');
    expect(levelUps({}, levels).length).toBe(26);
    expect(levelUps(levels, levels)).toEqual([]);
    const sum = boardSummary(levels);
    expect(sum.counts.reduce((a, b) => a + b)).toBe(26);
    expect(sum.atGoal).toBe(25);
  });

  it('suggests a goal above the measured speed, on a round number', () => {
    expect(suggestGoal(61)).toBe(80);
    expect(suggestGoal(0) % 5).toBe(0);
  });
});

describe('run scoring', () => {
  const text = 'the quick brown fox jumps over the lazy dog and runs all the way home again';

  it('matches the session definitions', () => {
    const s = scoreRun(block(text));
    expect(s.accuracy).toBe(1);
    expect(s.wpm).toBeCloseTo((text.length / 5) / (((text.length - 1) * 100) / 60_000), 6);
  });

  it('a pause does not move the ghost or dent the trace', () => {
    const kss = stream(text, text);
    kss.forEach((k, i) => { if (i >= 30) k.t += 60_000; });
    const b = analyzeBlock(kss, qwertyUs, text);
    const ghost = ghostTimeline(b);
    expect(ghost.length).toBe(text.length);
    expect(ghost[ghost.length - 1]!).toBeLessThan(10_000);
    expect(ghostPosition(ghost, -1)).toBe(0);
    expect(ghostPosition(ghost, 1e9)).toBe(text.length);
    expect(ghostPosition(ghost, ghost[10]!)).toBe(11);
    for (const p of speedTrace(b)) expect(p.wpm).toBeLessThan(160);
  });

  it('names the slowest key only when one stands out', () => {
    expect(slowestKey(block(text))).toBeNull();
    const s = slowestKey(block(text, text, (c) => (c === 'a' ? 250 : 100)));
    expect(s?.char).toBe('a');
    expect(Math.round(s!.ms)).toBe(250);
  });

  it('longest clean run resets on errors and corrections', () => {
    expect(longestCleanRun(stream('aaaaaaaa', 'aaabaaaa'))).toBe(4);
  });
});

describe('streaks count weeks and forgive (§17.5)', () => {
  const mon = dayIndex(2026, 12, 21); // a Monday
  const week = (offset: number, n: number) => Array.from({ length: n }, (_, i) => mon + offset * 7 + i);

  it('knows which day it is and what is left', () => {
    const w = weekProgress([mon, mon + 2, mon + 2], mon + 3);
    expect(w.days).toEqual([true, false, true, false, false, false, false]);
    expect(w.today).toBe(3);
    expect(w).toMatchObject({ practised: 2, needed: 3, streak: 0 });
  });

  it('an unfinished current week never breaks the streak', () => {
    expect(weekProgress([...week(-1, 3), ...week(-2, 4)], mon).streak).toBe(2);
    expect(weekProgress([...week(0, 3), ...week(-1, 3)], mon + 3).streak).toBe(2);
  });

  it('one missed week is forgiven, a second soon after is not', () => {
    expect(weekProgress([...week(-1, 3), ...week(-3, 3)], mon).streak).toBe(2);
    expect(weekProgress([...week(-1, 3), ...week(-3, 3), ...week(-5, 3)], mon).streak).toBe(2);
  });
});

describe('milestones', () => {
  const input = {
    board: boardSummary({}), tests: [{ wpm: 85, accuracy: 0.91 }, { wpm: 62, accuracy: 0.98 }],
    charsTyped: 5000, bestFlawless: 120, keyLessonsDone: 0, keyLessonsTotal: 11,
  };
  it('a fast test only counts at 97% accuracy', () => {
    const done = milestones(input).filter((m) => m.done).map((m) => m.id);
    expect(done).toEqual(['speed-40', 'speed-60', 'flawless-100']);
  });
});

describe('settleLevels', () => {
  const stat = (wpm: number, acc: number, n = 50) => ({ n, logIki: Math.log(12_000 / wpm), acc, attempts: n, lastSeen: 0 });

  it('keeps a level through a small dip and drops it after a clear one', () => {
    // Quick needs 94% and 80% of the goal: 48 WPM of 60.
    expect(keyLevel(stat(47, 0.96), 60)).toBe(2);
    expect(settleLevels({ e: 3 }, { e: stat(47, 0.96) }, 60)).toEqual({ e: 3 });
    expect(settleLevels({ e: 3 }, { e: stat(42, 0.96) }, 60)).toEqual({ e: 2 });
    expect(settleLevels({ e: 3 }, { e: stat(50, 0.91) }, 60)).toEqual({ e: 2 });
  });

  it('never grants a level that was not earned at the full bar', () => {
    expect(settleLevels({}, { e: stat(47, 0.96) }, 60)).toEqual({ e: 2 });
    expect(settleLevels({ e: 1 }, { e: stat(47, 0.96) }, 60)).toEqual({ e: 2 });
  });

  it('a key hovering on a bar is rewarded once, not every session', () => {
    let levels = settleLevels({}, { e: stat(48.5, 0.96) }, 60);
    let ups = 0;
    for (const wpm of [47.5, 48.5, 47, 49, 46.5, 48.2]) {
      const next = settleLevels(levels, { e: stat(wpm, 0.96) }, 60);
      ups += levelUps(levels, next).length;
      levels = next;
    }
    expect(ups).toBe(0);
  });
});

describe('levelDowns', () => {
  it('mirrors levelUps', () => {
    expect(levelDowns({ a: 3, b: 1 }, { a: 1, b: 2 })).toEqual([{ char: 'a', from: 3, to: 1 }]);
  });
});

describe('practisableLetters', () => {
  it('leaves out letters no known word can use yet', () => {
    expect(practisableLetters('asdfghjkl')).not.toContain('j');
    expect(practisableLetters('asdfghjkl')).toContain('g');
    expect(practisableLetters('abcdefghijklmnopqrstuvwxyz')).toHaveLength(26);
  });
});
