// The poster face. Every letter is a handful of straight knife cuts, written down as
// corners and pressed into a real font at start-up, so canvas, WebGL and CSS all share it.
// Capitals and lower case are the same letters cut twice: no two neighbours quite match.

export const GOUGE = 'Gouge';

/** Outlines on a 14-high grid, y up. The first loop is the block, the rest are cut out of it. */
const CUTS: Readonly<Record<string, string>> = {
  A: '0 0 3.2 14 7.8 14 11 0 7.1 0 6.7 2.8 4.3 2.8 3.9 0/4.7 5.6 6.3 5.6 5.5 10.6',
  B: '0 0 0 14 6.6 14 9.6 12.6 9.8 9 8.3 7.4 10.3 5.8 10.3 1.7 7 0/3.9 8.7 3.9 11.2 5.9 10.9 6 8.9/3.9 2.8 3.9 5.6 6.2 5.4 6.3 3.1',
  C: '10 8.8 10 12.3 7.2 14 3 14 0 11.6 0 2.6 2.8 0 7.2 0 10 1.8 10 5.3 6.4 5.2 6.2 3.3 4.4 3.1 3.9 4.2 3.9 10 4.4 10.9 6 10.9 6.4 8.8',
  D: '0 0 0 14 6 14 10.2 11 10.2 3 6.2 0/3.9 3.1 3.9 10.9 5.6 10.7 6.3 9.6 6.3 4.3 5.6 3.2',
  E: '0 0 0 14 8.6 14 8.8 10.7 3.9 10.9 3.9 8.6 7.7 8.8 7.5 5.5 3.9 5.6 3.9 3.2 8.8 3.4 9 0',
  F: '0 0 0 14 8.8 14 8.6 10.7 3.9 10.8 3.9 8.3 7.6 8.5 7.4 5.1 3.9 5.3 3.9 0',
  G: '10.2 8.9 10.2 12.2 7.4 14 3 14 0 11.6 0 2.6 2.8 0 6.2 0 7 1.1 7.5 0 10.2 0 10.2 7.6 5.6 7.7 5.6 5 6.6 4.9 6.5 3.3 4.6 3.1 3.9 4 3.9 10 4.4 10.9 6.1 10.9 6.6 8.9',
  H: '0 0 0 14 3.9 14 3.9 8.8 6.4 8.9 6.4 14 10.3 14 10.3 0 6.4 0 6.4 5.4 3.9 5.5 3.9 0',
  I: '0 0 0.1 14 4 14 4 0',
  J: '4.1 14 8 14 8 3 5.6 0 2 0 0 1.6 0 5.5 3.4 5.4 3.5 3.3 4.1 3.3',
  K: '0 0 0 14 3.9 14 3.9 9 6.4 14 10.7 14 7.4 7.6 10.9 0 6.6 0 4.8 4.7 3.9 3.4 3.9 0',
  L: '0 0 0 14 3.9 14 3.9 3.4 8.4 3.6 8.6 0',
  M: '0 0 0 14 4.8 14 6.6 8.2 8.4 14 13.2 14 13.2 0 9.6 0 9.7 7.6 7.7 1.6 5.5 1.6 3.5 7.6 3.6 0',
  N: '0 0 0 14 4.2 14 6.9 7 6.8 14 10.5 14 10.5 0 6.4 0 3.5 7.2 3.6 0',
  O: '2.8 0 0 2.8 0 11.2 2.8 14 7.7 14 10.5 11.2 10.5 2.8 7.7 0/4.5 3.2 5.9 3.1 6.6 4.2 6.6 9.8 5.9 10.8 4.6 10.9 3.9 9.8 3.9 4.2',
  P: '0 0 0 14 7 14 9.9 11.6 9.9 7.2 7.2 4.7 3.9 4.8 3.9 0/3.9 7.9 3.9 11 5.7 10.9 6.2 10.2 6.2 8.6 5.7 8',
  Q: '2.8 0 0 2.8 0 11.2 2.8 14 7.7 14 10.5 11.2 10.5 2.8 9.4 1.5 11.2 -0.9 8.6 -2.2 7.2 0/4.5 3.2 5.9 3.1 6.6 4.2 6.6 9.8 5.9 10.8 4.6 10.9 3.9 9.8 3.9 4.2',
  R: '0 0 0 14 7 14 9.9 11.8 9.9 8 8.2 6.4 10.5 0 6.4 0 4.9 4.9 3.9 4.9 3.9 0/3.9 8 3.9 11 5.8 10.9 6.2 10.2 6.2 8.8 5.7 8.1',
  S: '0.2 4.9 0 1.8 2.8 0 7 0 9.8 2 9.8 6 7.6 8 4.6 9.6 4.4 10.6 5.2 11.1 6 10.6 6.2 9.4 9.6 9.4 9.6 12.2 7 14 3 14 0.3 12 0.3 8.4 2.4 6.4 5.6 4.9 5.8 3.7 5 3.1 3.9 3.5 3.7 4.9',
  T: '3.1 0 3.1 10.7 0 10.5 0 14 10.1 14 10 10.6 7 10.7 7 0',
  U: '0 14 3.9 14 3.9 4 4.6 3.2 5.8 3.2 6.4 4 6.4 14 10.3 14 10.3 2.6 7.4 0 2.8 0 0 2.6',
  V: '0 14 4 14 5.5 5.6 7 14 11 14 7.6 0 3.4 0',
  W: '0 14 3.8 14 4.7 6.4 6.2 13 8.8 13 10.3 6.4 11.2 14 15 14 12.4 0 8.7 0 7.5 5.6 6.3 0 2.6 0',
  X: '0 0 3.2 7.2 0.2 14 4.3 14 5.5 10.2 6.7 14 10.8 14 7.8 7.2 11 0 6.8 0 5.5 4.2 4.2 0',
  Y: '0 14 4.1 14 5.5 9 6.9 14 11 14 7.5 5.4 7.5 0 3.5 0 3.5 5.4',
  Z: '0 0 0 3.2 4.6 10.8 0.4 10.6 0.4 14 9.4 14 9.4 10.9 4.9 3.3 9.6 3.5 9.6 0',
  0: '2.8 0 0 2.8 0 11.2 2.8 14 6.9 14 9.6 11.2 9.6 2.8 6.9 0/4.3 3.2 5.3 3.2 5.8 4.2 5.8 9.8 5.3 10.8 4.3 10.8 3.8 9.8 3.8 4.2',
  1: '2.2 0 2.2 9.6 0 8.8 0 11.6 3.1 14 6.1 14 6.1 0',
  2: '0 0 0 3 5 8 5.7 9.8 5 10.9 4.1 10.6 3.9 9 0.2 9 0.3 12 3 14 6.8 14 9.5 12 9.5 8.6 5.6 3.4 9.5 3.6 9.6 0',
  3: '0 2 0 5 3.6 5 3.8 3.4 4.8 3.1 5.7 3.8 5.7 5 4.6 5.8 3 5.8 3 8.4 4.6 8.4 5.6 9.2 5.6 10.4 4.8 11 3.9 10.6 3.7 9.3 0.2 9.3 0.3 12.2 3 14 6.6 14 9.3 12.2 9.3 8.8 7.9 7.2 9.7 5.4 9.7 2 6.8 0 2.8 0',
  4: '5 0 5 2.9 0 2.9 0 6 3.9 14 8.6 14 8.6 6 10 6 10 2.9 8.6 2.9 8.6 0/3.2 6 5 6 5 9.9',
  5: '0 2 0 4.8 3.6 4.8 3.9 3.4 4.9 3.1 5.8 3.9 5.8 6 4.8 6.8 3.7 6 0.4 6.4 0.6 14 9 14 9 10.7 3.9 10.9 3.8 8.8 6 9.4 9.6 7.2 9.6 2.4 6.8 0 2.8 0',
  6: '2.8 0 0 2.4 0 11.4 3 14 6.8 14 9.5 12 9.5 9.6 6 9.6 5.6 10.9 4.4 10.9 3.9 10 3.9 8.2 6.8 8.6 9.7 6.4 9.7 2.4 7 0/4.6 3 5.4 3 5.9 3.8 5.9 5 5.3 5.7 4.4 5.6 3.9 4.9 3.9 3.8',
  7: '0 14 9.5 14 9.5 11 5.9 0 1.8 0 5.4 10.7 0 10.5',
  8: '2.6 0 0 2 0 5.4 1.6 7.2 0.3 8.8 0.3 12.2 2.8 14 7 14 9.5 12.2 9.5 8.8 8.2 7.2 9.8 5.4 9.8 2 7.2 0/4.2 8.8 5.6 8.8 5.9 9.8 5.5 11 4.3 11 3.9 9.8/4.1 3 5.7 3 6.1 4.2 5.7 5.6 4.1 5.6 3.7 4.2',
  9: '6.9 14 9.7 11.6 9.7 2.6 6.7 0 2.9 0 0.2 2 0.2 4.4 3.7 4.4 4.1 3.1 5.3 3.1 5.8 4 5.8 5.8 2.9 5.4 0 7.6 0 11.6 2.7 14/5.1 11 4.3 11 3.8 10.2 3.8 9 4.4 8.3 5.3 8.4 5.8 9.1 5.8 10.2',
  '.': '0 0 0.1 3.4 3.5 3.3 3.4 0',
  ',': '0.4 0 0.4 3.4 3.8 3.4 3.8 0.4 1.9 -2.8 0 -2.4 1.3 0',
  "'": '0.4 14 3.8 14 2.9 8.8 1 8.8',
  '-': '0 5.2 0.1 8.4 5.4 8.6 5.3 5.4',
  '+': '3.2 2.6 3.2 5.5 0 5.4 0 8.4 3.2 8.5 3.2 11.4 6.4 11.4 6.4 8.5 9.6 8.6 9.6 5.5 6.4 5.6 6.4 2.6',
  '%': '0 9.4 0 12.6 1.4 14 4 14 5.4 12.6 5.4 9.4 4 8 1.4 8/2 10 3.3 10 3.3 12 2 12;7.6 0 6.2 1.4 6.2 4.6 7.6 6 10.2 6 11.6 4.6 11.6 1.4 10.2 0/8.3 2 9.6 2 9.6 4 8.3 4;2 0 7 14 9.8 14 4.8 0',
  ':': '0 0.6 0.1 4 3.5 4 3.4 0.6;0 6.8 0.1 10.2 3.5 10.2 3.4 6.8',
  '!': '0.5 4.8 0 14 4 14 3.5 4.8;0.3 0 0.3 3.4 3.7 3.4 3.7 0',
  '?': '2.8 4.6 2.8 7.2 5.4 9.2 5.4 10.6 4.6 11 3.8 10.5 3.6 9 0.1 9 0.2 12.2 3 14 6.6 14 9.2 12.2 9.2 8.4 6.4 6.2 6.4 4.6;2.7 0 2.7 3.3 6.3 3.3 6.3 0',
  '/': '0 -0.6 4.6 14.6 7.8 14.6 3.2 -0.6',
};

const UNIT = 50;
const GAP = 0.85;
interface Glyph { code: number; width: number; loops: [number, number][][] }

function cut(code: number, spec: string, seed: number, slip: number): Glyph {
  let s = (seed * 7919 + 13) % 2147483647;
  const wobble = (): number => ((s = (s * 48271) % 2147483647) / 2147483647 - 0.5) * 2 * slip;
  let width = 0;
  const loops = spec.split(';').flatMap((piece) => piece.split('/').map((loop, k) => {
    const n = loop.split(' ').map(Number);
    const p: [number, number][] = [];
    for (let i = 0; i < n.length; i += 2) {
      width = Math.max(width, n[i]!);
      p.push([Math.round((n[i]! + wobble() + GAP / 2) * UNIT), Math.round((n[i + 1]! + wobble()) * UNIT)]);
    }
    // Blocks run clockwise and holes the other way, as TrueType wants.
    const area = p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * q[1], 0);
    if (area > 0 === (k === 0)) p.reverse();
    return p;
  }));
  return { code, width: Math.round((width + GAP) * UNIT), loops };
}

/** Bytes, big-endian. */
class Out {
  readonly b: number[] = [];
  u8(...v: number[]): this { for (const x of v) this.b.push(x & 255); return this; }
  u16(...v: number[]): this { for (const x of v) this.b.push((x >> 8) & 255, x & 255); return this; }
  u32(...v: number[]): this { for (const x of v) this.b.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); return this; }
  text(t: string): this { for (const c of t) this.b.push(c.charCodeAt(0)); return this; }
  pad(): this { while (this.b.length % 4) this.b.push(0); return this; }
}

function press(): ArrayBuffer {
  const glyphs: Glyph[] = [{ code: 32, width: 4.2 * UNIT, loops: [] }];
  for (const [ch, spec] of Object.entries(CUTS)) {
    const c = ch.charCodeAt(0);
    glyphs.push(cut(c, spec, c, 0.16));
    if (/[A-Z]/.test(ch)) glyphs.push(cut(c + 32, spec, c + 97, 0.34));
  }
  glyphs.sort((a, b) => a.code - b.code);
  const all: Glyph[] = [{ code: -1, width: 500, loops: [[[50, 0], [50, 700], [450, 700], [450, 0]]] }, ...glyphs];

  const glyf = new Out();
  const loca = new Out();
  const hmtx = new Out();
  let maxPoints = 0;
  let maxLoops = 0;
  for (const g of all) {
    loca.u32(glyf.b.length);
    const pts = g.loops.flat();
    const xs = pts.map((p) => p[0]);
    const left = pts.length ? Math.min(...xs) : 0;
    hmtx.u16(g.width, left);
    if (pts.length === 0) continue;
    const ys = pts.map((p) => p[1]);
    maxPoints = Math.max(maxPoints, pts.length);
    maxLoops = Math.max(maxLoops, g.loops.length);
    glyf.u16(g.loops.length, left, Math.min(...ys), Math.max(...xs), Math.max(...ys));
    let end = -1;
    for (const l of g.loops) glyf.u16((end += l.length));
    glyf.u16(0);
    for (let i = 0; i < pts.length; i++) glyf.u8(1);
    for (const k of [0, 1] as const) pts.forEach((p, i) => glyf.u16(p[k] - (i ? pts[i - 1]![k] : 0)));
    glyf.pad();
  }
  loca.u32(glyf.b.length);

  // Runs of neighbouring characters, each a fixed step from its glyph number.
  const runs: { from: number; to: number; delta: number }[] = [];
  glyphs.forEach((g, i) => {
    const last = runs[runs.length - 1];
    if (last && last.to === g.code - 1) last.to = g.code;
    else runs.push({ from: g.code, to: g.code, delta: i + 1 - g.code });
  });
  runs.push({ from: 0xffff, to: 0xffff, delta: 1 });
  const n = runs.length;
  const pow = 2 ** Math.floor(Math.log2(n));
  const cmap = new Out().u16(0, 1, 3, 1).u32(12).u16(4, 16 + n * 8, 0, n * 2, pow * 2, Math.log2(pow), (n - pow) * 2);
  cmap.u16(...runs.map((r) => r.to), 0, ...runs.map((r) => r.from), ...runs.map((r) => r.delta), ...runs.map(() => 0));

  const top = 15 * UNIT;
  const low = 4 * UNIT;
  const head = new Out().u32(0x10000, 0x10000, 0, 0x5f0f3cf5).u16(3, 1000).u32(0, 0, 0, 0).u16(0, -150, 800, 750, 0, 8, 2, 1, 0);
  const hhea = new Out().u32(0x10000).u16(top, -low, 0, 850, 0, 0, 800, 1, 0, 0, 0, 0, 0, 0, 0, all.length);
  const maxp = new Out().u32(0x10000).u16(all.length, maxPoints, maxLoops, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0);
  const os2 = new Out().u16(4, 520, 900, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0).u8(...Array<number>(10).fill(0))
    .u32(1, 0, 0, 0).text('LHC ').u16(0x40, 32, 122, top, -low, 0, top, low).u32(1, 0).u16(700, 700, 0, 32, 1);
  const names = [[1, GOUGE], [2, 'Regular'], [3, 'Gouge 1'], [4, GOUGE], [5, 'Version 1.0'], [6, GOUGE]] as const;
  const name = new Out().u16(0, names.length, 6 + names.length * 12);
  let offset = 0;
  for (const [id, t] of names) {
    name.u16(3, 1, 0x409, id, t.length * 2, offset);
    offset += t.length * 2;
  }
  for (const [, t] of names) for (const c of t) name.u16(c.charCodeAt(0));
  const post = new Out().u32(0x30000, 0).u16(-100, 50).u32(0, 0, 0, 0, 0);

  const tables: [string, Out][] = [['OS/2', os2], ['cmap', cmap], ['glyf', glyf], ['head', head], ['hhea', hhea], ['hmtx', hmtx], ['loca', loca], ['maxp', maxp], ['name', name], ['post', post]];
  const file = new Out().u32(0x10000).u16(tables.length, 128, 3, tables.length * 16 - 128);
  let at = 12 + tables.length * 16;
  for (const [tag, t] of tables) {
    const size = t.b.length;
    t.pad();
    let sum = 0;
    for (let i = 0; i < t.b.length; i += 4) sum = (sum + ((t.b[i]! << 24) | (t.b[i + 1]! << 16) | (t.b[i + 2]! << 8) | t.b[i + 3]!)) >>> 0;
    file.text(tag).u32(sum, at, size);
    at += t.b.length;
  }
  for (const [, t] of tables) for (const x of t.b) file.b.push(x);
  return new Uint8Array(file.b).buffer;
}

let ready: Promise<void> | null = null;
export function loadGouge(): Promise<void> {
  return (ready ??= new FontFace(GOUGE, press()).load().then((f) => void document.fonts.add(f), (e: unknown) => console.warn('Gouge', e)));
}
/** A word as loose letters, for lettering bent to fit a picture: advance widths and outlines, y up, 0..14. */
export function letters(word: string): { width: number; loops: [number, number][][] }[] {
  return [...word].map((ch, i) => {
    const g = cut(ch.charCodeAt(0), CUTS[ch]!, ch.charCodeAt(0) + i * 31, 0.22);
    return { width: g.width / UNIT, loops: g.loops.map((l) => l.map(([x, y]) => [x / UNIT, y / UNIT])) };
  });
}
