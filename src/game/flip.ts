// A chart turned over: left to right, top to bottom, or both. Every way of turning undoes itself.
import type { Cell, Flip, MapDef, Vec2 } from './types';
import { COLS, ROWS, WORLD_H, WORLD_W } from './tuning';

/** Which edges change places: the sides, and the top and bottom. */
const TURNS: Readonly<Record<Flip, readonly [sides: boolean, ends: boolean]>> = {
  plain: [false, false], across: [true, false], down: [false, true], round: [true, true],
};
export const FLIPS = Object.keys(TURNS) as Flip[];

export function flipPoint<T extends Vec2>(flip: Flip, p: T): T {
  const [sides, ends] = TURNS[flip];
  return { ...p, x: sides ? WORLD_W - p.x : p.x, y: ends ? WORLD_H - p.y : p.y };
}
export const flipPoints = <T extends Vec2>(flip: Flip, ps: readonly T[]): T[] => ps.map((p) => flipPoint(flip, p));
export function flipCell(flip: Flip, { col, row }: Cell): Cell {
  const [sides, ends] = TURNS[flip];
  return { col: sides ? COLS - 1 - col : col, row: ends ? ROWS - 1 - row : row };
}
/** Radians, y-down. */
export function flipBearing(flip: Flip, a: number): number {
  const [sides, ends] = TURNS[flip];
  const b = ends ? -a : a;
  return sides ? Math.PI - b : b;
}

const OTHER: Readonly<Record<string, string>> = { north: 'south', south: 'north', east: 'west', west: 'east' };
/** What lay to the west lies to the east now, and has to be called so. */
export function flipName(flip: Flip, text: string): string {
  const [sides, ends] = TURNS[flip];
  return text.replace(/\b(north|south|east|west)/gi, (word) => {
    const point = word.toLowerCase();
    if (point === 'north' || point === 'south' ? !ends : !sides) return word;
    const other = OTHER[point]!;
    return word === point ? other : other.charAt(0).toUpperCase() + other.slice(1);
  });
}

type Chart = Pick<MapDef, 'blurb' | 'land' | 'ridges' | 'meadows' | 'reefs' | 'shelf' | 'banks' | 'harbour' | 'lanes' | 'labels'>;
/** Everything that lies on a chart, turned with it. Its names stay upright. */
export function flipChart(flip: Flip, { blurb, land, ridges, meadows, reefs, shelf, banks, harbour, lanes, labels }: Chart): Chart & Pick<MapDef, 'flip'> {
  const [sides, ends] = TURNS[flip];
  return {
    flip, blurb: flipName(flip, blurb),
    land: land.map((p) => flipPoints(flip, p)), ridges: ridges.map((p) => flipPoints(flip, p)), meadows: meadows.map((p) => flipPoints(flip, p)),
    reefs: flipPoints(flip, reefs), ...(shelf !== undefined && { shelf }), ...(banks && { banks: flipPoints(flip, banks) }), harbour: flipCell(flip, harbour),
    lanes: lanes.map((l) => ({ ...l, name: flipName(flip, l.name), points: flipPoints(flip, l.points) })),
    labels: labels.map((l) => ({
      ...flipPoint(flip, l), text: flipName(flip, l.text), ...(l.angle === undefined ? {} : { angle: sides === ends ? l.angle : -l.angle }),
    })),
  };
}
