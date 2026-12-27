import { CONFIG, weakestKeys } from "@typing-trainer/engine";
import { completedSessions, getSettings, type RunKind } from "./db";
import { bestScore, currentWpm, goalOf, loadBoard, loadCurriculum } from "./progress";

/** What every game needs to fit itself to the person playing. */
export async function loadGame(kind: RunKind) {
  const settings = await getSettings();
  const [sessions, { stats, levels }, curriculum, best] = await Promise.all([
    completedSessions(), loadBoard(settings), loadCurriculum(), bestScore(kind),
  ]);
  const goal = goalOf(settings);
  const letters = curriculum.track === "foundations"
    ? curriculum.unlockedChars.replace(/[^a-z]/g, "")
    : "abcdefghijklmnopqrstuvwxyz";
  return {
    settings, levels, goal, best, letters,
    wpm: Math.max(10, currentWpm(settings, sessions) ?? CONFIG.arcade.defaultWpm),
    weak: weakestKeys(stats, goal, 6, { among: letters }),
    seed: Date.now() >>> 0,
  };
}
