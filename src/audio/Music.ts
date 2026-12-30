// Plays the composer's phrases on the bar and keeps the silence between them.
import type { Graph } from './Graph';
import { Composer, lengthOf, type Bell, type Herald, type Phrase, type Scene } from './phrases';
import { BEAT } from './theory';
import { drones, sing } from './voices';

const LOOKAHEAD = 0.25;
/** Phrases begin on a bar or half way through one. */
const ENTRY = 4 * BEAT;
/** How long a bell can still be answered, seconds. */
const MEMORY = 10;

export type Mood = Omit<Scene, 'bells'>;

export class Music {
  private readonly composer: Composer;
  private playing: { readonly phrase: Phrase; readonly start: number; next: number } | null = null;
  private readyAt = 0;
  private bells: Bell[] = [];

  constructor(private readonly g: Graph, random: () => number = Math.random) {
    this.composer = new Composer(random);
  }

  /** The lamps played this. */
  heard(note: number, t: number): void {
    this.bells = [...this.bells.slice(-23), { note, t }];
  }

  /** Drop what is left of the phrase and say nothing until `t`. */
  quiet(t: number): void {
    this.playing = null;
    this.readyAt = Math.max(this.readyAt, t);
  }

  herald(kind: Herald, mood: Mood, now: number): void {
    this.begin(this.composer.herald(kind, { ...mood, bells: [] }), now, mood);
  }

  update(mood: Mood, now: number, origin: number, paused: boolean): void {
    this.bells = this.bells.filter((b) => b.t > now - MEMORY);
    if (!this.playing && !paused && now >= this.readyAt) {
      const start = origin + Math.ceil((now - origin) / ENTRY) * ENTRY;
      if (start <= now + LOOKAHEAD) this.begin(this.composer.next({ ...mood, bells: this.bells }), start, mood);
    }
    const p = this.playing;
    if (!p) return;
    for (let tone; (tone = p.phrase.tones[p.next]); p.next++) {
      const t = p.start + tone.at * BEAT;
      if (t > now + LOOKAHEAD) return;
      // After a stall, let missed notes go.
      if (t > now - 0.1) sing(this.g, Math.max(t, now), { ...tone, note: this.clear(tone.note, t, tone.length) });
    }
    this.playing = null;
  }

  /** The lamps' own notes are left to the lamps. */
  private clear(note: number, t: number, length: number): number {
    const octaves = (note < 69 ? [note, note + 12, note - 12] : [note, note - 12, note + 12]).filter((n) => n >= 45 && n <= 93);
    const free = octaves.filter((n) => !drones(this.g, t, n, length));
    return free.find((n) => !this.bells.some((b) => b.note === n)) ?? free[0] ?? note;
  }

  private begin(written: Phrase, start: number, mood: Mood): void {
    const phrase = { ...written, tones: [...written.tones].sort((a, b) => a.at - b.at) };
    this.playing = { phrase, start, next: 0 };
    this.readyAt = start + lengthOf(phrase, BEAT) + this.composer.rest({ ...mood, bells: [] });
  }
}
