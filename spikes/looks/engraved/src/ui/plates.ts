// Ornament for the interface, cut in line like the chart: the title cartouche and the
// small scenes that head a report. All of it is generated, none of it is a picture file.
import { svg } from './dom';

const INK = '#211a15';
const PAPER = '#f8efd9';
const DEEP = '#e6d5a8';
const MADDER = '#9a1642';
const GOLD = '#e2a93a';
const f = (n: number): string => n.toFixed(1);
const P = (d: string, w = 1.2, fill = 'none', stroke = INK, extra = ''): string =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const line = (x0: number, y0: number, x1: number, y1: number): string => `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`;

/** A stroke that swells to `w` at its root and dies to nothing. */
const spike = (x0: number, y0: number, x1: number, y1: number, w: number): string => {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = ((y0 - y1) / l) * w * 0.5;
  const ny = ((x1 - x0) / l) * w * 0.5;
  return `M${f(x0 + nx)} ${f(y0 + ny)}L${f(x1)} ${f(y1)}L${f(x0 - nx)} ${f(y0 - ny)}Z`;
};

const rays = (cx: number, cy: number, n: number, from: number, to: number, w: number, a0 = 0, a1 = Math.PI * 2): string =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
    const l = to * (i % 4 === 0 ? 1 : i % 2 === 0 ? 0.84 : 0.68);
    return spike(cx + Math.cos(a) * from, cy + Math.sin(a) * from, cx + Math.cos(a) * l, cy + Math.sin(a) * l, w);
  }).join('');

/** Horizontal ruling of a slab of sky or sea, lines fading by gaps. */
const ruling = (x0: number, x1: number, y0: number, y1: number, gap: number, wob = 0): string => {
  let d = '';
  for (let y = y0; y <= y1; y += gap) {
    d += `M${f(x0)} ${f(y)}`;
    for (let x = x0 + 6; x <= x1; x += 6) d += `L${f(x)} ${f(y + Math.sin(x * 0.12 + y) * wob)}`;
  }
  return d;
};

const spiral = (cx: number, cy: number, r: number, from: number, turns: number, dir: 1 | -1): string => {
  let d = '';
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const a = from + dir * t * turns * Math.PI * 2;
    const q = r * (1 - t) ** 0.8 + 1.5;
    d += `${i === 0 ? 'M' : 'L'}${f(cx + Math.cos(a) * q)} ${f(cy + Math.sin(a) * q)}`;
  }
  return d;
};

const leaf = (x: number, y: number, a: number, s: number, fill = PAPER): string => {
  const c = Math.cos(a) * s;
  const n = Math.sin(a) * s;
  const at = (u: number, v: number): string => `${f(x + c * u - n * v)} ${f(y + n * u + c * v)}`;
  let ribs = `M${at(0, 0)}L${at(0.96, 0)}`;
  for (let u = 0.16; u < 0.85; u += 0.13) ribs += `M${at(u, 0)}L${at(u + 0.13, 0.27 * Math.sin(u * 3))}`;
  return P(`M${at(0, 0)}C${at(0.2, -0.4)} ${at(0.7, -0.36)} ${at(1.05, 0)}C${at(0.7, 0.4)} ${at(0.2, 0.42)} ${at(0, 0)}Z`, 1.1, fill) + P(ribs, 0.7);
};

/** Oak and laurel, strung along a curve. */
const garland = (pts: readonly (readonly [number, number])[], s: number): string => {
  let out = '';
  const n = 13;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [a, b, c, d] = pts as readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
    const q = 1 - t;
    const at = (k: 0 | 1): number => q ** 3 * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t ** 3 * d[k];
    const tx = 3 * q * q * (b[0] - a[0]) + 6 * q * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]);
    const ty = 3 * q * q * (b[1] - a[1]) + 6 * q * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1]);
    const dir = Math.atan2(ty, tx);
    const size = s * (0.65 + 0.45 * Math.sin(Math.PI * t));
    out += leaf(at(0), at(1), dir + 0.75, size, i % 2 === 0 ? PAPER : DEEP) + leaf(at(0), at(1), dir - 0.75, size, i % 2 === 0 ? DEEP : PAPER);
    if (i % 3 === 1) out += `<circle cx="${f(at(0))}" cy="${f(at(1))}" r="${f(size * 0.16)}" fill="${MADDER}" stroke="${INK}"/>`;
  }
  return out;
};

const shell = (cx: number, cy: number, r: number): string => {
  const n = 11;
  let edge = `M${f(cx - r * 0.24)} ${f(cy)}`;
  let ribs = '';
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1.06 - (1.12 * i) / n);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r * 0.92;
    const m = Math.PI * (1.06 - (1.12 * (i - 0.5)) / n);
    edge += i === 0 ? `L${f(x)} ${f(y)}` : `Q${f(cx + Math.cos(m) * r * 1.13)} ${f(cy + Math.sin(m) * r * 1.04)} ${f(x)} ${f(y)}`;
    ribs += line(cx + Math.cos(a) * r * 0.16, cy + Math.sin(a) * r * 0.1, x, y);
    for (let t = 0.35; t < 1; t += 0.09) if (i > 0) ribs += line(cx + Math.cos(a) * r * t, cy + Math.sin(a) * r * 0.92 * t, cx + Math.cos(a + 0.09) * r * t * 1.03, cy + Math.sin(a + 0.09) * r * 0.95 * t);
  }
  return P(`${edge}L${f(cx + r * 0.24)} ${f(cy)}Z`, 1.8, PAPER) + P(ribs, 0.8);
};

/** The lighthouse of the crest. (x, y) is its lantern; it stands `h` tall below it. */
const tower = (x: number, y: number, k: number): string => {
  const w = (v: number): number => (11 + v * 0.07 + (v / 100) ** 4 * 4) * k;
  let d = '';
  let shade = '';
  for (let v = 20; v <= 104; v += 3) {
    shade += `M${f(x + w(v) * 0.05)} ${f(y + v * k + 1.4)}Q${f(x + w(v) * 0.6)} ${f(y + v * k + 1.2)} ${f(x + w(v))} ${f(y + v * k - 0.6)}`;
    shade += line(x - w(v), y + v * k, x - w(v) * 0.74, y + v * k + 0.7);
  }
  d += P(`M${f(x - w(18))} ${f(y + 18 * k)}Q${f(x - w(50))} ${f(y + 60 * k)} ${f(x - w(106))} ${f(y + 106 * k)}H${f(x + w(106))}Q${f(x + w(50))} ${f(y + 60 * k)} ${f(x + w(18))} ${f(y + 18 * k)}Z`, 1.8, PAPER);
  d += P(shade, 0.95);
  const at = (u: number, v: number): string => `${f(x + u * k)} ${f(y + v * k)}`;
  d += P(`M${at(-3, 38)}V${f(y + 45 * k)}M${at(-3, 62)}V${f(y + 69 * k)}`, 3.2 * k);
  d += P(`M${at(-4.5, 106)}V${f(y + 94 * k)}Q${at(0, 88)} ${at(4.5, 94)}V${f(y + 106 * k)}Z`, 1, INK);
  d += P(`M${at(-20, 12)}H${f(x + 20 * k)}L${at(14, 19)}H${f(x - 14 * k)}Z`, 1.5, PAPER) + P(`M${at(-21, 5)}H${f(x + 21 * k)}M${at(-20, 5)}V${f(y + 12 * k)}M${at(-14.5, 5)}V${f(y + 12 * k)}M${at(14.5, 5)}V${f(y + 12 * k)}M${at(20, 5)}V${f(y + 12 * k)}`, 1);
  d += P(`M${at(-11, 12)}V${f(y - 11 * k)}H${f(x + 11 * k)}V${f(y + 12 * k)}Z`, 1.5, '#ffe9b4') + P(`M${at(-4, -11)}V${f(y + 12 * k)}M${at(4, -11)}V${f(y + 12 * k)}M${at(-11, 0.5)}H${f(x + 11 * k)}`, 0.9);
  d += P(`M${at(-15, -11)}Q${at(-12, -25)} ${at(0, -27)}Q${at(12, -25)} ${at(15, -11)}Z`, 1.5, MADDER) + P(`M${at(3, -13)}Q${at(6, -20)} ${at(1, -26)}M${at(7, -13)}Q${at(10, -19)} ${at(4, -25)}`, 0.8);
  d += P(`M${at(0, -27)}V${f(y - 42 * k)}M${at(-6, -39)}H${f(x + 8 * k)}`, 1.4) + `<circle cx="${f(x)}" cy="${f(y - 31 * k)}" r="${f(2.8 * k)}" fill="${INK}"/>`;
  return d;
};

const mirrored = (inner: string, axis: number): string => inner + `<g transform="translate(${axis * 2} 0) scale(-1 1)">${inner}</g>`;

/** The title cartouche: 640 by 860, with room left in it for the menu. */
export function cartouche(): SVGSVGElement {
  const X = 320;
  // Everything on the left half; the right half is its reflection.
  const side =
    // Strapwork behind: curling arms with ruled shade.
    P('M250 172C196 150 150 158 118 190C96 214 60 206 52 234C46 262 74 276 88 262', 21, 'none', INK)
    + P('M250 172C196 150 150 158 118 190C96 214 60 206 52 234C46 262 74 276 88 262', 17, 'none', DEEP)
    + P('M240 176C196 158 154 166 126 194C104 216 70 210 60 234', 1, 'none')
    + P(spiral(74, 250, 23, -1.4, 1.7, -1), 8, 'none', INK) + P(spiral(74, 250, 23, -1.4, 1.7, -1), 5, 'none', PAPER)
    + P('M96 700C60 716 42 748 60 770C78 790 104 774 98 756', 21, 'none', INK) + P('M96 700C60 716 42 748 60 770C78 790 104 774 98 756', 17, 'none', DEEP)
    + P(spiral(80, 760, 21, 2.4, 1.6, -1), 8, 'none', INK) + P(spiral(80, 760, 21, 2.4, 1.6, -1), 5, 'none', PAPER)
    + P('M120 792C170 826 236 800 270 818', 19, 'none', INK) + P('M120 792C170 826 236 800 270 818', 15, 'none', DEEP);
  const plate = 'M320 150C286 150 276 170 248 172C206 175 180 176 154 196C134 212 112 214 100 214C104 236 92 252 84 262V700C92 712 104 728 100 748C126 746 140 760 158 772C190 792 240 788 262 792C284 796 296 812 320 812'
    + 'C344 812 356 796 378 792C400 788 450 792 482 772C500 760 514 746 540 748C536 728 548 712 556 700V262C548 252 536 236 540 214C528 214 506 212 486 196C460 176 434 175 392 172C364 170 354 150 320 150Z';
  const swash = 'M150 504C128 508 116 496 124 486C133 476 146 486 139 494';
  return svg('0 0 640 860',
    `<defs>
      <pattern id="lc-shade" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 1.7H3.4" stroke="${INK}" stroke-width="1.35"/></pattern>
      <pattern id="lc-rule" width="6" height="3.6" patternUnits="userSpaceOnUse"><path d="M0 1.8H6" stroke="${INK}" stroke-width=".55" stroke-opacity=".34"/></pattern>
      <radialGradient id="lc-glow"><stop offset="0" stop-color="#ffdf9a" stop-opacity=".85"/><stop offset=".35" stop-color="#ffb84a" stop-opacity=".3"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient>
    </defs>`
    + `<circle cx="${X}" cy="58" r="190" fill="url(#lc-glow)"/>`
    + `<g class="blaze"><path d="${rays(X, 58, 64, 20, 178, 4.4)}" fill="#ffd98a"/></g><circle cx="${X}" cy="58" r="34" fill="#ffe9b4" opacity=".9"/>`
    + mirrored(side, X)
    + `<path d="${plate}" transform="translate(7 9)" fill="#05080c" opacity=".7"/>`
    + P(plate, 3.2, PAPER)
    + `<path d="${plate}" fill="url(#lc-rule)" opacity=".28"/>`
    + `<g transform="translate(320 481) scale(.956 .968) translate(-320 -481)">${P(plate, 0.9)}${''}</g>`
    + `<g transform="translate(320 481) scale(.94 .957) translate(-320 -481)">${P(plate, 2)}</g>`
    + mirrored(garland([[104, 300], [70, 420], [72, 560], [108, 668]], 27), X)
    + mirrored(leaf(250, 176, -2.6, 40) + leaf(258, 172, -2.1, 34, DEEP) + leaf(236, 182, 3.5, 34, DEEP), X)
    + mirrored(leaf(278, 806, 2.7, 44) + leaf(270, 812, 3.3, 38, DEEP), X)
    + shell(X, 794, 46)
    // The crest: a tower on its rock, above the sea it lights.
    + P('M232 178C246 158 262 162 272 152C286 140 300 146 320 144C342 144 352 142 366 152C378 162 396 160 408 178Z', 2, DEEP)
    + P(Array.from({ length: 16 }, (_, i) => line(330 + i * 4.6, 146 + i * 1.9, 322 + i * 4.6, 177)).join(''), 0.9)
    + tower(X, 58, 0.92)
    + P('M218 180C250 172 286 188 320 180C356 172 392 188 422 180M236 187C268 180 300 194 332 187C360 181 386 192 404 187', 1.8)
    // The lettering.
    + `<g class="letters" text-anchor="middle"><text x="320" y="252" class="over">A New Chart of the</text>
       <text x="324" y="336" class="caps" textLength="396" lengthAdjust="spacingAndGlyphs" fill="url(#lc-shade)">LIGHTHOUSE</text>
       <text x="320" y="332" class="caps" textLength="396" lengthAdjust="spacingAndGlyphs" fill="${INK}">LIGHTHOUSE</text>
       <text x="325" y="431" class="caps big" textLength="330" lengthAdjust="spacingAndGlyphs" fill="url(#lc-shade)">COAST</text>
       <text x="320" y="426" class="caps big" textLength="330" lengthAdjust="spacingAndGlyphs" fill="${INK}">COAST</text>
       <text x="320" y="478" class="over small">with its Rocks, Tides &amp; Lights</text></g>`
    + mirrored(P(swash, 1.3), X)
    + P('M150 502H296M344 502H490M150 506H296M344 506H490', 0.9) + P('M320 494L330 504L320 514L310 504Z', 1.2, MADDER), 'cartouche-art');
}

const gull = (x: number, y: number, s: number): string => P(`M${x - s} ${y - s * 0.3}Q${x - s * 0.4} ${y - s * 0.7} ${x} ${y}Q${x + s * 0.4} ${y - s * 0.7} ${x + s} ${y - s * 0.3}`, 1.2);
const boat = (x: number, y: number, k: number): string => {
  const at = (u: number, v: number): string => `${f(x + u * k)} ${f(y + v * k)}`;
  return P(`M${at(2, -34)}L${at(-9, -37)}L${at(-20, -8)}L${at(2, -6)}ZM${at(5, -34)}L${at(26, -9)}L${at(5, -7)}Z`, 1.2, PAPER)
    + P(`M${at(-4, -34)}L${at(-8, -8)}M${at(-1, -34)}L${at(-3, -8)}M${at(9, -27)}L${at(9, -8)}M${at(13, -23)}L${at(13, -9)}M${at(17, -18)}L${at(17, -9)}`, 0.8)
    + P(`M${at(-22, -5)}L${at(-18, 5)}H${f(x + 16 * k)}L${at(25, -5)}Z`, 1.2, INK) + P(`M${at(3.4, -4)}V${f(y - 40 * k)}`, 1.6);
};

/** Head-pieces for a report: the morning, a coast well kept, or the dark. */
export function headpiece(kind: 'dawn' | 'won' | 'lost'): SVGSVGElement {
  const W = 420;
  const sea = P(ruling(0, W, 84, 118, 4.2, 1.1), 0.9);
  if (kind === 'lost') {
    return svg(`0 0 ${W} 120`, `<rect width="${W}" height="120" fill="#17191c"/>`
      + P(ruling(0, W, 3, 84, 3.4), 0.7, 'none', '#5e6a70') + P(ruling(0, W, 88, 120, 4.4, 2.4), 1.2, 'none', '#a9b3b2')
      + `<g transform="rotate(24 210 92)">${boat(210, 92, 1.5)}</g>` + `<path d="M0 104Q60 92 120 104T240 104T360 104T480 104V120H0Z" fill="#17191c" stroke="#c9cdc4" stroke-width="1.4"/>`, 'headpiece');
  }
  const sky = `<path d="${rays(210, 86, 58, 42, 260, 2.6, Math.PI, Math.PI * 2)}" fill="${kind === 'dawn' ? '#c98a22' : MADDER}"/>`;
  const body = kind === 'dawn'
    ? P('M176 86A34 34 0 0 1 244 86Z', 1.6, GOLD) + P(ruling(181, 239, 72, 84, 3.4), 0.7) + boat(92, 92, 1.15) + boat(322, 90, 0.8) + gull(140, 30, 9) + gull(162, 42, 6) + gull(290, 26, 8)
    : `<rect x="196" y="30" width="28" height="56" fill="${PAPER}"/>` + tower(210, 34, 0.5) + boat(96, 94, 1.05) + boat(326, 94, 1.05) + gull(150, 28, 8) + gull(270, 34, 7);
  return svg(`0 0 ${W} 120`, `<rect width="${W}" height="120" fill="${PAPER}"/>${sky}<rect y="86" width="${W}" height="34" fill="#d9e2d6"/>`
    + P(`M0 86H${W}`, 1.6) + sea + body + P('M176 92H244M184 98H236M192 104H228M200 110H220', 2.2, 'none', kind === 'dawn' ? '#c98a22' : INK), 'headpiece');
}
