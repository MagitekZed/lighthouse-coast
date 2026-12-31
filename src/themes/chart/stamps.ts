// The stamps on the letters: small engravings, 60 by 72, one for each coast.
import type { StampId } from '../../ui/dress';

export const C = {
  ink: '#1d2b36', soft: '#45555f', paper: '#f7f9f5', shallow: '#d2e6e8', deeper: '#b4d7df', land: '#e2c67a', hill: '#d1ae5c', green: '#a7bf93',
  colza: '#f4c20d', magenta: '#a81e63', nSea: '#123440', nLand: '#0b1e29', nLine: '#6f9ca0', warm: '#fff3cf',
} as const;

export const wild = (i: number): number => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
/** One decimal, and no longer than it need be: a picture is mostly numbers. */
export const at = (v: number): string => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$1.');

export const wash = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
export const pen = (d: string, w = 0.5, stroke: string = C.ink): string => `<path d="${d}" stroke="${stroke}" stroke-width="${w}"/>`;
export const shape = (d: string, fill: string, w = 0.9, stroke: string = C.ink): string => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
export const plate = (...marks: string[]): string => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${marks.join('')}</g>`;
export const turned = (how: string, ...marks: string[]): string => `<g transform="${how}">${marks.join('')}</g>`;
export const disc = (x: number, y: number, rx: number, ry = rx): string => `M${at(x - rx)} ${at(y)}a${at(rx)} ${at(ry)} 0 1 0 ${at(rx * 2)} 0a${at(rx)} ${at(ry)} 0 1 0 ${at(-rx * 2)} 0`;

/** Parallel strokes across an outline (x, y, x, y...), `gap` apart, none quite reaching as far as the next. */
export function hatch(outline: readonly number[], deg: number, gap: number, ragged = 0.2): string {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  const pts = Array.from({ length: outline.length / 2 }, (_, i) => {
    const [x, y] = [outline[i * 2]!, outline[i * 2 + 1]!];
    return [x * c + y * s, y * c - x * s] as const;
  });
  const vs = pts.map((p) => p[1]);
  const end = Math.max(...vs);
  let d = '';
  for (let v = Math.min(...vs) + gap / 2, i = 0; v < end; v += gap, i++) {
    const cuts = pts.flatMap(([ax, ay], k) => {
      const [bx, by] = pts[(k + 1) % pts.length]!;
      return ay > v !== by > v ? [ax + ((bx - ax) * (v - ay)) / (by - ay)] : [];
    }).sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const long = cuts[k + 1]! - cuts[k]!;
      const a = cuts[k]! + long * ragged * wild(i * 3 + k) * 0.4;
      const l = cuts[k + 1]! - long * ragged * wild(i * 7 + k + 5) - a;
      if (l > gap * 0.4) d += `M${at(a * c - v * s)} ${at(a * s + v * c)}${deg === 0 ? `h${at(l)}` : deg === 90 ? `v${at(l)}` : `l${at(l * c)} ${at(l * s)}`}`;
    }
  }
  return d;
}

/** Broken rows of water between two heights, closer and shorter toward the first. */
export function rows(x0: number, x1: number, y0: number, y1: number, n: number, long: number, seed = 0, share = 0.6): string {
  let d = '';
  for (let i = 0; i < n; i++) {
    const near = (i + 0.6) / n;
    const y = y0 + (y1 - y0) * near ** 1.6;
    const step = long * (0.45 + 0.9 * near);
    for (let x = x0 - step * wild(i + seed), k = 0; x < x1; k++) {
      const l = step * (0.35 + share * wild(i * 13 + k * 5 + seed));
      const from = Math.max(x0, x);
      const to = Math.min(x1, x + l);
      if (to - from > step * 0.15) d += `M${at(from)} ${at(y)}h${at(to - from)}`;
      x += l + step * (0.25 + (1 - share) * 1.4 * wild(i * 7 + k * 3 + seed + 2));
    }
  }
  return d;
}

type Line = readonly (readonly [number, number])[];
/** A line drawn beside another, so far off to its left at each point. */
const beside = (line: Line, off: (t: number) => number): Line => line.map(([x, y], i) => {
  const [ax, ay] = line[Math.max(0, i - 1)]!;
  const [bx, by] = line[Math.min(line.length - 1, i + 1)]!;
  const k = off(i / (line.length - 1)) / Math.hypot(bx - ax, by - ay);
  return [x + (by - ay) * k, y - (bx - ax) * k] as const;
});
/** A smooth curve through points, to follow an M or an L. */
const through = (line: Line): string => line.map(([x, y], i) => {
  const [ax, ay] = line[Math.max(0, i - 1)]!;
  const [bx, by] = line[Math.min(line.length - 1, i + 1)]!;
  return `${i === 1 ? 'S' : ''}${i ? `${at(x - (bx - ax) / 6)} ${at(y - (by - ay) / 6)} ` : ''}${at(x)} ${at(y)}`;
}).join(' ');

/** From the snout, over the rim of the plate, round to the tip of the tail in the middle. */
const EEL: Line = [[5, 18], [16, 14.5], [32, 14.5], [45, 22], [49.5, 36], [43, 49], [29, 54], [16.5, 47], [13.5, 34], [21.5, 27], [31, 29], [35.5, 36], [30, 41.5]];
const girth = (t: number): number => (t < 0.1 ? 1.8 + 3 * Math.sin(t * 15.7) : 4.8 - 4.6 * (t - 0.1) ** 1.2);

/** Lighthouses, each standing on x, y and `h` tall to its lantern, shaded with so many strokes. */
const lights = (...where: readonly (readonly [x: number, y: number, h: number, shade: number])[]): string => {
  const each = (part: (p: (dx: number, dy: number) => string, x: number, y: number, h: number, shade: number) => string): string =>
    where.map(([x, y, h, shade]) => part((dx, dy) => `${at(x + dx * h)} ${at(y - dy * h)}`, x, y, h, shade)).join('');
  return shape(each((p) => `M${p(-0.2, 0)}L${p(-0.125, 0.76)} ${p(0.125, 0.76)} ${p(0.2, 0)}Z`), C.paper)
    + pen(each((_, x, y, h, shade) => hatch([x + 0.04 * h, y - h * 0.74, x + 0.12 * h, y - h * 0.74, x + 0.19 * h, y, x + 0.06 * h, y], 0, h / shade, 0.5)), 0.55)
    + shape(each((p) => `M${p(-0.1, 0.78)}L${p(-0.1, 1)} ${p(0.1, 1)} ${p(0.1, 0.78)}Z`), C.warm)
    + wash(each((p) => `M${p(-0.17, 0.98)}L${p(0, 1.18)} ${p(0.17, 0.98)}Z`), C.ink) + pen(each((p) => `M${p(-0.2, 0.77)}L${p(0.2, 0.77)}`), 1.6);
};

const ALL = 'M0 0H60V72H0Z';
/** Four petals each, every other one turned. */
const blooms = (where: readonly (readonly [number, number])[]): string => {
  const petals = where.map(([x, y], i) => (i % 2 ? `M${x - 2} ${y - 2}l4 4m0-4l-4 4` : `M${x} ${y - 3}v6m-3-3h6`)).join('');
  return pen(petals, 5.8) + pen(petals, 4.4, C.colza) + pen(where.map(([x, y]) => `M${x} ${y}h0`).join(''), 1.6);
};
const stone = (x: number, y: number, r: number): string => `M${at(x - r)} ${y}l${at(r * 0.4)}-${at(r * 0.8)} ${at(r * 0.7)}-${at(r * 0.3)} ${at(r * 0.5)} ${at(r * 0.5)} ${at(r * 0.4)} ${at(r * 0.6)}Z`;

export const STAMPS: Readonly<Record<StampId, string>> = {
  'first-light': plate(
    wash(ALL, C.nSea), pen(hatch([0, 0, 60, 0, 60, 48, 0, 48], 0, 3.4, 0.1), 0.35, C.nLine),
    wash('M42 17L0 1V37L42 23Z', C.warm), pen('M36 17.6L0 6M34 22L0 32M34 19L4 12M32 20.6L8 24', 0.6, C.hill),
    wash('M0 50H60V72H0Z', C.nLand), pen(rows(0, 28, 51, 71, 7, 13), 0.5, C.nLine), pen(rows(0, 22, 51, 60, 4, 10, 4, 0.8), 0.9, C.warm),
    shape('M61 73H11l4-6 4-1 2-8 4-3 1-6 6-4 9-1 20-1Z', C.hill), pen(hatch([13, 72, 16, 67, 20, 65, 22, 58, 26, 54, 27, 49, 36, 46, 34, 58, 38, 72], 82, 2, 0.5), 0.6), pen('M44 52l6-1M50 58l7-2M42 65l5-1', 0.6),
    shape('M50 45V37l3-4H61V45Z', C.paper), wash('M49 37.4L53 32H61V37.4Z', C.soft), pen('M55 45v-4h3v4', 0.8),
    lights([42, 45, 30, 17]), pen('M42 18v4', 1.8, C.magenta),
  ),
  'two-clocks': plate(
    wash(ALL, C.land), pen(hatch([0, 0, 60, 0, 60, 50, 0, 50], 90, 3.4, 0.03), 0.5, C.hill), wash('M0 50H60V72H0Z', C.shallow), pen('M0 50H60', 0.8), pen(hatch([4, 56, 34, 56, 24, 68, 2, 64], 0, 1.7, 0.4), 0.5),
    shape('M34 21l8-3V52l-8 6Z', C.nLand), shape('M7 21H34V58H7Z', C.nSea), shape('M7 21l3-7H34l8 4-8 3Z', C.soft), shape('M18 14c0-5 9-5 9 0Z', C.colza),
    pen('M10 24H31V55H10Z', 0.6, C.colza), pen('M20.5 50V31M20.5 45c-6 0-7-4-7-7 5 0 7 3 7 7c0-5 2-8 7-9 0 5-2 9-7 9M20.5 34c-3-2-3-5 0-8 3 3 3 6 0 8', 0.9, C.colza),
    ...[2.7, 1.5].map((w, i) => pen('M37 42c-5-7 5-11 0-19s4-10 1-17M46 42c-4-6 5-10 1-17s4-9 2-15', w, i ? C.paper : C.ink)),
    shape(disc(40, 65, 18, 4), C.paper), pen('M53 50c8-3 8 7-1 8', 3.2), pen('M53 50c8-3 8 7-1 8', 1.5, C.paper),
    shape('M26 47C26 58 32 65 36 65H45C49 65 55 58 55 47Z', C.paper), shape(disc(40.5, 47, 14.5, 3.6), C.paper), wash(disc(40.5, 47.6, 11.5, 2.2), C.hill),
    pen('M28 54.5q12 3.5 25 0', 1.6, C.magenta), pen(hatch([45, 52, 54, 50, 50, 60, 44, 64], 55, 1.7), 0.5),
  ),
  'blind-side': plate(
    wash(ALL, C.shallow), pen(hatch([0, 0, 60, 0, 60, 24, 0, 24], 0, 2.8, 0.6), 0.35, C.nLine), wash('M0 46H60V72H0Z', C.deeper), pen(rows(0, 60, 47, 72, 7, 14), 0.5, C.soft),
    shape('M-1 73V62l7-3 5-3H40l5 5 6 2 4 6 6 5Z', C.hill), pen(hatch([24, 58, 40, 58, 45, 62, 49, 65, 53, 72, 30, 72], 68, 2.1, 0.5), 0.6), pen('M4 66l6-3 3 5M14 71l5-6', 0.6),
    shape('M8 50H40V57H8Z', C.land), pen('M13 52H35V55H13Z', 0.6), pen('M24 53.5h0', 1.5),
    pen('M11 50V20M37 50V20', 3.2), pen('M11 49V21M37 49V21', 1.4, C.land), wash(disc(11, 17, 2.2) + disc(37, 17, 2.2), C.ink),
    turned('rotate(-7 24 30)', shape(disc(24, 30, 12, 17.5), C.land), shape(disc(24, 30, 9.4, 14.5), C.paper, 0.7), pen('M16.5 31l8-13M17.5 35l4-6.500M22 42l3-5', 0.6, C.nLine)),
    wash('M25 31L60-4V6Z', '#d77fa8'), wash('M25 31L61 27V55Z', C.magenta), pen('M34 33L60 34M33 34.500L60 42M31 34L60 49', 0.45, '#d77fa8'),
  ),
  'yellow-fields': plate(
    wash(ALL, C.deeper), pen(hatch([0, 0, 60, 0, 60, 22, 0, 22], 0, 4.2, 0.7), 0.35, C.soft), shape('M-1 30C10 23 20 27 30 25S50 21 61 25V32H-1Z', C.green, 0.7), wash('M0 30H60V37H0Z', C.paper), pen('M3 33h9M18 35h10M34 32.5h6', 0.45, C.soft),
    wash('M45 32h13l-3 3h-7ZM50 18V31H44ZM52 20V31H58Z', C.ink),
    shape('M-1 37H61V73H-1Z', C.land, 0.8), pen([-20, 4, 20, 38, 56, 80].map((x) => `M${at(30 + (x - 30) * 0.28)} 39L${x} 73`).join(''), 5.6, C.colza), pen([-7, 12, 29, 47, 67].map((x) => `M${at(30 + (x - 30) * 0.28)} 38L${x} 73`).join(''), 0.5),
    ...[2.6, 1.1].map((w, i) => pen('M28 73C31 58 28 42 29 10M29.6 52C22 47 18 42 13 36M29 32L20 24M29 26L39 18', w, i ? C.green : C.ink)),
    shape('M29.5 66C20 68 11 62 7 53C18 53 26 57 29.5 66ZM30 61C36 62 47 58 51 48C41 48 32 52 30 61Z', C.green), pen('M29 66L12 56M30.5 60.500L47 51M22 61.500h-6M23 62l-3-5M37 56.500l1-4M39 55.500h5', 0.5),
    blooms([[13, 35], [37, 25], [21, 30]]), blooms([[18, 21], [30, 20], [23, 12], [40, 16], [32, 8]]),
  ),
  'stepping-stones': plate(
    wash(ALL, C.paper), pen(hatch([0, 0, 60, 0, 60, 30, 0, 30], 0, 3.6, 0.5), 0.35, C.nLine), wash('M0 34H60V72H0Z', C.nLine), pen('M0 34H60', 0.6), pen(rows(0, 60, 35, 63, 6, 18), 0.5),
    shape(stone(28, 37, 2) + stone(33, 39.5, 3) + stone(40, 43.5, 4.5) + stone(50, 50, 7), C.hill, 0.7), pen('M50 46l3 3M52 45l3 4M40 41l2 2', 0.5),
    shape('M-1 73V60C10 56 22 60 34 62S54 68 61 67V73Z', C.green), pen(hatch([0, 63, 20, 62, 44, 67, 60, 70, 60, 72, 0, 72], 75, 3.4, 0.6), 0.5),
    ...[2.7, 1.2].map((w, i) => pen('M22 24L8 67M22 24L23 69M22 24L38 68M14 49H31', w, i ? C.land : C.ink)),
    turned('translate(22 20)rotate(17)', wash('M-24-3h9v6h-9ZM-3 4h7v5h-7Z', C.ink), shape('M-16-3.500h14v7h-14ZM13-5.600h18v11.200h-18Z', C.colza), shape('M-3-4.500h17v9h-17ZM29-7h5v14h-5Z', C.land), pen('M-15 1.500h12M-2 2h14M14 2h14M14 3.800h14M-2 3.400h14M31 2v4', 0.55), pen('M15-3h12M-1-2.500h12M-14-1.800h9', 0.9, C.paper)),
  ),
  haar: plate(
    wash(ALL, '#c3cfce'), pen(hatch([0, 0, 60, 0, 60, 72, 0, 72], 0, 2, 0.35), 0.35, C.soft),
    turned('rotate(15 30 56)', pen('M19 54L25 14M41 54L35 14M30 54V38M21.5 38H38.5', 2), shape('M24 9H36V14H24Z', C.ink), pen('M30 9V2M30 18v3', 1.8), shape(disc(30, 3, 2.6), C.magenta),
      shape('M20.5 38C25 34 22 20 30 20S35 34 39.5 38Z', C.colza, 1), pen(hatch([31, 22, 34, 24, 36, 33, 39, 37, 31, 37], 90, 1.4, 0.3), 0.55), wash(disc(30, 39.5, 2), C.ink),
      shape('M12 52H48C50 60 44 72 30 72S10 60 12 52Z', C.ink), wash('M12.5 55.500H47.500L47 59.500H13Z', C.land)),
    wash('M0 61C10 58 16 63 28 61S48 65 60 61V72H0Z', C.paper), wash('M-2 45q9-5 22-2t18 1q-18 5-40 3ZM36 28q12-4 26 0v4q-14 1-26-4ZM-2 17q10-3 20 0q-10 3-20 2Z', C.paper),
    pen(rows(0, 60, 62, 72, 5, 22, 3), 0.5, C.soft),
  ),
  'old-station': plate(
    wash(ALL, C.land), pen(hatch([0, 0, 60, 0, 60, 33, 0, 33], 0, 5.8, 0.5), 0.4, C.hill), wash('M0 34H60V72H0Z', C.deeper), pen(rows(0, 32, 35, 72, 6, 20), 0.5, C.soft), pen('M0 34H60', 0.6),
    shape('M61 73H16C22 65 34 62 33 56S18 48 15 43S18 37 8 35.500C22 34 27 37 26 40S46 47 52 54L61 58Z', C.green, 0.8), pen('M27 67h9M24 69.5h13M21 71.5h14M34 61h2', 0.5),
    wash('M12 26L-2 22V29ZM19 22.500L-2 13V24ZM29 17.500L-2-2V13Z', C.magenta),
    lights([12, 36, 10, 5], [19.5, 41, 18, 9], [29.5, 49, 29, 14], [46, 67, 53, 22]),
  ),
  'shifting-bar': plate(
    wash(ALL, C.green), pen('M-9 13L13-9M-9 31L31-9M-9 49L49-9M-9 67L67-9M-1 77L67 9M17 77L67 27M35 77L67 45M53 77L67 63', 4.5, '#bdd0ab'), pen(hatch([4, 48, 58, 48, 50, 67, 30, 71, 8, 65], 0, 2, 0.3), 0.6),
    shape(disc(30, 36, 28.5, 27.5), C.paper), pen(disc(30, 36, 26.4, 25.4), 0.5),
    shape(`M${through(beside(EEL, (t) => girth(t) + 2.2 - 2.2 * t ** 6).slice(2))}L${through(EEL.slice(2).reverse())}Z`, C.nLine, 0.7),
    shape(`M${through(beside(EEL, girth))}L${through([...beside(EEL, (t) => -girth(t))].reverse())}Z`, C.nSea, 0.8),
    pen(`M${through(beside(EEL, (t) => -girth(t) * 0.45).slice(2, 10))}`, 1.3, C.land),
    pen('M5.2 19q4 1.2 7-.6', 0.7, C.land), wash(disc(10.5, 15, 1.4), C.colza), pen('M10.5 15h0', 1), shape('M22 18c-1 4-5 5-8 5 1-3 2-5 4-6Z', C.nLine, 0.7),
  ),
  equinox: plate(
    wash(ALL, C.nLine), pen(hatch([0, 0, 60, 0, 60, 40, 0, 40], 24, 3, 0.7), 0.45, C.nSea),
    turned('rotate(-19 17 28)', wash('M2 24H31L27 32H7Z', C.ink), pen('M16 24V0M27 25l8-3', 1.1), shape('M14.5 3V22H4ZM18 5L30 22H18Z', C.paper, 0.8), pen('M13 10v9M11 14v5', 0.5)),
    shape('M-1 35Q5 37 9 33Q14 36 20 34T31 33Q38 34 42 31Q46 34 52 31T61 30V73H-1Z', C.nSea, 0.8), pen('M2 39Q7 40 10 37M1 44h7M14 38h5M41 36Q46 38 50 35M54 35h6M47 40h8M52 44h7', 0.7, C.shallow),
    wash('M0 60H60V72H0Z', C.soft), pen('M0 60H60M0 66H60M18 66v6M44 66v6', 0.7),
    shape('M6 50H54L49 67H11Z', C.land), pen(hatch([36, 53, 53, 52, 49, 66, 34, 66], 74, 2, 0.4), 0.6),
    shape('M5 49C8 34 52 34 55 49Z', C.hill), pen('M23 43l3-3M30 43v-4M37 43l-3-3M12 45q3-4 7-5', 0.9), shape(`M3 51${'q3-5 6 0'.repeat(9)}q-27 4-54 0Z`, C.land, 0.8),
    ...[2.4, 1.2].map((w, i) => pen('M25 36C19 27 28 21 34 25S46 23 57 11M31 36C28 29 36 27 41 30S52 28 61 22M38 36C39 33 43 34 47 34', w, i ? C.paper : C.ink)),
  ),
  'long-gallery': plate(
    wash(ALL, C.hill), pen(hatch([24, 0, 60, 0, 60, 40, 30, 30], 62, 3.4, 0.7) + hatch([0, 30, 34, 50, 0, 68], 118, 3.4, 0.7), 0.45),
    shape('M-1 60L31 42L2 26L0 14L30-2H61V8L34 26L61 38V61L20 73H-1Z', C.soft, 0.8), shape('M-1 68L36 47L6 31L4 25L40-1H55L28 28L59 44L60 50L20 73H-1Z', C.nSea, 0.8),
    pen(hatch([0, 60, 31, 43, 34, 47, 0, 66], 90, 1.8, 0.2) + hatch([29, 27, 60, 41, 60, 46], 90, 1.8, 0.2) + hatch([3, 25, 38, -1, 30, -1, 2, 15], 90, 1.8, 0.2), 0.5), pen(rows(6, 36, 60, 72, 5, 9, 2), 0.5, C.nLine),
    ...[[9, 60, 2, 50, 43, 8.4], [50, 43, 8, 11, 21, 4.4], [11, 21, 5, 66, -3, 5.4]].map(([a = 0, b = 0, c = 0, d = 0, e = 0, f = 0]) => shape(`M${a} ${b - c}L${d} ${e - f}V${e + f}L${a} ${b + c}Z`, C.warm, 0.6) + pen(`M${at(a + (d - a) * 0.2)} ${at(b + (e - b) * 0.2 - c * 0.3)}L${at(a + (d - a) * 0.8)} ${at(b + (e - b) * 0.8 - f * 0.3)}M${at(a + (d - a) * 0.35)} ${at(b + (e - b) * 0.35 + c * 0.4)}L${at(a + (d - a) * 0.9)} ${at(b + (e - b) * 0.9 + f * 0.4)}`, 0.5, C.hill)),
    ...[[50.6, 43, 7.6], [9.6, 21.5, 5.4]].map(([x = 0, y = 0, r = 0]) => wash(`M${at(x - r)} ${at(y + r * 1.9)}l${at(r * 0.5)}-${at(r)}h${at(r)}l${at(r * 0.5)} ${at(r)}Z`, C.ink) + shape(disc(x, y, r, r * 1.36), C.magenta) + shape(disc(x, y, r * 0.7, r * 1.02), C.paper, 0.6) + pen(`M${at(x - r * 0.4)} ${at(y + r * 0.3)}l${at(r * 0.6)}-${at(r * 0.9)}M${at(x - r * 0.1)} ${at(y + r * 0.6)}l${at(r * 0.4)}-${at(r * 0.6)}`, 0.6, C.nLine)),
    shape('M27.6 55L28 64.4L22.6 65Z', C.paper, 0.6), shape('M29.4 57.4L33 63.8L29.4 64.2Z', C.paper, 0.6), shape('M21.6 66.4L34 65L31.4 69.4H24.6Z', C.ink, 0.6), lights([9, 92, 32, 13]),
  ),
  oxbow: plate(
    wash(ALL, C.paper), pen(hatch([0, 0, 60, 0, 60, 25, 0, 25], 0, 3, 0.6), 0.35, C.nLine),
    shape('M-1 26C6 23 14 26 24 25S48 23 61 26V73H-1Z', C.land, 0.7),
    // In past the hill on one side, round the foot of it, and up to the quay on the other.
    shape('M-1 30C10 28 22 30 30 31H46C55 34 59 40 59 47C59 58 46 65 30 65S1 58 1 48C1 43 4 39 8 36.5L-1 36Z', C.nLine, 0.8),
    pen('M2 32.5h9M-1 34h6M3.5 43q-1 5 1.5 9M6.5 46q0 3 1.5 6M8 57q7 4.5 16 5.2M17 58.5q5 1.5 10 1.7M56.5 42q1.5 5-.5 9M54 53q-3 4-7 6M52 56q-3 3-6 4M31 62.7q3 0 6-.5', 0.55),
    shape('M43.5 31.5V26h5v5.5ZM50.5 33.5V27.5h6.5v6Z', C.paper, 0.8), shape('M42.5 26.5l2-3.7h4l1.5 3.7ZM49.3 28l2.2-4.5h4.7l2.2 4.5Z', C.magenta, 0.7), pen('M52.7 33.5v-3h2v3', 0.6),
    shape('M7.5 47C8 35 16 21 30 20.5S52 34 52.5 47C48 53 40 55.5 30 55.5S12 53 7.5 47Z', C.green, 1),
    pen(hatch([35, 22, 41, 24, 46, 29, 50, 37, 52, 46, 47, 51, 38, 54.5, 42, 48, 43, 39, 40, 30], 62, 1.7, 0.5), 0.55), pen('M22 25q-4 3-6.5 7M12.5 38q-1.5 3-2 6.5M37 40q1.5 5 0 9M17 48.5q1 2 3 3M27 27q-3 2-5 5.5M21 38q-1.5 3-1.5 6M29 34q-1 4 0 7M27 47q1 2.5 3 4', 0.5),
    shape('M34.5 58q7 1.8 14-.3l-2.8 4.3h-8Z', C.ink, 0.6), shape('M41.5 44.5V57h7.3Z', C.paper, 0.8), shape('M39.8 47.5V57H35Z', C.paper, 0.8), pen('M37 63.5h9', 0.5),
    shape('M-1 58C8 65 18 68.5 30 68.5S53 65 61 56V73H-1Z', C.hill, 0.8), pen(hatch([0, 60, 12, 66, 22, 69, 40, 69, 52, 64, 60, 58, 60, 72, 0, 72], 70, 2.6, 0.5), 0.55),
  ),
};
