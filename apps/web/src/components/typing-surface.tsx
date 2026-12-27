"use client";

import { useEffect, useRef, useState } from "react";
import type { VisibilityMode } from "@typing-trainer/engine";
import { TypingController, type ControllerOptions, type InputPolicy } from "@/lib/typing/controller";

export interface TypingSurfaceProps {
  targetText: string;
  policy?: InputPolicy;
  visibility?: VisibilityMode;
  /** Lines shown at once. Three is the norm: previous, current, next. */
  lines?: number;
  /** Receives the live controller once mounted. */
  onController?: (controller: TypingController) => void;
  onComplete?: (controller: TypingController) => void;
  onPauseChange?: (paused: boolean) => void;
  onProgress?: ControllerOptions["onProgress"];
  onStroke?: ControllerOptions["onStroke"];
  onStart?: () => void;
  /** Extra carets (ghost, chaser), positioned by the caller. */
  children?: React.ReactNode;
}

/**
 * The typing surface (PRD §18.5). The passage spans are created imperatively
 * by the TypingController and mutated directly on the rAF path (PRD §19.3);
 * React only owns the frame around them. There is no box: the passage sits on
 * the page, and the page gets out of its way.
 */
export function TypingSurface({
  targetText,
  policy = "free",
  visibility = "keyboard_hidden",
  lines = 3,
  onController,
  onComplete,
  onPauseChange,
  onProgress,
  onStroke,
  onStart,
  children,
}: TypingSurfaceProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const spanHostRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(true);

  useEffect(() => {
    const wrap = wrapRef.current;
    const scroll = scrollRef.current;
    const spanHost = spanHostRef.current;
    const caret = caretRef.current;
    if (!wrap || !scroll || !spanHost || !caret) return;

    let idleTimer = 0;
    wrap.dataset["idle"] = "1";
    const opts: ControllerOptions = {
      targetText,
      policy,
      showErrors: visibility !== "blind",
      onPauseChange: (p) => {
        setPaused(p);
        onPauseChange?.(p);
      },
      onProgress: (typed, total) => {
        // The caret holds still while typing and breathes when waiting (§18.5).
        delete wrap.dataset["idle"];
        window.clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => (wrap.dataset["idle"] = "1"), 900);
        onProgress?.(typed, total);
      },
    };
    const controller = new TypingController(opts);
    opts.onComplete = () => onComplete?.(controller);
    if (onStroke) opts.onStroke = onStroke;
    if (onStart) opts.onStart = onStart;
    controller.attach(spanHost, caret, scroll);
    onController?.(controller);

    // Expose for the Playwright timing-fidelity harness (PRD Appendix B).
    (window as unknown as Record<string, unknown>).__typing = controller;

    const onVisibilityChange = () => {
      if (document.hidden) controller.handleBlur();
    };
    wrap.addEventListener("keydown", controller.handleKeydown);
    wrap.addEventListener("keyup", controller.handleKeyup);
    wrap.addEventListener("compositionstart", controller.handleCompositionStart);
    wrap.addEventListener("compositionend", controller.handleCompositionEnd);
    wrap.addEventListener("blur", controller.handleBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    wrap.focus({ preventScroll: true });

    return () => {
      window.clearTimeout(idleTimer);
      wrap.removeEventListener("keydown", controller.handleKeydown);
      wrap.removeEventListener("keyup", controller.handleKeyup);
      wrap.removeEventListener("compositionstart", controller.handleCompositionStart);
      wrap.removeEventListener("compositionend", controller.handleCompositionEnd);
      wrap.removeEventListener("blur", controller.handleBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      controller.detach();
    };
    // The surface is intentionally rebuilt only when the passage changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetText, policy, visibility]);

  const away = !focused || paused;

  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      role="textbox"
      aria-multiline
      aria-label="Typing area. Press Escape then Tab to leave."
      className="surface relative w-full cursor-text"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      data-testid="typing-surface"
    >
      <div
        className={`relative overflow-hidden transition-opacity duration-200 ${away ? "opacity-30" : ""}`}
        style={{ height: `calc(${lines} * var(--pitch))` }}
      >
        <div
          ref={scrollRef}
          className={`tc-passage tc-scroll relative ${visibility === "text_faded" ? "tc-text-faded" : ""}`}
        >
          {children}
          <div ref={caretRef} className="tc-caret" data-testid="caret" aria-hidden />
          <div ref={spanHostRef} className="contents" />
        </div>
      </div>
      {away && (
        <div className="absolute inset-0 z-20 flex items-center justify-center">
          <span className="capbtn capbtn-alt">
            {paused ? "Paused. Click to carry on" : "Click here to type"}
          </span>
        </div>
      )}
    </div>
  );
}
