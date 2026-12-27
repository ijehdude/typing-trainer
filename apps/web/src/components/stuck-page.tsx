"use client";

import { useRouter } from "next/navigation";
import { whyAmIStuck, type DiagnosisSnapshot, type StuckReport } from "@typing-trainer/engine";
import { CapButton, CapLink, Loading, Page } from "@/components/ui";
import { completedSessions, kvGet, kvSet } from "@/lib/db";
import { speedTests } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

async function load(): Promise<{ report: StuckReport | null }> {
  const [snapshot, sessions] = await Promise.all([kvGet<DiagnosisSnapshot>("lastSnapshot"), completedSessions()]);
  const history = speedTests(sessions).map((s) => ({ endedAt: s.endedAt ?? s.startedAt, wpm: s.speedTestWpm }));
  if (!snapshot || history.length === 0) return { report: null };
  const weekAgo = Date.now() - 7 * 86_400_000;
  return {
    report: whyAmIStuck({ snapshot, history, sessionsLast7Days: sessions.filter((s) => s.startedAt > weekAgo).length }),
  };
}

/** "Why am I stuck?" (PRD §14.3): a diagnosis you can act on with one click. */
export function Stuck() {
  const router = useRouter();
  const [data] = useLoad(load);
  if (!data) return <Loading />;
  const { report } = data;

  if (!report) {
    return (
      <Page narrow>
        <h1 className="display text-5xl">Too early to say.</h1>
        <p className="mt-5 max-w-prose text-lg text-dim">A diagnosis needs at least 1 session with a speed test. It takes 2 minutes.</p>
        <div className="mt-8"><CapLink href="/session" size="lg" enter autoFocus>Start a session</CapLink></div>
      </Page>
    );
  }

  const top = report.causes[0];
  return (
    <Page narrow>
      <div data-testid="stuck-report">
        <h1 className="display text-5xl">Why you are at {Math.round(report.currentWpm)} WPM</h1>
        {!report.plateau.plateaued && report.plateau.n >= 5 && (
          <p className="mt-5 text-lg text-dim">
            You are not on a plateau: you gain about {report.plateau.slopePerSession.toFixed(1)} WPM per session.
          </p>
        )}
        {top ? (
          <>
            <p className="mt-7 text-2xl font-semibold">{top.headline}</p>
            <p className="mt-3 max-w-prose text-lg text-dim">{top.detail}</p>
            <p className="num mt-3 text-lg">Estimated cost: {top.estWpmCost.toFixed(1)} WPM</p>
            <section className="mt-9 rounded-xl bg-raise p-6">
              <h2 className="text-xl font-semibold">What to do</h2>
              <p className="mt-2 max-w-prose">{top.prescription.note}</p>
              <p className="mt-1 text-dim">
                It becomes the practice minute in your next {top.prescription.sessions} sessions.
              </p>
              <div className="mt-6">
                <CapButton
                  enter
                  autoFocus
                  testId="start-plan"
                  onClick={() => {
                    void kvSet("activePlan", {
                      prescription: top.prescription, sessionsLeft: top.prescription.sessions, startedAt: Date.now(),
                    }).then(() => router.push("/session"));
                  }}
                >
                  Start this plan
                </CapButton>
              </div>
            </section>
            {report.causes.length > 1 && (
              <section className="mt-10">
                <h2 className="text-xl font-semibold">Also in play</h2>
                <ul className="mt-3 divide-y divide-line border-y border-line">
                  {report.causes.slice(1, 4).map((c) => (
                    <li key={c.id} className="flex items-baseline justify-between gap-6 py-3">
                      <span>{c.headline}</span>
                      <span className="num whitespace-nowrap text-dim">{c.estWpmCost.toFixed(1)} WPM</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : (
          <>
            <p className="mt-6 max-w-prose text-lg text-dim">Nothing stands out from the data yet. 2 or 3 more sessions will sharpen the picture.</p>
            <div className="mt-8"><CapLink href="/session" size="lg" enter autoFocus>Start a session</CapLink></div>
          </>
        )}
      </div>
    </Page>
  );
}
