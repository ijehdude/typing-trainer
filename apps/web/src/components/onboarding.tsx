"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getLayout, LAYOUTS } from "@typing-trainer/content";
import { analyzeBlock, buildCalibrationText, CONFIG, keyWpm, type AnalyzedBlock, type KeyStats } from "@typing-trainer/engine";
import { SoundPicker } from "@/components/look";
import { RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { CapButton, CapLink, Page, Stage } from "@/components/ui";
import { capture } from "@/lib/analytics";
import { detectLayout, finishCalibration, startAsBeginner, type FirstDiagnosis } from "@/lib/calibrate";
import type { AppSettings } from "@/lib/db";
import { legendOf, pct1 } from "@/lib/format";
import { PROFILES } from "@/lib/profiles";
import type { TypingController } from "@/lib/typing/controller";

/**
 * Onboarding (PRD §18.2): three questions → 90 seconds of typing in three
 * parts → the first diagnosis → straight into a session. People who are still
 * looking for the keys skip the measuring and go to the lessons. No account,
 * ever, in this flow.
 */

type Step =
  | { name: "welcome" }
  | { name: "calibrate"; part: number }
  | { name: "analyzing" }
  | { name: "diagnosis"; result: FirstDiagnosis };

const PARTS = [
  { title: "Ordinary sentences", note: "Type the way you normally do. There is nothing to win here." },
  { title: "Words with every letter", note: "An odd mix of words, chosen so that J, Q, X and Z get their turn." },
  { title: "Capitals, digits and punctuation", note: "The last 30 seconds. Slower is expected." },
] as const;

/** Deterministic (seeded); safe to build once at module scope. */
const CALIBRATION = buildCalibrationText(getLayout("qwerty-us"), 20260826);

export function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "welcome" });
  const [touch, setTouch] = useState(true);
  const [profile, setProfile] = useState<AppSettings["typingProfile"]>("writer");
  const [layoutId, setLayoutId] = useState("qwerty-us");
  const [detected, setDetected] = useState(false);
  const blocks = useRef<AnalyzedBlock[]>([]);

  useEffect(() => {
    let live = true;
    void detectLayout().then((id) => {
      if (!live || !id) return;
      setLayoutId(id);
      setDetected(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const choice = { layoutId, typingProfile: profile };

  const finishPart = (part: number, controller: TypingController) => {
    blocks.current.push(analyzeBlock(controller.getKeystrokes(), getLayout(layoutId), controller.targetText));
    if (part + 1 < PARTS.length) {
      setStep({ name: "calibrate", part: part + 1 });
      return;
    }
    setStep({ name: "analyzing" });
    finishCalibration(blocks.current, choice).then(
      (result) => {
        setStep({ name: "diagnosis", result });
        void capture("onboarding_completed", { wpm: Math.round(result.wpm), profile, layoutId });
      },
      (err: unknown) => setStep(() => { throw err; }),
    );
  };

  if (step.name === "welcome") {
    return (
      <Page narrow>
        <h1 className="display text-5xl">How do you type today?</h1>
        <form
          className="mt-9 space-y-10"
          onSubmit={(e) => {
            e.preventDefault();
            if (touch) {
              setStep({ name: "calibrate", part: 0 });
              return;
            }
            void startAsBeginner(choice).then(() => {
              void capture("onboarding_completed", { wpm: null, profile, layoutId });
              router.push("/learn/keys-1");
            });
          }}
        >
          <fieldset>
            <legend className="sr-only">How do you type today?</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <BigChoice checked={touch} onChange={() => setTouch(true)} title="I can type" note="90 seconds of typing, then a diagnosis of what slows you down." />
              <BigChoice checked={!touch} onChange={() => setTouch(false)} title="I look at the keys" note="Start with lessons, two letters at a time, in real words." />
            </div>
          </fieldset>
          <fieldset>
            <legend className="font-semibold">What do you type most?</legend>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {PROFILES.map((p) => (
                <label key={p.id} className="choice">
                  <input type="radio" name="profile" checked={profile === p.id} onChange={() => setProfile(p.id)} />
                  <span>{p.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <SoundPicker name="onboarding-sound" />
          <label className="block max-w-xs">
            <span className="font-semibold">Keyboard layout{detected ? ", detected" : ""}</span>
            <select className="field mt-2" value={layoutId} onChange={(e) => setLayoutId(e.target.value)}>
              {Object.values(LAYOUTS).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          <CapButton type="submit" size="lg">{touch ? "Start the 90 seconds" : "Start the first lesson"}</CapButton>
        </form>
      </Page>
    );
  }

  if (step.name === "calibrate") {
    const part = PARTS[step.part]!;
    return (
      <Stage>
        <div className="mb-8">
          <h1 className="text-2xl font-semibold">{part.title}</h1>
          <p className="chrome text-dim">Part {step.part + 1} of {PARTS.length}, 30 seconds. {part.note}</p>
        </div>
        <RunStage
          key={step.part}
          text={CALIBRATION.parts[step.part]!}
          layoutId={layoutId}
          budgetMs={CONFIG.calibration.partSeconds * 1000}
          onEnd={(c) => finishPart(step.part, c)}
        />
      </Stage>
    );
  }

  if (step.name === "analyzing") {
    return <Stage><p className="text-lg text-dim" role="status">Reading 90 seconds of keystrokes</p></Stage>;
  }

  const { result } = step;
  // The first line repeats the headline numbers.
  const findings = result.message.split("\n").slice(1).join("\n");
  return (
    <RunReport
      testId="first-diagnosis"
      title="Your first diagnosis"
      big={String(Math.round(result.wpm))}
      unit="WPM"
      line={`Goal set to ${result.goal} WPM. You can change it any time.`}
      stats={[{ value: pct1(result.accuracy), label: "accuracy" }]}
      aside={<LetterSpeeds stats={result.board.statsAfter} goal={result.goal} />}
      board={result.board}
      layoutId={layoutId}
      goal={result.goal}
      actions={
        <>
          <CapLink href="/session" size="lg" enter autoFocus>Start the first session</CapLink>
          <CapLink href="/" kind="alt">See my keyboard</CapLink>
        </>
      }
    >
      {findings && <p className="max-w-prose whitespace-pre-line text-lg">{findings}</p>}
    </RunReport>
  );
}

/** The two ends of the alphabet, measured: what is fast already and what is not. */
function LetterSpeeds({ stats, goal }: { stats: KeyStats; goal: number }) {
  const measured = Object.entries(stats)
    .filter(([c, s]) => /^[a-z]$/.test(c) && s.n >= CONFIG.mastery.minObs)
    .map(([c, s]) => ({ c, wpm: keyWpm(s)! }))
    .sort((a, b) => b.wpm - a.wpm);
  if (measured.length < 8) return null;
  const top = Math.max(goal, measured[0]!.wpm);
  const rows = (title: string, items: typeof measured) => (
    <tbody>
      <tr><th colSpan={3} scope="rowgroup" className="pb-1.5 pt-4 text-left font-medium text-dim">{title}</th></tr>
      {items.map(({ c, wpm }) => (
        <tr key={c}>
          <th scope="row" className="py-1.5 pr-4 text-left text-lg font-bold">{legendOf(c)}</th>
          <td className="w-full py-1.5"><div className="meter" aria-hidden><i style={{ transform: `scaleX(${wpm / top})` }} /></div></td>
          <td className="num whitespace-nowrap py-1.5 pl-5 text-right">{Math.round(wpm)} WPM</td>
        </tr>
      ))}
    </tbody>
  );
  return (
    <table className="w-full" data-testid="letter-speeds">
      <caption className="sr-only">Your fastest and slowest letters</caption>
      {rows("Fastest letters", measured.slice(0, 3))}
      {rows("Slowest letters", measured.slice(-3).reverse())}
    </table>
  );
}

function BigChoice({ checked, onChange, title, note }: { checked: boolean; onChange: () => void; title: string; note: string }) {
  return (
    <label className="choice">
      <input type="radio" name="level" checked={checked} onChange={onChange} />
      <span className="h-full !px-5 !py-4">
        <span className="block text-xl font-bold">{title}</span>
        <span className="mt-1 block">{note}</span>
      </span>
    </label>
  );
}
