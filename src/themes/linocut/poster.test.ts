import { describe, expect, it } from 'vitest';
import { poster } from './poster';

type P = [number, number];
const points = (d: string): P[] => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('the title', () => {
  it.each([0, 160, 320, 500, 760, 1200])('keeps every letter and its shadow inside the beam, %i wider than 16:10', (wide) => {
    const svg = poster(wide);
    const [a, b, c, d] = points(/id="lc-sheet"><path d="([^"]+)"/.exec(svg)![1]!) as [P, P, P, P];
    const [, word, dx, dy] = /<path d="([^"]+)" fill="#d5341c" transform="translate\((\d+) (\d+)\)"/.exec(svg)!;
    const along = (p: P, q: P, x: number): number => p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
    const room = points(word!).flatMap(([x, y]) => [[x, y], [x + Number(dx), y + Number(dy)]] as P[])
      .map(([x, y]) => Math.min(y - along(a, b, x), along(d, c, x) - y));
    expect(Math.min(...room)).toBeGreaterThan(3);
  });
});
