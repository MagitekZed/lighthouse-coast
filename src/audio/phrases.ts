// What the coast hums to itself, as plain data: short phrases with silence between them.
// No AudioContext here, so taste (no held tone, never twice the same) is tested headless.
import { DORIAN, D4, pitchClass } from './theory';

export type Timbre = 'felt' | 'harp' | 'reed' | 'whistle' | 'bow' | 'air';
/** safe: endings settle. tense: endings stay open. */
export type Ease = 'safe' | 'even' | 'tense';

export interface Tone {
  /** Beats after the phrase begins. */
  readonly at: number;
  readonly note: number;
  /** Seconds until it has died away. */
  readonly length: number;
  /** 0..1 */
  readonly level: number;
  readonly pan: number;
  readonly timbre: Timbre;
}
export type Kind = 'line' | 'swell' | 'hymn' | 'pair' | 'ripple' | 'echo' | 'haze' | Herald;
/** What the coast's own four notes announce: nightfall, daybreak, and the tide turning in the Great Storm. */
export type Herald = 'dusk' | 'dawn' | 'turn';
export interface Phrase {
  readonly kind: Kind;
  readonly tones: readonly Tone[];
}
export interface Bell {
  readonly note: number;
  /** Seconds. */
  readonly t: number;
}
export interface Scene {
  readonly night: boolean;
  readonly ease: Ease;
  readonly palette: Palette;
  /** How many of tonight's lamps still burn, as a share. The music thins as they go out. */
  readonly burning: number;
  /** What the lamps have just played, oldest first. */
  readonly bells: readonly Bell[];
}

/** One coast's corner of D dorian. Chords are pitch classes, root first. */
export interface Palette {
  readonly scale: readonly number[];
  readonly safe: readonly (readonly number[])[];
  readonly open: readonly (readonly number[])[];
  /** Falls at dusk, climbs at dawn, and turns up in the melodies. */
  readonly motif: readonly number[];
  readonly lead: readonly Timbre[];
  readonly body: readonly Timbre[];
}

/** Beats after the tide begins to turn when the four notes, having fallen, start back. */
export const TURN = 3;

/** No tone outlasts this, so that with the reverb nothing is heard for eight seconds. */
export const LONGEST = 5.8;

const [C, D, E, F, G, A, B] = [0, 2, 4, 5, 7, 9, 11];

const PALETTES: Readonly<Record<string, Palette>> = {
  'first-light': {
    scale: [D, E, F, G, A, C], motif: [74, 69, 65, 62], lead: ['felt', 'whistle'], body: ['air'],
    safe: [[D, A, F, E], [F, C, A, D], [C, G, E, D]], open: [[D, A, E], [G, C, F], [D, G, C]],
  },
  'two-clocks': {
    scale: [D, E, G, A, B], motif: [74, 67, 71, 62], lead: ['harp', 'felt'], body: ['bow', 'air'],
    safe: [[G, D, B], [G, D, B, E, A], [D, A, F, C]], open: [[A, E, B], [G, C, D], [E, A, D]],
  },
  'blind-side': {
    scale: [A, C, D, E, G], motif: [72, 69, 64, 57], lead: ['felt', 'reed'], body: ['bow'],
    safe: [[A, E, C, G], [C, G, E], [D, A, F]], open: [[E, B, A], [A, D, E], [D, G, E]],
  },
  'yellow-fields': {
    scale: [F, G, A, B, C, E], motif: [72, 71, 67, 65], lead: ['reed', 'harp'], body: ['air'],
    safe: [[F, C, A, E], [C, G, E], [G, D, B]], open: [[F, B, C], [G, C, D], [A, D, G]],
  },
  'stepping-stones': {
    scale: [D, E, G, A, B], motif: [74, 71, 69, 64], lead: ['felt', 'harp'], body: ['bow', 'air'],
    safe: [[G, D, B, E], [A, E, C], [D, A, F]], open: [[A, D, E], [G, C, D], [E, B, A]],
  },
  haar: {
    scale: [B, D, E, G, A], motif: [71, 69, 64, 62], lead: ['whistle', 'felt'], body: ['air'],
    safe: [[G, D, B, E], [C, G, E, B], [D, A, F]], open: [[E, A, D], [B, E, A], [E, B, F]],
  },
  'old-station': {
    scale: [A, B, D, E, G], motif: [69, 71, 67, 62], lead: ['harp', 'reed'], body: ['bow', 'air'],
    safe: [[A, E, C, G], [G, D, B], [D, A, F, E]], open: [[A, D, E], [E, A, B], [G, C, D]],
  },
  'shifting-bar': {
    scale: [C, D, F, G, A], motif: [72, 67, 69, 62], lead: ['harp', 'whistle'], body: ['bow', 'air'],
    safe: [[F, C, A], [D, A, F, C], [C, G, E]], open: [[C, G, D], [G, D, A], [D, G, C]],
  },
  equinox: {
    scale: [D, E, F, G, A, C], motif: [74, 72, 67, 62], lead: ['reed', 'whistle'], body: ['bow'],
    safe: [[D, A, F], [C, G, E], [A, E, C]], open: [[D, A, E], [C, G, D], [E, B, F]],
  },
  // E and F lie against each other here, and B under them: cold rock on both sides.
  'long-gallery': {
    scale: [E, F, A, B, D], motif: [76, 71, 69, 65], lead: ['whistle', 'harp'], body: ['air', 'bow'],
    safe: [[D, A, E, F], [A, E, B, D], [F, C, E, A]], open: [[E, B, F], [B, E, A], [E, A, D]],
  },
  // No E, so nothing leans anywhere. The four notes climb before they come down, over the hill, and rest on G.
  oxbow: {
    scale: [G, A, B, C, D, F], motif: [71, 74, 69, 67], lead: ['reed', 'felt'], body: ['air', 'bow'],
    safe: [[G, D, A, B], [F, C, A, G], [D, A, F]], open: [[C, G, D], [F, C, G], [A, D, G]],
  },
};
const ORDER = Object.values(PALETTES);

/** Watch Island has no colour of its own: every night borrows another coast's. */
export const paletteFor = (map: string, night: number): Palette =>
  PALETTES[map] ?? ORDER[night % ORDER.length]!;

type Weights = Partial<Record<Kind, number>>;
const DAY: Weights = { line: 4, pair: 2, ripple: 2, haze: 1.5 };
const NIGHT: Readonly<Record<Ease, Weights>> = {
  safe: { swell: 3, echo: 3, line: 1.5, hymn: 2, ripple: 1 },
  even: { swell: 3, echo: 3, line: 2, pair: 2 },
  tense: { swell: 3, echo: 2, pair: 3 },
};
/** Seconds of sea alone after a phrase: least, and how much more at most. */
const REST: Readonly<Record<Ease | 'day', readonly [number, number]>> = {
  day: [1.5, 6], safe: [1, 4.5], even: [1.5, 4.5], tense: [0.5, 3.5],
};
const STEPS = [-2, -1, -1, 1, 1, 2, 3];
const BEATS = [1, 1, 1.5, 2, 2, 3];
/** Notes a melody comes to rest on, or hangs from. */
const HOME = [D, F, A];
const AWAY = [E, G, B, C];

export class Composer {
  /** The notes of the last few phrases, and the last kind. */
  private recent: string[] = [];
  private kind: Kind | null = null;
  private was: Ease = 'even';

  constructor(private readonly random: () => number = Math.random) {}

  next(scene: Scene): Phrase {
    const relief = scene.night && scene.ease === 'safe' && this.was === 'tense';
    this.was = scene.ease;
    for (let tries = 0; ; tries++) {
      const phrase = thinned(this.write(relief ? 'hymn' : this.choose(scene), scene), scene.burning);
      const notes = phrase.tones.map((t) => t.note).join(' ');
      if (tries < 20 && (this.recent.includes(notes) || (!relief && phrase.kind === this.kind))) continue;
      this.recent = [...this.recent.slice(-5), notes];
      this.kind = phrase.kind;
      return phrase;
    }
  }

  /** Seconds of sea alone. Now and then it is long enough to be forgotten. */
  rest(scene: Scene): number {
    const [least, more] = REST[scene.night ? scene.ease : 'day'];
    return least + this.random() * more + (this.random() < 0.12 ? 6 : 0) + 4 * (1 - scene.burning);
  }

  /** The swell beneath the coast's own motif at nightfall and daybreak, and as the tide turns. */
  herald(kind: Herald, scene: Scene): Phrase {
    if (kind === 'turn') return { kind, tones: this.turn(scene) };
    const dusk = kind === 'dusk';
    const chord = dusk || scene.ease === 'tense' ? this.pick(scene.palette.open) : scene.palette.safe[0]!;
    const notes = this.voicing(chord, dusk ? 45 : 57, dusk ? 66 : 79).slice(0, 3);
    return {
      kind,
      tones: notes.map((note, i) => this.tone((dusk ? 0.5 : 1) + i * 0.5, note, LONGEST, 0.8, this.pick(scene.palette.body))),
    };
  }

  /** A chord that rests, and under the notes as they turn back another that does not. */
  private turn({ palette }: Scene): Tone[] {
    const under = (chord: readonly number[], at: number, length: number): Tone[] => {
      const timbre = this.pick(palette.body);
      return this.voicing(chord, 45, 66).slice(0, 3).map((note, i) => this.tone(at + i * 0.25, note, length, 0.95, timbre));
    };
    return [...under(palette.safe[0]!, 0.5, 3.6), ...under(this.pick(palette.open), TURN, LONGEST)];
  }

  // ── Kinds of phrase ────────────────────────────────────────────────────────
  private choose(scene: Scene): Kind {
    const { ease, bells, night, burning } = scene;
    // Lamp by lamp the full chords go, and single notes are left.
    const full: readonly Kind[] = ['swell', 'hymn', 'ripple'];
    const weights: Weights = burning < 1 ? { line: 2, pair: 2, ...NIGHT[ease] } : night ? NIGHT[ease] : DAY;
    const table = (Object.entries(weights) as [Kind, number][]).map(([kind, w]): [Kind, number] => [kind, full.includes(kind) ? w * burning : w]);
    const able = table.filter(([kind]) => kind !== 'echo' || new Set(bells.map((b) => b.note)).size > 1);
    let r = this.random() * able.reduce((a, [, w]) => a + w, 0);
    return (able.find(([, w]) => (r -= w) < 0) ?? able[0]!)[0];
  }

  private write(kind: Kind, scene: Scene): Phrase {
    switch (kind) {
      case 'line': return { kind, tones: this.line(scene, 3 + this.whole(3), 0) };
      case 'swell': return { kind, tones: this.swell(scene, 4) };
      case 'hymn': return { kind, tones: [...this.swell(scene, 3), ...this.line(scene, 3, 2)] };
      case 'haze': return { kind, tones: this.swell(scene, 2) };
      case 'pair': return { kind, tones: this.pair(scene) };
      case 'ripple': return { kind, tones: this.ripple(scene) };
      default: return { kind: 'echo', tones: this.echo(scene) };
    }
  }

  private swell(scene: Scene, size: number): Tone[] {
    const { night, ease } = scene;
    const [lo, hi] = !night ? [65, 86] : ease === 'tense' ? [45, 66] : [48, 76];
    const notes = this.voicing(this.chord(scene), lo, hi).slice(0, size);
    if (this.random() < 0.3) notes.reverse();
    const gap = this.pick([0.25, 0.5, 0.75, 1]);
    const timbre = this.pick(scene.palette.body);
    return notes.map((note, i) => this.tone(i * gap, note, 4 + this.random() * (LONGEST - 4), night ? 0.85 : 0.5, timbre));
  }

  private line(scene: Scene, count: number, at: number): Tone[] {
    const [lo, hi] = this.leadRange(scene);
    const ladder = rungs(scene.palette.scale, lo, hi);
    const path = this.random() < 0.45
      ? this.varied(scene.palette.motif, ladder)
      : this.walk(ladder, count);
    return this.sung(path.slice(0, count + 1), scene, at);
  }

  /** Two notes with a great deal of air between them. */
  private pair(scene: Scene): Tone[] {
    const lamp = scene.burning < 1 ? scene.bells.at(-1)?.note : undefined;
    // With lamps out, it is a lamp still burning that sings, and the coast only finds a note to put under it.
    const [root, other] = lamp === undefined ? this.shuffled(this.chord(scene)) : [this.pick(beneath(lamp)), pitchClass(lamp)];
    const low = nearest(scene.night ? 50 : 67, [root!]);
    const high = nearest(low + this.pick(scene.night ? [12, 16, 19, 24] : [7, 12, 16]), [other!]);
    const body = this.pick(scene.palette.body);
    const late = this.pick([1.5, 2, 3]);
    return this.random() < 0.5
      ? [this.tone(0, low, 5, 0.8, body), this.tone(late, high, 3.6, 0.6, this.pick(scene.palette.lead))]
      : [this.tone(0, high, 3.6, 0.65, this.pick(scene.palette.lead)), this.tone(late, low, 5, 0.75, body)];
  }

  private ripple(scene: Scene): Tone[] {
    const start = scene.night ? 57 : 65;
    const notes = this.voicing(this.chord(scene), start, start + 27);
    if (this.random() < 0.4) notes.reverse();
    const gap = this.pick([0.25, 0.375, 0.5]);
    const timbre = scene.palette.lead.includes('harp') ? 'harp' : 'felt';
    const out = notes.map((note, i) => this.tone(i * gap, note, 2.6, 0.5 + 0.1 * i, timbre));
    if (this.random() < 0.5) out.push(this.tone(notes.length * gap + 2, this.landing(notes[0]!, scene), 3.2, 0.45, timbre));
    return out;
  }

  /** The lamps' last few bells, given back slower, in another voice and another octave. */
  private echo(scene: Scene): Tone[] {
    const heard = scene.bells.filter((b, i, all) => b.note !== all[i - 1]?.note).slice(-5);
    const mean = heard.reduce((a, b) => a + b.note, 0) / heard.length;
    const [lo, hi] = this.leadRange(scene);
    let shift = 12 * Math.round(((lo + hi) / 2 - mean) / 12);
    if (shift === 0) shift = mean > 68 ? -12 : 12;
    const timbre = this.pick(scene.palette.lead);
    let at = 0;
    return heard.map((b, i) => {
      const last = i === heard.length - 1;
      const gap = last ? 2 : Math.max(0.5, Math.min(1.5, Math.round((heard[i + 1]!.t - b.t) * 2) / 2));
      const note = Math.max(45, b.note + shift);
      const tone = this.tone(at, last ? this.landing(note, scene) : note, last ? 3.8 : gap + 1.3, 0.75 - 0.08 * i, timbre);
      at += gap;
      return tone;
    });
  }

  // ── Material ───────────────────────────────────────────────────────────────
  private sung(path: readonly number[], scene: Scene, start: number): Tone[] {
    const timbre = this.pick(scene.palette.lead);
    let at = start;
    return path.map((note, i) => {
      const last = i === path.length - 1;
      const beats = last ? 2.6 : this.pick(BEATS);
      const tone = this.tone(at, last ? this.landing(note, scene) : note, beats + 1.2, (scene.night ? 0.8 : 0.65) - 0.06 * i, timbre);
      at += beats;
      return tone;
    });
  }

  private walk(ladder: readonly number[], count: number): number[] {
    let i = 1 + this.whole(ladder.length - 2);
    return Array.from({ length: count }, () => {
      const note = ladder[i]!;
      const step = this.pick(STEPS);
      i += i + step < 0 || i + step >= ladder.length ? -step : step;
      return note;
    });
  }

  /** The motif as it is, upside down or backwards, moved to somewhere on the ladder. */
  private varied(motif: readonly number[], ladder: readonly number[]): number[] {
    const steps = motif.map((n) => closest(ladder, n) - closest(ladder, motif[0]!));
    const turn = this.random() < 0.4 ? -1 : 1;
    const shape = (this.random() < 0.4 ? [...steps].reverse() : steps).map((s) => s * turn);
    const low = Math.min(...shape);
    const room = ladder.length - 1 - (Math.max(...shape) - low);
    const base = this.whole(Math.max(0, room) + 1) - low;
    return shape.map((s) => ladder[Math.max(0, Math.min(ladder.length - 1, base + s))]!);
  }

  private chord(scene: Scene): readonly number[] {
    const { safe, open } = scene.palette;
    if (scene.ease === 'even') return this.pick(this.random() < 0.5 ? safe : open);
    return this.pick(scene.ease === 'safe' ? safe : open);
  }

  /** A chord spread upward. */
  private voicing(chord: readonly number[], lo: number, hi: number): number[] {
    const out: number[] = [];
    let from = lo + this.whole(6);
    for (const pc of this.random() < 0.6 ? chord : this.shuffled(chord)) {
      const note = from + pitchClass(pc - from);
      if (note > hi) continue;
      out.push(note);
      from = note + 3 + this.whole(5);
    }
    return out.length > 1 ? out : [nearest(lo + 5, [chord[0]!]), nearest(lo + 13, [chord[1]!])];
  }

  private landing(note: number, scene: Scene): number {
    const settle = scene.ease === 'safe' || (scene.ease === 'even' && this.random() < 0.5);
    return nearest(note, (settle ? HOME : AWAY).filter((pc) => scene.palette.scale.includes(pc)));
  }

  private leadRange(scene: Scene): readonly [number, number] {
    if (!scene.night) return [67, 88];
    return scene.ease === 'tense' ? [52, 71] : this.random() < 0.3 ? [69, 86] : [57, 77];
  }

  private tone(at: number, note: number, length: number, level: number, timbre: Timbre): Tone {
    return { at, note, length: Math.min(LONGEST, length), level: level * (0.85 + 0.3 * this.random()), pan: this.random() * 1.1 - 0.55, timbre };
  }
  private whole(n: number): number { return Math.floor(this.random() * n); }
  private pick<T>(from: readonly T[]): T { return from[this.whole(from.length)]!; }
  private shuffled<T>(from: readonly T[]): T[] {
    const out = [...from];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.whole(i + 1);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }
}

/** Fewer notes to a chord, and softer, the fewer lamps still burn. */
function thinned(phrase: Phrase, burning: number): Phrase {
  if (burning >= 1) return phrase;
  const most = phrase.kind === 'swell' ? Math.max(2, Math.round(phrase.tones.length * burning)) : Infinity;
  return { ...phrase, tones: phrase.tones.slice(0, most).map((t) => ({ ...t, level: t.level * (0.65 + 0.35 * burning) })) };
}

/** Notes of the mode a fifth or a third below this one. */
const beneath = (note: number): number[] =>
  [7, 4, 3].map((d) => pitchClass(note - d)).filter((pc) => DORIAN.includes(pitchClass(pc - D4)));

/** Every note of a scale between two pitches. */
function rungs(scale: readonly number[], lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let n = lo; n <= hi; n++) if (scale.includes(pitchClass(n))) out.push(n);
  return out;
}

function closest(ladder: readonly number[], note: number): number {
  return ladder.reduce((best, n, i) => (Math.abs(n - note) < Math.abs(ladder[best]! - note) ? i : best), 0);
}

/** The nearest pitch to `note` belonging to one of the classes. */
function nearest(note: number, classes: readonly number[]): number {
  for (let d = 0; d < 7; d++) {
    if (classes.includes(pitchClass(note - d))) return note - d;
    if (classes.includes(pitchClass(note + d))) return note + d;
  }
  return D4 + DORIAN[0]!;
}

/** Seconds from the first note to the end of the last, at `beat` seconds a beat. */
export const lengthOf = (p: Phrase, beat: number): number =>
  Math.max(...p.tones.map((t) => t.at * beat + t.length));
