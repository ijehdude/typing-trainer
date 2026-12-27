import {
  corpusByDomain, lexicon, PROPER_NOUNS, typeableWords, unlockOrder,
  type Domain, type Layout,
} from '@typing-trainer/content';
import { CONFIG, type EngineConfig } from '../config';
import { CURRICULUM } from '../curriculum/index';
import { generate } from '../generators/index';
import { createRng, type Rng } from '../rand';
import type { Finger } from '../types';

/**
 * The lesson path (PRD §26.3): a map, not a rail — every lesson is open, one
 * is recommended. New keys are met on the board itself, by pressing them, and
 * then used in real words straight away; there is no `fff jjj` stage and no
 * invented word anywhere (§10.1 minStage).
 */

export type LessonChapter = 'keys' | 'writing' | 'speed' | 'real';

export interface Lesson {
  id: string;
  chapter: LessonChapter;
  title: string;
  /** One sentence of technique, shown before the lesson starts. */
  blurb: string;
  /** Keys introduced here (key lessons only). */
  newKeys: string[];
  /** Letters available so far (key lessons only); null = everything. */
  allowed: string | null;
  /** Patterns emphasised in the text. */
  focus: string[];
}

export type LessonStep =
  /** Keys light up on the board; press each one. */
  | { kind: 'meet'; label: string; prompts: string[] }
  | { kind: 'type'; label: string; text: string };

export const CHAPTERS: ReadonlyArray<{ id: LessonChapter; title: string; blurb: string }> = [
  { id: 'keys', title: 'Find every key', blurb: 'Two new letters at a time, used in real words from the first minute.' },
  { id: 'writing', title: 'Write properly', blurb: 'Capitals, commas, quotes and digits, without looking down.' },
  { id: 'speed', title: 'Join the letters', blurb: 'Fast typing is fast pairs. Each lesson works on one kind of movement.' },
  { id: 'real', title: 'Real text', blurb: 'The kind of thing you actually type.' },
];

const FINGER_NAMES: Record<Finger, string> = {
  LP: 'left little finger', LR: 'left ring finger', LM: 'left middle finger', LI: 'left index finger',
  LT: 'left thumb', RT: 'right thumb', RI: 'right index finger', RM: 'right middle finger',
  RR: 'right ring finger', RP: 'right little finger',
};

export const fingerName = (f: Finger): string => FINGER_NAMES[f];

/** Where a key lives, in words: "left ring finger, up from S". */
export function keyHint(char: string, layout: Layout): string {
  const entry = layout.charIndex[char];
  if (!entry) return '';
  const def = layout.keys[entry.code]!;
  const home = Object.values(layout.keys).find((k) => k.finger === def.finger && k.homeDistance === 0);
  const finger = FINGER_NAMES[def.finger];
  if (!home || def.row === 4) return finger;
  const H = home.char.toUpperCase();
  if (home.code === def.code) return `${finger}, its resting key`;
  if (def.row === home.row) return `${finger}, one step ${def.col > home.col ? 'right' : 'left'} of ${H}`;
  const rows = home.row - def.row;
  return `${finger}, ${rows > 1 ? 'two rows ' : ''}${rows > 0 ? 'up' : 'down'} from ${H}`;
}

function keyGroups(layout: Layout, cfg: EngineConfig): string[][] {
  const isHome = (hand: 'L' | 'R') => (c: string) => {
    const k = layout.keys[layout.charIndex[c]!.code]!;
    return k.row === 2 && k.hand === hand;
  };
  const order = [...unlockOrder(layout)];
  const left = order.filter(isHome('L'));
  const right = order.filter(isHome('R'));
  const rest = order.filter((c) => !left.includes(c) && !right.includes(c));

  const groups: string[][] = [left, right];
  const per = cfg.lessons.lettersPerLesson;
  for (let i = 0; i < rest.length; i += per) groups.push(rest.slice(i, i + per));
  // A lone last letter joins the lesson before it.
  if (groups.length > 2 && groups[groups.length - 1]!.length < per) {
    const tail = groups.pop()!;
    groups[groups.length - 1]!.push(...tail);
  }

  // A lesson must stand on real words; merge forward until it can. (Dvorak's
  // left home row is all vowels, for instance.)
  const merged: string[][] = [];
  let pending: string[] = [];
  let unlocked = '';
  for (const g of groups) {
    pending.push(...g);
    if (typeableWords(new Set(unlocked + pending.join(''))).length < cfg.lessons.minWords) continue;
    merged.push(pending);
    unlocked += pending.join('');
    pending = [];
  }
  return merged;
}

const list = (xs: string[]): string =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

export function buildLessonPath(layout: Layout, cfg: EngineConfig = CONFIG): Lesson[] {
  const out: Lesson[] = [];
  let unlocked = '';
  keyGroups(layout, cfg).forEach((keys, i) => {
    unlocked += keys.join('');
    const caps = keys.map((k) => k.toUpperCase());
    const home = keys.every((k) => layout.keys[layout.charIndex[k]!.code]!.row === 2);
    out.push({
      id: `keys-${i + 1}`,
      chapter: 'keys',
      title: home && keys.length > 3 ? `Home row, ${FINGER_NAMES[layout.keys[layout.charIndex[keys[0]!]!.code]!.finger].split(' ')[0]} hand` : list(caps),
      blurb: home && keys.length > 3
        ? 'Rest your fingers here. The two bumps on the board mark your index fingers; every other key is measured from this row.'
        : keys.map((k) => `${k.toUpperCase()}: ${keyHint(k, layout)}.`).join(' '),
      newKeys: keys,
      allowed: unlocked,
      focus: keys,
    });
  });

  const free = (
    id: string, chapter: LessonChapter, title: string, blurb: string, focus: string[] = [],
  ) => out.push({ id, chapter, title, blurb, newKeys: [], allowed: null, focus });

  free('capitals', 'writing', 'Capitals', 'Hold shift with the hand that is not typing the letter. It keeps both hands in place.');
  free('sentences', 'writing', 'Commas and full stops', 'Type the mark and the space after it as one movement.', [',', '.']);
  free('quotes', 'writing', 'Quotes and apostrophes', `Both marks are one key: ${keyHint("'", layout)}. Let the hand travel, then come back to rest.`, ["'", '"']);
  free('numbers', 'writing', 'Digits', 'Reach from the home row and return. Anchor with the hand that is not reaching.');

  const unit = (id: string) => CURRICULUM.find((u) => u.id === id)!.targets(layout);
  free('common-pairs', 'speed', 'Common pairs', 'A handful of letter pairs make up much of English. Make them one motion each.', unit('common-bigrams').slice(0, 8));
  free('alternation', 'speed', 'Hand to hand', 'Start moving the next hand before the first key is down.', unit('hand-alternation').slice(0, 6));
  free('same-finger', 'speed', 'Same-finger pairs', 'One finger, two keys in a row. Slide rather than lift and land.', unit('sfb').slice(0, 6));
  free('row-jumps', 'speed', 'Row jumps', 'Top row to bottom row and back. Move the hand, not only the finger.', unit('row-jumps').slice(0, 6));

  free('everyday', 'real', 'Everyday sentences', 'Read one word ahead of the word you are typing.');
  free('stories', 'real', 'Stories', 'Longer sentences. Aim for an even beat instead of bursts.');
  free('email', 'real', 'Work email', 'Names, times and polite phrases, the things you type every day.');
  free('messages', 'real', 'Messages', 'No capitals and little punctuation. Good for finding your top gear.');
  free('code', 'real', 'Code', 'Brackets, arrows and indentation. Line ends are typed with Enter.');
  return out;
}

const REAL_DOMAINS: Record<string, Domain[]> = {
  sentences: ['general', 'prose'],
  quotes: ['punctuation_heavy'],
  numbers: ['numbers'],
  everyday: ['general'],
  stories: ['prose'],
  email: ['work_email'],
  messages: ['chat'],
  code: ['code_js', 'code_ts'],
};

/** Draws from `pool`, removing what it takes, so passes never overlap. */
function pickPassages(pool: string[], minChars: number, rng: Rng, joiner: string): string {
  let out = '';
  while (out.length < minChars && pool.length > 0) {
    const [t] = pool.splice(rng.int(pool.length), 1);
    out += (out === '' ? '' : joiner) + t!;
  }
  return out;
}

function shuffledWords(pool: readonly string[], minChars: number, rng: Rng): string {
  const words: string[] = [];
  let len = 0;
  while (len < minChars) {
    const w = pool[rng.int(pool.length)]!;
    if (words.slice(-4).includes(w)) continue;
    words.push(w);
    len += w.length + 1;
  }
  return words.join(' ');
}

/**
 * Words for a key lesson. The new keys take turns, so a rare letter gets the
 * same practice as a common one; `newEvery` spaces them among known letters.
 */
function keyWords(lesson: Lesson, minChars: number, newEvery: number, rng: Rng): string {
  const pool = typeableWords(new Set(lesson.allowed!));
  const byKey = lesson.newKeys
    .map((k) => pool.filter((w) => w.includes(k)).slice(0, 60))
    .filter((ws) => ws.length > 0);
  const words: string[] = [];
  let len = 0;
  let turn = rng.int(byKey.length);
  while (len < minChars) {
    const source = words.length % newEvery === 0 ? byKey[turn++ % byKey.length]! : pool;
    const fresh = source.filter((w) => !words.slice(-3).includes(w));
    const from = fresh.length > 0 ? fresh : pool.filter((w) => w !== words[words.length - 1]);
    const w = from[rng.int(from.length)]!;
    words.push(w);
    len += w.length + 1;
  }
  return words.join(' ');
}

export function lessonSteps(lesson: Lesson, seed: number, cfg: EngineConfig = CONFIG): LessonStep[] {
  const rng = createRng(seed);
  const c = cfg.lessons;

  if (lesson.chapter === 'keys') {
    // Shuffled rounds, so every key comes up equally often but the order
    // cannot be memorised. With few keys a repeat across rounds is allowed:
    // two keys that strictly alternate would teach a rhythm, not positions.
    const prompts: string[] = [];
    const rounds = Math.max(2, Math.ceil(c.meetPrompts / lesson.newKeys.length));
    const strict = lesson.newKeys.length > 3;
    for (let r = 0; r < rounds; r++) {
      const bag = [...lesson.newKeys];
      while (bag.length > 0) {
        let i = rng.int(bag.length);
        if (strict && bag.length > 1 && bag[i] === prompts[prompts.length - 1]) i = (i + 1) % bag.length;
        prompts.push(bag.splice(i, 1)[0]!);
      }
    }
    return [
      { kind: 'meet', label: 'Meet the keys', prompts },
      { kind: 'type', label: 'Use them', text: keyWords(lesson, c.wordChars, 1, rng) },
      { kind: 'type', label: 'Mix them in', text: keyWords(lesson, c.flowChars, 3, rng) },
    ];
  }

  const domains = REAL_DOMAINS[lesson.id];
  if (domains) {
    const joiner = lesson.id === 'code' ? '\n' : ' ';
    const pool = domains.flatMap((d) => corpusByDomain(d)).map((x) => x.text);
    return [
      { kind: 'type', label: 'First pass', text: pickPassages(pool, c.wordChars, rng, joiner) },
      { kind: 'type', label: 'Second pass', text: pickPassages(pool, c.flowChars, rng, joiner) },
    ];
  }
  if (lesson.id === 'capitals') {
    return [
      { kind: 'type', label: 'Names and places', text: shuffledWords(PROPER_NOUNS, c.wordChars, rng) },
      {
        kind: 'type', label: 'Among other words',
        text: shuffledWords([...PROPER_NOUNS, ...lexicon().slice(0, 60)], c.flowChars, rng),
      },
    ];
  }
  // Movement lessons: dense words first, then sentences chosen for the pattern.
  return [
    { kind: 'type', label: 'In words', text: generate({ stage: 2, targets: lesson.focus, length: c.wordChars, seed: seed + 1 }, cfg).text },
    { kind: 'type', label: 'In sentences', text: generate({ stage: 4, targets: lesson.focus, length: c.flowChars, seed: seed + 2 }, cfg).text },
  ];
}

/** 0 = try again, 1–3 marks. Accuracy only: speed follows on its own. */
export function lessonMarks(accuracy: number, cfg: EngineConfig = CONFIG): 0 | 1 | 2 | 3 {
  return cfg.lessons.markAccuracy.filter((a) => accuracy >= a).length as 0 | 1 | 2 | 3;
}

export interface LessonRecord {
  marks: 0 | 1 | 2 | 3;
  bestWpm: number;
  bestAccuracy: number;
  completedAt: number;
}

export type LessonProgress = Record<string, LessonRecord>;

export function recordLesson(
  progress: Readonly<LessonProgress>, id: string,
  result: { accuracy: number; wpm: number; at: number }, cfg: EngineConfig = CONFIG,
): LessonProgress {
  const prev = progress[id];
  const marks = lessonMarks(result.accuracy, cfg);
  return {
    ...progress,
    [id]: {
      marks: Math.max(prev?.marks ?? 0, marks) as LessonRecord['marks'],
      bestWpm: Math.max(prev?.bestWpm ?? 0, result.wpm),
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, result.accuracy),
      completedAt: result.at,
    },
  };
}

/** The first lesson not yet passed; null when the path is complete. */
export function nextLesson(
  path: readonly Lesson[], progress: Readonly<LessonProgress>,
  opts: { skipKeys?: boolean; after?: string } = {},
): Lesson | null {
  const open = (l: Lesson) => (progress[l.id]?.marks ?? 0) === 0 && !(opts.skipKeys && l.chapter === 'keys');
  // Someone who jumped in halfway goes on from there, not back to the start.
  const from = opts.after === undefined ? 0 : path.findIndex((l) => l.id === opts.after) + 1;
  return path.slice(from).find(open) ?? path.find(open) ?? null;
}
