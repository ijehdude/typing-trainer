"use client";

import Link from "next/link";
import { dailyNumber, dailyPassage } from "@typing-trainer/engine";
import { CapLink, Loading, Page } from "@/components/ui";
import { bestScore } from "@/lib/progress";
import { useLoad } from "@/lib/use-load";

async function load() {
  const now = new Date();
  const day = dailyNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const [outrun, downpour, flawless, reflex, daily] = await Promise.all([
    bestScore("outrun"), bestScore("downpour"), bestScore("flawless"), bestScore("reflex"), bestScore("daily", String(day)),
  ]);
  return { outrun, downpour, flawless, reflex, daily, day, passage: dailyPassage(day) };
}

const n = (x: number) => Math.round(x).toLocaleString("en-US");

/** Four games, one skill each. The pictures are drawn from the games. */
export function PlayHub() {
  const [best] = useLoad(load);
  if (!best) return <Loading />;
  return (
    <Page>
      <h1 className="display text-5xl">Play</h1>
      <p className="mt-4 max-w-2xl text-lg text-dim">
        Four games, each training one skill. They start from your own measured speed, so nobody is too slow or too fast to play.
      </p>
      <div className="mt-12 grid gap-x-12 gap-y-14 md:grid-cols-2">
        <Game
          id="outrun" name="Outrun" skill="Holding your speed"
          note="A second caret chases yours through a passage and never stops speeding up."
          best={best.outrun !== null ? `Best: ${n(best.outrun)} characters` : null}
        >
          <span className="scene-text"><s>the tide went out </s><i className="scene-chaser" />slowly, un<i className="scene-caret" /><u>covering a long</u></span>
        </Game>
        <Game
          id="downpour" name="Downpour" skill="Reading ahead"
          note="Words fall. Clear them before they land, and keep the combo alive."
          best={best.downpour !== null ? `Best: ${n(best.downpour)} points` : null}
        >
          <span className="scene-drop" style={{ left: "8%", top: "56%" }}><b>har</b>bour</span>
          <span className="scene-drop" style={{ left: "44%", top: "14%" }}>window</span>
          <span className="scene-drop" style={{ left: "70%", top: "42%" }}>quiet</span>
        </Game>
        <Game
          id="flawless" name="Flawless" skill="Accuracy"
          note="One wrong key ends the run. The text gets harder the further you go."
          best={best.flawless !== null ? `Best: ${n(best.flawless)} clean characters` : null}
        >
          <span className="scene-caps">
            {["S", "T", "E", "A", "D"].map((c) => <i key={c} className="scene-cap">{c}</i>)}
            <i className="scene-cap scene-miss">U</i>
          </span>
        </Game>
        <Game
          id="reflex" name="Reflex" skill="Knowing where keys are"
          note="One letter at a time on a blank board, timed to the millisecond."
          best={best.reflex !== null ? `Best: ${n(best.reflex)} ms` : null}
        >
          <span className="scene-caps">
            <i className="scene-cap scene-lit">K</i>
            {[0, 1, 2, 3, 4].map((i) => <i key={i} className="scene-cap scene-blank" />)}
          </span>
        </Game>
      </div>
      <section className="mt-16 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-line pt-8" aria-labelledby="daily">
        <div className="min-w-64 flex-1">
          <h2 id="daily" className="text-2xl font-bold tracking-tight"><Link href="/daily">Daily passage {best.day}</Link></h2>
          <p className="mt-1 text-dim">
            {best.daily !== null
              ? `Your best today is ${n(best.daily)} WPM. Race it as a second caret.`
              : `${best.passage.author}, ${best.passage.title}. The same lines for everyone today.`}
          </p>
        </div>
        <CapLink href="/daily" kind="alt">{best.daily !== null ? "Race it" : "Type it"}</CapLink>
      </section>
    </Page>
  );
}

function Game({ id, name, skill, note, best, children }: {
  id: string; name: string; skill: string; note: string; best: string | null; children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`g-${id}`}>
      <div className="scene" aria-hidden>{children}</div>
      <div className="mt-5 flex items-start justify-between gap-6">
        <div>
          <h2 id={`g-${id}`} className="text-2xl font-bold tracking-tight">{name}</h2>
          <p className="font-medium">{skill}</p>
          <p className="mt-1 text-dim">{note}</p>
          <p className="num mt-2 text-dim">{best ?? "Not played yet"}</p>
        </div>
        <CapLink href={`/play/${id}`}>Play</CapLink>
      </div>
    </section>
  );
}
