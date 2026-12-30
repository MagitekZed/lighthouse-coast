import { describe, expect, it } from 'vitest';
import {
  Air, BEAT, crossNotes, failNotes, GRID, handPassed, holdNotes, homeNotes, hz, lampNote, LINER, panAt, pentatonic, quantise,
} from './theory';

const DORIAN = new Set([2, 4, 5, 7, 9, 11, 0]);

describe('pitch', () => {
  it('tunes to A440', () => {
    expect(hz(69)).toBe(440);
    expect(hz(57)).toBeCloseTo(220);
  });

  it('climbs the pentatonic by build order and keeps lanes an octave apart', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => lampNote(i, 0))).toEqual([62, 65, 67, 69, 72, 74]);
    expect(lampNote(2, 1) - lampNote(2, 0)).toBe(12);
    expect(lampNote(2, 2) - lampNote(2, 0)).toBe(-12);
    expect(pentatonic(-1)).toBe(60);
  });

  it('keeps every note in D dorian and in a comfortable range', () => {
    const notes: number[] = [];
    for (let i = 0; i < 10; i++) {
      for (let lane = 0; lane < 6; lane++) notes.push(lampNote(i, lane));
      notes.push(...Object.values(holdNotes(i)), ...homeNotes(i), ...crossNotes(i), ...failNotes(i));
    }
    notes.push(...LINER.home);
    for (const n of LINER.horn) expect(DORIAN.has(n % 12)).toBe(true);
    for (const n of notes) {
      expect(DORIAN.has(n % 12)).toBe(true);
      expect(hz(n)).toBeGreaterThan(100);
      expect(hz(n)).toBeLessThan(2200);
    }
  });

  it('lets a failing lamp fall away from its own note', () => {
    for (let i = 0; i < 12; i++) {
      const [own, below, last] = failNotes(i);
      expect(own).toBe(lampNote(i, 0));
      expect(below).toBeLessThan(own);
      expect(last).toBeLessThan(below);
    }
  });

  it('sets the Great Ship\'s horn below every other voice, and brings her home higher than she came', () => {
    expect(Math.max(...LINER.horn)).toBeLessThan(lampNote(0, 0));
    for (let i = 1; i < LINER.home.length; i++) expect(LINER.home[i]).toBeGreaterThan(LINER.home[i - 1]!);
    for (const n of LINER.home) expect(LINER.horn.map((h) => h % 12)).toContain(n % 12);
  });

  it('resolves a held lamp onto the third above its note', () => {
    for (let i = 0; i < 5; i++) {
      const { note, sus, third } = holdNotes(i);
      expect([3, 4]).toContain(third - note);
      expect(sus).toBeGreaterThanOrEqual(third);
    }
  });

  it('makes two lamps agree: never closer than a third nor wider than a fourth', () => {
    for (let i = 0; i < 10; i++) {
      const [a, b] = crossNotes(i);
      expect([3, 4, 5]).toContain(b - a);
    }
  });

  it('raises the arrival chime with each safe ship, up to a ceiling', () => {
    expect(homeNotes(2)[0]).toBeGreaterThan(homeNotes(1)[0]);
    expect(homeNotes(50)).toEqual(homeNotes(8));
    for (let i = 1; i < 9; i++) expect(homeNotes(i)[1]).toBeGreaterThan(homeNotes(i)[0]);
  });
});

describe('time', () => {
  it('has eight grid steps to a one-second beat', () => {
    expect(BEAT).toBe(1);
    expect(GRID).toBe(0.125);
  });

  it('only ever moves an event forward, by less than one grid step', () => {
    for (let i = 0; i < 2000; i++) {
      const now = 1000 + i * 0.00713;
      const t = quantise(now, 3.21);
      expect(t).toBeGreaterThanOrEqual(now);
      expect(t - now).toBeLessThan(GRID);
      if (t > now) expect(Math.abs(((t - 3.21) / GRID) % 1 - Math.round(((t - 3.21) / GRID) % 1))).toBeLessThan(1e-6);
    }
  });

  it('plays at once when on the grid or a hair late', () => {
    expect(quantise(2.5, 0)).toBe(2.5);
    expect(quantise(2.505, 0)).toBe(2.505);
    expect(quantise(2.52, 0)).toBe(2.625);
  });

  it('strikes each lamp once a turn, opposite lamps half a bar apart', () => {
    const hits = (facing: number): number[] => {
      const out: number[] = [];
      for (let k = 0; k < 24 * 60; k++) if (handPassed(k / 60, (k + 1) / 60, facing)) out.push(Math.round(k / 60));
      return out;
    };
    expect(hits(Math.PI / 2)).toEqual([2, 10, 18]);
    expect(hits(-Math.PI / 2)).toEqual([6, 14, 22]);
    expect(handPassed(5, 5, 1)).toBe(false);
    expect(handPassed(9, 1, 1)).toBe(false);
  });
});

describe('space', () => {
  it('pans with the chart but never hard to one side', () => {
    expect(panAt(800)).toBe(0);
    expect(panAt(-500)).toBeCloseTo(-0.7);
    expect(panAt(9999)).toBeCloseTo(0.7);
  });
});

describe('what is in the air', () => {
  it('counts a note struck again before it has died as one long note', () => {
    const air = new Air();
    air.add(62, 10, 2);
    air.add(62, 11.5, 2);
    expect(air.held(62, 13)).toBe(3);
    expect(air.held(62, 14)).toBe(0);
    expect(air.held(65, 13)).toBe(0);
    air.add(62, 20, 2);
    expect(air.held(62, 21)).toBe(1);
  });
});
