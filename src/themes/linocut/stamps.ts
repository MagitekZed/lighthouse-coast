// The postage on the letters: small prints, 60 by 72, one for each coast.
// Each fills its box to the edges and beyond; the perforated paper round it is the panel's.
import type { StampId } from '../../ui/dress';

const NIGHT = '#07090b';
const PAPER = '#f4e9cf';
const TEAL = '#5aa0a0';
const MID = '#3f8088';
const DEEP = '#14363f';
const RED = '#cf3019';
const COLZA = '#f2ab27';
const LAMP = '#ffbe3d';
const HOT = '#fff3d6';

const wild = (i: number): number => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
const r = (v: number): string => String(Math.round(v * 10) / 10);
const row = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => f(i)).join('');
/** Path data without what may be left out of it: there is one of these for every coast, and the letters are read on phones. */
const tight = (d: string): string => d.replace(/[ML][^A-Za-z]*(?:L[^A-Za-z]*)+/g, (run) => run.charAt(0) + run.slice(1).replace(/L/g, ' ')).replace(/(^|[^\d.])0\./g, '$1.').replace(/-0\./g, '-.').replace(/ -/g, '-');
const inked = (ink: string): string => (ink === NIGHT ? '' : ` fill="${ink}"`);
/** What is not given an ink prints in the black of the whole block. */
const fill = (d: string, ink = NIGHT): string => `<path d="${tight(d)}"${inked(ink)}/>`;
/** A shape with the black of the block left standing round it. */
const keyed = (d: string, ink: string, w = 2.6): string => `<path d="${tight(d)}"${inked(ink)} stroke-width="${r(w)}"/>`;
/** A whole print: its ground, and what is cut over it. */
const print = (ground: string, ...cuts: readonly string[]): string =>
  `<g fill="${NIGHT}" stroke="${NIGHT}" stroke-width="0" paint-order="stroke">${fill('M-1-1H61V73H-1Z', ground)}${cuts.join('')}</g>`;

type Point = readonly [number, number];
const loop = (pts: readonly Point[]): string => `M${pts.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}Z`;
/** One push of the gouge: in at x, y, widest a third of the way, and out along dx, dy. */
const cut = (x: number, y: number, dx: number, dy: number, w: number): string => {
  const l = Math.hypot(dx, dy) / w * 2;
  return `M${r(x)} ${r(y)}l${r(dx * 0.3 - dy / l)} ${r(dy * 0.3 + dx / l)} ${r(dx * 0.7 + dy / l)} ${r(dy * 0.7 - dx / l)} ${r(-dx * 0.64 + dy / l)} ${r(-dy * 0.64 - dx / l)}Z`;
};
/** The same, thrown out from a point: from `from` to `to` along the angle a. */
const ray = (x: number, y: number, a: number, from: number, to: number, w: number): string =>
  cut(x + from * Math.cos(a), y + from * Math.sin(a), (to - from) * Math.cos(a), (to - from) * Math.sin(a), w);
/** Crests of a sea from y down to `to`, wider as they come nearer. */
const sea = (n: number, y: number, to: number, seed: number, w = 1.6): string => row(n, (i) => {
  const near = (i + 0.5) / n;
  return cut(66 * wild(i * 3 + seed) - 6, y + (to - y) * near, 6 + 10 * near + 5 * wild(i + seed), wild(i + seed) - 0.5, w * (0.6 + near));
});
/** An oval as the knife goes round it, in short straight runs. */
const oval = (cx: number, cy: number, rx: number, ry: number, n = 15): string => loop(Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2 + 0.1;
  const k = 0.98 + 0.04 * wild(i);
  return [cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)] as const;
}));

/** A lighthouse standing on x, foot, `h` tall: its side to the right in shadow. */
const tower = (x: number, foot: number, h: number): string => {
  const p = (pts: readonly Point[]): string => loop(pts.map(([dx, up]) => [x + dx * h, foot - up * h]));
  const band = (a: number, b: number): string => p([[0.095 * a - 0.155, a], [0.1, a + 0.02], [0.08, b + 0.02], [0.095 * b - 0.155, b]]);
  const w = Math.max(1.4, h * 0.055);
  // Far off, only what can still be made out.
  const near = h > 40;
  const seen = h > 20;
  return keyed(p([[-0.155, 0], [-0.085, 0.72], [0.085, 0.72], [0.155, 0]]), PAPER, w)
    + fill((seen ? band(0.1, 0.28) + band(0.46, 0.62) : band(0.26, 0.5)), RED)
    + (seen ? fill(p(near ? [[0.16, 0], [0.09, 0.72], [0.03, 0.7], [0.055, 0.5], [0.03, 0.46], [0.07, 0.28], [0.04, 0.24], [0.08, 0]] : [[0.16, 0], [0.09, 0.72], [0.03, 0.7], [0.07, 0]])) : '')
    + keyed(p([[-0.06, 0.74], [-0.06, 0.88], [0.06, 0.88], [0.06, 0.74]]), LAMP, w)
    + (h > 30 ? keyed(p([[-0.12, 0.76], [0.12, 0.75], [0.1, 0.7], [-0.1, 0.71]]), PAPER, w) : '')
    + keyed(p([[-0.1, 0.87], [-0.01, 1], ...(near ? [[0.015, 1]] as const : []), [0.1, 0.87]]), RED, w);
};

function firstLight(): string {
  const x = 42;
  const y = 18.6;
  return print(NIGHT,
    fill('M-1 45L61 44V73H-1Z', MID),
    fill(sea(6, 48, 71, 3), DEEP),
    fill(row(12, (i) => ray(x, y, -2.5 + i * 0.35, 9, 18 + 9 * wild(i), 2.2)), COLZA),
    keyed(`M${x} 16L-3 3V40L${x} 21Z`, LAMP, 2.4),
    fill(row(7, (i) => cut(-3, 7 + i * 4.8, 28 + 9 * wild(i), (11.6 - i * 4.8) * 0.72, 2.6)), HOT),
    fill(row(4, (i) => cut(-2 + 5 * wild(i + 4), 47.5 + i * 4, 18 - 2 * i, 0.3, 2)), LAMP),
    fill('M61 51L54 50L48 52.6L33 51L28 55L26 60L19 64L18 69L12 74H61Z'),
    fill(row(7, (i) => cut(29 + 29 * wild(i * 3 + 1) - i * 1.1, 55 + i * 2.1, 4 + 3 * wild(i), 4 + 3 * wild(i + 3), 1.9)), TEAL),
    tower(x, 55, 45));
}

function twoClocks(): string {
  return print(COLZA,
    fill(row(8, (i) => cut(62, 2 + i * 6.6, -12 - 12 * wild(i), 0.6, 2.2)), LAMP),
    fill('M-1 58L61 56V73H-1Z'),
    fill(sea(4, 63, 72, 8), RED),
    // The tin: its lit face, the side in shadow, and a lid with a knob.
    fill('M34 19L46 16V58L34 64Z'),
    keyed('M3 20L34 19V63L4 62Z', RED),
    keyed('M14 7L16 2.6H23L25 7Z', LAMP, 2.2),
    keyed('M1 20V14L7 7H31L36 13V19Z', RED),
    fill('M36 13L31 7L38 6L48 11V17L35 21Z'),
    fill('M9 9.6H20L18 11.6H7.6ZM4 23L34 22V24.4L4 25.4ZM4 56L34 57V59.4L4 58.4Z', LAMP),
    keyed(oval(18.6, 40.4, 11.4, 12.4, 10), PAPER, 1.8),
    fill('M17.8 51L17 44.6L10.6 42.4L9 35.6L15 37.4L17.4 41L16 34.4L18.6 29.4L21.4 34.4L20 41L22.4 37L28 35L26.6 41.6L20 44.6L20.4 51Z', DEEP),
    keyed('M34 40Q29 33 35 28T35 15Q41 22 38 28T39 40ZM43 38Q39 32 44 26T44 11Q51 20 47 27T48 38Z', PAPER, 2),
    keyed('M19 66L25 63H57L60 66L52 71H27Z', PAPER, 2.4),
    `<path d="M49 47L57 46 58 54 50 59" fill="none" stroke-width="6.4"/><path d="M48 48L55.6 47.6 56 53.4 49 57" fill="none" stroke="${PAPER}" stroke-width="2.6"/>`,
    keyed('M26 42L53 41L50 58L45 65H33L28 58Z', PAPER),
    fill('M28.4 44L50.6 43.2L49 47.4L30 48Z', RED),
    fill('M51.4 50L50 58L45 65H40L45.6 58L46.4 52Z', TEAL));
}

function blindSide(): string {
  return print(TEAL,
    fill('M-1 45L61 44V73H-1Z', DEEP),
    fill(sea(6, 48, 68, 5), MID),
    fill('M61 74V69L52 67L46 62L4 61L-2 65V74Z'),
    fill(row(8, (i) => cut(1 + 7 * i, 66 + 3 * wild(i), 3 + 3 * wild(i + 3), 4, 2)), MID),
    // Two posts, a drawer between them, and the glass hung from the posts.
    fill('M1 54L2.4 27L.6 23L3 18.6L5.4 23L5 27L7 54ZM37 54L38.4 27L37 23L39.6 18.6L42 23L41 27L43 54Z'),
    keyed('M0 64L2 53L42 52L45 63Z', RED),
    keyed('M10 55.6L33 55L34 60L9.6 60.8Z', COLZA, 1.8),
    fill('M20 57L22 56L24 57L22 59.4Z'),
    keyed('M13 10L17 3L21 1L25 3L29 10Z', RED),
    keyed(oval(21, 28, 15.4, 21.4, 16), RED),
    keyed(oval(21, 28, 11.4, 17, 16), HOT, 1.6),
    fill('M11.6 27L20 13.4L23 13L12 32ZM13 36L18 27L21 28L15 39Z', TEAL),
    // Down from a lamp out of sight, and back across the water.
    keyed('M20 26L44-3H54L25 31Z', COLZA, 2.2),
    keyed('M21 28L63 20V60Z', LAMP, 2.4),
    fill(row(6, (i) => cut(63, 24 + i * 5.6, -23 - 8 * wild(i), -(i * 5.6 - 4) * 0.7, 2.6)), HOT));
}

function yellowFields(): string {
  const flower = (x: number, y: number, s: number, turn: number): string => loop(Array.from({ length: 12 }, (_, i) => {
    const a = turn + (i - (i % 3)) * (Math.PI / 6) + [-0.54, 0.46, 0.78][i % 3]!;
    const d = s * [1, 1.04, 0.5][i % 3]!;
    return [x + d * Math.cos(a), y + d * Math.sin(a)] as const;
  }));
  const heads = [[10, 26, 8], [46, 25, 8.2], [15, 14, 7], [42, 12, 7.2], [20, 36, 8.6], [38, 37, 8.2], [28.6, 23, 9.4]] as const;
  return print(DEEP,
    fill('M-1 47L61 45V56H-1Z', TEAL),
    fill('M8 51L16 50.4L14.4 53H9.4ZM12 43L16.6 49.4L12 49.8Z', PAPER),
    fill('M-1 54L61 52V73H-1Z', COLZA),
    fill(row(7, (i) => { const x = -34 + i * 21; return `M${28 + (i - 3) * 4} 53L${x} 74H${x + 9}Z`; })),
    keyed('M27 8L30 74H35L31 8Z', TEAL, 2.4),
    keyed('M31 74L28 66L21 66L17 60L9 60L13 65L12 70L19 71L23 76Z', TEAL, 2.2),
    keyed('M33 74L35 62L40 60L41 53L47 53L51 47L60 44L58 51L54 54L53 60L47 61L45 67L39 68L37 74Z', TEAL, 2.2),
    keyed('M24 4L28-1L31 4L28 9ZM18.6 5.4L22.6 2.6L25 7L22 10ZM32 5L36 1L38 6L34 9.4Z', LAMP, 2),
    ...heads.map(([x, y, s], i) => keyed(flower(x, y, s, 0.3 + i * 0.5), i % 3 ? COLZA : LAMP, 2.2)),
    fill(heads.map(([x, y]) => `M${r(x - 2)} ${y}l2-2 2 1.8-1.8 2.2Z`).join('') + cut(36, 71, 20, -23, 1.8) + cut(29, 73, -15, -11, 1.6)));
}

function steppingStones(): string {
  const stones = [[49, 65, 9], [54.6, 53.6, 5.6], [48.4, 46.4, 3.8], [42.6, 42, 2.6], [38.4, 39.4, 1.7]] as const;
  return print(RED,
    fill(row(8, (i) => cut(-3 + 40 * wild(i), 2 + i * 4.4, 16 + 9 * wild(i + 2), 0.4, 1.6)), COLZA),
    fill('M-1 38L61 37V73H-1Z', DEEP),
    fill(sea(11, 40, 71, 4), TEAL),
    keyed(stones.map(([x, y, s]) => `M${r(x - s)} ${r(y + s * 0.5)}L${r(x - s * 0.7)} ${r(y - s * 0.4)}L${r(x)} ${r(y - s)}L${r(x + s * 0.7)} ${r(y - s * 0.6)}L${r(x + s)} ${r(y + s * 0.5)}Z`).join(''), PAPER, 1.6),
    fill(stones.map(([x, y, s]) => loop([[x - s * 0.2, y + s * 0.5], [x + s * 0.1, y - s * 0.3], [x + s * 0.7, y - s * 0.6], [x + s, y + s * 0.5]])).join('')),
    fill('M-1 55L8 57L17 63L30 66L41 74H-1Z'), fill(row(5, (i) => cut(8 + 4.6 * i, 63 + i * 1.4, 3, 5, 1.7)), TEAL),
    keyed('M17 24L-2 73H4L21 27ZM20 25L18 74H23L25 25ZM23 25L38 73L43 70L27 23Z', PAPER, 2),
    `<g transform="rotate(11 22 19)">`,
    keyed('M-4 15.6H5V22.4H-4ZM5 14.4H21V23.6H5Z', COLZA, 2.4),
    keyed('M20 12.8H37V25.2H20ZM36 11H53V27H36Z', COLZA, 2.4),
    fill('M5 21H21V22.6H37V24H53V27H36V25.2H20V23.6H5ZM18 14.4H20V23H18ZM34 12.6H36V25H34ZM46 11H48V27H46Z'),
    fill('M6 16H17V17.4L6 17.8ZM21.6 14.6H33V16L22 16.6ZM38 13H45V15.4L38 15ZM49 13H51.6V15.4H49Z', HOT),
    '</g>');
}

function haar(): string {
  return print(TEAL,
    fill('M-1 56H61V73H-1Z', MID),
    fill('M-1 9L18 6L44 8L58 5L61 6V18L44 16L30 20L12 17L-1 21ZM61 28L40 31L18 29L-1 33V44L20 41L61 45Z', PAPER),
    fill(sea(6, 64, 71, 4, 2), DEEP),
    `<g transform="rotate(15 30 56)">`,
    `<path d="M12 48L21 14M48 48L39 14M19 20H41" fill="none" stroke-width="3.4"/>`,
    keyed('M27 9L28.4 2H31.6L33 9Z', LAMP, 2.2),
    keyed('M15 16L22 8L38 7L45 16Z', RED),
    // The bell, and its tongue.
    fill('M28 18H32V24H28Z'),
    keyed('M28 38H32L33 44H27Z', PAPER, 2),
    keyed('M27 22H33L36 25L36.6 33L40.4 40H19.6L23.4 33L24 25Z', COLZA, 2.2),
    fill('M33 22L36 25L36.6 33L40.4 40H34.6L33 33Z'),
    fill('M26.6 25L28.4 24L27.4 33L24.6 36.6Z', HOT),
    keyed('M11 46L49 45L50 50L47 62H14L10 50Z', RED),
    fill('M10 47L50 46V50L10 51ZM50 50L47 62H37L42 56L40 50Z'),
    fill(row(4, (i) => cut(12, 52.6 + i * 2.6, 13 - 2 * i, -0.4, 1.3)), HOT),
    '</g>',
    fill('M-1 56L16 60L30 58L47 62L61 58V66L46 69.6L34 67L12 65L-1 68Z', PAPER));
}

function oldStation(): string {
  return print(COLZA,
    fill(row(4, (i) => cut(62, 4 + i * 7.6, -14 - 20 * wild(i), 0.5, 2.6)), LAMP),
    fill('M-1 43H61V73H-1Z', TEAL),
    fill(sea(2, 52, 71, 9), MID),
    fill('M-1 58L22 51L40 46L60 42.4L61 44.6L46 50L40 56L42 64L36 74H-1Z'),
    tower(53, 44.6, 13), tower(43.6, 48, 22), tower(31, 54, 35), tower(13, 67, 62));
}

function shiftingBar(): string {
  // From its snout to the tip of its tail, and how thick it is at each.
  const spine = [[5.6, 22.4, 2], [12.4, 19.4, 4.2], [20, 16, 4.7], [31, 13.6, 4.7], [42, 17, 5], [46.6, 26, 5.2], [40, 34.4, 5.2], [28, 38, 5.2], [16.6, 43, 5], [13.6, 53, 4.6], [22, 61, 4], [34, 62.4, 3.5], [44.4, 58.4, 2.7], [50.6, 51, 1.7], [53, 42, 0.2]] as const;
  const at = (i: number, k: number): number => spine[Math.max(0, Math.min(spine.length - 1, i))]![k]!;
  const line = Array.from({ length: spine.length * 2 - 1 }, (_, i) => [0, 1, 2].map((k) => {
    const j = i >> 1;
    return i % 2 ? (9 * (at(j, k) + at(j + 1, k)) - at(j - 1, k) - at(j + 2, k)) / 16 : at(j, k);
  }) as [number, number, number]);
  /** Beside the spine at step i, `out` thicknesses toward its back and `more` beyond. */
  const beside = (i: number, out: number, more = 0): Point => {
    const [x, y, w] = line[i]!;
    const [ax, ay] = line[Math.max(0, i - 1)]!;
    const [bx, by] = line[Math.min(line.length - 1, i + 1)]!;
    const l = Math.hypot(bx - ax, by - ay);
    return [x + ((by - ay) / l) * (w * out + more), y - ((bx - ax) / l) * (w * out + more)];
  };
  const steps = line.map((_, i) => i);
  const fin = steps.slice(6);
  return print(RED,
    fill(row(2, (i) => cut(-2, 2 + i * 4, 14 - 4 * i, 0, 2.2) + cut(62, 62 + i * 4, i * -4 - 6, 0, 2.2))),
    keyed(oval(30, 38, 30.6, 34.6, 15), PAPER),
    keyed(loop([...fin.map((i) => beside(i, 1, Math.min(2.2, (i - 6) * 0.9 - 0.4, (28 - i) * 0.4))), ...fin.reverse().filter((i) => i % 3 === 0 || i > 20).map((i) => beside(i, 0.6))]), TEAL, 1.8),
    keyed(loop([...steps.map((i) => beside(i, 1)), ...steps.slice(0, -1).reverse().map((i) => beside(i, -1))]), NIGHT, 1),
    `<path d="${tight(loop(steps.slice(5, 21).map((i) => beside(i, -1, 1.2))).slice(0, -1))}" fill="none" stroke="${COLZA}" stroke-width="2.4"/>`,
    fill(loop([...steps.slice(20, 26).map((i) => beside(i, -1)), ...steps.slice(20, 26).reverse().map((i) => beside(i, -1, Math.min(2.4, (26 - i) * 0.5)))]), COLZA),
    fill(row(6, (i) => { const [x, y] = beside(7 + i * 2, 0.75); const [u, v] = beside(8 + i * 2, 0); return cut(x, y, u - x, v - y, 1.7); }), TEAL),
    keyed('M19 18L26 18.4L30 21.6L26.4 22.4L25.4 25.4L22 23Z', TEAL, 1.6),
    fill('M11 17.8L13 16.8L14.2 18.6L12.2 19.8ZM5 22.8L13 21.2L13.4 22L5.4 24Z', HOT));
}

function equinox(): string {
  return print(MID,
    fill(row(7, (i) => cut(-4 + 45 * wild(i), 3 + i * 4, 18 + 9 * wild(i + 2), 2.6, 2)), TEAL),
    // She is running before it, well over.
    keyed('M9 27L33 34L28 42L14 40Z', NIGHT, 1),
    keyed('M19 28L27 5L38 25L34 32Z', RED, 2),
    keyed('M17 27L23 8L11 20L10 25Z', PAPER, 2),
    keyed('M-2 40L6 32L13 37L22 41L34 38L46 41L62 36V74H-2Z', DEEP, 1),
    fill('M62 35V39L47 44L34 40.6L22 43.4L13 40L6 35L-2 42V39L6 31L13 36L22 40L34 37L47 40Z', PAPER),
    fill(sea(5, 43, 52, 2, 2), TEAL),
    fill('M-2 62H62V74H-2Z'),
    keyed('M4 58L8 49L18 44L31 42L45 44L55 49L58 58Z', COLZA),
    fill('M10 52L14 48.4L22 46L16 50L12 55ZM30 44L38 44.6L32 46Z', HOT),
    fill('M58 58L55 49L45 44L50 52L46 58Z', RED),
    fill('M20 53L24.4 46.4L27.4 47L22.6 53.4ZM40.6 53L36.6 46.8L39.6 46.6L44 52.6Z'),
    keyed(row(9, (i) => { const x = 1 + i * 6.7; return `M${r(x)} 60L${r(x + 0.4)} 56L${r(x + 3)} 54.6L${r(x + 6)} 56L${r(x + 6.6)} 60Z`; }), LAMP, 1.8),
    keyed('M2 60L60 59L55 71H9Z', PAPER),
    fill('M5 63L57 62L56 65L6.6 66.4Z', RED),
    keyed('M23 48Q17 40 26 35T33 21Q37 30 31 36T27 48ZM36 48Q31 41 40 37T51 23Q54 33 45 38T40 48Z', HOT, 2));
}

function longGallery(): string {
  /** An old glass stood up on the rock, with a stone against its foot. */
  const glass = (x: number, y: number, s: number): string => keyed(loop([[x - s * 1.2, y + s * 1.9], [x - s * 0.7, y + s * 0.8], [x + s * 0.7, y + s * 0.8], [x + s * 1.2, y + s * 1.9]]), NIGHT, 1)
    + keyed(oval(x, y, s, s * 1.38, 13), RED, s * 0.3) + keyed(oval(x, y, s * 0.68, s * 1.04, 12), HOT, s * 0.2)
    + fill(cut(x - s * 0.5, y + s * 0.5, s * 0.7, -s * 1.1, s * 0.3) + cut(x - s * 0.1, y + s * 0.75, s * 0.5, -s * 0.8, s * 0.24), TEAL);
  /** Light from one place to the next, scored along its length. */
  const beam = (ax: number, ay: number, a: number, bx: number, by: number, b: number, seed: number): string => keyed(`M${ax} ${ay - a}L${bx} ${by - b}V${by + b}L${ax} ${ay + a}Z`, LAMP, 2)
    + fill(row(3, (i) => { const k = 0.1 + 0.45 * wild(i + seed); const v = (i - 1) * 0.6; const y = (t: number): number => ay + (by - ay) * t + (a + (b - a) * t) * v; return cut(ax + (bx - ax) * k, y(k), (bx - ax) * 0.42, y(k + 0.42) - y(k), 1.7); }), HOT);
  return print(DEEP,
    fill(row(7, (i) => cut(25 + 36 * wild(i * 3), 1 + i * 6, 3 + 3 * wild(i), 6 + 4 * wild(i + 2), 1.9)) + row(6, (i) => cut(-2 + 24 * wild(i * 5), 36 + i * 4, 3, 6 + 4 * wild(i), 1.9)), MID),
    // Cliffs: the far side of every reach falls sheer into it.
    fill('M-1 62L31 42L2 26L0 14L30-2H61V8L34 26L61 38V61L20 73H-1Z'),
    fill('M2 66L36 47L6 31L4 25L40-1H55L28 28L59 44L60 50L20 73H-1V68Z', TEAL),
    fill(row(6, (i) => cut(4 + i * 5, 58.6 - i * 2.8, 0.6, 5, 1.5)) + row(4, (i) => cut(37 + i * 5.4, 33 + i * 2.7, 0.6, 5.6, 1.5)) + row(4, (i) => cut(9 + i * 6, 14 - i * 4, 0.5, 5, 1.4)), MID),
    fill(sea(4, 56, 70, 3), DEEP),
    beam(9, 60, 2, 50, 43, 8.6, 2), beam(50, 43, 8, 11, 21, 4.4, 9), beam(11, 21, 5, 66, -3, 5.6, 5),
    glass(50.6, 43, 7.4), glass(9.6, 21.500, 5.2),
    fill('M22 66.4L33.6 65L31 69.6H24.6Z'), keyed('M27 55.6L27.4 64.4L22.4 65Z', PAPER, 1.4), keyed('M29.4 57.4L33 63.6L29.4 64Z', RED, 1.4),
    tower(9, 96, 44));
}

function oxbow(): string {
  const house = (x: number, y: number, s: number): string => keyed(`M${r(x)} ${y}V${r(y - s)}H${r(x + s * 1.3)}V${y}Z`, PAPER, 1.4) + keyed(`M${r(x - s * 0.25)} ${r(y - s * 0.9)}L${r(x + s * 0.3)} ${r(y - s * 1.7)}H${r(x + s)}L${r(x + s * 1.55)} ${r(y - s * 0.9)}Z`, RED, 1.4);
  return print(COLZA,
    fill(row(6, (i) => (i % 2 ? cut(62, 3 + i * 3.4, -13 - 9 * wild(i), 0.4, 2) : cut(-3, 3 + i * 3.4, 13 + 8 * wild(i), 0.4, 2))), LAMP),
    fill('M-1 26L7 24.6L18 26L44 25L61 26.4V73H-1Z'),
    // In past the hill on one side, round the foot of it, and up to the quay on the other.
    keyed('M-1 30L12 28.6L24 31.6H46L54 34.4L58.6 41L59.2 49L54.6 57L45 63L31 65.4L16 63.4L5.6 57.4L1 49.6L2.6 41.6L7.4 36.4L-1 35.6Z', PAPER, 1),
    fill(cut(8.4, 36, -4.6, 5.6, 1.8) + cut(3, 46, 1.4, 8, 1.8) + cut(9, 56.6, 8.6, 4, 2) + cut(20, 61.4, 10, 1, 1.8) + cut(57.2, 41, 0.4, 7, 1.7) + cut(56.4, 51.4, -4.6, 5.4, 1.8) + cut(-2, 32.6, 9, -0.6, 1.5), TEAL),
    house(44, 31.4, 4.6), house(51.6, 33.6, 5.4),
    keyed('M7.6 47.6L8.8 39.6L12.4 31L18 24.4L25 20.4L33 19.8L40.6 23L46.6 29.6L50.4 38L52.2 47L47.4 51.8L39 54.6L29.6 55.4L19 54.2L11.8 51.2Z', TEAL, 2.6),
    fill('M34 19.9L40.6 23L46.6 29.6L50.4 38L52.2 47L47.4 51.8L39 54.6L34 55L40 50L43 43L40.4 38L41 32L37 26Z'),
    fill(cut(42.6, 28.6, 4, 7.6, 1.8) + cut(45, 37, 3.2, 8, 1.9) + cut(45.2, 44.4, -2.6, 7, 1.8), TEAL),
    fill(cut(19.6, 26.6, -6.2, 8.6, 2) + cut(12, 38.6, -1.6, 9, 2) + cut(33.6, 24.6, 3, 7, 2) + cut(37.4, 40, 0.8, 8.4, 2.1) + cut(20, 46, 0.4, 6.4, 1.9), DEEP),
    // Grass standing in the last of the light.
    fill([[27, 27, 1], [20, 32.4, 1.1], [29.4, 35.4, 1.2], [14.6, 41.4, 1.1], [23.6, 43, 1.2], [32, 47.4, 1.1], [17.4, 50.4, 1]].map(([x = 0, y = 0, k = 0]) => cut(x, y, -2.6 * k, -3 * k, 1.5) + cut(x + 0.8, y, 0.2, -4 * k, 1.5) + cut(x + 1.6, y, 2.8 * k, -2.8 * k, 1.5)).join(''), COLZA),
    keyed('M35.6 57.6L48.4 58L45.8 62H38.2Z', NIGHT, 0.6), keyed('M41.6 44.6L48.6 56.4L42.2 57Z', RED, 1.6), keyed('M39.8 47.6L40 56.8L35.4 56.4Z', HOT, 1.6),
    fill('M-1 59L7 62L18 66.6L31 68.4L46 66L55.6 60.6L61 54V73H-1Z'), fill(row(4, (i) => cut(-2, 62.4 + i * 3.4, 9 + 6 * i, 4, 2.1) + cut(62, 58.6 + i * 4, -8 - 6 * i, 5, 2.1)), COLZA));
}

export const STAMPS: Readonly<Record<StampId, string>> = {
  'first-light': firstLight(),
  'two-clocks': twoClocks(),
  'blind-side': blindSide(),
  'yellow-fields': yellowFields(),
  'stepping-stones': steppingStones(),
  haar: haar(),
  'old-station': oldStation(),
  'shifting-bar': shiftingBar(),
  equinox: equinox(),
  'long-gallery': longGallery(),
  oxbow: oxbow(),
};
