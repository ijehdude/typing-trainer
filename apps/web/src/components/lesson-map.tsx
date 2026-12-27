"use client";

import Link from "next/link";
import { CHAPTERS, nextLesson, type Lesson, type LessonProgress } from "@typing-trainer/engine";
import { CapLink, Loading, Marks, Page } from "@/components/ui";
import { getSettings } from "@/lib/db";
import { lessonPath, loadLessons } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

async function load() {
  const settings = await getSettings();
  const progress = await loadLessons(settings.layoutId);
  const path = lessonPath(settings.layoutId);
  return { progress, path, next: nextLesson(path, progress, { skipKeys: settings.onboarded && !settings.beginner }) };
}

/** Short legend for a lesson's cap: its letters, or the marks it is about. */
const FACE: Record<string, string> = {
  capitals: "Aa", sentences: ", .", quotes: "' \"", numbers: "123",
  "common-pairs": "th", alternation: "L R", "same-finger": "ed", "row-jumps": "↑ ↓",
  everyday: "abc", stories: "“ ”", email: "@", messages: "hi", code: "{ }",
};

function face(l: Lesson): string {
  if (l.newKeys.length > 3) return l.newKeys.join("").toUpperCase();
  return l.newKeys.length > 0 ? l.newKeys.map((k) => k.toUpperCase()).join(" ") : FACE[l.id] ?? "";
}

export function LessonMap() {
  const [data] = useLoad(load);
  if (!data) return <Loading />;
  const { path, progress, next } = data;
  const passed = path.filter((l) => (progress[l.id]?.marks ?? 0) > 0).length;

  return (
    <Page>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="max-w-2xl">
          <h1 className="display text-5xl">Learn</h1>
          <p className="mt-4 text-lg text-dim">
            {path.length} short lessons, all open. {passed > 0 ? `You have passed ${passed}. ` : ""}
            Marks are for accuracy: 90%, 95% and 98%. Speed comes on its own once your fingers know the way.
          </p>
        </div>
        {next && (
          <div>
            <CapLink href={`/learn/${next.id}`} size="lg" enter autoFocus>{passed > 0 ? "Carry on" : "Start here"}</CapLink>
            <p className="mt-3 text-dim">{next.title}</p>
          </div>
        )}
      </div>

      {CHAPTERS.map((c) => (
        <section key={c.id} className="mt-14 grid gap-x-12 gap-y-5 lg:grid-cols-[16rem_minmax(0,1fr)]" aria-labelledby={`ch-${c.id}`}>
          <div>
            <h2 id={`ch-${c.id}`} className="text-2xl font-bold tracking-tight">{c.title}</h2>
            <p className="mt-2 text-dim">{c.blurb}</p>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-x-3 gap-y-5">
            {path.filter((l) => l.chapter === c.id).map((l) => (
              <LessonCap key={l.id} lesson={l} progress={progress} isNext={next?.id === l.id} />
            ))}
          </ul>
        </section>
      ))}
    </Page>
  );
}

function LessonCap({ lesson, progress, isNext }: { lesson: Lesson; progress: LessonProgress; isNext: boolean }) {
  const marks = progress[lesson.id]?.marks ?? 0;
  return (
    <li>
      <Link href={`/learn/${lesson.id}`} className="lesson-cap" data-level={marks + 1} data-current={isNext ? "1" : undefined}>
        <span className="flex items-start justify-between gap-2">
          <span className="text-2xl font-bold leading-none" aria-hidden>{face(lesson)}</span>
          {marks > 0 && <Marks n={marks} />}
        </span>
        <span className="mt-auto pt-6 text-[0.9375rem] font-medium leading-tight">
          {lesson.newKeys.length > 0 && lesson.newKeys.length <= 3 ? <span className="sr-only">{lesson.title}</span> : lesson.title}
          {lesson.newKeys.length > 0 && lesson.newKeys.length <= 3 && <span aria-hidden>{lesson.newKeys.length === 2 ? "Two" : "Three"} new keys</span>}
          {isNext && <span className="sr-only"> (next)</span>}
        </span>
      </Link>
    </li>
  );
}
