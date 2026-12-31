// The pages of the old log, each with a view across its head as a chart has them in its
// margins: one even pen, ruled water, flat washes. Drawn on 480 by 140, and cropped there.
import type { StampId } from '../../ui/dress';

const LINE = '#1d2b36';
const SOFT = '#45555f';
const PAPER = '#f7f9f5';
const SHALLOW = '#d2e6e8';
const DEEPER = '#b4d7df';
const LAND = '#e2c67a';
const HILL = '#d1ae5c';
const COLZA = '#f4c20d';
const LIGHT = '#a81e63';
const SEA = '#123440';
const DARK = '#0b1e29';
const PALE = '#6f9ca0';
const LAMP = '#fff3cf';

const wild = (i: number): number => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
const n = (v: number): number => Math.round(v * 10) / 10 || 0;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const wash = (d: string, fill: string, more = ''): string => `<path d="${d}" fill="${fill}"${more && ` ${more}`}/>`;
const pen = (d: string, w = 1.1, ink = LINE, more = ''): string => `<path d="${d}" stroke="${ink}" stroke-width="${w}"${more && ` ${more}`}/>`;
/** A shape and its outline in one. */
const body = (d: string, fill: string, ink = LINE, w = 1.3): string => `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${w}"/>`;
const ground = (sky: string, sea: string, horizon: number): string => wash('M0 0H480V140H0Z', sky) + wash(`M0 ${horizon}H480V140H0Z`, sea);
/** Paths are packed tight: a night at sea is a great many strokes. */
const plate = (...marks: string[]): string => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${marks.join('').replace(/ d="[^"]+"/g, (d) => d.replace(/ -/g, '-').replace(/([^0-9.])0\./g, '$1.'))}</g>`;
const at = (x: number, y: number, k: number, marks: string, lean = 0, flip = 1): string => `<g transform="translate(${x} ${y})${lean ? ` rotate(${lean})` : ''} scale(${n(k * flip)} ${n(k)})">${marks}</g>`;

type Pair = readonly [number, number];
/** The blank a row leaves at height y: from here to there, or nothing. */
type Gap = (y: number) => Pair | null;
const smooth = (cx: number, cy: number, rx: number, ry: number): Gap => (y) => {
  const v = 1 - ((y - cy) / ry) ** 2;
  return v > 0 ? [cx - rx * Math.sqrt(v), cx + rx * Math.sqrt(v)] : null;
};
const SHORT = '7 3 4 2 9 4 3 3 12 5 5';
const LONG = '60 8 30 14 90 6 22 18 40';
/** Ruled lines, set closer or wider from the first to the last. They break by their dashes. */
function ruled(seed: number, [top, foot]: Pair, gap: Pair, w: number, ink: string, dash = SHORT, more = '', hole: Gap = () => null, [from, to]: Pair = [0, 480]): string {
  let d = '';
  // Where the last row ended. The next starts beyond the same edge, so that no two break alike.
  let last: Pair | null = null;
  for (let y = top, i = seed * 37; y <= foot; y = n(y + mix(gap[0], gap[1], (y - top) / (foot - top || 1))), i++) {
    const h = hole(y);
    const out = Math.round(50 * wild(i));
    if (h) d += `M${from - out} ${y}H${Math.round(h[0] - 9 * wild(i + 5))}M${to + out} ${y}H${Math.round(h[1] + 9 * wild(i + 7))}`;
    else if (last) d += `m${last[0] === to ? out : -out} ${n(y - last[1])}H${last[0] === to ? from : to}`;
    else d += `M${from - out} ${y}H${to}`;
    last = h ? null : [last?.[0] === to ? from : to, y];
  }
  return pen(d, w, ink, `stroke-dasharray="${dash}"${more && ` ${more}`}`);
}
/** Rows of breaking wavelets, larger and wider apart toward the eye. */
function chop(seed: number, [top, foot]: Pair, gap: Pair, long: Pair, high: Pair, blank: number, hole: Gap = () => null): string {
  let d = '';
  let i = seed * 101;
  for (let y = top; y <= foot; y += mix(gap[0], gap[1], (y - top) / (foot - top))) {
    const t = (y - top) / (foot - top);
    // A crest stands above its row.
    const h = hole(y) ?? hole(y - mix(high[0], high[1], t) * 0.7);
    const reach = mix(long[0], long[1], t);
    const fit = reach > 9 ? Math.round : n;
    let at = fit(-reach * wild(i++));
    let from = NaN;
    while (at < 480) {
      const w = fit(reach * (0.65 + 0.7 * wild(i++)));
      const up = fit(mix(high[0], high[1], t) * (0.7 + 0.6 * wild(i++)));
      if (h && at + w > h[0] && at < h[1]) { at = Math.round(h[1] + 6 * wild(i++)); continue; }
      const crest = fit(w * 0.52);
      d += (from === at ? '' : Number.isNaN(from) || h ? `M${at} ${n(y)}` : `m${n(at - from)} 0`) + `q${fit(w * 0.36)} 0 ${crest} ${-up} ${fit(w * 0.1)} ${fit(up * 0.85)} ${n(w - crest)} ${up}`;
      from = at + w;
      at = wild(i++) < blank ? fit(from + reach * (0.3 + 1.2 * wild(i++))) : from;
    }
  }
  return d;
}
const oval = (x: number, y: number, rx: number, ry: number): string => `M${n(x - rx)} ${y}a${rx} ${ry} 0 1 0 ${n(rx * 2)} 0a${rx} ${ry} 0 1 0 ${n(-rx * 2)} 0Z`;
/** Water with nothing moving on it: a flat wash and long still rules. Some run out past its edge, so that the edge is not a line. */
function calm(seed: number, cx: number, cy: number, rx: number, ry: number, ink: string, opacity: number, sheen: string): string {
  let over = '';
  let along = '';
  for (let y = cy - ry + 1.4, i = seed * 13; y < cy + ry - 1; y += 2.9, i++) {
    const half = rx * Math.sqrt(1 - ((y - cy) / ry) ** 2);
    const side = i % 2 ? 1 : -1;
    over += `M${n(cx + side * half * 0.8)} ${n(y)}H${Math.round(cx + side * (half + rx * (0.04 + 0.14 * wild(i))))}`;
    if (side > 0) along += `M${Math.round(cx - half * (0.94 - 0.7 * wild(i + 3)))} ${n(y + 1)}H${Math.round(cx + half * (0.94 - 0.7 * wild(i + 8)))}`;
  }
  return `<g${opacity < 1 ? ` opacity="${opacity}"` : ''}>${wash(oval(cx, cy, rx, ry), ink)}${pen(over, 1.2, ink)}</g>${pen(along, 1, sheen, 'stroke-dasharray="34 14 60 22 18 12"')}`;
}
/** Ground with an engraver's shade laid over it at a slope. */
const land = (id: string, d: string, fill: string, ink: string, w: number, shade: string): string => `<clipPath id="lc-leaf-${id}"><path d="${d}"/></clipPath>${body(d, fill, ink, w)}<g clip-path="url(#lc-leaf-${id})">${shade}</g>`;
const slope = (lean: number, x: number, y: number): string => `transform="rotate(${lean} ${x} ${y})"`;

interface Cut { readonly fill?: string; readonly ink?: string; readonly glass?: string; readonly shade?: number; readonly w?: number }
/** A lighthouse on its foot at x, y, `tall` to the top of its dome. */
function tower(x: number, y: number, tall: number, { fill = PAPER, ink = LINE, glass = SOFT, shade = 0.5, w = 1.2 }: Cut = {}): string {
  const k = tall / 100;
  const p = (dx: number, up: number): string => `${n(x + dx * k)} ${n(y - up * k)}`;
  const step = Math.max(2.2, 4.2 * k);
  let cuts = '';
  for (let up = 3 / k; up < 68; up += step / k) {
    const half = 13 - (5 * up) / 70;
    cuts += `M${p(half - 1, up)}h${n(-half * k * (shade + 0.35 * wild(up)))}`;
  }
  const lines = `M${p(0, 74)}V${n(y - 89 * k)}M${p(-12, 74)}V${n(y - 82 * k)}H${n(x + 12 * k)}V${n(y - 74 * k)}`;
  return `<g fill="${fill}" stroke="${ink}" stroke-width="${w}"><path d="M${p(-13, 0)}L${p(-8, 70)}H${n(x + 8 * k)}L${p(13, 0)}Z"/><path fill="${glass}" d="M${p(-6.5, 74)}V${n(y - 89 * k)}H${n(x + 6.5 * k)}V${n(y - 74 * k)}Z"/>`
    + `<path fill="none" stroke-width="${n(w * 0.75)}" d="${shade ? cuts : ''}${lines}"/><path fill="${ink}" d="M${p(-13, 70)}H${n(x + 13 * k)}V${n(y - 73 * k)}H${n(x - 13 * k)}ZM${p(-9, 89)}Q${p(-7, 98)} ${p(0, 100)}Q${p(7, 98)} ${p(9, 89)}ZM${p(0, 100)}V${n(y - 106 * k)}"/></g>`;
}
/** What a small light does to the dark round it: two rings of rays, each the dashes of one broad circle. */
const glow = (x: number, y: number, r: number): string => ([[0.8, 17], [1.1, 10]] as const).map(([out, rays]) => `<circle cx="${x}" cy="${y}" r="${n(r * out)}" stroke="${LAMP}" stroke-width="${n(r * 0.5)}" stroke-linecap="butt" stroke-dasharray="1 ${Math.round((r * out * 628.3) / rays) / 100 - 1}"/>`).join('');
const night = (seed: number, horizon: number): string => wash('M0 0H480V140H0Z', SEA) + ruled(seed, [5, horizon - 3], [4.6, 3], 0.8, PALE, LONG, 'opacity=".5"') + pen(`M0 ${horizon}H480`, 1, PALE);

/** A boat pulled toward the right, with whoever rows it facing back the way it came. */
const rowing = (fill: string, ink: string): string => `<g fill="${fill}" stroke="${ink}" stroke-width="1.1"><path d="M-3 0L-1-9Q2-13 5-9L6 0Z"/><path d="M-1-14.5a2.8 2.8 0 1 1 5.6 0a2.8 2.8 0 1 1-5.6 0M-2.6-15.4H6"/><path d="M-17-3Q0 1 19-5C16 3 12 5 5 5H-9C-14 5-16 1-17-3Z"/></g>`
  + pen('M-14.6 0.4Q0 3.4 16.4-0.6', 0.7, ink) + pen('M2-8L-5-4.6L13 7M10 5L16 9', 1.5, ink);

const FIRST_LIGHT = plate(
  ground(PAPER, SHALLOW, 58),
  ruled(1, [37, 56], [5, 2.6], 0.8, SOFT, LONG, 'opacity=".6"'),
  body('M238 58a16 16 0 0 1 32 0Z', LIGHT, LIGHT, 1),
  ruled(3, [61, 108], [2.8, 5], 0.9, SOFT, SHORT, '', (y) => [232 - (y - 58) * 0.35, 276 + (y - 58) * 0.35]),
  pen(Array.from({ length: 24 }, (_, i) => { const row = i >> 1; const wide = 13 + row * 2.6; return `M${n(254 + wide * ((i % 2) * 1.1 - 1 + 0.5 * wild(i)))} ${n(60.5 + row * 3 + row * row * 0.09)}h${n(wide * (0.35 + 0.6 * wild(i + 40)))}`; }).join(''), 2, PAPER),
  pen('M240 62H270M246 66H264M236 71H258M250 77H276M238 84H262', 1.6, LIGHT),
  pen('M0 58H480', 1.1),
  pen('M0 92H480M0 95H480M42 92V112M136 92V112M282 92V112M362 92V112M448 92V112', 1, SOFT),
  wash('M0 0H480V9H0ZM10 0H17V120H10ZM100 0H107V120H100ZM214 0H221V120H214ZM324 0H331V120H324ZM434 0H441V120H434ZM0 29H480V32.6H0Z', LINE),
  wash('M0 112H480V140H0Z', SOFT), ruled(8, [117, 139], [4, 6], 1, LINE, LONG), pen('M0 112H480', 2.2),
  // The lamp on its iron table, in its sheets.
  wash('M92 128H226L232 134H86Z', LINE), body('M121 92H197L193 114H125Z', DEEPER, LINE, 1.5), pen('M122 103Q158 110 196 103M123 108Q158 115 195 108M138 98V113M180 98V113', 1), body('M112 113H206V119H112ZM132 119H186V130H132Z', SOFT, LINE, 1.5), pen('M145 119V130M159 119V130M173 119V130', 1.4),
  '<g transform="translate(0 1) scale(1 0.92)">',
  body('M149 26C146 18 140 12 134 7C142 9 147 6 152 5C157 8 163 3 170 7C176 7 180 5 186 9C176 14 172 20 169 26C192 30 208 48 210 68C211 84 208 94 218 109Q208 114 198 110Q186 117 174 111Q160 118 147 111Q134 117 122 110Q112 114 100 109C109 94 105 84 107 68C109 48 126 30 149 26Z', PAPER, LINE, 1.7),
  pen('M151 29C140 40 134 46 131 56M158 29C157 40 155 48 157 58M166 29C178 38 184 44 188 54M130 67C126 76 128 82 124 86M168 69C170 76 166 82 168 88M190 65C192 74 190 78 193 83M124 92C122 100 124 104 122 109M147 95C144 102 148 106 147 110M172 95C176 102 171 106 174 110M195 91C194 98 199 104 198 109M144 10Q150 14 154 24M174 10Q166 14 163 24', 0.9),
  pen(Array.from({ length: 27 }, (_, i) => { const y = 34 + i * 2.8; const e = y < 68 ? 108 + 32 * ((68 - y) / 40) ** 2 : 108 - Math.max(0, y - 98) * 0.4; return `M${n(e)} ${n(y)}h${n(12 + 16 * wild(i))}`; }).join(''), 0.8),
  pen('M148 27H170M147 24H171M108 60Q156 73 209 59M107 87Q158 100 211 86M154 27C148 42 150 54 149 67C148 78 150 88 150 95', 1.8),
  body('M149 67C140 55 132 59 135 64C138 69 145 69 149 67C156 57 166 57 164 63C162 69 154 69 149 67', PAPER, LINE, 1.3), pen('M149 67L142 80M149 67L158 79', 1.3), '</g>',
  // The can and the loaf.
  wash('M284 128H350L354 132H280ZM372 128H452L456 132H368Z', LINE),
  pen('M296 92C278 84 278 118 296 112', 2.2),
  body('M296 86H338V126Q317 132 296 126Z', DEEPER, LINE, 1.6), body('M334 84L364 50L368 53L341 92Z', DEEPER, LINE, 1.4), body('M296 86Q300 76 312 72H322Q334 76 338 86Q317 92 296 86Z', SHALLOW, LINE, 1.6), pen('M312 72V67H322V72M296 94Q317 100 338 94', 1.4),
  pen(Array.from({ length: 10 }, (_, i) => `M337 ${n(98 + i * 2.8)}h${n(-10 - 8 * wild(i))}`).join(''), 0.9),
  body('M372 126C362 106 384 93 409 93S458 106 447 126Q410 135 372 126Z', LAND, LINE, 1.7), pen('M386 104Q396 107 401 118M402 100Q413 104 418 116M419 99Q429 102 434 112', 3.6, PAPER), pen('M386 104Q396 107 401 118M402 100Q413 104 418 116M419 99Q429 102 434 112', 1),
  pen(Array.from({ length: 8 }, (_, i) => `M${446 + (i % 3)} ${n(108 + i * 2.6)}h${n(-8 - 12 * wild(i))}`).join(''), 0.9),
);

const FLAT = smooth(196, 80, 136, 12);
const TWO_CLOCKS = plate(
  ground(PAPER, DEEPER, 42),
  ruled(5, [4, 38], [3.4, 3], 0.9, SOFT, LONG, 'opacity=".7"', (y) => (y > 24 ? null : [120 + y * 4, 250 + y * 3])),
  calm(1, 196, 80, 130, 10.6, PAPER, 0.8, PALE),
  ruled(1, [44, 56], [2.4, 3], 1, LINE),
  pen('M0 42H480', 1.2),
  pen(chop(4, [61, 142], [6, 14], [14, 48], [3.2, 12], 0.35, FLAT), 1.2),
  land('two', 'M318 142L344 123L360 126L378 109L396 112L410 103H446L458 110L484 104V142Z', SOFT, LINE, 1.7, ruled(6, [60, 170], [3.4, 3.4], 1, LINE, SHORT, slope(-38, 400, 120), undefined, [320, 500])),
  tower(428, 105, 98, { fill: SOFT, glass: LINE, w: 1.5, shade: 0.8 }),
);

const BELOW = smooth(292, 82, 74, 11);
const BLIND_SIDE = plate(
  night(2, 30),
  ruled(3, [33, 50], [2.4, 3.4], 0.9, PALE),
  calm(3, 292, 82, 64, 9.6, PALE, 0.55, PALE),
  pen(chop(5, [55, 142], [7.4, 14], [18, 40], [3.4, 8], 0.6, BELOW), 0.9, PALE),
  land('hollin', 'M120 60C176 50 206 58 220 66C234 74 240 81 230 88C216 98 180 100 150 142ZM484 38C440 40 404 50 376 62C352 68 338 76 342 84C346 98 384 104 392 142H484Z', DARK, PALE, 1.4,
    ruled(4, [-50, 200], [6, 6], 0.9, PALE, SHORT, `opacity=".55" ${slope(38, 300, 60)}`)),
  land('gaunt', 'M-4 72C40 60 84 58 124 60C172 64 206 88 240 142H-4Z', DARK, PALE, 1.7, ruled(7, [30, 200], [6, 6], 0.9, PALE, '14 9 22 6 9 30', `opacity=".6" ${slope(28, 120, 60)}`, undefined, [-60, 320])),
  // Someone in a blanket, from behind, with her knees drawn up.
  at(112, 62, 1, body('M-18 1C-19-8-18-17-14-20Q-9-24-3-25H4Q11-24 13-14C17-17 21-15 23-10L28 2Q5 5-17 1Z', PALE, LAMP, 1.3)
    + pen('M-16-8Q-4-3 11-8M-16.6-3.5Q-3 1.5 12-4', 1.7, SEA) + pen('M13-14Q9-6 13 2M-7-22Q-1-18 6-22M17-11Q18-5 23 0', 1, SEA)
    + body('M-3-25C-6-29-5-37 1-37.5S9-33 7-28Q5-24 2-24T-3-25Z', DARK, LAMP, 1.2) + body(oval(-4.4, -28, 2.4, 2.2), DARK, LAMP, 1.2)),
);

const YELLOW_FIELDS = plate(
  night(2, 52),
  wash('M414 22L0-40V116Z', LAMP, 'opacity=".42"'),
  ruled(3, [55, 62], [2.8, 3.4], 0.9, PALE),
  pen(chop(6, [68, 142], [9, 16], [22, 48], [4.4, 9], 0.7), 1, PALE),
  land('colza', 'M330 64C366 58 392 50 430 48L484 42V100C440 94 396 80 330 64Z', DARK, PALE, 1.2, pen('M400 62Q440 60 484 56M408 68Q446 67 484 64M422 74Q450 74 484 73M438 81Q460 82 484 83', 2.4, COLZA, 'stroke-dasharray="1.5 4"')),
  glow(414, 20, 11), tower(414, 51, 38, { fill: DARK, ink: LAMP, glass: LAMP, w: 1, shade: 0 }),
  at(196, 97, 1, pen('M-24-6V-82M22-8V-88', 2.4, DARK) + pen('M-40-70H-8M-45-46H-3M7-76H37M0-52H44M46-14L82-28M-24-82L-57-16M22-88L-24-60M22-88L64-20M-34-10L-24-46L-13-9M12-11L22-52L33-13', 1, DARK)
    + body('M-38-69H-10L-5-51Q-24-57-43-51ZM9-75H35L40-57Q31-63 26-58L21-64L17-57L4-57ZM-43-45H-5L-6-39Q-15-34-24-39Q-33-33-42-39ZM2-51H42L45-31L38-37L35-29L31-42Q26-38 22-45Q12-40 3-45Z', DARK, DARK, 1)
    + body('M-60-16C-30-8 20-8 62-20C55-4 50 8 44 14H-42C-52 6-58-4-60-16Z', DARK, LAMP, 1.3) + pen('M-55-8C-26-2 20-2 57-11', 0.8, PALE), -16),
  land('threshers', 'M70 131L84 112L92 115L108 97L117 101L128 113L143 107L151 112L170 114L182 109L196 117L214 115L227 108L240 114L252 103L263 100L276 113L288 112L306 131Z', DARK, LAMP, 1.2, ruled(5, [30, 190], [5, 5], 0.9, PALE, SHORT, slope(-50, 190, 110), undefined, [90, 300])),
  wash('M54 126C90 120 110 129 134 125S180 128 200 124S250 129 274 124S306 127 324 125V133H54Z', SEA), pen('M54 126C90 120 110 129 134 125S180 128 200 124S250 129 274 124S306 127 324 125M96 132H158M214 131H262', 1.5, LAMP),
  at(346, 118, 1, rowing(DARK, LAMP), 0, -1), at(388, 100, 0.7, rowing(DARK, LAMP), 0, -1),
);

const STEPPING_STONES = plate(
  night(3, 46),
  calm(2, 356, 86, 92, 14, LAMP, 0.4, LAMP),
  ruled(3, [49, 60], [2.6, 3.4], 0.9, PALE, SHORT, '', smooth(232, 58, 40, 14)),
  pen(chop(7, [66, 142], [8.4, 15], [21, 52], [4, 11], 0.55, smooth(356, 86, 104, 17)), 1.1, PALE),
  body('M206 66L214 59L226 57H240L250 62L258 66Z', DARK, PALE), tower(232, 58, 32, { fill: DARK, ink: PALE, glass: DARK, w: 0.9, shade: 0 }),
  body('M312 88L324 79L340 75H372L386 81L400 88Z', DARK, LAMP), glow(356, 28, 18), tower(356, 76, 58, { fill: DARK, ink: LAMP, glass: LAMP, w: 1.1, shade: 0.3 }),
  pen('M340 92H374M348 96H362', 1.4, DARK),
  land('garsby', 'M-4 142V112L18 104L34 108L48 98H88L102 108L122 112L144 142Z', DARK, PALE, 1.5, ruled(6, [60, 180], [4.6, 4.6], 0.9, PALE, SHORT, `opacity=".7" ${slope(48, 70, 120)}`, undefined, [-10, 180])), tower(68, 99, 90, { fill: DARK, ink: PALE, glass: DARK, w: 1.4, shade: 0.4 }),
  at(222, 113, 1.4, rowing(DARK, LAMP)),
);

/** A bell in its cage on a float, drawn upright because nothing moves it. */
const bell = (ink: string, fill: string, hung = fill, w = 1.6): string => pen('M-15-3L-6-46M6-46L15-3', w, ink) + pen('M-12-17H12M-9-33H9M-6-46L12-17M6-46L-12-17', w * 0.6, ink)
  + body('M-8-19C-5-22-6-34 0-34S5-22 8-19Z', hung, ink, w * 0.85) + pen('M0-19V-15.4M2.4-31Q3.6-25 5.6-21M4.6-30Q5-25 6.6-21', w * 0.7, ink) + body('M-6-46H6L4-54H-4Z', ink, ink, 1)
  + body('M-23-4H23Q23 5 17 8H-17Q-23 5-23-4Z', fill, ink, w) + pen('M2-1.6H21M8 0.6H20M4 2.8H19M9 5H18', w * 0.55, ink);
const faint = (o: number, marks: string): string => `<g opacity="${o}">${marks}</g>`;
const COURSES = Array.from({ length: 11 }, (_, i) => { const y = 118 - i * 9; const l = 12 + i * 1.5; const r = 124 - i * 1.5; const x = l + 12 + (r - l - 30) * wild(i + 3); return `M${n(l)} ${y}Q68 ${y + 6} ${n(r)} ${y}M${n(x)} ${y + 3}v8M${n(x + (x > 70 ? -46 : 40))} ${y + 3.6}v8`; }).join('');
const HAAR = plate(
  wash('M0 0H480V140H0Z', PAPER),
  wash('M0 88H480V140H0Z', SHALLOW),
  '<linearGradient id="lc-leaf-haar" x1="0" y1="0" x2="0" y2="1"><stop offset=".12" stop-color="#f7f9f5"/><stop offset="1" stop-color="#f7f9f5" stop-opacity="0"/></linearGradient>',
  wash('M0 86H480V132H0Z', 'url(#lc-leaf-haar)'),
pen('M150 128C220 118 260 134 330 126S440 122 490 128M130 138C200 132 270 142 350 135S450 134 490 138M280 117C320 113 360 119 410 115S460 112 490 115', 1, SOFT),
  faint(0.22, at(424, 74, 0.6, bell(LINE, PAPER)) + pen('M404 82H446M412 85H436', 0.9)), faint(0.5, at(336, 90, 0.95, bell(LINE, SHALLOW)) + pen('M306 101H368M318 105H352M326 109H342', 1.1)),
  at(214, 112, 1.55, bell(LINE, HILL, LAND, 1.2)), pen('M176 127H254M190 131H242M202 135H226', 1.3),
  body('M10 124L28-4H108L126 124Z', DEEPER, LINE, 1.8), pen(COURSES, 0.8),
  pen(Array.from({ length: 34 }, (_, i) => `M${n(125 - i * 0.42)} ${n(121 - i * 3)}h${n(-8 - 14 * wild(i))}`).join(''), 1),
  body('M58 122V100Q67 89 76 100V122Z', LINE, LINE, 1.4), pen('M54 122V99Q67 82 80 99V122', 1.1), body('M64 62V52Q67 48 70 52V62Z', LINE, LINE, 1),
  wash('M0-4H150V108H0Z', 'url(#lc-leaf-haar)'),
  land('brannoc', 'M-4 120L10 122L40 120H98L124 123L142 130L152 142H-4Z', LAND, LINE, 1.7, ruled(6, [90, 190], [4, 4], 0.9, LINE, SHORT, slope(-30, 80, 130), undefined, [90, 200])),
  body('M54 120H80L84 126H50Z', PAPER, LINE, 1.2),
);

const END = { x: 390, y: 100, rx: 74, ry: 12 };
/** A beam from a lamp to the near side of the water it lies on, touching it at either edge. */
function reaching(x: number, y: number): string {
  const k = END.rx / END.ry;
  const dx = x - END.x;
  const dy = (y - END.y) * k;
  const mid = Math.atan2(dy, dx);
  const off = Math.acos(END.rx / Math.hypot(dx, dy));
  const edge = (a: number): string => `${n(END.x + END.rx * Math.cos(a))} ${n(END.y + END.ry * Math.sin(a))}`;
  return `M${x} ${y}L${edge(mid + off)}A${END.rx} ${END.ry} 0 0 0 ${edge(mid - off)}Z`;
}
const OLD_STATION = plate(
  night(5, 46),
  ruled(3, [49, 60], [2.6, 3.4], 0.9, PALE),
  pen(chop(9, [66, 142], [8.4, 15], [21, 52], [4, 11], 0.55, smooth(END.x, END.y, END.rx + 14, END.ry + 3)), 1.1, PALE),
  wash(reaching(262, 32), LAMP, 'opacity=".36"'),
  calm(5, END.x, END.y, END.rx, END.ry, LAMP, 0.55, LAMP),
  land('neb', 'M-4 84C60 74 160 66 240 64L292 66C300 70 280 74 252 78C180 86 140 110 100 142H-4Z', DARK, PALE, 1.4, ruled(6, [10, 180], [5, 5], 0.8, PALE, SHORT, `opacity=".55" ${slope(-34, 100, 100)}`, undefined, [-40, 300])),
  tower(206, 66, 34, { fill: DARK, ink: PALE, glass: DARK, w: 0.9, shade: 0 }), glow(262, 32, 11), tower(262, 67, 42, { fill: DARK, ink: LAMP, glass: LAMP, w: 1, shade: 0 }),
  tower(142, 76, 56, { fill: DARK, ink: PALE, glass: DARK, w: 1.1, shade: 0.4 }), tower(56, 100, 92, { fill: DARK, ink: PALE, glass: DARK, w: 1.4, shade: 0.4 }),
);

/** A marker: a painted pole, and what the wet gives back of it. */
const pole = (x: number, y: number, tall: number, lean: number, w: number): string => { const u = 100 / tall; return at(x, y, tall / 100, pen('M0 0V-104', (w + 1.6) * u) + pen('M0-10V-24M0-38V-52M0-66V-80', w * u, PAPER, 'stroke-linecap="butt"'), lean) + pen(`M${n(x - tall * 0.08)} ${y + 1}h${n(tall * 0.18)}m${n(tall * -0.12)} ${n(tall * 0.04)}h${n(tall * 0.09)}`, 1); };
const BANKS = 'M150 50C190 48 220 45 262 47C300 49 330 49 366 52C330 55 300 53 270 56C226 58 200 53 150 50ZM484 55C440 53 410 57 378 57C350 57 330 60 296 61C340 64 366 62 392 66C430 70 450 65 484 66ZM-4 58C40 56 80 60 116 59C160 58 176 64 232 66C200 69 184 68 160 72C120 78 90 71 50 73L-4 74ZM206 79C246 77 262 72 304 72C350 71 380 76 416 75C440 75 452 80 484 82C450 84 430 83 404 88C366 96 330 88 296 90C262 91 246 82 206 79ZM-4 90C30 85 60 91 88 91C120 91 130 98 168 101C140 104 126 103 104 109C70 119 40 113-4 118ZM484 98C446 95 426 104 392 106C356 108 344 116 304 118C262 120 250 128 190 131C214 134 230 135 236 142H484Z';
const SHIFTING_BAR = plate(
  ground(PAPER, SHALLOW, 44),
  ruled(2, [4, 40], [3.6, 2.6], 0.9, SOFT, LONG, 'opacity=".65"', (y) => (y > 22 && y < 33 ? [190 - y, 392 + y * 2] : null)),
  wash('M-4 45C40 36 80 34 120 41L160 45ZM484 45V30C440 30 410 38 370 45Z', SOFT), pen('M0 44H480', 1),
  ruled(9, [56, 138], [6, 11], 0.8, PALE, LONG),
  land('bar', BANKS, LAND, LINE, 1.3, ruled(4, [48, 140], [3.6, 5], 1, HILL, '1 5 1 7 14 6 1 4 1 9 6 4')), pen(BANKS, 1.3),
  pen('M40 118Q90 118 122 108M262 91Q330 98 400 92M80 77Q140 78 180 71M340 67Q400 71 470 69', 1, SOFT),
  pole(196, 53, 15, 8, 0.6), pole(286, 60, 21, -9, 0.8), pole(330, 71, 30, 12, 1), pole(238, 82, 42, -14, 1.4), pole(128, 104, 68, 9, 2), pole(404, 132, 124, -13, 3.4),
  at(184, 91, 1, rowing(SOFT, LINE)),
);

/** One long swell in front of another, ruled along its back. */
const swell = (d: string, below: string): string => body(`${d}V142H-4Z`, SHALLOW, LINE, 1.3) + pen(below, 0.9);
const EQUINOX = plate(
  ground(DEEPER, SHALLOW, 56),
  wash('M150 56C200 44 210 34 280 32S330 18 380 20S440 10 484 12V56Z', PAPER),
  ruled(2, [4, 52], [3.6, 3.6], 1.1, SOFT, LONG, '', (y) => [150 + (56 - y) * 5.4, 520]), wash('M170 56H484V100H340C330 86 256 82 240 72C224 64 194 62 170 56Z', PAPER),
  pen('M0 56H480', 1.1),
  ruled(4, [59, 72], [2.8, 4], 1, SOFT),
  land('haven', 'M-4 112L10 92L24 95L40 80L52 76H88L100 84L112 82L126 96L144 102L158 116L-4 130Z', SOFT, LINE, 1.6, ruled(6, [30, 180], [3.4, 3.4], 1, LINE, SHORT, slope(-40, 80, 100), undefined, [-20, 180])),
  tower(70, 77, 72, { fill: SOFT, glass: LINE, w: 1.4, shade: 0.8 }),
  swell('M-4 100C60 92 110 108 180 98S300 74 360 82S440 96 484 88', 'M14 105Q90 101 170 105M190 101Q250 88 300 83M392 90Q440 100 480 94M196 106Q240 98 266 92M60 109Q100 108 150 111M10 114Q60 110 110 114M186 112Q220 108 252 101M404 97Q440 104 476 100'),
  at(322, 103, 1.55, pen('M10 0V-50', 1.6)
    // A lugsail, the cans under it, and the one at the tiller.
    + body('M-2-44L24-56C30-40 32-26 30-15Q14-10-1-16C2-26 1-36-2-44Z', PAPER, LINE, 1.2) + pen('M-3-44L25-57M6-47Q9-30 6-14M15-51Q20-32 18-13M-1-34Q14-30 31-34', 0.8)
    + [[-8, 0], [0, 0], [8, 0], [16, 0], [-4, -11], [4, -11]].map(([x = 0, y = 0]) => body(`M${x - 3.6} ${y - 1}V${y - 8.4}L${x - 1.4} ${y - 11}H${x + 1.4}L${x + 3.6} ${y - 8.4}V${y - 1}Z`, HILL, LINE, 1) + pen(`M${x - 3} ${y - 6}H${x + 3}M${x + 1} ${y - 3.6}H${x + 3}`, 0.7)).join('')
    + body('M-28-2C-29-10-27-15-23-16S-16-14-16-8L-13-2Z', LINE, LINE, 1) + body('M-26-18.6a3.4 3.4 0 1 1 6.8 0a3.4 3.4 0 1 1-6.8 0', LINE, LINE, 1) + pen('M-28-19.6H-17.6', 1.6) + pen('M-18-10L-32-5', 1.4)
    + body('M-36-5Q0-1 36-9C32 2 26 8 18 8H-24C-32 6-35 0-36-5Z', SOFT, LINE, 1.4) + pen('M-34-1Q0 3 33-4', 0.8), -4),
  swell('M-4 122C50 128 90 114 160 114S270 118 330 107S430 106 484 120', 'M30 129Q90 120 150 120M176 120Q250 125 316 116M340 112Q410 110 470 122M20 137Q90 126 160 126M190 127Q260 131 330 122M356 119Q410 117 456 128M110 135Q140 131 176 132M206 134Q260 138 326 130M360 127Q400 125 436 133M352 135Q380 132 406 136'),
);

const LONG_GALLERY = plate(
  night(4, 84),
  land('far', 'M130 84L140 54L158 46L170 30L190 34L206 18L232 24L250 10L276 16L300 8L330 18L346 42L372 62V84Z', DARK, PALE, 1.1, ruled(5, [-150, 90], [6, 6], 0.8, PALE, SHORT, `opacity=".5" ${slope(80, 240, 40)}`, undefined, [130, 360])),
  pen(chop(10, [92, 142], [8, 14], [21, 46], [3.6, 9], 0.6, smooth(336, 113, 122, 18)), 1.1, PALE),
  glow(362, 36, 22),
  wash('M362 31L112 20V84L362 41Z', LAMP, 'opacity=".26"'),
  land('near', 'M484-4H384L374 8L362 14L366 28L356 40L362 56L350 70L356 82L340 91L376 96L424 93L484 102Z', DARK, PALE, 1.5, ruled(7, [-52, 112], [6, 6], 0.9, PALE, SHORT, `opacity=".55" ${slope(84, 420, 40)}`, undefined, [350, 480])),
  calm(6, 336, 113, 108, 13.6, LAMP, 0.4, LAMP),
  wash('M116 22L410 104Q424 116 336 124Q250 126 236 116L112 92Z', LAMP, 'opacity=".5"'),
  pen('M140 34L330 88M170 52L380 108M136 50L300 96M150 70L330 116', 0.9, SEA, 'stroke-dasharray="70 9 40 14 90 20"'),
  land('ledge', 'M-4-4H56L50 16L30 32L36 58L18 94L60 98L120 96L172 100L186 107L164 116L156 146H-4Z', DARK, PALE, 1.6, ruled(8, [60, 200], [5, 5], 0.9, PALE, SHORT, `opacity=".6" ${slope(40, 90, 120)}`, undefined, [-60, 220])),
  body('M68 97L73 50L74 19Q84 3 108 3T135 26L132 66L125 97Z', HILL, LAMP, 1.5), body('M80 90L84 52L85 26Q92 13 108 13T125 30L122 66L116 90Z', LAMP, LINE, 1.3),
  pen('M88 66L110 20M92 78L120 24M106 78L121 48', 1.4, PALE), pen('M76 40Q74 70 72 90M130 34Q128 70 122 92', 0.8),
  body('M48 108L52 96L64 91L78 97L84 108ZM112 107L117 97L130 94L142 100L146 108Z', SEA, LAMP, 1.3), pen('M58 96L62 104M66 95L72 104M124 98L126 104M132 98L138 104', 0.8, PALE),
  body('M20 101H46Q44 113 38 114H28Q22 113 20 101Z', PAPER, LINE, 1.2), pen('M36 101L49 85', 2.4, LAMP), pen('M23 105H43', 1, LIGHT), pen('M26 95Q23 91 27 88T27 80M33 94Q30 90 34 86T34 78', 1, PALE),
);

const PATCH = { x: 272, y: 103, rx: 132, ry: 25 };
/** Water on the run, in broken lines that part round the still water and close again behind it. */
const streams = Array.from({ length: 15 }, (_, i) => {
  const from = 60 + i * 5 + i * i * 0.08;
  const bent = (x: number): number => PATCH.y + Math.sign(from - PATCH.y) * Math.hypot(from - PATCH.y, (PATCH.ry + 5) / (1 + ((x - PATCH.x) / PATCH.rx) ** 4));
  return `M${n(-40 * wild(i + 3))} ${n(bent(0))}L${Array.from({ length: 14 }, (_, k) => `${(k + 1) * 35} ${n(bent((k + 1) * 35) + 1.2 * Math.sin(k * 1.6 + i))}`).join(' ')}`;
});
const OXBOW = plate(
  night(6, 54),
  land('law', 'M-4 56C20 50 34 30 62 20S112 14 132 28S160 50 184 56Z', DARK, PALE, 1.3, ruled(7, [-60, 120], [5, 5], 0.8, PALE, SHORT, `opacity=".55" ${slope(52, 90, 40)}`, undefined, [-20, 220])),
  pen(streams.filter((_, i) => i % 2 === 0).join(''), 1.1, PALE, 'stroke-dasharray="26 7 12 9 40 8 7 12"'), pen(streams.filter((_, i) => i % 2 === 1).join(''), 1.1, PALE, 'stroke-dasharray="9 8 32 10 16 7"'),
  calm(4, PATCH.x, PATCH.y, PATCH.rx, PATCH.ry, LAMP, 0.4, LAMP),
  [[74, 98, 1], [116, 74, 0.6]].map(([x = 0, y = 0, k = 1]) => at(x, y, k, body('M-22 6L-14-7L-3-13L9-8L22 6Z', DARK, PALE) + pen('M-32 7Q-24 0-16 5T0 7T18 7L40 10M-26 11Q-6 9 26 13', 1.4, LAMP))).join(''),
  land('maid', 'M192 121L204 108L218 109L232 99L256 95H292L306 100L322 104L338 119Q300 125 262 124T192 121Z', DARK, LAMP, 1.3, ruled(9, [60, 180], [4.4, 4.4], 0.9, PALE, SHORT, slope(-46, 264, 110), undefined, [160, 370])),
  glow(348, 42, 19),
  at(270, 85, 1.3, body('M-60-18C-40-27 24-26 66-33C40-8-36-6-60-18Z', SEA, LAMP, 1.1) + pen('M-34-11.5L-30-21M-28-10.5L-24-21M2-10.5L6-22M8-11L12-22.5M36-18L36-27', 0.9, LAMP) + pen('M-46-15L44-27', 1.6, LAMP)
    + body('M-60-18C-36-6 40-8 66-33C63-12 51 5 34 13Q0 18-38 13C-51 8-58-4-60-18Z', DARK, LAMP, 1.3) + pen('M-57.5-9C-32 1 30 0 62-20M-52 1C-28 8 26 8 54-5', 0.9, LAMP) + pen('M-28 4.5H-4M4 4.5H26M-34 10.5H-14M-8 11H14M-18-3.5H8M22-6H38', 0.7, PALE)
    + pen('M-55-19V-34', 2, LAMP) + body('M-60.5-34H-49.5L-50.5-46H-59.5Z', LAMP, DARK, 1) + body('M-62-46H-48L-55-53Z', DARK, LAMP, 1.1) + pen('M-62-34H-48M-55-53V-56', 1.3, LAMP), 7, -1),
  pen('M352 101H384M346 106H376M356 111H380', 1.6, LAMP),
);

export const LEAVES: Readonly<Record<StampId, string>> = {
  'first-light': FIRST_LIGHT, 'two-clocks': TWO_CLOCKS, 'blind-side': BLIND_SIDE, 'yellow-fields': YELLOW_FIELDS, 'stepping-stones': STEPPING_STONES,
  haar: HAAR, 'old-station': OLD_STATION, 'shifting-bar': SHIFTING_BAR, equinox: EQUINOX, 'long-gallery': LONG_GALLERY, oxbow: OXBOW,
};
