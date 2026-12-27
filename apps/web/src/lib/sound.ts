import { getPrefs, type SoundId } from "./prefs";

/**
 * Key sounds, synthesised once into buffers — no audio files. Playback runs on
 * the rAF path, never inside the keydown handler (PRD §19.3): starting a
 * source allocates.
 */

type Voice = Exclude<SoundId, "off">;
type Note = "key" | "space" | "miss" | "cap" | "done";

const RATE = 44_100;
const VARIANTS = 5; // consecutive keys never sound machine-identical

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const cache = new Map<string, AudioBuffer[]>();

/** Small deterministic noise source; quality does not matter, variety does. */
function noise(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (Math.imul(a, 1_103_515_245) + 12_345) | 0;
    return ((a >>> 8) / 8_388_608) - 1;
  };
}

interface Layer {
  /** "noise", or a frequency in Hz. */
  src: "noise" | number;
  gain: number;
  /** Time constant of the decay, ms. */
  decay: number;
  delay?: number;
  /** One-pole low-pass / high-pass cutoffs for noise, Hz. */
  lp?: number;
  hp?: number;
  /** Pitch falls to this fraction over the decay. */
  drop?: number;
}

const KEY_LAYERS: Record<Voice, Layer[]> = {
  thock: [
    { src: 165, gain: 0.7, decay: 16, drop: 0.7 },
    { src: 330, gain: 0.22, decay: 9 },
    { src: "noise", gain: 0.55, decay: 5, lp: 1500 },
  ],
  click: [
    { src: "noise", gain: 0.5, decay: 1.6, hp: 2600 },
    { src: 3900, gain: 0.14, decay: 3 },
    { src: "noise", gain: 0.32, decay: 2, hp: 2000, delay: 9 },
    { src: 240, gain: 0.2, decay: 9 },
  ],
  typewriter: [
    { src: "noise", gain: 0.6, decay: 4, hp: 900 },
    { src: 1720, gain: 0.16, decay: 22 },
    { src: 2710, gain: 0.1, decay: 16 },
    { src: 118, gain: 0.5, decay: 15, drop: 0.8 },
  ],
  soft: [
    { src: 205, gain: 0.26, decay: 12, drop: 0.8 },
    { src: "noise", gain: 0.26, decay: 7, lp: 800 },
  ],
};

const FIXED_LAYERS: Record<Exclude<Note, "key" | "space">, Layer[]> = {
  miss: [
    { src: 98, gain: 0.5, decay: 34, drop: 0.75 },
    { src: "noise", gain: 0.2, decay: 12, lp: 500 },
  ],
  cap: [
    { src: 210, gain: 0.5, decay: 14, drop: 0.7 },
    { src: "noise", gain: 0.5, decay: 4, lp: 3200 },
    { src: 640, gain: 0.12, decay: 26 },
  ],
  done: [
    { src: 523.25, gain: 0.26, decay: 130 },
    { src: 2093, gain: 0.05, decay: 45 },
    { src: 783.99, gain: 0.26, decay: 210, delay: 110 },
    { src: 3136, gain: 0.05, decay: 60, delay: 110 },
  ],
};

function render(layers: Layer[], pitch: number, seed: number): AudioBuffer {
  const lenMs = Math.max(...layers.map((l) => (l.delay ?? 0) + l.decay * 6)) + 4;
  const buf = ctx!.createBuffer(1, Math.ceil((lenMs / 1000) * RATE), RATE);
  const out = buf.getChannelData(0);
  for (const l of layers) {
    const start = Math.floor(((l.delay ?? 0) / 1000) * RATE);
    const rnd = noise(seed + start + 1);
    const lpA = l.lp ? 1 - Math.exp((-2 * Math.PI * l.lp) / RATE) : 1;
    const hpA = l.hp ? 1 - Math.exp((-2 * Math.PI * l.hp) / RATE) : 0;
    let lp = 0;
    let hp = 0;
    let phase = 0;
    for (let i = start; i < out.length; i++) {
      const ms = ((i - start) / RATE) * 1000;
      const env = Math.exp(-ms / l.decay) * Math.min(1, ms / 0.4);
      let v: number;
      if (l.src === "noise") {
        lp += lpA * (rnd() - lp);
        hp += hpA * (lp - hp);
        v = l.hp ? lp - hp : lp;
      } else {
        const f = l.src * pitch * (1 - (1 - (l.drop ?? 1)) * (1 - Math.exp(-ms / l.decay)));
        phase += (2 * Math.PI * f) / RATE;
        v = Math.sin(phase);
      }
      out[i]! += v * env * l.gain;
    }
  }
  return buf;
}

function buffers(voice: Voice, note: Note): AudioBuffer[] {
  const id = `${voice}:${note}`;
  let set = cache.get(id);
  if (!set) {
    const layers = note === "key" || note === "space" ? KEY_LAYERS[voice] : FIXED_LAYERS[note];
    const base = note === "space" ? 0.78 : 1;
    const count = note === "done" ? 1 : VARIANTS;
    set = Array.from({ length: count }, (_, i) =>
      render(layers, base * (count === 1 ? 1 : 0.95 + i * 0.025), i * 977),
    );
    cache.set(id, set);
  }
  return set;
}

let turn = 0;

/** Play a note in the user's chosen voice. A no-op when sound is off. */
export function play(note: Note, voice: SoundId = getPrefs().sound): void {
  if (voice === "off" || typeof AudioContext === "undefined") return;
  try {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: "interactive" });
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    master!.gain.value = getPrefs().volume;
    const set = buffers(voice, note);
    const src = ctx.createBufferSource();
    src.buffer = set[turn++ % set.length]!;
    src.connect(master!);
    src.start();
  } catch {
    // Sound is decoration; it must never interrupt typing.
  }
}
