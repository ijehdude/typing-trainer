"use client";

import { SOUNDS, THEMES, setPrefs, usePrefs, type SoundId, type ThemeId } from "@/lib/prefs";
import { play } from "@/lib/sound";

/** Colourways, each drawn in its own caps. */
export function ThemePicker({ name = "theme", compact = false }: { name?: string; compact?: boolean }) {
  const { theme } = usePrefs();
  const set = (id: ThemeId | null) => setPrefs({ theme: id });
  return (
    <fieldset>
      <legend className="font-semibold">Colourway</legend>
      <div className={`mt-3 grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
        {THEMES.map((t) => (
          <label key={t.id} className="swatch" data-theme={t.id}>
            <input type="radio" name={name} checked={theme === t.id} onChange={() => set(t.id)} />
            <span className="swatch-face">
              <span className="flex gap-1.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <i key={n} style={{ background: `var(--c${n})`, boxShadow: `0 3px 0 var(--s${n})` }} />
                ))}
              </span>
              <span className="mt-2.5 block text-[0.9375rem] font-medium">{t.name}</span>
            </span>
          </label>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2.5 text-[0.9375rem] text-dim">
        <input type="radio" name={name} checked={theme === null} onChange={() => set(null)} className="accent-(--accent)" />
        Match this device, light or dark
      </label>
    </fieldset>
  );
}

/** Choosing a sound plays it: three keys, as they will feel. */
export function SoundPicker({ name = "sound" }: { name?: string }) {
  const { sound, volume } = usePrefs();
  const preview = (id: SoundId) => {
    [0, 110, 235].forEach((ms, i) =>
      window.setTimeout(() => play(i === 2 ? "space" : "key", id), ms),
    );
  };
  return (
    <fieldset>
      <legend className="font-semibold">Key sound</legend>
      <div className="mt-3 flex flex-wrap gap-2.5">
        {SOUNDS.map((s) => (
          <label key={s.id} className="choice">
            <input
              type="radio"
              name={name}
              checked={sound === s.id}
              onChange={() => {
                setPrefs({ sound: s.id });
                preview(s.id);
              }}
              onClick={() => sound === s.id && preview(s.id)}
            />
            <span>{s.name}</span>
          </label>
        ))}
      </div>
      {sound !== "off" && (
        <label className="mt-4 flex items-center gap-3 text-[0.9375rem] text-dim">
          Volume
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={volume}
            className="w-44 accent-(--accent)"
            onChange={(e) => setPrefs({ volume: Number(e.target.value) })}
            onPointerUp={() => play("key")}
            onKeyUp={() => play("key")}
          />
        </label>
      )}
    </fieldset>
  );
}
