"use client";

import { useEffect, useRef, useState } from "react";

export interface ChartPoint {
  x: number;
  y: number;
  /** First line of the tooltip; the value itself is added from `unit`. */
  tip: string;
  /** Flagged moments (errors) are drawn on the line. */
  flag?: string | undefined;
}

interface Props {
  points: readonly ChartPoint[];
  /** What the line shows, for assistive tech. */
  label: string;
  unit: string;
  /** A dashed reference, labelled. */
  target?: { y: number; label: string } | undefined;
  xStart: string;
  xEnd: string;
  height?: number;
  dots?: boolean;
}

const PAD = { l: 40, r: 14, t: 16, b: 26 };

function ticks(lo: number, hi: number): number[] {
  const span = Math.max(1, hi - lo);
  const step = [2, 5, 10, 20, 50, 100].find((s) => span / s <= 4) ?? 200;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}

/** One measured line, one axis. Hover or arrow keys read exact values. */
export function LineChart({ points, label, unit, target, xStart, xEnd, height = 190, dots = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length < 2) return null;
  const ys = points.map((p) => p.y).concat(target ? [target.y] : []);
  const rawLo = Math.min(...ys);
  const rawHi = Math.max(...ys);
  const room = Math.max(4, (rawHi - rawLo) * 0.18);
  const lo = Math.max(0, rawLo - room);
  const hi = rawHi + room;
  const x0 = points[0]!.x;
  const x1 = points[points.length - 1]!.x;
  const X = (x: number) => PAD.l + ((x - x0) / Math.max(1e-9, x1 - x0)) * (width - PAD.l - PAD.r);
  const Y = (y: number) => PAD.t + (1 - (y - lo) / (hi - lo)) * (height - PAD.t - PAD.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("");
  const active = at !== null ? points[at] : undefined;

  const pick = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(X(p.x) - (clientX - left)) < Math.abs(X(points[best]!.x) - (clientX - left))) best = i;
    });
    setAt(best);
  };

  const first = points[0]!;
  const last = points[points.length - 1]!;
  return (
    <div
      ref={box}
      className="relative w-full rounded-lg"
      style={{ height }}
      role="img"
      tabIndex={0}
      aria-label={`${label}. ${first.tip}: ${Math.round(first.y)} ${unit}. ${last.tip}: ${Math.round(last.y)} ${unit}. Lowest ${Math.round(Math.min(...points.map((p) => p.y)))}, highest ${Math.round(Math.max(...points.map((p) => p.y)))}.`}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerLeave={() => setAt(null)}
      onBlur={() => setAt(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const from = at ?? (e.key === "ArrowRight" ? -1 : points.length);
        setAt(Math.max(0, Math.min(points.length - 1, from + (e.key === "ArrowRight" ? 1 : -1))));
      }}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden className="block overflow-visible">
          {ticks(lo, hi).map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={width - PAD.r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" strokeWidth={1} opacity={0.6} />
              <text x={PAD.l - 8} y={Y(v) + 4} textAnchor="end" className="num" fontSize={13} fill="var(--dim)">{v}</text>
            </g>
          ))}
          {target && (
            <>
              <line x1={PAD.l} x2={width - PAD.r} y1={Y(target.y)} y2={Y(target.y)} stroke="var(--dim)" strokeWidth={1.5} strokeDasharray="5 5" />
              <text x={width - PAD.r} y={Y(target.y) - 6} textAnchor="end" fontSize={13} fill="var(--dim)">{target.label}</text>
            </>
          )}
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) =>
            p.flag ? (
              <path key={i} d={`M${X(p.x) - 4} ${Y(p.y) - 4}l8 8m0 -8l-8 8`} stroke="var(--err)" strokeWidth={2} strokeLinecap="round" />
            ) : dots ? (
              <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={4} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2} />
            ) : null,
          )}
          {active && (
            <>
              <line x1={X(active.x)} x2={X(active.x)} y1={PAD.t} y2={height - PAD.b} stroke="var(--dim)" strokeWidth={1} />
              <circle cx={X(active.x)} cy={Y(active.y)} r={5} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2} />
            </>
          )}
          <text x={PAD.l} y={height - 6} fontSize={13} fill="var(--dim)">{xStart}</text>
          <text x={width - PAD.r} y={height - 6} fontSize={13} textAnchor="end" fill="var(--dim)">{xEnd}</text>
        </svg>
      )}
      {active && (
        <div
          className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md border border-line bg-raise px-3 py-1.5 text-[0.9375rem]"
          style={{
            top: Math.max(0, Y(active.y) - 66),
            left: X(active.x),
            transform: `translateX(${X(active.x) > width - 130 ? "-100%" : X(active.x) < 110 ? "0" : "-50%"})`,
          }}
        >
          <span className="num font-semibold">{Math.round(active.y)} {unit}</span>
          <span className="block text-dim">{active.tip}{active.flag ? `, ${active.flag}` : ""}</span>
        </div>
      )}
    </div>
  );
}
