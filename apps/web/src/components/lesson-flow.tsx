"use client";

import { useEffect, useRef, useState } from "react";
import { getLayout } from "@typing-trainer/content";
import {
  CONFIG, keyHint, lessonMarks, lessonSteps, nextLesson, type Lesson, type LessonStep,
} from "@typing-trainer/engine";
import { Board, type BoardHandle } from "@/components/board";
import { RunReport } from "@/components/run-report";
import { RunStage } from "@/components/run-stage";
import { CapButton, CapLink, Loading, Marks, Page, Stage } from "@/components/ui";
import { getSettings } from "@/lib/db";
import { legendOf, listOf, pct1 } from "@/lib/format";
import {
  finishLesson, finishRun, goalOf, lessonPath, loadBoard, type FinishedRun,
} from "@/lib/progress";
import { play } from "@/lib/sound";
import type { TypingController } from "@/lib/typing/controller";
import { useLoad } from "@/lib/use-load";

async function load(id: string) {
  const settings = await getSettings();
  const path = lessonPath(settings.layoutId);
  const lesson = path.find((l) => l.id === id) ?? null;
  return {
    settings, path, lesson,
    levels: (await loadBoard(settings)).levels,
    steps: lesson ? lessonSteps(lesson, Date.now() >>> 0) : [],
  };
}

type Phase =
  | { name: "intro" }
  | { name: "step"; i: number }
  | { name: "between"; i: number }
  | { name: "done"; run: FinishedRun; next: Lesson | null };

export function LessonFlow({ id }: { id: string }) {
  const [data, reload] = useLoad(() => load(id));
  const [phase, setPhase] = useState<Phase>({ name: "intro" });
  const runs = useRef<TypingController[]>([]);
  if (!data) return <Loading />;
  const { settings, lesson, path, steps, levels } = data;

  if (!lesson) {
    return (
      <Page narrow>
        <h1 className="display text-4xl">That lesson does not exist on this layout.</h1>
        <div className="mt-7"><CapLink href="/learn" enter autoFocus>See all lessons</CapLink></div>
      </Page>
    );
  }

  const goal = goalOf(settings);
  const isKeys = lesson.chapter === "keys";

  const finishStep = (i: number) => {
    if (i + 1 < steps.length) {
      setPhase({ name: "between", i: i + 1 });
      return;
    }
    void (async () => {
      const run = await finishRun(runs.current, { kind: "lesson", ref: lesson.id });
      const progress = await finishLesson(lesson, run.score, settings.layoutId);
      setPhase({ name: "done", run, next: nextLesson(path, progress, { skipKeys: !settings.beginner && !isKeys, after: lesson.id }) });
    })();
  };
  const again = () => {
    runs.current = [];
    setPhase({ name: "step", i: 0 });
    reload();
  };

  if (phase.name === "intro") {
    const targets = isKeys ? lesson.newKeys : lesson.focus.filter((f) => f.length === 1);
    return (
      <Page>
        <div className="grid items-center gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <h1 className="display text-5xl">{lesson.title}</h1>
            {isKeys && lesson.newKeys.length <= 3 ? (
              <ul className="mt-6 space-y-3 text-lg">
                {lesson.newKeys.map((k) => (
                  <li key={k}><strong>{legendOf(k)}</strong> <span className="text-dim">{keyHint(k, getLayout(settings.layoutId))}</span></li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 max-w-prose text-lg text-dim">{lesson.blurb}</p>
            )}
            <div className="mt-9">
              <CapButton size="lg" enter autoFocus onClick={() => setPhase({ name: "step", i: 0 })}>Begin</CapButton>
            </div>
            <p className="mt-6 text-[0.9375rem] text-dim">
              {steps.length} steps: {steps.map((s) => s.label.toLowerCase()).join(", ")}.
            </p>
          </div>
          <Board layoutId={settings.layoutId} showAll levels={{}} fingers only={targets.length > 0 ? targets.join("") : undefined} numbers={lesson.id === "numbers"} />
        </div>
      </Page>
    );
  }

  if (phase.name === "between") {
    const step = steps[phase.i]!;
    return (
      <Stage>
        <div className="rise">
          <p className="text-lg text-dim">Step {phase.i + 1} of {steps.length}</p>
          <h1 className="display mt-2 text-5xl">{step.label}</h1>
          <p className="mt-4 max-w-prose text-lg text-dim">{stepNote(lesson, phase.i, steps)}</p>
          <div className="mt-8">
            <CapButton key={phase.i} size="lg" enter arm autoFocus onClick={() => setPhase({ name: "step", i: phase.i })}>Continue</CapButton>
          </div>
        </div>
      </Stage>
    );
  }

  if (phase.name === "step") {
    const step = steps[phase.i]!;
    const last = phase.i === steps.length - 1;
    return (
      <Stage>
        <div className="mb-8">
          <h1 className="text-2xl font-semibold">{step.label}</h1>
          <p className="chrome text-dim">{lesson.title}, step {phase.i + 1} of {steps.length}</p>
        </div>
        {step.kind === "meet" ? (
          <Meet prompts={step.prompts} layoutId={settings.layoutId} allowed={lesson.allowed ?? ""} onDone={() => finishStep(phase.i)} />
        ) : (
          <RunStage
            key={phase.i}
            text={step.text}
            layoutId={settings.layoutId}
            visibility={isKeys && last ? "keyboard_faded" : "keyboard_visible"}
            board={isKeys && !last ? "guide" : "echo"}
            levels={levels}
            showAll
            fingers={isKeys}
            only={isKeys ? lesson.allowed ?? undefined : undefined}
            live={settings.showHud}
            onEnd={(c) => {
              runs.current.push(c);
              finishStep(phase.i);
            }}
          />
        )}
      </Stage>
    );
  }

  const { run, next } = phase;
  const marks = lessonMarks(run.score.accuracy);
  const bars = CONFIG.lessons.markAccuracy;
  const need = marks < 3 ? `${Math.round(bars[marks]! * 100)}% earns ${marks === 0 ? "the first mark" : marks === 1 ? "the second" : "the third"}.` : "That is every mark for this lesson.";
  return (
    <RunReport
      testId="lesson-report"
      title={lesson.title}
      big={pct1(run.score.accuracy).replace("%", "")}
      unit="% accurate"
      line={need}
      stats={[
        { value: String(Math.round(run.score.wpm)), unit: "WPM", label: "speed" },
        { value: String(run.score.errors), label: run.score.errors === 1 ? "error" : "errors" },
      ]}
      badge={<span className="text-3xl"><Marks n={marks} /></span>}
      board={run.board}
      insight={marks === 3 ? null : run.insight}
      layoutId={settings.layoutId}
      goal={goal}
      actions={
        <>
          {marks > 0 && next && next.id !== lesson.id ? (
            <>
              <CapLink href={`/learn/${next.id}`} size="lg" enter autoFocus>Next: {next.title}</CapLink>
              <CapButton kind="alt" onClick={again}>Again</CapButton>
            </>
          ) : (
            <CapButton size="lg" enter arm autoFocus onClick={again}>Again</CapButton>
          )}
          <CapLink href="/learn" kind="alt">All lessons</CapLink>
        </>
      }
    />
  );
}

function stepNote(lesson: Lesson, i: number, steps: readonly LessonStep[]): string {
  const step = steps[i]!;
  if (lesson.chapter === "keys") {
    const keys = listOf(lesson.newKeys.map(legendOf));
    return i === steps.length - 1
      ? "The board fades now. Trust your fingers, and look at the words instead."
      : `Real words, each with ${lesson.newKeys.length > 3 ? "the new keys" : keys} in them. The next key lights up if you need it.`;
  }
  if (step.label === "In sentences") return "The same movements, now inside whole sentences.";
  return "New text, a little longer. Keep the same accuracy and let the speed follow.";
}

/** Meet the keys: one lights up, you press it. No text to read yet. */
function Meet({ prompts, layoutId, allowed, onDone }: {
  prompts: readonly string[];
  layoutId: string;
  allowed: string;
  onDone: () => void;
}) {
  const board = useRef<BoardHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [away, setAway] = useState(false);
  const want = prompts[at];

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    board.current?.next(want ?? null);
  }, [want]);

  return (
    <div
      ref={root}
      tabIndex={0}
      role="application"
      aria-label="Press the key that is named. Press Escape then Tab to leave."
      className="keyarea"
      data-testid="meet"
      data-want={want}
      onFocus={() => setAway(false)}
      onBlur={() => setAway(true)}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.repeat || want === undefined) return;
        e.preventDefault();
        const ok = e.key.toLowerCase() === want;
        play(ok ? "key" : "miss");
        board.current?.press(e.code, ok);
        if (!ok) return;
        if (at + 1 === prompts.length) onDone();
        else setAt(at + 1);
      }}
    >
      <div className="flex min-h-40 items-center gap-7" aria-live="assertive">
        {want !== undefined && (
          <>
            <span key={at} className="big-cap" aria-label={`Press ${legendOf(want)}`}><i>{legendOf(want)}</i></span>
            <p className="text-xl">
              {away ? "Click here to carry on" : keyHint(want, getLayout(layoutId))}
              <span className="num block text-dim">{prompts.length - at} to go</span>
            </p>
          </>
        )}
      </div>
      <div className="mx-auto mt-8 max-w-3xl">
        <Board ref={board} layoutId={layoutId} showAll fingers only={allowed} numbers={false} />
      </div>
    </div>
  );
}
