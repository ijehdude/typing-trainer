import { CONFIG, keyWpm, type KeyLevels, type KeyStats } from "@typing-trainer/engine";
import { LEVEL_NAMES } from "@/components/board";
import { CapLink } from "@/components/ui";
import { keyName, legendOf } from "@/lib/format";

/** Where a key stands and exactly what its next cap takes. */
export function KeyDetail({ char, stats, levels, goal }: { char: string; stats: KeyStats; levels: KeyLevels; goal: number }) {
  const s = stats[char];
  const level = levels[char] ?? 0;
  const wpm = keyWpm(s);
  const bar = level === 0 ? null : CONFIG.mastery.levelBars[level - 1];
  const seen = s?.n ?? 0;

  let next: string;
  if (level === 4) next = `Typed at your goal of ${goal} WPM. Nothing left to earn on this key.`;
  else if (level === 0) next = `${seen} of ${CONFIG.mastery.minObs} clean presses recorded. It gets a cap at ${CONFIG.mastery.minObs}.`;
  else if (seen < CONFIG.mastery.minObsRanked) next = `${seen} clean presses so far. Its speed counts from ${CONFIG.mastery.minObsRanked}.`;
  else next = `${LEVEL_NAMES[level + 1]} takes ${Math.round(bar![0] * 100)}% accuracy and ${Math.round(bar![1] * goal)} WPM.`;

  const lesson = /[0-9]/.test(char) ? "numbers" : /[,.]/.test(char) ? "sentences" : char === "'" ? "quotes" : null;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4" data-testid="key-detail" aria-live="polite">
      <p className="text-4xl font-bold leading-none">{legendOf(char)}</p>
      <p className="min-w-56 flex-1">
        <span className="font-semibold">{LEVEL_NAMES[level]}</span>
        {level > 0 && wpm !== null && <span className="num">: {Math.round(wpm)} WPM, {Math.round(s!.acc * 100)}% accuracy</span>}
        <span className="block text-dim">{next}</span>
      </p>
      {/^[a-z]$/.test(char) ? (
        <CapLink kind="alt" href={`/practice?k=${char}`}>Practise {keyName(char)}</CapLink>
      ) : lesson ? (
        <CapLink kind="alt" href={`/learn/${lesson}`}>Open the lesson</CapLink>
      ) : null}
    </div>
  );
}
