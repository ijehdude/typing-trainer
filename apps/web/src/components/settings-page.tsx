"use client";

import { useEffect, useState } from "react";
import { LAYOUTS } from "@typing-trainer/content";
import { SoundPicker, ThemePicker } from "@/components/look";
import { CapButton, Loading, Page } from "@/components/ui";
import { db, getSettings, saveSettings, type AppSettings } from "@/lib/db";
import { PREFS_KEY } from "@/lib/prepaint";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { PROFILES } from "@/lib/profiles";
import { goalOf } from "@/lib/progress";
import { drainSync, getSupabase, syncConfigured } from "@/lib/sync";
import { analyticsEnabled } from "@/lib/analytics";
import { useLoad } from "@/lib/use-load";

const SIZES = [["s", "Small"], ["m", "Medium"], ["l", "Large"]] as const;
const GOAL = { min: 20, max: 200 };

export function Settings() {
  const [loaded] = useLoad(getSettings);
  const [patched, setPatched] = useState<AppSettings | null>(null);
  const { textSize } = usePrefs();
  const settings = patched ?? loaded;
  if (!settings) return <Loading />;
  // Shown at once and saved behind; a switch that waits for the disk feels broken.
  const update = (patch: Partial<AppSettings>) => {
    setPatched({ ...settings, ...patch });
    saveSettings(patch).catch((err: unknown) => setPatched(() => { throw err; }));
  };

  return (
    <Page narrow>
      <h1 className="display text-5xl">Settings</h1>

      <Group title="Look">
        <ThemePicker name="theme-page" />
        <fieldset>
          <legend className="font-semibold">Size of the text you type</legend>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {SIZES.map(([id, name]) => (
              <label key={id} className="choice">
                <input type="radio" name="text-size" checked={textSize === id} onChange={() => setPrefs({ textSize: id })} />
                <span>{name}</span>
              </label>
            ))}
          </div>
          <div className="surface mt-4 overflow-hidden" aria-hidden>
            <p className="tc-passage whitespace-nowrap"><span className="tc-ok">The kettle clicks </span><span className="tc-pending">off before</span></p>
          </div>
        </fieldset>
      </Group>

      <Group title="Sound">
        <SoundPicker name="sound-page" />
      </Group>

      <Group title="Training">
        <GoalField value={goalOf(settings)} onChange={(goalWpm) => update({ goalWpm })} />
        <label className="block max-w-sm">
          <span className="font-semibold">Keyboard layout</span>
          <select className="field mt-2" value={settings.layoutId} onChange={(e) => update({ layoutId: e.target.value })}>
            {Object.values(LAYOUTS).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <span className="mt-2 block text-[0.9375rem] text-dim">Each layout has its own keyboard and lessons.</span>
        </label>
        <label className="block max-w-sm">
          <span className="font-semibold">What you type most</span>
          <select
            className="field mt-2"
            value={settings.typingProfile}
            onChange={(e) => update({ typingProfile: e.target.value as AppSettings["typingProfile"] })}
          >
            {PROFILES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <Toggle
          label="Show speed and accuracy while typing"
          note="Off by default: watching the number tends to slow people down."
          checked={settings.showHud}
          onChange={(showHud) => update({ showHud })}
        />
        <Toggle
          label="Notes between the two halves of a session"
          note="One measured observation about the keys you practised."
          checked={settings.coachMode === "full"}
          onChange={(on) => update({ coachMode: on ? "full" : "minimal" })}
        />
      </Group>

      <AccountSection />
      <DataSection />
    </Page>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 border-t border-line pt-7">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5 space-y-8">{children}</div>
    </section>
  );
}

/** Saves on blur or Enter, so a half-typed number is never stored. */
function GoalField({ value, onChange }: { value: number; onChange: (wpm: number) => void }) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = Math.round(Number(text));
    const ok = Number.isFinite(n) && text.trim() !== "" ? Math.min(GOAL.max, Math.max(GOAL.min, n)) : value;
    setText(String(ok));
    if (ok !== value) onChange(ok);
  };
  return (
    <label className="block max-w-sm">
      <span className="block font-semibold">Goal, in WPM</span>
      <input
        type="number"
        className="field num mt-2 max-w-32"
        min={GOAL.min}
        max={GOAL.max}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
      <span className="mt-2 block text-[0.9375rem] text-dim">
        Caps are measured against this. Raising it means some keys have to be earned again.
      </span>
    </label>
  );
}

function Toggle({ label, note, checked, onChange }: { label: string; note: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-4">
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block text-[0.9375rem] text-dim">{note}</span>
      </span>
    </label>
  );
}

function DataSection() {
  const [confirming, setConfirming] = useState(false);
  return (
    <Group title="Your data">
      <p className="max-w-prose text-dim">
        Your keystrokes are kept in this browser{syncConfigured() ? " and, once you sign in, in your account" : ""}. After a session
        its totals and findings, never the keystrokes, go to this site&apos;s server to word the coach&apos;s message.
        {analyticsEnabled() && " Anonymous usage events with your speed are recorded too."} The export is the complete raw
        record: sessions, runs, keystroke timings and diagnoses.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <CapButton kind="alt" onClick={() => void exportAll()}>Export as JSON</CapButton>
        {!confirming ? (
          <button type="button" className="quiet" onClick={() => setConfirming(true)}>Delete everything</button>
        ) : (
          <span className="flex flex-wrap items-center gap-4" role="alert">
            <span>This removes your keyboard, history and settings from this browser. It cannot be undone.</span>
            <button type="button" className="quiet text-err!" onClick={() => void deleteAll()}>
              Delete everything now
            </button>
            <button type="button" className="quiet" autoFocus onClick={() => setConfirming(false)}>Keep it</button>
          </span>
        )}
      </div>
    </Group>
  );
}

/**
 * Save-your-progress (PRD §18.2, §19.5): offered, never required. Rendered
 * only when Supabase is configured; anonymous local-only mode is the default.
 */
function AccountSection() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sent" | "failed" | "signed-in">("idle");
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setUserEmail(data.user.email);
        setStatus("signed-in");
        void drainSync();
      }
    });
  }, []);

  if (!syncConfigured()) return null;

  return (
    <Group title="Account">
      {status === "signed-in" ? (
        <div className="flex flex-wrap items-center gap-4">
          <span className="mr-auto">Signed in as {userEmail}. Sessions sync on their own; lessons and games stay on this device.</span>
          <CapButton
            kind="alt"
            onClick={() => {
              void getSupabase()?.auth.signOut().then(() => {
                setStatus("idle");
                setUserEmail(null);
              });
            }}
          >
            Sign out
          </CapButton>
        </div>
      ) : status === "sent" ? (
        <p>Check your email for a sign-in link. Sessions from this browser move to the account after you open it.</p>
      ) : (
        <form
          className="flex max-w-xl flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const supabase = getSupabase();
            if (!supabase || !email) return;
            void supabase.auth
              .signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + "/settings" } })
              .then(({ error }) => setStatus(error ? "failed" : "sent"), () => setStatus("failed"));
          }}
        >
          <label className="min-w-60 flex-1">
            <span className="font-semibold">Email</span>
            <input type="email" required autoComplete="email" className="field mt-2" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <CapButton type="submit" kind="alt">Send a sign-in link</CapButton>
          {status === "failed" && <p role="alert" className="w-full text-err">The link could not be sent. Check the address and try again.</p>}
        </form>
      )}
    </Group>
  );
}

/** Ends with a full page load: every open database handle must go too. */
async function deleteAll(): Promise<void> {
  await db.delete();
  localStorage.removeItem(PREFS_KEY);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}

/** Full JSON export, no support ticket required (PRD §22.2). */
async function exportAll(): Promise<void> {
  const [sessions, blocks, observations, srs, runs, kv] = await Promise.all([
    db.sessions.toArray(), db.blocks.toArray(), db.observations.toArray(),
    db.srs.toArray(), db.runs.toArray(), db.kv.toArray(),
  ]);
  const blob = new Blob(
    [JSON.stringify({ exportedAt: new Date().toISOString(), sessions, blocks, observations, srs, runs, kv }, null, 2)],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `typing-trainer-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
