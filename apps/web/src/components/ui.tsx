"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

/** Page frame: one left edge, one width, room to breathe. */
export function Page({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <main className={`mx-auto w-full flex-1 px-5 pb-24 pt-10 sm:px-8 sm:pt-14 ${narrow ? "max-w-3xl" : "max-w-6xl"}`}>
      {children}
    </main>
  );
}

/** A stage is where typing happens: narrower measure, set a little lower. */
export function Stage({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-5 pb-16 pt-10 sm:px-8 sm:pt-[9vh]">
      {children}
    </main>
  );
}

export function Loading() {
  // Local reads take a few milliseconds; a spinner would only flash.
  return <main className="flex-1" aria-busy="true" />;
}

type CapProps = {
  children: React.ReactNode;
  kind?: "main" | "alt";
  size?: "sm" | "md" | "lg";
  /** Shows the key that presses it. Only for the focused, default action. */
  enter?: boolean;
  testId?: string;
};

const capClass = ({ kind = "main", size = "md" }: Pick<CapProps, "kind" | "size">) =>
  `capbtn ${kind === "alt" ? "capbtn-alt" : ""} ${size === "lg" ? "capbtn-lg" : size === "sm" ? "capbtn-sm" : ""}`;

const EnterMark = () => <span className="legend" aria-hidden>⏎</span>;

export function CapLink({ href, enter, autoFocus = false, testId, children, ...rest }: CapProps & { href: string; autoFocus?: boolean }) {
  return (
    <Link href={href} className={capClass(rest)} data-testid={testId} ref={autoFocus ? focusOnMount : undefined}>
      {children}
      {enter && <EnterMark />}
    </Link>
  );
}

const focusOnMount = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
};

/**
 * `arm` disables the button for a moment after it appears: keystrokes still
 * in flight when a passage ends must not dismiss what comes next.
 */
export function CapButton({
  onClick, enter, arm = false, autoFocus = false, disabled = false, type = "button", testId, children, ...rest
}: CapProps & {
  onClick?: () => void;
  arm?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const [armed, setArmed] = useState(!arm);
  useEffect(() => {
    if (armed) return;
    const t = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type={type}
      className={capClass(rest)}
      onClick={() => armed && onClick?.()}
      aria-disabled={!armed}
      disabled={disabled}
      data-testid={testId}
      ref={autoFocus ? focusOnMount : undefined}
    >
      {children}
      {enter && <EnterMark />}
    </button>
  );
}

/** One to three marks, readable without colour. */
export function Marks({ n, of = 3 }: { n: number; of?: number }) {
  return (
    <span className="marks" role="img" aria-label={`${n} of ${of} marks`}>
      {Array.from({ length: of }, (_, i) => <i key={i} data-on={i < n ? "1" : undefined} />)}
    </span>
  );
}

export function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div>
      <dd className="num text-3xl font-bold leading-none">
        {value}
        {unit && <span className="ml-1 text-lg font-medium leading-none text-dim">{unit}</span>}
      </dd>
      <dt className="mt-1.5 text-[0.9375rem] text-dim">{label}</dt>
    </div>
  );
}
