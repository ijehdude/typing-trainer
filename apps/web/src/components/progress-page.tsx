"use client";

import { useState } from "react";
import {
  boardSummary, milestones, type DiagnosisSnapshot, type Milestone,
} from "@typing-trainer/engine";
import { Board, BoardLegend } from "@/components/board";
import { KeyDetail } from "@/components/key-detail";
import { LineChart } from "@/components/line-chart";
import { SkillBars } from "@/components/skill-bars";
import { CapLink, Loading, Page, Stat } from "@/components/ui";
import { completedSessions, db, getSettings, kvGet } from "@/lib/db";
import { pct1, wpm1 } from "@/lib/format";
import { goalOf, lessonPath, loadBoard, loadLessons, speedTests } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

const DAY = 86_400_000;

async function load() {
  const settings = await getSettings();
  const [sessions, snapshot, { stats, levels }, lessons, runs] = await Promise.all([
    completedSessions(), kvGet<DiagnosisSnapshot>("lastSnapshot"), loadBoard(settings),
    loadLessons(settings.layoutId), db.runs.toArray(),
  ]);
  const goal = goalOf(settings);
  const tests = speedTests(sessions);
  const month = tests.filter((s) => s.startedAt > Date.now() - 30 * DAY);
  const keyLessons = lessonPath(settings.layoutId).filter((l) => l.chapter === "keys");
  const chars = sessions.reduce((a, s) => a + (s.keystrokes ?? 0), 0) + runs.reduce((a, r) => a + r.chars, 0);
  const flawless = Math.max(0, ...runs.filter((r) => r.kind === "flawless").map((r) => r.score));
  return {
    settings, goal, levels, stats, tests, sessions, snapshot, chars,
    average: month.length > 0 ? month.reduce((a, s) => a + s.speedTestWpm, 0) / month.length : null,
    minutes: (sessions.reduce((a, s) => a + (s.activeMs ?? 0), 0) + runs.reduce((a, r) => a + r.activeMs, 0)) / 60_000,
    milestones: milestones({
      board: boardSummary(levels),
      // Accuracy of the test itself; older sessions only stored the session's.
      tests: tests.map((s) => ({ wpm: s.speedTestWpm, accuracy: s.speedTestAccuracy ?? s.accuracy ?? 0 })),
      charsTyped: chars,
      bestFlawless: flawless,
      keyLessonsDone: keyLessons.filter((l) => (lessons[l.id]?.marks ?? 0) > 0).length,
      keyLessonsTotal: keyLessons.length,
    }),
  };
}

const date = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function Progress() {
  const [data] = useLoad(load);
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) return <Loading />;
  const { tests, snapshot, goal, levels, stats, settings } = data;

  if (data.chars === 0) {
    return (
      <Page narrow>
        <h1 className="display text-5xl">Nothing measured yet.</h1>
        <p className="mt-5 max-w-prose text-lg text-dim">Your speed, your keyboard and your milestones appear here after the first 2-minute session.</p>
        <div className="mt-8"><CapLink href={settings.onboarded ? "/session" : "/onboarding"} size="lg" enter autoFocus>Start</CapLink></div>
      </Page>
    );
  }

  const last = tests.at(-1);
  const best = tests.reduce<number | null>((m, s) => (m === null ? s.speedTestWpm : Math.max(m, s.speedTestWpm)), null);
  const { findings, tradeoff } = snapshot ?? { findings: [], tradeoff: null };

  return (
    <Page>
      <h1 className="text-lg font-medium text-dim">Progress</h1>
      <div className="mt-3 grid items-end gap-x-14 gap-y-10 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          <p className="display num text-[clamp(4.5rem,11vw,8rem)] leading-[0.85]" data-testid="current-speed">
            {last ? Math.round(last.speedTestWpm) : settings.startWpm ?? "–"}
            <span className="ml-3 text-3xl tracking-normal text-dim">WPM</span>
          </p>
          <p className="mt-4 text-lg text-dim">
            {last ? "on your last speed test" : settings.startWpm !== null ? "estimated at set-up, not tested yet" : "not tested yet"}
          </p>
          <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-5">
            {best !== null && <Stat value={wpm1(best)} unit="WPM" label="best test" />}
            {data.average !== null && <Stat value={wpm1(data.average)} unit="WPM" label="30-day average" />}
            <Stat value={String(goal)} unit="WPM" label="goal" />
          </dl>
        </div>
        <div className="min-w-0">
          {tests.length >= 2 ? (
            <LineChart
              label="Speed test results over time"
              unit="WPM"
              dots={tests.length <= 40}
              target={{ y: goal, label: `goal ${goal}` }}
              xStart={date(tests[0]!.startedAt)}
              xEnd={date(last!.startedAt)}
              height={240}
              points={tests.map((s, i) => ({ x: i, y: s.speedTestWpm, tip: date(s.startedAt) }))}
            />
          ) : (
            <p className="max-w-sm text-lg text-dim">
              {tests.length === 1 ? "One speed test so far. The second one starts the line." : "Each session ends in a speed test. Two of them start a line here."}
            </p>
          )}
        </div>
      </div>

      <section className="mt-16" aria-labelledby="p-board">
        <h2 id="p-board" className="mb-5 text-2xl font-bold tracking-tight">Your keyboard</h2>
        <Board layoutId={settings.layoutId} levels={levels} stats={stats} selected={picked} onSelect={(c) => setPicked((p) => (p === c ? null : c))} />
        <div className="mt-5 min-h-14">
          {picked ? <KeyDetail char={picked} stats={stats} levels={levels} goal={goal} /> : <BoardLegend goal={goal} counts={boardSummary(levels).counts} />}
        </div>
      </section>

      {snapshot && (
        <div className="mt-16 grid gap-x-16 gap-y-14 lg:grid-cols-2">
          <section aria-labelledby="p-cost">
            <h2 id="p-cost" className="text-2xl font-bold tracking-tight">What is costing you speed</h2>
            {findings.length === 0 ? (
              <p className="mt-4 text-dim">Nothing confirmed yet. A finding needs evidence from 2 sessions before it is shown.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line border-y border-line" data-testid="bottlenecks">
                {findings.slice(0, 4).map((f) => (
                  <li key={f.cause} className="py-3">
                    <p className="flex items-baseline justify-between gap-6">
                      <span className="font-medium">{f.label}</span>
                      <span className="num whitespace-nowrap">{f.estWpmCost.toFixed(1)} WPM</span>
                    </p>
                    <div className="meter mt-2" aria-hidden><i style={{ transform: `scaleX(${Math.min(1, f.estWpmCost / Math.max(8, findings[0]!.estWpmCost))})`, background: "var(--err)" }} /></div>
                  </li>
                ))}
              </ul>
            )}
            {tradeoff && tradeoff.vControl > 0 && (
              <p className="mt-5">
                You hold 97% accuracy up to about <strong className="num">{Math.round(tradeoff.vControl)} WPM</strong>. Above{" "}
                <strong className="num">{Math.round(tradeoff.vCollapse)} WPM</strong>, errors cost more than the speed gains.
              </p>
            )}
            <div className="mt-6"><CapLink href="/stuck" kind="alt">Why am I stuck?</CapLink></div>
          </section>
          <section aria-labelledby="p-skill">
            <h2 id="p-skill" className="mb-4 text-2xl font-bold tracking-tight">Skill profile</h2>
            <SkillBars profile={snapshot.skillProfile} />
          </section>
        </div>
      )}

      <Milestones items={data.milestones} />

      <section className="mt-16" aria-labelledby="p-history">
        <h2 id="p-history" className="text-2xl font-bold tracking-tight">Sessions</h2>
        <p className="mt-2 text-dim">
          <span className="num">{data.chars.toLocaleString()}</span> characters in <span className="num">{Math.max(1, Math.round(data.minutes))}</span> minutes of typing, games and lessons included.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="num w-full min-w-[30rem] text-left">
            <thead className="text-dim">
              <tr>
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Kind</th>
                <th className="py-2 pr-4 text-right font-medium">Speed test</th>
                <th className="py-2 text-right font-medium">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {data.sessions.slice(-12).reverse().map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="py-2 pr-4">{date(s.startedAt)}</td>
                  <td className="py-2 pr-4">{s.mode === "calibration" ? "Set-up" : "Session"}</td>
                  <td className="py-2 pr-4 text-right">{s.mode !== "calibration" && s.speedTestWpm !== null ? `${wpm1(s.speedTestWpm)} WPM` : "none"}</td>
                  <td className="py-2 text-right">{s.accuracy !== null ? pct1(s.accuracy) : "none"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Page>
  );
}

const GROUPS: ReadonlyArray<{ id: Milestone["group"]; name: string }> = [
  { id: "speed", name: "Speed" }, { id: "keyboard", name: "Keyboard" },
  { id: "volume", name: "Distance" }, { id: "precision", name: "Precision" },
];

/** Reached ones, plus the next in each group. The rest would only be a wall. */
function Milestones({ items }: { items: readonly Milestone[] }) {
  return (
    <section className="mt-16" aria-labelledby="p-miles">
      <h2 id="p-miles" className="text-2xl font-bold tracking-tight">Milestones</h2>
      <div className="mt-5 grid gap-x-12 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
        {GROUPS.map((g) => {
          const mine = items.filter((m) => m.group === g.id);
          const next = g.id === "keyboard" ? mine.filter((m) => !m.done) : mine.filter((m) => !m.done).slice(0, 1);
          return (
            <div key={g.id}>
              <h3 className="font-semibold">{g.name}</h3>
              <ul className="mt-3 space-y-3.5">
                {mine.filter((m) => m.done).map((m) => (
                  <li key={m.id} className="flex items-start gap-2.5"><Dot on />{m.label}</li>
                ))}
                {next.map((m) => (
                  <li key={m.id} className="flex items-start gap-2.5">
                    <Dot />
                    <span className="flex-1 text-dim">
                      {m.label}, {Math.floor(m.progress * 100)}% there
                      <span className="meter mt-1.5 block" aria-hidden><i style={{ transform: `scaleX(${m.progress})` }} /></span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Dot({ on = false }: { on?: boolean }) {
  return (
    <span
      role="img"
      aria-label={on ? "Reached" : "Not reached yet"}
      className="mt-1 h-4 w-4 shrink-0 rounded-[4px]"
      style={on ? { background: "var(--c4)", boxShadow: "0 2px 0 var(--s4)" } : { background: "var(--well)", boxShadow: "inset 0 0 0 2px var(--stem)" }}
    />
  );
}
