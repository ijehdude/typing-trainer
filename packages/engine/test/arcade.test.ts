import { describe, expect, it } from 'vitest';
import { CONFIG, Downpour, newChaser, stepChaser } from '../src/index';

/**
 * A run should last about a minute whoever is playing (PRD §26.4). Checked
 * with simulated players at very different speeds, typing at
 * their own measured pace with a human's reaction time and slips.
 */
const SPEEDS = [20, 40, 70, 110];

function outrunSeconds(wpm: number): number {
  const chaser = newChaser();
  let cursor = 0;
  let ms = 0;
  while (ms < 600_000) {
    ms += 16;
    // 4% of the time is lost to slips, which do not move the caret.
    cursor += (wpm / 12) * 0.016 * 0.96;
    stepChaser(chaser, 16, cursor, wpm);
    if (chaser.pos >= cursor) return ms / 1000;
  }
  return Infinity;
}

function downpourSeconds(wpm: number, seed: number): number {
  const d = CONFIG.arcade.downpour;
  const rain = new Downpour(seed, wpm, ['p', 'q']);
  const drops: Array<{ word: string; lands: number }> = [];
  let now = 0, nextDrop = 0, freeAt = 0, lives: number = d.lives;
  while (lives > 0 && now < 900_000) {
    now += 20;
    const level = rain.levelAt(now);
    if (now >= nextDrop || drops.length === 0) {
      const drop = rain.next(level, new Set(drops.map((x) => x.word[0]!)));
      if (drop) {
        drops.push({ word: drop.word, lands: now + drop.fallMs });
        nextDrop = now + drop.gapMs;
      }
    }
    if (freeAt <= now && drops.length > 0) {
      // Takes the lowest word: notice it, then type it.
      drops.sort((a, b) => a.lands - b.lands);
      const doneAt = now + 350 + (drops[0]!.word.length * 12_000) / wpm;
      if (doneAt <= drops[0]!.lands) {
        drops.shift();
      }
      freeAt = doneAt;
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      if (drops[i]!.lands <= now) {
        drops.splice(i, 1);
        lives--;
      }
    }
  }
  return now / 1000;
}

describe('arcade runs last about a minute at any speed', () => {
  it.each(SPEEDS)('Outrun at %i WPM', (wpm) => {
    const s = outrunSeconds(wpm);
    expect(s).toBeGreaterThan(40);
    expect(s).toBeLessThan(90);
  });

  it.each(SPEEDS)('Downpour at %i WPM', (wpm) => {
    const runs = [1, 2, 3, 4, 5].map((seed) => downpourSeconds(wpm, seed)).sort((a, b) => a - b);
    expect(runs[2]).toBeGreaterThan(40);
    expect(runs[2]).toBeLessThan(90);
  });
});
