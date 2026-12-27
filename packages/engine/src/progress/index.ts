import { CONFIG, type EngineConfig } from '../config';
import type { BoardSummary } from '../mastery/index';

/**
 * Streaks and milestones (PRD §17). Streaks count weeks, not days, and
 * forgive a missed one without comment: the point is to bring people back,
 * not to make a rest day feel like a loss.
 */

/** Days since 1970-01-01 for a local calendar date. */
export function dayIndex(y: number, m: number, d: number): number {
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Monday-based week index; 1970-01-01 was a Thursday. */
const weekOf = (day: number): number => Math.floor((day + 3) / 7);

export interface WeekProgress {
  /** Monday first. */
  days: boolean[];
  /** 0 = Monday. */
  today: number;
  practised: number;
  needed: number;
  /** Consecutive qualifying weeks, including this one once it qualifies. */
  streak: number;
}

export function weekProgress(
  practiceDays: readonly number[],
  today: number,
  cfg: EngineConfig = CONFIG,
): WeekProgress {
  const need = cfg.progress.daysPerWeek;
  const days = new Set(practiceDays);
  const perWeek = new Map<number, number>();
  for (const d of days) perWeek.set(weekOf(d), (perWeek.get(weekOf(d)) ?? 0) + 1);

  const thisWeek = weekOf(today);
  const monday = thisWeek * 7 - 3;
  const practised = perWeek.get(thisWeek) ?? 0;

  let streak = practised >= need ? 1 : 0;
  const first = days.size > 0 ? weekOf(Math.min(...days)) : thisWeek;
  let sinceFreeze: number = cfg.progress.freezeEveryWeeks;
  for (let w = thisWeek - 1; w >= first; w--) {
    if ((perWeek.get(w) ?? 0) >= need) {
      streak++;
      sinceFreeze++;
    } else if (sinceFreeze >= cfg.progress.freezeEveryWeeks) {
      sinceFreeze = 0; // forgiven: neither extends nor ends the streak
    } else {
      break;
    }
  }

  return {
    days: Array.from({ length: 7 }, (_, i) => days.has(monday + i)),
    today: today - monday,
    practised,
    needed: need,
    streak,
  };
}

export interface MilestoneInput {
  board: BoardSummary;
  /** Speed tests with the accuracy they were typed at. */
  tests: ReadonlyArray<{ wpm: number; accuracy: number }>;
  charsTyped: number;
  bestFlawless: number;
  keyLessonsDone: number;
  keyLessonsTotal: number;
}

export interface Milestone {
  id: string;
  group: 'speed' | 'keyboard' | 'volume' | 'precision';
  label: string;
  done: boolean;
  /** 0..1 toward this milestone. */
  progress: number;
}

export function milestones(input: MilestoneInput, cfg: EngineConfig = CONFIG): Milestone[] {
  const c = cfg.progress;
  const best = input.tests
    .filter((t) => t.accuracy >= c.speedMilestoneAccuracy)
    .reduce((m, t) => Math.max(m, t.wpm), 0);
  const make = (
    id: string, group: Milestone['group'], label: string, have: number, need: number,
  ): Milestone => ({ id, group, label, done: have >= need, progress: Math.min(1, need > 0 ? have / need : 0) });

  const { counts, capped, atGoal } = input.board;
  return [
    ...c.speedMilestones.map((w) => make(`speed-${w}`, 'speed', `${w} WPM test at 97%`, best, w)),
    make('keys-lessons', 'keyboard', 'All key lessons done', input.keyLessonsDone, input.keyLessonsTotal),
    make('keys-capped', 'keyboard', 'A cap on every letter', capped, 26),
    make('keys-quick', 'keyboard', '13 letters quick or better', counts[3] + counts[4], 13),
    make('keys-goal', 'keyboard', 'Every letter at goal speed', atGoal, 26),
    ...c.volumeMilestones.map((n) => make(`volume-${n}`, 'volume', `${n.toLocaleString('en-US')} characters typed`, input.charsTyped, n)),
    ...c.flawlessMilestones.map((n) => make(`flawless-${n}`, 'precision', `${n} clean characters in Flawless`, input.bestFlawless, n)),
  ];
}
