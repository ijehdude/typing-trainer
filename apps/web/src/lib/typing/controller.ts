import type { Keystroke } from "@typing-trainer/engine";
import { MOD_ALT, MOD_CTRL, MOD_META, MOD_SHIFT } from "@typing-trainer/engine";

/**
 * The performance-critical input path (PRD §19.3).
 *
 * The keydown handler does nothing but read the timestamp synchronously,
 * write into a preallocated ring buffer, update O(1) cursor state, and
 * schedule a rAF. All rendering happens in the rAF callback by mutating
 * character spans directly — never through a React re-render of the passage.
 *
 * Text can be appended while typing (the lookahead buffer, §13.2) — visible
 * text never mutates; adaptation only changes what has not yet been created.
 */

/**
 * free: errors stay and the caret moves on. strict: the caret waits for the
 * right key. sudden: the first error ends the run (Flawless).
 */
export type InputPolicy = "free" | "strict" | "sudden";

export interface ControllerOptions {
  targetText: string;
  policy: InputPolicy;
  /** blind mode: no live correctness feedback (PRD §16.2). */
  showErrors: boolean;
  onProgress?: (typedChars: number, totalChars: number) => void;
  onComplete?: () => void;
  onPauseChange?: (paused: boolean) => void;
  /** rAF path, once per keystroke since the last frame: sound and key echo. */
  onStroke?: (code: string, correct: boolean, correction: boolean) => void;
  /** First keystroke of the block (rAF path). */
  onStart?: () => void;
}

const CAPACITY = 1 << 15;       // keystroke ring buffer
const TEXT_CAPACITY = 1 << 14;  // max chars in a block
/**
 * Spans exist only this far past the caret. Text beyond it is off screen, and
 * a long passage laid out in full would make every line change expensive.
 */
const SPAN_AHEAD = 500;
const SPAN_BATCH = 250;

const enum Flag {
  Correct = 1,
  Correction = 2,
  Repeat = 4,
}

export class TypingController {
  private readonly opts: ControllerOptions;
  private target: string;

  // Preallocated columnar ring buffer — no allocation on the hot path.
  private readonly bufT = new Float64Array(CAPACITY);
  private readonly bufTUp = new Float64Array(CAPACITY).fill(NaN);
  private readonly bufKey: string[] = new Array<string>(CAPACITY).fill("");
  private readonly bufCode: string[] = new Array<string>(CAPACITY).fill("");
  private readonly bufIndex = new Int32Array(CAPACITY);
  private readonly bufFlags = new Uint8Array(CAPACITY);
  private readonly bufMods = new Uint8Array(CAPACITY);
  private count = 0;

  /** Per-position display state: 0 untyped, 1 correct, 2 error. */
  private readonly posState = new Uint8Array(TEXT_CAPACITY);
  private readonly posTyped: string[] = new Array<string>(TEXT_CAPACITY).fill("");
  private readonly dirty = new Int32Array(TEXT_CAPACITY);
  private dirtyCount = 0;

  private cursor = 0;
  private rafScheduled = false;
  private paused = false;
  private composing = false;
  private done = false;
  private failedAt = -1;          // sudden policy: position of the fatal error
  private escapeArmed = false;    // Esc then Tab leaves the field (§21.5)
  private finishRequested = false; // time-based blocks end at a word boundary
  private lastT = 0;

  // Running totals for the live display; O(1) per keystroke.
  private okNow = 0;              // positions standing correct
  private attempts = 0;
  private misses = 0;

  /** Active typing time, pauses excluded (incremental, §6.2 rule 4). */
  activeMs = 0;

  private spans: HTMLElement[] = [];
  private caretEl: HTMLElement | null = null;
  private scrollEl: HTMLElement | null = null;
  private spanHost: HTMLElement | null = null;
  private lastKeydownT = 0;
  private emitted = 0;            // keystrokes already passed to onStroke
  private goneUpTo = 0;           // chars overtaken by the chaser
  private pitch = 0;              // line height, px
  private originTop = 0;
  private resizeObs: ResizeObserver | null = null;

  /** keystroke→paint latencies (ms) for the CI harness (Appendix B). */
  readonly paintLatencies: number[] = [];

  constructor(opts: ControllerOptions) {
    this.opts = opts;
    this.target = opts.targetText.slice(0, TEXT_CAPACITY);
  }

  /**
   * Build the passage spans imperatively inside `spanHost` (a node React
   * never looks inside) and attach the caret + scroll elements. Appended
   * text creates further spans.
   */
  attach(spanHost: HTMLElement, caretEl: HTMLElement, scrollEl: HTMLElement): void {
    this.spanHost = spanHost;
    this.caretEl = caretEl;
    this.scrollEl = scrollEl;
    this.spans = [];
    this.growSpans(SPAN_AHEAD + SPAN_BATCH);
    // Line height and wrapping change with the window and the text size.
    this.resizeObs = new ResizeObserver(() => {
      this.pitch = 0;
      this.scheduleRender();
    });
    this.resizeObs.observe(spanHost.parentElement ?? spanHost);
    this.scheduleRender();
  }

  detach(): void {
    this.resizeObs?.disconnect();
    this.spanHost?.replaceChildren();
    this.spanHost = null; // a frame may still be scheduled; it must draw nothing
    this.spans = [];
  }

  private createSpan(i: number): void {
    const span = document.createElement("span");
    span.className = "tc-pending";
    span.dataset["ch"] = String(i);
    span.textContent = this.target[i]!;
    // Enter has no glyph of its own; CSS draws one from this attribute.
    if (this.target[i] === "\n") span.dataset["nl"] = "1";
    this.spanHost!.appendChild(span);
    this.spans.push(span);
  }

  private growSpans(upTo: number): void {
    const end = Math.min(this.target.length, upTo);
    for (let i = this.spans.length; i < end; i++) this.createSpan(i);
  }

  /** Append text beyond what exists — never touches already-created spans. */
  appendText(text: string): void {
    const start = this.target.length;
    const room = TEXT_CAPACITY - start;
    if (room <= 0) return;
    this.target += text.slice(0, room);
    this.scheduleRender(); // spans are created on the rAF path as needed
  }

  /** End the block now, wherever the caret is (the chaser caught up). */
  stop(): void {
    if (this.done) return;
    this.done = true;
    this.scheduleRender();
  }

  /** Finish the block at the next word boundary (time-based blocks). */
  requestFinish(): void {
    this.finishRequested = true;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get isDone(): boolean {
    return this.done;
  }

  /** Net WPM so far, for the live display only; reports are scored later. */
  get liveWpm(): number {
    return this.activeMs > 0 ? (this.okNow / 5) / (this.activeMs / 60_000) : 0;
  }

  get liveAccuracy(): number {
    return this.attempts > 0 ? 1 - this.misses / this.attempts : 1;
  }

  /** Sudden policy: where the run ended, or -1. */
  get failedIndex(): number {
    return this.failedAt;
  }

  get keystrokeCount(): number {
    return this.count;
  }

  get cursorIndex(): number {
    return this.cursor;
  }

  get targetLength(): number {
    return this.target.length;
  }

  get targetText(): string {
    return this.target;
  }

  /** Chars of un-typed text remaining beyond the caret. */
  get remainingChars(): number {
    return this.target.length - this.cursor;
  }

  /** HOT PATH — see PRD §19.3 for the prohibitions that apply here. */
  handleKeydown = (e: KeyboardEvent): void => {
    if (this.done || this.composing) return;
    if (typeof document !== "undefined" && document.hidden) return; // §6.2 rule 5
    let key = e.key;
    // Ctrl/Alt/Cmd+Backspace deletes the word, as it does everywhere else.
    const wordDelete = key === "Backspace" && (e.ctrlKey || e.metaKey || e.altKey);
    // AltGr reports ctrl+alt with the character it produced; that is typing.
    const altGr = e.getModifierState("AltGraph") && key.length === 1;
    if ((e.ctrlKey || e.metaKey || e.altKey) && !wordDelete && !altGr) return; // let shortcuts through

    if (key === "Escape") {
      this.escapeArmed = true;
      return;
    }
    if (key === "Tab" && this.escapeArmed) return; // yield focus to the browser
    this.escapeArmed = false;
    if (key === "Enter") key = "\n";
    else if (key === "Tab") key = "\t";
    if (key.length > 1 && key !== "Backspace") return; // pure modifier / nav key

    e.preventDefault();
    if (this.paused) this.setPaused(false);

    const t = e.timeStamp; // DOMHighResTimeStamp, read synchronously (§6.2 rule 1)
    this.lastKeydownT = t;
    if (this.lastT > 0) {
      const dt = t - this.lastT;
      if (dt > 0 && dt <= 2000) this.activeMs += dt;
    }
    this.lastT = t;

    const i = this.count & (CAPACITY - 1);
    const isBackspace = key === "Backspace";
    let index = this.cursor;
    if (isBackspace && index > 0) {
      index--;
      if (wordDelete) {
        while (index > 0 && this.target.charCodeAt(index) === 32) index--;
        while (index > 0 && this.target.charCodeAt(index - 1) !== 32) index--;
      }
    }
    const expected = this.target.charCodeAt(index); // NaN-safe int compare
    const correct = !isBackspace && key.charCodeAt(0) === expected && key.length === 1;

    this.bufT[i] = t;
    this.bufKey[i] = key;
    this.bufCode[i] = e.code;
    this.bufIndex[i] = index;
    this.bufFlags[i] =
      (correct ? Flag.Correct : 0) | (isBackspace ? Flag.Correction : 0) | (e.repeat ? Flag.Repeat : 0);
    this.bufMods[i] =
      (e.shiftKey ? MOD_SHIFT : 0) | (e.ctrlKey ? MOD_CTRL : 0) | (e.altKey ? MOD_ALT : 0) | (e.metaKey ? MOD_META : 0);
    this.count++;
    if (!isBackspace) {
      this.attempts++;
      if (correct) this.okNow++;
      else this.misses++;
    }

    if (isBackspace) {
      while (this.cursor > index) {
        this.cursor--;
        if (this.posState[this.cursor] === 1) this.okNow--;
        this.posState[this.cursor] = 0;
        this.posTyped[this.cursor] = "";
        this.markDirty(this.cursor);
      }
    } else if (correct || this.opts.policy !== "strict") {
      this.posState[this.cursor] = correct ? 1 : 2;
      this.posTyped[this.cursor] = key;
      this.markDirty(this.cursor);
      this.cursor++;
      if (!correct && this.opts.policy === "sudden") {
        this.failedAt = this.cursor - 1;
        this.done = true;
      }
      const atBoundary = this.finishRequested && (key === " " || key === "\n");
      if (this.cursor >= this.target.length || atBoundary) this.done = true;
    } else {
      // strict mode: caret does not advance on error (§6.4)
      this.posState[this.cursor] = 2;
      this.posTyped[this.cursor] = key;
      this.markDirty(this.cursor);
    }

    this.scheduleRender();
  };

  handleKeyup = (e: KeyboardEvent): void => {
    const upT = e.timeStamp;
    const start = this.count - 1;
    const lowest = Math.max(0, this.count - 8);
    for (let n = start; n >= lowest; n--) {
      const i = n & (CAPACITY - 1);
      if (this.bufCode[i] === e.code && Number.isNaN(this.bufTUp[i])) {
        this.bufTUp[i] = upT;
        break;
      }
    }
  };

  handleCompositionStart = (): void => {
    this.composing = true; // IME input fails safe, not dirty (§6.2 rule 6)
  };

  handleCompositionEnd = (): void => {
    this.composing = false;
  };

  handleBlur = (): void => {
    this.lastT = 0; // the pause gap must not count toward active time
    this.setPaused(true);
  };

  private setPaused(p: boolean): void {
    if (this.paused === p) return;
    this.paused = p;
    this.opts.onPauseChange?.(p);
  }

  private markDirty(index: number): void {
    if (this.dirtyCount < this.dirty.length) {
      this.dirty[this.dirtyCount++] = index;
    }
  }

  private scheduleRender(): void {
    if (this.rafScheduled) return;
    this.rafScheduled = true;
    requestAnimationFrame(this.render);
  }

  /** Swap a span's glyph only when it changes: text writes force layout. */
  private paint(span: HTMLElement, cls: string, text: string): void {
    if (span.className !== cls) span.className = cls;
    if (span.textContent !== text) span.textContent = text;
  }

  private render = (): void => {
    this.rafScheduled = false;
    if (!this.spanHost) return;
    const showErrors = this.opts.showErrors;

    for (let d = 0; d < this.dirtyCount; d++) {
      const idx = this.dirty[d]!;
      const span = this.spans[idx];
      if (!span) continue;
      const state = this.posState[idx];
      const want = this.target[idx]!;
      if (state === 1) {
        this.paint(span, "tc-ok", want);
      } else if (state === 2 && showErrors) {
        // Show the typed character, not the expected one (§18.5). Spaces and
        // line ends keep their own glyph, or the line would re-wrap mid-type.
        const typed = this.posTyped[idx]!;
        const fixed = want === " " || want === "\n" || typed === "\n" || typed === "\t" || typed === " ";
        this.paint(span, "tc-err", fixed ? want : typed);
      } else if (state === 2) {
        this.paint(span, "tc-ok", want); // blind mode: no live feedback
      } else {
        this.paint(span, "tc-pending", want);
      }
    }
    this.dirtyCount = 0;

    if (this.spans.length < this.target.length && this.spans.length - this.cursor < SPAN_AHEAD) {
      this.growSpans(this.cursor + SPAN_AHEAD + SPAN_BATCH);
    }

    // Caret + line scroll (layout reads are allowed here, never in keydown).
    if (this.caretEl && this.scrollEl && this.spans.length > 0) {
      if (this.pitch === 0) {
        this.pitch = parseFloat(getComputedStyle(this.scrollEl).lineHeight) || 1;
        this.originTop = this.spans[0]!.offsetTop;
      }
      this.moveTo(this.caretEl, this.cursor);
      const cur = this.spans[Math.min(this.cursor, this.spans.length - 1)]!;
      const line = Math.round((cur.offsetTop - this.originTop) / this.pitch);
      // The previous line stays visible above the current one (§18.5).
      this.scrollEl.style.transform = `translateY(${-Math.max(0, line - 1) * this.pitch}px)`;
    }

    if (this.lastKeydownT > 0) {
      this.paintLatencies.push(performance.now() - this.lastKeydownT);
      this.lastKeydownT = 0;
    }

    if (this.emitted < this.count) {
      if (this.emitted === 0) this.opts.onStart?.();
      for (; this.emitted < this.count; this.emitted++) {
        const i = this.emitted & (CAPACITY - 1);
        const flags = this.bufFlags[i]!;
        this.opts.onStroke?.(this.bufCode[i]!, (flags & Flag.Correct) !== 0, (flags & Flag.Correction) !== 0);
      }
    }

    this.opts.onProgress?.(this.cursor, this.target.length);
    if (this.done && !this.completed) {
      this.completed = true;
      this.opts.onComplete?.();
    }
  };

  private completed = false;

  /**
   * Put a caret-like element at a character position; fractions glide between
   * neighbours. For the ghost and the chaser, on the caller's rAF loop.
   */
  moveTo(el: HTMLElement, pos: number): void {
    const i = Math.max(0, Math.min(this.spans.length, Math.floor(pos)));
    const span = this.spans[Math.min(i, this.spans.length - 1)];
    if (!span) return;
    let x = span.offsetLeft;
    const w = span.offsetWidth;
    if (i >= this.spans.length) x += w; // past the last character
    else x += w * Math.max(0, Math.min(1, pos - i));
    el.style.transform = `translate(${x}px, ${span.offsetTop}px)`;
  }

  /** Fade characters the chaser has passed. Monotonic, so work per frame is tiny. */
  markGone(pos: number): void {
    const end = Math.min(this.spans.length, Math.floor(pos));
    for (; this.goneUpTo < end; this.goneUpTo++) this.spans[this.goneUpTo]!.dataset["gone"] = "1";
  }

  /** Materialize keystrokes [from, count) — off the hot path. */
  getKeystrokesSince(from: number): Keystroke[] {
    const first = Math.max(from, this.count - CAPACITY);
    const out: Keystroke[] = [];
    for (let n = first; n < this.count; n++) {
      const i = n & (CAPACITY - 1);
      const flags = this.bufFlags[i]!;
      const index = this.bufIndex[i]!;
      out.push({
        t: this.bufT[i]!,
        tUp: Number.isNaN(this.bufTUp[i]!) ? null : this.bufTUp[i]!,
        code: this.bufCode[i]!,
        key: this.bufKey[i]!,
        expected: this.target[index] ?? "",
        index,
        correct: (flags & Flag.Correct) !== 0,
        isCorrection: (flags & Flag.Correction) !== 0,
        repeat: (flags & Flag.Repeat) !== 0,
        modifiers: this.bufMods[i]!,
      });
    }
    return out;
  }

  getKeystrokes(): Keystroke[] {
    return this.getKeystrokesSince(0);
  }
}
