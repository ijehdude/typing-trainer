"use client";

import { useSyncExternalStore } from "react";
import { PREFS_KEY as KEY } from "./prepaint";

/**
 * Per-device preferences: how the app looks and sounds here. Kept in
 * localStorage, not IndexedDB, because the theme must be readable before the
 * first paint and the sound setting inside a frame.
 */

export const THEMES = [
  { id: "pine", name: "Pine" },
  { id: "dusk", name: "Dusk" },
  { id: "carbon", name: "Carbon" },
  { id: "daylight", name: "Daylight" },
  { id: "peony", name: "Peony" },
  { id: "contrast", name: "High contrast" },
] as const;

export const SOUNDS = [
  { id: "off", name: "Silent" },
  { id: "thock", name: "Thock" },
  { id: "click", name: "Click" },
  { id: "typewriter", name: "Typewriter" },
  { id: "soft", name: "Soft" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export type SoundId = (typeof SOUNDS)[number]["id"];

export interface Prefs {
  /** null follows the system: Pine in dark mode, Daylight in light. */
  theme: ThemeId | null;
  sound: SoundId;
  /** 0..1 */
  volume: number;
  textSize: "s" | "m" | "l";
}

const DEFAULTS: Prefs = { theme: null, sound: "off", volume: 0.6, textSize: "m" };

let current: Prefs | null = null;
const listeners = new Set<() => void>();

function read(): Prefs {
  if (current) return current;
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>;
    current = { ...DEFAULTS, ...saved };
  } catch {
    current = DEFAULTS;
  }
  return current;
}

export const getPrefs = read;

function apply(p: Prefs): void {
  const root = document.documentElement;
  const light = matchMedia("(prefers-color-scheme: light)").matches;
  root.dataset["theme"] = p.theme ?? (light ? "daylight" : "pine");
  root.dataset["text"] = p.textSize;
}

export function setPrefs(patch: Partial<Prefs>): void {
  current = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode: the choice still holds for this visit.
  }
  apply(current);
  for (const l of listeners) l();
}

/** Follow the system while no colourway has been chosen. */
export function watchSystemTheme(): () => void {
  const mq = matchMedia("(prefers-color-scheme: light)");
  const onChange = () => apply(read());
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}
