/** Block lengths are fractions of a minute; show them as people say them. */
export function formatDuration(minutes: number): string {
  if (!Number.isInteger(minutes)) return `${Math.round(minutes * 60)} seconds`;
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

export const wpm1 = (x: number): string => x.toFixed(1);
export const pct1 = (x: number): string => `${(x * 100).toFixed(1)}%`;

/** "A", "A and B", "A, B and C". */
export function listOf(xs: readonly string[]): string {
  return xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** How a character is written on its key. */
export const legendOf = (ch: string): string =>
  ch === " " ? "Space" : ch === "\n" ? "Enter" : ch.toUpperCase();

const NAMES: Record<string, string> = {
  ",": "comma", ".": "full stop", "'": "apostrophe", ";": "semicolon", "/": "slash", "\\": "backslash",
  "[": "left bracket", "]": "right bracket", "-": "hyphen", "=": "equals", "`": "backtick", "#": "hash",
};

/** A key as it reads in a sentence: "comma", not ",". */
export const keyName = (ch: string): string => NAMES[ch] ?? legendOf(ch);

/** A pattern for reading aloud: "T then H". */
export const patternName = (p: string): string => [...p].map(keyName).join(" then ");
