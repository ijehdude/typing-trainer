"use client";

import { useState } from "react";
import Link from "next/link";
import {
  boardSummary, CONFIG, dailyNumber, dailyPassage, nextLesson, suggestGoal, weekProgress,
  type WeekProgress,
} from "@typing-trainer/engine";
import { Board, BoardLegend } from "@/components/board";
import { KeyDetail } from "@/components/key-detail";
import { CapButton, CapLink, Loading, Page } from "@/components/ui";
import { completedSessions, saveSettings, type AppSettings } from "@/lib/db";
import {
  bestScore, currentWpm, goalOf, lessonPath, loadBoard, loadCurriculum, loadLessons, localDay, practiceDays,
} from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

async function load(settings: AppSettings) {
  const now = new Date();
  const daily = dailyNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const [board, sessions, lessons, days, curriculum, dailyBest] = await Promise.all([
    loadBoard(settings), completedSessions(), loadLessons(settings.layoutId), practiceDays(),
    loadCurriculum(), bestScore("daily", String(daily)),
  ]);
  const path = lessonPath(settings.layoutId);
  return {
    ...board,
    wpm: currentWpm(settings, sessions),
    learning: curriculum.track === "foundations",
    lesson: nextLesson(path, lessons, { skipKeys: !settings.beginner }),
    lessonsStarted: Object.keys(lessons).length > 0,
    week: weekProgress(days, localDay(now.getTime())),
    daily: { n: daily, passage: dailyPassage(daily), best: dailyBest },
  };
}

function headline(counts: readonly number[], atGoal: number, goal: number): string {
  const capped = 26 - counts[0]!;
  if (atGoal === 26) return `Every letter is at ${goal} WPM.`;
  if (capped === 0) return "26 bare switches. Time to earn the first cap.";
  if (atGoal === 0) return `${capped} of 26 letters have earned a cap.`;
  return `${atGoal} ${atGoal === 1 ? "letter" : "letters"} at goal speed, ${26 - atGoal} to go.`;
}

export function Home({ settings: initial }: { settings: AppSettings }) {
  const [settings, setSettings] = useState(initial);
  const [data] = useLoad(() => load(settings));
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) return <Loading />;

  const goal = goalOf(settings);
  const { levels } = data;
  const board = boardSummary(levels);
  const { lesson, learning, wpm, week, daily } = data;
  const learnFirst = learning && lesson !== null;
  const reached = wpm !== null && wpm >= goal;

  return (
    <Page>
      <div className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h1 className="display text-[clamp(2.25rem,5vw,3.75rem)]">{headline(board.counts, board.atGoal, goal)}</h1>
          <Journey start={settings.startWpm} wpm={wpm} goal={goal} />
        </div>
        <div>
          {learnFirst ? (
            <>
              <CapLink href={`/learn/${lesson.id}`} size="lg" enter autoFocus testId="start-main">
                {data.lessonsStarted ? "Next lesson" : "First lesson"}
              </CapLink>
              <p className="mt-3 text-dim">{lesson.title}, about 3 minutes</p>
            </>
          ) : (
            <>
              <CapLink href="/session" size="lg" enter autoFocus testId="start-main">Start today&apos;s session</CapLink>
              <p className="mt-3 text-dim">1 minute of practice, then a speed test</p>
            </>
          )}
        </div>
      </div>

      {reached && (
        <div className="mt-8 flex flex-wrap items-center gap-4 rounded-xl bg-raise px-5 py-4" data-testid="goal-reached">
          <p className="mr-auto">
            Your last speed test was {Math.round(wpm)} WPM, past your goal of {goal}. A higher goal raises the bar for every cap.
          </p>
          <CapButton
            kind="alt"
            onClick={() => void saveSettings({ goalWpm: Math.max(goal + 5, suggestGoal(wpm)) }).then(setSettings)}
          >
            Set the goal to {Math.max(goal + 5, suggestGoal(wpm))} WPM
          </CapButton>
        </div>
      )}

      <section className="mt-10" aria-label="Your keyboard">
        <Board
          layoutId={settings.layoutId}
          levels={levels}
          stats={data.stats}
          selected={picked}
          onSelect={(c) => setPicked((p) => (p === c ? null : c))}
        />
        <div className="mt-5 min-h-14">
          {picked ? (
            <KeyDetail char={picked} stats={data.stats} levels={levels} goal={goal} />
          ) : (
            <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
              <BoardLegend goal={goal} counts={board.counts} />
              <p className="text-[0.9375rem] text-dim">Select a key to see its numbers.</p>
            </div>
          )}
        </div>
      </section>

      <div className="mt-14 grid gap-x-14 gap-y-12 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <Week week={week} />
        <ul className="divide-y divide-line border-y border-line">
          {learnFirst ? (
            <Row title="2-minute session" note="1 minute of practice on the letters you know, then a speed test on all of them." href="/session" action="Start" />
          ) : lesson ? (
            <Row title={`Lesson: ${lesson.title}`} note={lesson.blurb} href={`/learn/${lesson.id}`} action="Open" />
          ) : (
            <Row title="All lessons passed" note="Any lesson can be taken again for more marks." href="/learn" action="See them" />
          )}
          <Row
            title={`Daily passage ${daily.n}`}
            note={daily.best !== null
              ? `Your best today is ${Math.round(daily.best)} WPM. Race it again.`
              : `${daily.passage.author}, ${daily.passage.year}. The same lines for everyone today.`}
            href="/daily"
            action={daily.best !== null ? "Race it" : "Type it"}
          />
          <Row title="Play" note="Outrun, Downpour, Flawless and Reflex: four short games set to your own speed." href="/play" action="Choose" />
        </ul>
      </div>
    </Page>
  );
}

function Journey({ start, wpm, goal }: { start: number | null; wpm: number | null; goal: number }) {
  if (wpm === null) return <p className="mt-4 text-lg text-dim">Your speed has not been tested yet. Goal: {goal} WPM.</p>;
  const from = Math.min(start ?? wpm, wpm);
  const p = Math.max(0.02, Math.min(1, (wpm - from) / Math.max(1, goal - from)));
  return (
    <div className="mt-6 max-w-md" data-testid="journey-bar">
      <p className="text-lg">
        <span className="num font-semibold">{Math.round(wpm)} WPM</span>
        <span className="text-dim">{Math.round(wpm) < goal ? `, ${goal - Math.round(wpm)} short of your goal of ${goal}` : `, goal ${goal}`}</span>
      </p>
      <div className="meter mt-2.5" aria-hidden><i style={{ transform: `scaleX(${p})` }} /></div>
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Week({ week }: { week: WeekProgress }) {
  const left = week.needed - week.practised;
  return (
    <section aria-label="This week">
      <h2 className="text-xl font-semibold">
        {left > 0 ? `${left} more ${left === 1 ? "day" : "days"} this week` : "This week counts"}
      </h2>
      <div className="mt-3 flex [--u:2.6rem]" aria-label={`Practised ${week.practised} of ${week.needed} days needed`} role="img">
        {DAYS.map((d, i) => (
          <span key={d} className="key" data-level={week.days[i] ? 4 : 0} aria-hidden>
            <span className="well" style={i === week.today ? { boxShadow: "0 0 0 2px var(--ink)" } : undefined} />
            {!week.days[i] && <span className="bare-legend">{d[0]}</span>}
            <span className="cap"><i>{d[0]}</i></span>
          </span>
        ))}
      </div>
      <p className="mt-3 text-dim">
        {week.streak > 0
          ? `${week.streak} ${week.streak === 1 ? "week" : "weeks"} running with ${CONFIG.progress.daysPerWeek} days or more.`
          : `${CONFIG.progress.daysPerWeek} days make a week. Rest days are part of it.`}
      </p>
    </section>
  );
}

function Row({ title, note, href, action }: { title: string; note: string; href: string; action: string }) {
  return (
    <li className="flex items-center gap-6 py-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold"><Link href={href}>{title}</Link></h2>
        <p className="text-dim">{note}</p>
      </div>
      <CapLink kind="alt" size="sm" href={href}>{action}</CapLink>
    </li>
  );
}
