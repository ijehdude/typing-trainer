import {
  analyzeBlock, buildLessonPath, canUnlockNext, CONFIG, dayIndex, extractObservations, ghostTimeline,
  homeRowBaseline, initialCurriculumState, keyLevels, leaveFoundations, levelDowns, levelUps, nextUnlockChar,
  recordLesson, scoreRun, settleLevels, slowestKey, speedTrace, unlockLetters, updateKeyStats,
  type AnalyzedBlock, type CharStats, type CurriculumState, type KeyInsight, type KeyLevels, type KeyStats,
  type Lesson, type LessonProgress, type LevelChange, type RunScore, type TracePoint,
} from "@typing-trainer/engine";
import { getLayout } from "@typing-trainer/content";
import {
  completedSessions, db, getCurriculumState, getSettings, kvGet, kvSet, packObservations,
  saveCurriculumState, unpackKeystrokes, uuid, type AppSettings, type RunKind, type RunRow, type SessionRow,
} from "./db";
import type { TypingController } from "./typing/controller";

/**
 * Everything typed anywhere counts toward the same keyboard (PRD §26.2). This
 * module is the one place that turns a finished run into stored progress.
 */

const statsKey = (layoutId: string) => `keyStats:${layoutId}`;
const levelsKey = (layoutId: string) => `keyLevels:${layoutId}`;
const lessonsKey = (layoutId: string) => `lessons:${layoutId}`;

export const goalOf = (s: AppSettings): number => s.goalWpm ?? CONFIG.mastery.defaultGoalWpm;

/**
 * Key stats for a layout. On first read after the upgrade they are rebuilt
 * from every stored block, so nobody's keyboard starts empty.
 */
export async function loadKeyStats(layoutId: string): Promise<KeyStats> {
  const saved = await kvGet<KeyStats>(statsKey(layoutId));
  if (saved) return saved;
  const layout = getLayout(layoutId);
  const sessions = (await completedSessions()).filter((s) => s.layoutId === layoutId);
  let stats: KeyStats = {};
  for (const s of sessions) {
    const blocks = await db.blocks.where("sessionId").equals(s.id).sortBy("ordinal");
    for (const b of blocks) {
      const kss = unpackKeystrokes(b.keystrokes, b.text);
      stats = updateKeyStats(stats, analyzeBlock(kss, layout, b.text), layout, s.startedAt);
    }
  }
  await kvSet(statsKey(layoutId), stats);
  return stats;
}

/** Levels are kept, not recomputed: a cap survives a small dip (§26.2). */
interface SavedLevels {
  goal: number;
  levels: KeyLevels;
}

export interface BoardState {
  stats: KeyStats;
  levels: KeyLevels;
}

/** The keyboard as the user last saw it. A new goal measures it afresh. */
export async function loadBoard(settings: AppSettings): Promise<BoardState> {
  const goal = goalOf(settings);
  const [stats, saved] = await Promise.all([
    loadKeyStats(settings.layoutId), kvGet<SavedLevels>(levelsKey(settings.layoutId)),
  ]);
  return { stats, levels: saved?.goal === goal ? saved.levels : keyLevels(stats, goal) };
}

export interface BoardChange {
  before: KeyLevels;
  after: KeyLevels;
  ups: LevelChange[];
  downs: LevelChange[];
  statsBefore: KeyStats;
  statsAfter: KeyStats;
}

/** Fold blocks into the keyboard and report which caps changed. */
export async function applyToBoard(
  blocks: readonly AnalyzedBlock[], settings: AppSettings,
): Promise<BoardChange> {
  const layout = getLayout(settings.layoutId);
  const goal = goalOf(settings);
  const { stats: old, levels: before } = await loadBoard(settings);
  let next = old;
  const now = Date.now();
  for (const b of blocks) next = updateKeyStats(next, b, layout, now);
  const after = settleLevels(before, next, goal);
  await kvSet(statsKey(settings.layoutId), next);
  await kvSet(levelsKey(settings.layoutId), { goal, levels: after } satisfies SavedLevels);
  return {
    before, after, ups: levelUps(before, after), downs: levelDowns(before, after), statsBefore: old, statsAfter: next,
  };
}

export interface FinishedRun {
  score: RunScore;
  trace: TracePoint[];
  insight: KeyInsight | null;
  board: BoardChange;
  /** Best score for this kind and ref before this run; null on the first. */
  previousBest: number | null;
}

export interface FinishOptions {
  kind: RunKind;
  ref?: string;
  /** Mode ranking; defaults to WPM. */
  rank?: (score: RunScore) => number;
  keepGhost?: boolean;
}

/** Score, store and learn from one or more finished passages. */
export async function finishRun(
  controllers: readonly TypingController[], opts: FinishOptions,
): Promise<FinishedRun> {
  const settings = await getSettings();
  const layout = getLayout(settings.layoutId);
  const blocks = controllers
    .filter((c) => c.keystrokeCount > 0)
    .map((c) => analyzeBlock(c.getKeystrokes(), layout, c.targetText));
  const ref = opts.ref ?? "";

  const parts = blocks.map(scoreRun);
  const score = combine(parts);
  const last = blocks[blocks.length - 1];
  const previousBest = await bestScore(opts.kind, ref);
  const board = await applyToBoard(blocks, settings);

  const id = uuid();
  const row: RunRow = {
    id, kind: opts.kind, ref, at: Date.now(),
    score: opts.rank ? opts.rank(score) : score.wpm,
    wpm: score.wpm, accuracy: score.accuracy, chars: score.chars, activeMs: score.activeMs,
  };
  if (opts.keepGhost && last) row.ghost = ghostTimeline(last);
  await db.runs.put(row);

  // The diagnosis model learns from these too. They share the latest session's
  // index, so extra runs can never inflate "seen across N sessions" (§7.7).
  const sessionIndex = Math.max(1, await db.sessions.filter((s) => s.endedAt !== null).count());
  const obs = blocks.flatMap((b) => extractObservations(b.keystrokes, layout, sessionIndex));
  if (obs.length > 0) await db.observations.put(packObservations(id, sessionIndex, obs));

  return {
    score,
    trace: last ? speedTrace(last) : [],
    insight: last ? slowestKey(last) : null,
    board,
    previousBest,
  };
}

/** Store a run that has no passage to analyse (Reflex, Downpour). */
export async function storeSimpleRun(
  row: Omit<RunRow, "id" | "at" | "ref"> & { ref?: string },
): Promise<number | null> {
  const previous = await bestScore(row.kind, row.ref ?? "");
  await db.runs.put({ ref: "", ...row, id: uuid(), at: Date.now() });
  return previous;
}

function combine(parts: readonly RunScore[]): RunScore {
  const sum = (f: (r: RunScore) => number) => parts.reduce((s, r) => s + f(r), 0);
  const activeMs = sum((r) => r.activeMs);
  const minutes = activeMs / 60_000;
  const chars = sum((r) => r.chars);
  const weighted = (f: (r: RunScore) => number) =>
    activeMs > 0 ? sum((r) => f(r) * r.activeMs) / activeMs : 0;
  const attempts = sum((r) => r.chars + r.errors);
  return {
    wpm: minutes > 0 ? chars / 5 / minutes : 0,
    rawWpm: weighted((r) => r.rawWpm),
    accuracy: parts.length === 1
      ? parts[0]!.accuracy
      : attempts > 0 ? sum((r) => r.accuracy * (r.chars + r.errors)) / attempts : 1,
    consistency: weighted((r) => r.consistency),
    activeMs,
    chars,
    errors: sum((r) => r.errors),
  };
}

/** Best stored score; Reflex ranks by milliseconds, so lower wins there. */
export async function bestScore(kind: RunKind, ref = ""): Promise<number | null> {
  const rows = await db.runs.where("[kind+ref]").equals([kind, ref]).toArray();
  if (rows.length === 0) return null;
  const scores = rows.map((r) => r.score);
  return kind === "reflex" ? Math.min(...scores) : Math.max(...scores);
}

// --- lessons and the curriculum -------------------------------------------

export const loadLessons = async (layoutId: string): Promise<LessonProgress> =>
  (await kvGet<LessonProgress>(lessonsKey(layoutId))) ?? {};

export async function finishLesson(
  lesson: Lesson, result: { accuracy: number; wpm: number }, layoutId: string,
): Promise<LessonProgress> {
  const progress = recordLesson(await loadLessons(layoutId), lesson.id, { ...result, at: Date.now() });
  await kvSet(lessonsKey(layoutId), progress);
  if ((progress[lesson.id]?.marks ?? 0) > 0 && lesson.newKeys.length > 0) {
    const state = await loadCurriculum();
    await saveCurriculumState(unlockLetters(state, lesson.newKeys));
  }
  return progress;
}

/**
 * Curriculum state, with practice restricted to learned letters only for
 * people who chose to learn them. Anyone calibrated has already typed the
 * whole alphabet, so earlier versions' home-row restriction is lifted here.
 */
export async function loadCurriculum(): Promise<CurriculumState> {
  const settings = await getSettings();
  const state = (await getCurriculumState())
    ?? initialCurriculumState(getLayout(settings.layoutId), !settings.beginner);
  if (settings.beginner) return state;
  const freed = leaveFoundations(state);
  if (freed !== state) await saveCurriculumState(freed);
  return freed;
}

/**
 * After a session on the lesson path: once every unlocked letter meets the
 * bar, the next one joins practice (§11.2). Returns it, if one did.
 */
export async function unlockByPractice(settings: AppSettings): Promise<string | null> {
  const state = await loadCurriculum();
  if (state.track !== "foundations") return null;
  const layout = getLayout(settings.layoutId);
  const stats: CharStats[] = Object.entries(await loadKeyStats(settings.layoutId)).map(([char, s]) => ({
    char, accuracy: s.acc, gmIki: Math.exp(s.logIki), n: s.n,
  }));
  if (!canUnlockNext(stats, state.unlockedChars, homeRowBaseline(stats, layout))) return null;
  const next = nextUnlockChar(layout, state.unlockedChars);
  if (next === null) return null;
  await saveCurriculumState(unlockLetters(state, [next]));
  return next;
}

// --- history ---------------------------------------------------------------

/** Local calendar day of a timestamp, as an engine day index. */
export function localDay(ts: number): number {
  const d = new Date(ts);
  return dayIndex(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export async function practiceDays(): Promise<number[]> {
  const [sessions, runs] = await Promise.all([completedSessions(), db.runs.toArray()]);
  return [...new Set([...sessions.map((s) => localDay(s.startedAt)), ...runs.map((r) => localDay(r.at))])];
}

/**
 * Sessions that carry a real speed test, oldest first. Earlier versions wrote
 * the calibration's speed into the same column, but calibration is mostly
 * letter-coverage text and slower than a test, so counting it would show
 * everyone a gain they did not make (§12.2).
 */
export function speedTests(sessions: readonly SessionRow[]): Array<SessionRow & { speedTestWpm: number }> {
  return sessions.filter(
    (s): s is SessionRow & { speedTestWpm: number } => s.mode !== "calibration" && s.speedTestWpm !== null,
  );
}

/** Best current estimate of the user's speed: last test, else calibration. */
export function currentWpm(settings: AppSettings, sessions: readonly SessionRow[]): number | null {
  return speedTests(sessions).at(-1)?.speedTestWpm ?? settings.startWpm;
}

export const lessonPath = (layoutId: string) => buildLessonPath(getLayout(layoutId));
