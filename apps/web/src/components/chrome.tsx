"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SoundPicker, ThemePicker } from "@/components/look";
import { BRAND } from "@/lib/brand";
import { usePrefs, watchSystemTheme } from "@/lib/prefs";
import { ensureSyncListeners } from "@/lib/sync";

const LINKS: ReadonlyArray<{ href: string; label: string; also: string[] }> = [
  { href: "/", label: "Train", also: ["/session", "/practice", "/onboarding"] },
  { href: "/learn", label: "Learn", also: [] },
  { href: "/play", label: "Play", also: ["/daily"] },
  { href: "/progress", label: "Progress", also: ["/stuck"] },
];

const under = (path: string, base: string) =>
  base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`);

/** The header. It fades while someone is typing and returns when they stop. */
export function Chrome() {
  const path = usePathname();
  useEffect(() => {
    ensureSyncListeners();
    return watchSystemTheme();
  }, []);

  return (
    <header className="chrome relative z-30 mx-auto w-full max-w-6xl px-5 pt-5 sm:px-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/" className="mr-auto flex items-center gap-3 font-bold tracking-tight">
          <span className="wordmark" aria-hidden><i>T</i></span>
          {BRAND}
        </Link>
        <nav aria-label="Main" className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="navlink"
              aria-current={[l.href, ...l.also].some((b) => under(path, b)) ? "page" : undefined}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <LookMenu />
      </div>
      <p className="touch-note mt-5 rounded-lg bg-raise px-4 py-3 text-[0.9375rem]">
        {BRAND} needs a physical keyboard. Open it on a computer, or connect a keyboard to this device.
      </p>
    </header>
  );
}

function LookMenu() {
  const [open, setOpen] = useState(false);
  const { sound } = usePrefs();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        // Focus moving to nothing (a click on plain text inside) keeps it open.
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="navlink flex items-center gap-2.5"
        aria-expanded={open}
        aria-controls="look-menu"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex gap-1" aria-hidden>
          {[4, 3, 2].map((n) => (
            <i key={n} className="h-3.5 w-3.5 rounded-[3px]" style={{ background: `var(--c${n})`, boxShadow: `0 2px 0 var(--s${n})` }} />
          ))}
        </span>
        <span className="max-sm:sr-only">Look and sound</span>
        <span className="sr-only">{sound === "off" ? "(sound is off)" : "(sound is on)"}</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} aria-hidden />
          <div
            id="look-menu"
            className="rise absolute right-0 top-full z-10 mt-2 w-[min(23rem,calc(100vw-2.5rem))] space-y-6 rounded-xl border border-line bg-raise p-5 shadow-xl"
          >
            <ThemePicker compact name="theme-menu" />
            <SoundPicker name="sound-menu" />
            <Link href="/settings" className="quiet inline-block" onClick={() => setOpen(false)}>All settings</Link>
          </div>
        </>
      )}
    </div>
  );
}
