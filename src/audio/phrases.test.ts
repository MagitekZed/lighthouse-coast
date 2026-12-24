import { describe, expect, it } from 'vitest';
import { CAMPAIGN } from '../game/maps';
import { rng } from '../game/rng';
import { Composer, lengthOf, LONGEST, paletteFor, type Bell, type Ease, type Phrase, type Scene } from './phrases';
import { BEAT, D4, DORIAN, pitchClass } from './theory';

const EASES: readonly Ease[] = ['safe', 'even', 'tense'];
const bells: readonly Bell[] = [62, 65, 62, 69].map((note, i) => ({ note, t: 100 + i }));
const scene = (over: Partial<Scene> = {}): Scene =>
  ({ night: true, ease: 'safe', palette: paletteFor('first-light', 0), bells, ...over });
const write = (s: Scene, count: number, seed = 1): Phrase[] => {
  const c = new Composer(rng(seed));
  return Array.from({ length: count }, () => c.next(s));
};
const last = (p: Phrase): number => [...p.tones].sort((a, b) => a.at - b.at).at(-1)!.note;
const everywhere: readonly Scene[] = [...CAMPAIGN.map((m) => m.id), 'long-watch'].flatMap((id, i) =>
  EASES.flatMap((ease) => [true, false].map((night) => scene({ night, ease, palette: paletteFor(id, i) }))));

describe('the composer', () => {
  it('stays in D dorian, in a comfortable range, on every coast', () => {
    for (const s of everywhere) {
      for (const tone of write(s, 60).flatMap((p) => p.tones)) {
        expect(DORIAN).toContain(pitchClass(tone.note - D4));
        expect(tone.note).toBeGreaterThanOrEqual(45);
        expect(tone.note).toBeLessThanOrEqual(96);
      }
    }
  });

  it('never holds a tone: every one dies away within six seconds', () => {
    for (const s of everywhere) {
      for (const p of write(s, 60)) {
        expect(p.tones.length).toBeGreaterThan(1);
        expect(lengthOf(p, BEAT)).toBeLessThan(16);
        for (const t of p.tones) {
          expect(t.length).toBeGreaterThan(1);
          expect(t.length).toBeLessThanOrEqual(LONGEST);
        }
      }
    }
  });

  it('never plays the same phrase, nor the same kind of phrase, twice running', () => {
    for (const s of everywhere) {
      const all = write(s, 80);
      for (let i = 1; i < all.length; i++) {
        expect(all[i]!.tones.map((t) => t.note)).not.toEqual(all[i - 1]!.tones.map((t) => t.note));
      }
      const repeats = all.filter((p, i) => p.kind === all[i - 1]?.kind).length;
      expect(repeats).toBeLessThan(3);
    }
  });

  it('leaves the sea alone for about as long as it plays', () => {
    for (const s of everywhere) {
      const c = new Composer(rng(7));
      let sound = 0;
      let silence = 0;
      for (let i = 0; i < 300; i++) {
        sound += lengthOf(c.next(s), BEAT);
        silence += c.rest(s);
      }
      expect(sound / (sound + silence)).toBeGreaterThan(0.45);
      expect(sound / (sound + silence)).toBeLessThan(0.8);
    }
  });

  it('answers the lamps only when they have said something', () => {
    expect(write(scene(), 60).some((p) => p.kind === 'echo')).toBe(true);
    expect(write(scene({ bells: [] }), 60).some((p) => p.kind === 'echo')).toBe(false);
    const echo = write(scene(), 60).find((p) => p.kind === 'echo')!;
    expect(echo.tones).toHaveLength(bells.length);
    expect(echo.tones.slice(0, -1).map((t) => pitchClass(t.note))).toEqual(bells.slice(0, -1).map((b) => pitchClass(b.note)));
  });

  it('settles when the coast is safe and hangs when it is not', () => {
    const melodies = (ease: Ease): Phrase[] => write(scene({ ease }), 120).filter((p) => p.kind === 'line' || p.kind === 'echo');
    for (const p of melodies('safe')) expect([2, 5, 9]).toContain(pitchClass(last(p)));
    for (const p of melodies('tense')) expect([4, 7, 11, 0]).toContain(pitchClass(last(p)));
  });

  it('meets the end of a scare with a warm chord', () => {
    const c = new Composer(rng(3));
    c.next(scene({ ease: 'tense' }));
    expect(c.next(scene({ ease: 'safe' })).kind).toBe('hymn');
  });

  it('gives every coast its own four notes, and the Long Watch a new set each night', () => {
    const motifs = CAMPAIGN.map((m) => paletteFor(m.id, 0).motif.join());
    expect(new Set(motifs).size).toBe(CAMPAIGN.length);
    expect(paletteFor('long-watch', 1)).not.toBe(paletteFor('long-watch', 2));
  });
});
