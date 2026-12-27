import {
  CONFIG, configHash, ENGINE_VERSION, firstDiagnosisMessage, generate, SCORE_VERSION, suggestGoal,
  transitionFrequencies, type AnalyzedBlock,
} from "@typing-trainer/engine";
import { getLayout, POPULATION_PRIOR } from "@typing-trainer/content";
import { runSessionAnalysis } from "./analysis-client";
import { db, kvSet, packObservations, saveSettings, uuid, type AppSettings } from "./db";
import { applyToBoard, type BoardChange } from "./progress";

export interface FirstDiagnosis {
  wpm: number;
  accuracy: number;
  goal: number;
  message: string;
  board: BoardChange;
}

/**
 * Turn the calibration into a first diagnosis and store it as session 1
 * (offline-first, no account). It carries no speed test: calibration text is
 * built for letter coverage, so its speed is a starting estimate and never a
 * point on the trend (§12.2).
 */
export async function finishCalibration(
  blocks: readonly AnalyzedBlock[],
  choice: Pick<AppSettings, "layoutId" | "typingProfile">,
): Promise<FirstDiagnosis> {
  const layout = getLayout(choice.layoutId);
  const ref = generate({ stage: 5, targets: [], length: 4000, profile: choice.typingProfile, seed: 12345, difficulty: 0.5 });
  const result = await runSessionAnalysis({
    blocks: [...blocks],
    layout,
    sessionId: 1,
    corpusFreqs: transitionFrequencies(ref.text, layout),
    prior: POPULATION_PRIOR,
  });
  const snap = result.snapshot;
  const m = snap.sessionMetrics;

  // One session cannot clear the medium-confidence bar (§7.7), so the
  // strongest candidate is shown hedged, next to transitions we did measure.
  const top = result.belowBar[0] ?? null;
  const message = firstDiagnosisMessage({
    wpm: m.wpmNet,
    accuracy: m.accuracy,
    slowTransitions: snap.bottlenecks.patterns.slice(0, 3).map((p) => p.pattern),
    estTopCostWpm: top ? top.estWpmCost : null,
    topCostLabel: top ? top.label : null,
  });

  const id = uuid();
  const activeMs = blocks.reduce((s, b) => s + b.activeMs, 0);
  await db.sessions.put({
    id, startedAt: Date.now() - activeMs, endedAt: Date.now(),
    mode: "calibration", plannedMinutes: 2,
    engineVersion: ENGINE_VERSION, scoreVersion: SCORE_VERSION, configHash: configHash(),
    layoutId: choice.layoutId,
    wpmNet: m.wpmNet, wpmRaw: m.wpmRaw, accuracy: m.accuracy, consistency: m.consistency,
    rhythm: m.rhythm, keystrokes: m.keystrokes, errors: m.errors, corrections: m.corrections,
    activeMs, speedTestWpm: null, snapshot: snap, synced: 0,
  });
  await db.observations.put(packObservations(id, 1, result.observations));
  await kvSet("lastSnapshot", snap);
  await kvSet("belowBar", result.belowBar);

  const goal = suggestGoal(m.wpmNet);
  const settings = await saveSettings({
    ...choice, onboarded: true, beginner: false, startWpm: Math.round(m.wpmNet), goalWpm: goal,
  });
  const board = await applyToBoard(blocks, settings);
  return { wpm: m.wpmNet, accuracy: m.accuracy, goal, message, board };
}

/** The lesson path: nothing measured yet, letters unlock lesson by lesson. */
export async function startAsBeginner(choice: Pick<AppSettings, "layoutId" | "typingProfile">): Promise<void> {
  await saveSettings({
    ...choice, onboarded: true, beginner: true, startWpm: null, goalWpm: CONFIG.mastery.beginnerGoalWpm,
  });
}

/** Best guess at the layout (§6.5), or null where the browser will not say. */
export async function detectLayout(): Promise<string | null> {
  const nav = navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } };
  try {
    const map = await nav.keyboard?.getLayoutMap();
    if (!map) return null;
    if (map.get("KeyQ") === "'") return "dvorak";
    if (map.get("KeyT") === "b" && map.get("KeyE") === "f") return "colemak-dh";
    if (map.get("KeyE") === "f") return "colemak";
    if (map.get("KeyQ") === "q") return map.get("Backslash") === "#" ? "qwerty-uk" : "qwerty-us";
    return null;
  } catch {
    return null;
  }
}
