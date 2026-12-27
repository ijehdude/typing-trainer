"use client";

import { memo, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { getLayout, type KeyDef, type Layout } from "@typing-trainer/content";
import { keyWpm, type KeyLevels, type KeyStats } from "@typing-trainer/engine";

/**
 * The keyboard you build (PRD §26.2). React draws it once per change of
 * levels; everything that happens at typing speed — presses, the next-key
 * light, caps landing — goes through the handle and touches only attributes.
 */

export interface BoardHandle {
  /** Echo a physical press. */
  press(code: string, ok: boolean): void;
  /** Light the key for a character; null clears it. */
  next(char: string | null): void;
  /** Put a cap on a bare switch right now (landing page, lessons). */
  cap(code: string): void;
  /** Flash a key as a miss. */
  miss(code: string): void;
}

export const LEVEL_NAMES = ["Not measured", "Measured", "Steady", "Quick", "At goal"] as const;

interface Slot {
  w: number;
  key?: KeyDef;
  mod?: string;
  code?: string;
}

/** ANSI rows padded out with modifiers to 15 units; UK gets its ISO keys. */
function slots(layout: Layout, numbers: boolean): Slot[][] {
  const row = (r: number): Slot[] =>
    Object.values(layout.keys)
      .filter((k) => k.row === r)
      .sort((a, b) => a.col - b.col)
      .map((key) => ({ w: 1, key, code: key.code }));
  const iso = "IntlBackslash" in layout.keys;
  const mod = (label: string, w: number, code?: string): Slot =>
    code ? { mod: label, w, code } : { mod: label, w };

  const top = row(1);
  const last = top[top.length - 1]!;
  if (last.code === "Backslash" && !iso) last.w = 1.5;
  const r1 = iso
    ? [mod("tab", 1.5, "Tab"), ...top.filter((s) => s.code !== "Backslash"), mod("", 1.5)]
    : [mod("tab", 1.5, "Tab"), ...top];
  const hash = top.find((s) => s.code === "Backslash");
  const r2 = iso
    ? [mod("caps", 1.75), ...row(2), ...(hash ? [{ ...hash, w: 1 }] : []), mod("enter", 1.25, "Enter")]
    : [mod("caps", 1.75), ...row(2), mod("enter", 2.25, "Enter")];
  const r3 = iso
    ? [mod("shift", 1.25, "ShiftLeft"), ...row(3), mod("shift", 2.75, "ShiftRight")]
    : [mod("shift", 2.25, "ShiftLeft"), ...row(3), mod("shift", 2.75, "ShiftRight")];
  const r4 = [mod("", 1.5), mod("", 1.25), mod("", 1.5), mod("", 6.5, "Space"), mod("", 1.5), mod("", 1.25), mod("", 1.5)];
  const out = [r1, r2, r3, r4];
  if (numbers) out.unshift([...row(0), mod("delete", 2, "Backspace")]);
  return out;
}

export interface BoardProps {
  layoutId: string;
  /** Earned levels; keys missing from the map are bare switches. */
  levels?: KeyLevels | undefined;
  /** Draw every cap regardless of level (lessons, reference). */
  showAll?: boolean;
  /** Mark which finger owns each key. */
  fingers?: boolean;
  /** Only these characters are lit; the rest recede. */
  only?: string | undefined;
  /** Characters whose caps should land, in order. */
  drop?: readonly string[] | undefined;
  numbers?: boolean;
  /** Hide legends to test the hands rather than the eyes. */
  blank?: boolean;
  stats?: KeyStats | undefined;
  selected?: string | null;
  onSelect?: ((char: string) => void) | undefined;
  ref?: Ref<BoardHandle>;
}

export const Board = memo(function Board({
  layoutId, levels, showAll = false, fingers = false, only, drop, numbers = true, blank = false,
  stats, selected, onSelect, ref,
}: BoardProps) {
  const rows = useMemo(() => slots(getLayout(layoutId), numbers), [layoutId, numbers]);
  const root = useRef<HTMLDivElement>(null);
  const lit = useRef<Element | null>(null);

  useImperativeHandle(ref, () => {
    const find = (code: string) => root.current?.querySelector<HTMLElement>(`[data-code="${code}"]`) ?? null;
    /** Restartable one-shot attribute. */
    const pulse = (el: HTMLElement | null, name: string, ms: number) => {
      if (!el) return;
      el.dataset[name] = "1";
      const timers = el as HTMLElement & { __t?: Record<string, number> };
      timers.__t ??= {};
      window.clearTimeout(timers.__t[name]);
      timers.__t[name] = window.setTimeout(() => delete el.dataset[name], ms);
    };
    return {
      press(code, ok) {
        const el = find(code);
        pulse(el, "down", 90);
        if (!ok) pulse(el, "miss", 220);
      },
      miss(code) {
        pulse(find(code), "miss", 260);
      },
      next(char) {
        lit.current?.removeAttribute("data-next");
        lit.current = null;
        if (char === null) return;
        const entry = char === "\n" ? { code: "Enter", shifted: false } : getLayout(layoutId).charIndex[char];
        if (!entry) return;
        lit.current = find(entry.code);
        lit.current?.setAttribute("data-next", "1");
      },
      cap(code) {
        const el = find(code);
        if (!el || el.dataset["shown"] || el.dataset["level"] !== "0") return;
        el.dataset["shown"] = "1";
        el.dataset["drop"] = "1";
      },
    };
  }, [layoutId]);

  return (
    <div ref={root} className="board" data-testid="board" aria-hidden={onSelect ? undefined : true}>
      <div className="plate">
        {rows.map((r, i) => (
          <div key={i} className="plate-row">
            {r.map((s, j) => {
              const style = { "--w": s.w } as React.CSSProperties;
              if (!s.key) {
                return (
                  <div key={j} className="key" data-mod data-code={s.code} style={style}>
                    <span className="cap"><i>{blank ? "" : s.mod}</i></span>
                  </div>
                );
              }
              const ch = s.key.char;
              const level = levels?.[ch] ?? 0;
              const dropAt = drop?.indexOf(ch) ?? -1;
              const legend = blank ? "" : /[a-z]/.test(ch) ? ch.toUpperCase() : ch;
              const home = s.key.homeDistance === 0 && (s.key.finger === "LI" || s.key.finger === "RI");
              const attrs = {
                className: "key",
                "data-code": s.key.code,
                "data-level": level,
                "data-shown": showAll ? "1" : undefined,
                "data-dim": only !== undefined && !only.includes(ch) ? "1" : undefined,
                "data-finger": fingers ? s.key.finger[1] : undefined,
                "data-bump": home ? "1" : undefined,
                "data-drop": dropAt >= 0 ? "1" : undefined,
                style: dropAt >= 0 ? { ...style, "--delay": `${dropAt * 90}ms` } as React.CSSProperties : style,
              };
              const inner = (
                <>
                  <span className="well" />
                  {level === 0 && !showAll && <span className="bare-legend">{legend}</span>}
                  <span className="cap"><i>{legend}</i></span>
                </>
              );
              if (!onSelect) return <div key={j} {...attrs}>{inner}</div>;
              const wpm = keyWpm(stats?.[ch]);
              return (
                <button
                  key={j}
                  type="button"
                  {...attrs}
                  aria-pressed={selected === ch}
                  aria-label={`${ch}: ${LEVEL_NAMES[level]}${wpm !== null ? `, ${Math.round(wpm)} WPM` : ""}`}
                  onClick={() => onSelect(ch)}
                >
                  {inner}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
});

/** What the cap colours mean. */
export function BoardLegend({ goal, counts }: { goal: number; counts?: readonly number[] }) {
  const text = [
    "not measured yet",
    "measured",
    "steady",
    "quick",
    `at ${goal} WPM`,
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] text-dim">
      {text.map((t, i) => (
        <li key={t} className="flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-4 w-4 rounded-[4px]"
            style={i === 0
              ? { background: "var(--well)", boxShadow: "inset 0 0 0 2px var(--stem)" }
              : { background: `var(--c${i})`, boxShadow: `0 2px 0 var(--s${i})` }}
          />
          {counts ? <span className="num text-ink">{counts[i]}</span> : null}
          {t}
        </li>
      ))}
    </ul>
  );
}
