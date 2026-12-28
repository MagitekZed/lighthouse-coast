// The odd meetings between two coasts, cut on blocks of 800 by 240. A narrow sheet may
// crop them to their middle, so whatever matters stands between 130 and 670.
import type { StopId } from '../../game/stops';

const NIGHT = '#07090b';
const PAPER = '#f4e9cf';
const SEA = '#5aa0a0';
const MID = '#3f8088';
const DEEP = '#14363f';
const RED = '#cf3019';
const COLZA = '#f2ab27';
const LAMP = '#ffbe3d';
const HOT = '#fff3d6';

const wild = (i: number): number => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
const r = (v: number): number => Math.round(v * 10) / 10;
const run = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => f(i)).join('');
/** Corner to corner in steps, not places: the same shape in half the letters. */
const short = (d: string): string => d.replace(/M([^A-Za-z]+)((?:L[^A-Za-z]+)+)/g, (_, from: string, rest: string) => {
  let [x, y] = from.trim().split(' ').map(Number) as [number, number];
  return `M${from.trim()}l${rest.slice(1).split('L').map((c) => {
    const [u, v] = c.trim().split(' ').map(Number) as [number, number];
    const step = `${r(u - x)} ${r(v - y)}`;
    [x, y] = [u, v];
    return step;
  }).join(' ')}`;
}).replace(/(^|[^\d.])0\./g, '$1.').replace(/-0\./g, '-.').replace(/ -/g, '-');
/** One ink in one shape. With no line round it, it need not be closed. */
const block = (d: string, fill: string, more = ''): string => `<path d="${more ? short(d) : short(d).replaceAll('Z', '')}" fill="${fill}"${more}/>`;
/** Night left standing round a shape, so that it comes off whatever is behind it. */
const round = (w: number): string => ` stroke="${NIGHT}" stroke-width="${w}" paint-order="stroke"`;
const placed = (x: number, y: number, how: string, what: string): string => `<g transform="translate(${x} ${y}) ${how}">${what}</g>`;

/** A shape in straight cuts. The knife wanders a little on the long ones. */
function knife(points: string, seed = 1): string {
  const n = points.trim().split(/ +/).map(Number);
  let d = '';
  for (let i = 0; i < n.length; i += 2) {
    const [x, y, u, v] = [n[i]!, n[i + 1]!, n[(i + 2) % n.length]!, n[(i + 3) % n.length]!];
    d += `${i ? 'L' : 'M'}${Math.round(x)} ${Math.round(y)}`;
    const long = Math.hypot(u - x, v - y);
    if (long < 46) continue;
    const at = 0.35 + 0.3 * wild(i + seed);
    const off = (wild(i * 3 + seed) - 0.5) * 3.4;
    d += `L${Math.round(x + (u - x) * at - ((v - y) / long) * off)} ${Math.round(y + (v - y) * at + ((u - x) / long) * off)}`;
  }
  return `${d}Z`;
}
/** One push of the gouge: in at x, y, widest early, and out in a point. */
function cut(x: number, y: number, deg: number, long: number, w: number): string {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  const n = long > 30 ? Math.round : r;
  return `M${n(x)} ${n(y)}L${n(x + long * 0.3 * c - (w / 2) * s)} ${n(y + long * 0.3 * s + (w / 2) * c)}L${n(x + long * c)} ${n(y + long * s)}L${n(x + long * 0.3 * c + (w / 2) * s)} ${n(y + long * 0.3 * s - (w / 2) * c)}Z`;
}
/** Light bursting from x, y: cuts from `near` out to at most `far`, over the angles given. */
const burst = (x: number, y: number, near: number, far: number, n: number, w: number, seed: number, from = 0, to = 360): string => run(n, (i) => {
  const deg = from + ((to - from) * (i + 0.6 * wild(i + seed))) / n;
  const a = (deg * Math.PI) / 180;
  return cut(x + near * Math.cos(a), y + near * Math.sin(a), deg, (far - near) * (0.35 + 0.65 * wild(i * 3 + seed)), w * (0.6 + 0.6 * wild(i * 7 + seed)));
});
/** Level cuts scattered over a box. */
const level = (x: number, y: number, w: number, h: number, n: number, long: number, thick: number, seed: number): string => run(n, (i) => {
  const l = long * (0.4 + 0.9 * wild(i * 5 + seed));
  const [a, b] = [x + w * wild(i * 3 + seed) - l / 2, y + (h * (i + wild(i + seed))) / n];
  return `M${Math.round(a)} ${r(b)}L${Math.round(a + l * 0.35)} ${r(b - thick / 2)}L${Math.round(a + l)} ${r(b + thick * 0.1)}L${Math.round(a + l * 0.3)} ${r(b + thick / 2)}Z`;
});
/** Waves, a row at a time: each a sliver hanging from its two ends. */
const waves = (y: number, rows: number, step: number, seed: number): string => run(rows * 9, (i) => {
  const row = Math.floor(i / 9);
  const w = Math.round(26 + 16 * wild(i * 5 + seed));
  return `M${Math.round((i % 9) * 96 + (row % 2) * 48 + 20 * wild(i + seed) - w)} ${r(y + row * step + 6 * wild(i * 3 + seed))}q${w} 10 ${w * 2} 0q${-w} 18 ${-w * 2} 0Z`;
});
/** Teeth of shadow biting in from an edge that runs from x, y to u, v. */
const teeth = (x: number, y: number, u: number, v: number, n: number, long: number, seed: number): string => run(n, (i) => {
  const [a, b, c, e] = [x + ((u - x) * i) / n, y + ((v - y) * i) / n, (u - x) / n, (v - y) / n];
  const k = (long * (0.4 + 0.6 * wild(i + seed))) / Math.hypot(c, e);
  return `M${r(a)} ${r(b)}L${r(a + c)} ${r(b + e)}L${r(a + c * 0.6 - e * k)} ${r(b + e * 0.6 + c * k)}Z`;
});
/** Corners of a shape on a face that is seen at a slant, by how far across it and how far down they are. */
const facing = (at: (u: number, v: number) => readonly [number, number]) => (...uv: number[]): string =>
  `${run(uv.length / 2, (i) => { const [x, y] = at(uv[i * 2]!, uv[i * 2 + 1]!); return `${i ? 'L' : 'M'}${r(x)} ${r(y)}`; })}Z`;

function slack(): string {
  const HORIZON = 122;
  const LINE = 194;
  const moon = `${run(24, (i) => {
    const t = i < 13 ? i / 12 : (24 - i) / 12;
    const a = 0.42 + (t - 0.5) * 3.7;
    const far = 36 * (i < 13 ? 1 : 1 - 0.36 * Math.sin(Math.PI * t));
    return `${i ? 'L' : 'M'}${r(606 + far * Math.cos(a))} ${r(48 + far * Math.sin(a))}`;
  })}Z`;
  const stars = run(15, (i) => {
    const [x, y, s] = [30 + 750 * wild(i * 7 + 2), 6 + 82 * wild(i * 3 + 5), 1.7 + 1.8 * wild(i)];
    return Math.abs(x - 610) < 50 ? '' : `M${r(x - s * 1.6)} ${r(y)}L${r(x)} ${r(y - s)}L${r(x + s * 1.6)} ${r(y)}L${r(x)} ${r(y + s)}Z`;
  });
  const shore = knife('-10 122 -10 98 34 90 70 99 112 95 150 110 206 114 240 122') + knife('650 122 678 113 716 110 748 101 810 98 810 122');
  const hull = knife('140 146 230 156 350 159 470 151 584 122 566 158 528 194 200 194 162 178', 3);
  const strake = knife('150 156 230 163 350 166 470 158 576 131 570 144 474 171 350 179 232 176 156 168', 5);
  const sail = knife('392 -12 226 -12 219 30 211 66 220 80 235 74 249 89 268 78 284 92 303 80 322 95 343 82 360 91 376 79 391 84', 4);
  const jib = knife('404 -12 424 -12 450 26 480 62 512 94 528 110 508 109 490 99 474 104 456 85 440 88 428 60 414 54', 6);
  const folds = run(9, (i) => cut(232 + i * 17.5 + 5 * wild(i), 70 + 14 * wild(i + 3), -91 + 6 * wild(i + 8), 46 + 50 * wild(i * 3), 7 + 4 * wild(i)))
    + cut(440, 78, -118, 70, 6) + cut(486, 94, -128, 60, 6);
  const boot = (x: number, tilt: number): string => placed(x, 160, `rotate(${tilt})`, block('M-8 6L-9 -8L-7 -12L-10 -23L-8 -35L0 -40L8 -35L10 -23L7 -12L9 -8L8 6Z', COLZA, round(7)) + block('M-9 -11L9 -13L8.5 -8.5L-9 -7.5Z', NIGHT));
  // He lies back against the stern with his hat over his face.
  const sleeper = block(knife('190 156 196 138 212 126 236 118 264 121 288 134 302 162 210 162'), MID, round(8)) + block(teeth(302, 160, 262, 121, 8, 24, 3), NIGHT)
    + block('M170 148L160 142L157 131L166 122L200 114L210 126L207 142L196 150L182 153Z', PAPER, round(6)) + block('M206 128L209 141L196 151L187 152L198 143Z', NIGHT)
    + block('M166 121L160 104L169 94L180 96L190 91L200 97L203 112Z', COLZA, round(7)) + block('M166 121L164 113L201 104L203 112Z', RED) + block('M143 133L150 124L184 116L216 106L224 111L212 122L178 131Z', COLZA, round(6));
  const arm = block('M221 134L236 129L245 156L242 176L231 177L230 158Z', MID, round(5)) + block('M231 178L241 177L243 188L238 197L235 189L232 193L229 186Z', PAPER, round(4));
  const lantern = block('M317 162L319 134L313 131L321 125L326 116L342 116L347 125L355 131L349 134L351 162Z', NIGHT) + block('M322 156L324 134L344 134L346 156Z', LAMP) + block('M328 156L329 136L339 136L340 156Z', HOT);
  return block('M0 0H800V240H0Z', DEEP) + block(level(20, 80, 760, 34, 9, 170, 5, 9), MID) + block(stars, PAPER) + block(moon, HOT) + block(shore, NIGHT)
    + block(`M0 ${HORIZON}H800V240H0Z`, NIGHT)
    // The water gives everything back exactly.
    + placed(0, HORIZON * 2, 'scale(1 -1)', block(stars, SEA) + block(moon, HOT))
    + placed(0, LINE * 2, 'scale(1 -1)', block(hull, RED) + block(strake, NIGHT))
    + block(level(210, LINE + 2, 300, 44, 18, 190, 3.6, 4), NIGHT)
    + block(`M0 ${HORIZON - 1}L300 ${HORIZON}L800 ${HORIZON - 1}L500 ${HORIZON + 2}Z`, SEA)
    + block(sail, PAPER, round(9)) + block(jib, PAPER, round(9)) + block(folds, MID)
    + block(burst(334, 138, 18, 108, 34, 8, 5, 172, 368), LAMP)
    + block('M390 -10L402 -10L406 158L388 158Z', NIGHT) + sleeper + lantern
    + block(hull, RED, round(10)) + block(strake, NIGHT) + block(cut(206, 187, 1, 190, 4) + cut(560, 160, 138, 40, 4), NIGHT)
    + arm + boot(440, -17) + boot(470, 13);
}

function quay(): string {
  const [X, Y] = [312, 82];
  const coat = knife('450 56 472 48 498 50 516 59 523 88 528 130 538 162 512 157 496 167 476 158 456 166 440 160 448 122 449 92', 2);
  const arm = knife('458 56 470 76 462 90 420 97 374 101 364 98 362 86 402 78 436 67', 7);
  const [near, off, far] = ['', '', ''].map((_, tone) => run(15, (i) => {
    const row = i > 6 ? 1 : 0;
    // The further along the quay, the less of his light.
    if (tone !== Math.min(2, Math.floor((i % 7) * 0.45 + row * 0.6 + wild(i) * 0.9))) return '';
    const at = (n: number): number => (n <= 0 ? 403 + row * 3 : 396 + n * 60 + 30 * wild(n * 3 + row * 40));
    const [a, b, top] = [at(i - row * 7) + 2, at(i - row * 7 + 1) - 3, 178 + row * 33 - (i % 7) * 1.6];
    return knife(`${a} ${top + 1} ${b - 4} ${top - 1} ${b} ${top + 6} ${b - 2} ${top + 28} ${a + 5} ${top + 29} ${a + 1} ${top + 21}`, i);
  }));
  const post = (x: number, y: number, k: number): string => placed(x, y, `scale(${k})`, block('M-10 2L-8 -22L-16 -27L-14 -36L-5 -40L8 -39L15 -34L16 -27L8 -22L10 2Z', RED, round(8)) + block('M10 2L8 -22L16 -27L15 -34L8 -39L9 -29L3 -23L4 2ZM-10 -23L4 -23L3 -18L-8 -19Z', NIGHT));
  const pile = (x: number, y: number, h: number): string => block(knife(`${x} ${y} ${x + 2} ${y - h} ${x + 12} ${y - h - 3} ${x + 17} ${y - h + 1} ${x + 19} ${y}`), NIGHT, round(4)) + block(cut(x + 5, y - 2, -90, h - 6, 5), MID);
  const town = knife('-10 152 -10 126 26 126 40 114 58 126 92 126 92 112 118 112 118 128 150 130 168 118 186 130 226 130 226 138 290 140 290 152');
  return block('M0 0H800V240H0Z', NIGHT)
    + block(burst(X, Y, 0, 620, 24, 96, 2), DEEP) + block(burst(X, Y, 10, 390, 25, 62, 9) + knife('330 70 420 -10 588 -10 548 34 610 40 536 74 572 104 530 124 400 130', 3), MID) + block(burst(X, Y, 30, 250, 20, 11, 21), SEA)
    + block(town, NIGHT) + block('M0 148L300 150L800 148V240H0Z', NIGHT)
    + block(level(20, 156, 340, 76, 9, 100, 5, 5), DEEP) + block(level(X - 14, 156, 52, 76, 11, 70, 6, 8), LAMP)
    + pile(352, 214, 70) + pile(371, 236, 92)
    + block(knife('394 170 390 160 800 148 800 240 402 240', 3), NIGHT) + block(near!, SEA) + block(off!, MID) + block(far!, DEEP)
    + block(run(9, (i) => cut(420 + 360 * wild(i * 3), 184 + 50 * wild(i * 7), 20 + 50 * wild(i), 9 + 10 * wild(i + 4), 4)), NIGHT) + block('M391 161L560 156.5L800 149L800 156L600 164L396 170Z', PAPER)
    + post(612, 160, 1) + post(722, 156, 0.9)
    + block(burst(X, Y, 29, 104, 28, 12, 33), LAMP)
    + `<g transform="translate(-4 -2)">${block(coat + arm, LAMP)}</g>`
    + block('M466 156L484 156L484 168L454 169L455 163L466 160ZM494 156L512 156L514 161L521 167L494 167Z', NIGHT)
    + block(coat, NIGHT) + block(arm, NIGHT) + block('M470 53L487 81L502 54Z', PAPER) + block('M482 55L489 55L491 73L487 86L482 73Z', RED)
    + block(teeth(537, 160, 519, 66, 13, 18, 6), MID) + block(cut(466, 154, -84, 54, 5) + cut(486, 150, -89, 40, 4), COLZA)
    + block('M468 54L464 34L506 34L504 52L486 60Z', NIGHT) + block('M466 32L461 9L468 5L484 10L502 4L510 8L508 32Z', NIGHT) + block('M465 31L463 21L509 20L508 31Z', RED) + block('M430 39L444 31L486 28L530 30L546 36L488 43Z', NIGHT) + block('M433 39L488 42.5L470 45L446 43Z', LAMP)
    // What he is holding out: gold, struck with a rim, and a thumb across it.
    + block('M366 84L372 101L354 102L340 100L334 92L340 72L350 74Z', PAPER, round(5))
    + placed(X, Y, '', block('M-21 -7L-14 -18L-3 -22L10 -20L19 -11L22 1L18 14L7 21L-6 21L-17 14L-22 4Z', LAMP, round(8)) + block('M-15 -5L-9 -13L0 -16L9 -13L15 -5L16 3L11 11L3 15L-8 13L-14 7Z', NIGHT) + block('M-12 -4L-7 -11L0 -13L8 -11L13 -4L13 3L9 9L2 12L-6 11L-12 5Z', COLZA) + block('M-9 3L-5 -8L3 -10ZM-15 -12L-4 -20L4 -20L-8 -15Z', HOT))
    + block('M356 88L346 84L334 84L326 88L327 94L338 94L346 100L356 100Z', PAPER, round(4))
    // The keeper's own boat.
    + block(burst(170, 176, 13, 50, 16, 9, 3), LAMP) + block('M167 214L168 180L173 180L174 214Z', NIGHT)
    + block('M220 214L217 197L223 186L235 181L250 183L260 193L262 214Z', MID, round(5)) + block('M229 182L227 171L232 164L243 163L249 170L247 182Z', PAPER, round(4)) + block('M222 175L226 163L236 157L247 160L252 173L238 176Z', RED, round(4)) + block(teeth(261, 212, 252, 184, 4, 15, 3), NIGHT)
    + block(knife('134 198 200 208 292 203 281 232 162 234'), RED, round(9)) + block(knife('142 207 202 216 290 211 288 217 204 223 146 215'), NIGHT)
    + block('M158 186L157 171L153 169L162 160L178 160L187 169L183 171L182 186Z', NIGHT) + block('M163 183L163 171L177 171L176 183Z', HOT);
}

function seed(): string {
  const [X, Y] = [522, 24];
  const hull = knife('150 78 172 92 226 112 300 126 380 131 470 131 560 122 612 100 640 74 650 78 664 110 668 146 652 186 620 222 590 250 220 250 176 218 146 182 134 144 138 108', 3);
  // Her planks sag further the lower they run, as they would round a barrel.
  const plank = (k: number, w: number): string => {
    const at = (t: number, y: number): string => `${400 + (Math.sin(t) / Math.sin(1.25)) * (250 + 18 * Math.sin(k * 3) - 34 * k * k)} ${y + (90 + 100 * k) - 6 + (38 + 26 * k) * Math.cos(t) ** 1.2}`;
    const ts = [-1.25, -0.95, -0.6, -0.2, 0.2, 0.6, 0.95, 1.25];
    return knife(`${ts.map((t) => at(t, 0)).join(' ')} ${[...ts].reverse().map((t) => at(t, w * (0.4 + 0.6 * Math.cos(t)))).join(' ')}`, k * 10);
  };
  const heap = knife('170 100 198 84 226 74 250 60 282 50 312 53 340 46 366 58 396 74 420 82 446 104 474 134 300 140', 5);
  const grains = (n: number, k: number, w: number, from: number, wide: number): string => run(n, (i) => {
    const x = from + wide * wild(i * 3 + k);
    const top = x < 282 ? 104 - (x - 170) * 0.46 : x < 350 ? 54 : 54 + (x - 350) * 0.56;
    return cut(x, top + 8 + (112 - top) * wild(i * 5 + k), (x < 315 ? 146 : 32) + 22 * wild(i), 9 + 10 * wild(i + k), w);
  });
  const spill = knife('338 116 404 116 402 134 412 158 414 186 432 208 456 226 440 230 414 226 392 232 366 226 338 231 316 226 336 206 350 184 352 158 344 136', 8);
  const page = (i: number): string => `M${505 - i * 2} ${66 + i * 7}L530 ${62 + i * 7.5}L553 ${71 + i * 7}L553 ${74 + i * 7}L530 ${65.5 + i * 7.5}L${504 - i * 2} ${69 + i * 7}ZM${567} ${71 + i * 7}L590 ${62 + i * 7.5}L${615 + i * 2} ${66 + i * 7}L${616 + i * 2} ${69 + i * 7}L590 ${65.5 + i * 7.5}L567 ${74 + i * 7}Z`;
  return block('M0 0H800V240H0Z', NIGHT)
    + block(burst(X, Y, 14, 560, 18, 54, 4), DEEP) + block(burst(X, Y, 20, 330, 20, 18, 7), MID)
    + block(level(0, 60, 150, 100, 5, 150, 6, 7), DEEP) + block('M0 186L800 184V240H0Z', NIGHT) + block(waves(190, 1, 14, 3), MID)
    + block('M298 80L301 -10L319 -10L323 80Z', RED, round(6)) + block('M323 80L319 -10L313 -10L314 80Z', NIGHT)
    // Her sail is rolled up on its yard.
    + block(knife('182 8 214 0 262 2 306 -4 352 1 404 -3 442 4 430 14 398 13 372 21 340 14 306 20 268 14 236 20 208 13'), PAPER, round(8)) + block([222, 262, 296, 334, 372, 410].map((x, i) => `M${x} -4L${x + 7} -5L${x + 3 + (i % 3) * 3} 21L${x - 2 + (i % 3) * 2} 20Z`).join(''), RED)
    + block(heap, COLZA, round(10)) + block(grains(32, 1, 5, 196, 246), NIGHT)
    // A shovel, left in it.
    + placed(396, 96, 'rotate(24)', block('M-5 0L-4 -40L-13 -58L-9 -63L10 -62L13 -57L4 -40L5 0ZM-6 -56L0 -45L6 -56Z', PAPER, `${round(6)} fill-rule="evenodd"`))
    // Her stern, with somebody's cabin in it, and the spar over her bow.
    + block(knife('604 118 612 50 610 -10 716 -10 700 60 676 140', 2), RED, round(10)) + block('M606 26L712 22L710 31L607 36ZM606 84L698 78L696 87L604 94Z', COLZA) + block('M632 44L680 41L676 74L630 77Z', HOT, round(7)) + block('M653 42L658 42L655 76L650 76ZM631 57L679 54L678 59L630 62Z', NIGHT)
    + block('M176 100L160 104L20 20L24 10Z', COLZA, round(8))
    // The barrel, and her ledger.
    + placed(-38, -9, '', block('M532 128L524 110L531 86L589 86L596 110L588 128Z', COLZA, round(9)) + block('M526 116L594 116L593 122L527 122Z', NIGHT)
    + block('M484 98L492 66L528 60L560 71L592 60L628 66L636 98L594 92L560 103L526 92Z', RED, round(8)) + block('M492 89L500 62L530 57L559 68L559 97L528 86ZM561 97L561 68L590 57L620 62L628 89L592 86Z', HOT)
    + block([0, 1, 2].map(page).join(''), NIGHT))
    + block(burst(X, Y, 18, 88, 24, 10, 11, 146, 394), LAMP)
    + block('M520 10L520 -8L524 -8L524 10ZM503 42L506 18L500 15L508 10L514 3L530 3L536 10L544 15L538 18L541 42Z', NIGHT) + block('M509 37L512 18L532 18L535 37Z', LAMP) + block('M515 37L517 20L527 20L529 37Z', HOT)
    + block('M656 128L678 126L684 160L680 240L646 240Z', COLZA, round(9)) + block('M660 178L686 176L686 184L660 186Z', NIGHT)
    + block(hull, RED, round(12)) + block(plank(0.02, 11) + plank(0.3, 6) + plank(0.54, 6) + plank(0.8, 8), NIGHT)
    + block(spill, COLZA, round(9)) + block('M328 121L334 106L350 96L396 98L412 108L412 122L403 124L401 133L345 135L342 122Z', COLZA) + block(run(22, (i) => cut(356 + 44 * wild(i * 3) + 6 * wild(i), 110 + 100 * wild(i * 7), 84 + 14 * wild(i), 9 + 9 * wild(i + 2), 4)), NIGHT)
    + placed(196, 166, 'rotate(9)', block('M-4 -30L4 -30L4 -22L15 -23L15 -16L4 -15L4 18L17 9L14 3L30 0L27 17L22 13L0 32L-22 13L-27 17L-30 0L-14 3L-17 9L-4 18L-4 -15L-15 -16L-15 -23L-4 -22Z', PAPER, round(7))) + block('M0 222L130 224L330 230L470 230L680 223L800 222V240H0Z', NIGHT) + block(waves(225, 1, 11, 8), MID) + block(run(9, (i) => cut(300 + 170 * wild(i * 3), 226 + 9 * wild(i), 0, 14, 4)), COLZA);
}

function rich(): string {
  // Her stern: narrow at the top, widest over the water, and leaning back.
  const stern = facing((u, v) => {
    const wide = 116 + 78 * Math.sin(Math.min(1, v * 1.15) * 1.7);
    return [266 + (u - 0.5) * wide, 56 + v * 156 - (u - 0.5) * 12 * (1 - v) + (u - 0.5) ** 2 * 26];
  });
  const side = facing((u, v) => [360 + 290 * u - 8 * v * (1 - u), (114 + 8 * u) * (1 - v) + (206 - 22 * u) * v]);
  /** Panes, bars, and the gilt between. */
  const windows = (n: number, top: number, foot: number, inset: number): readonly [string, string, string] => {
    const w = (1 - inset * 2) / n;
    const each = (f: (a: number, b: number) => string): string => run(n, (i) => f(inset + w * (i + 0.12), inset + w * (i + 0.88)));
    const mid = top + (foot - top) * 0.52;
    return [each((a, b) => stern(a, top + 0.05, a + w * 0.2, top, b - w * 0.2, top, b, top + 0.05, b, foot, a, foot)),
      each((a, b) => stern((a + b) / 2 - 0.007, top, (a + b) / 2 + 0.007, top, (a + b) / 2 + 0.007, foot, (a + b) / 2 - 0.007, foot) + stern(a, mid, b, mid, b, mid + 0.016, a, mid + 0.016)),
      run(n + 1, (i) => stern(inset + w * i - 0.012, top - 0.03, inset + w * i + 0.012, top - 0.03, inset + w * i + 0.012, foot + 0.03, inset + w * i - 0.012, foot + 0.03))];
  };
  const rows = [windows(3, 0.1, 0.27, 0.12), windows(4, 0.38, 0.58, 0.08), windows(5, 0.69, 0.88, 0.06)];
  // Hauled up at one corner, and left hanging at the other.
  const sail = (x: number, y: number, w: number, h: number): string => knife(`${x} ${y} ${x + w} ${y - 7} ${x + w + 5} ${y + h * 0.5} ${x + w - 3} ${y + h} ${x + w * 0.86} ${y + h * 0.82} ${x + w * 0.76} ${y + h * 0.9} ${x + w * 0.62} ${y + h * 0.6} ${x + w * 0.5} ${y + h * 0.66} ${x + w * 0.38} ${y + h * 0.4} ${x + w * 0.24} ${y + h * 0.46} ${x + w * 0.12} ${y + h * 0.24} ${x + 2} ${y + h * 0.3}`, x);
  const creases = (x: number, y: number, w: number, h: number): string => run(5, (i) => cut(x + w * (0.2 + 0.17 * i), y + h * (0.26 + 0.13 * i), -88 + 7 * wild(i + x), h * (0.24 + 0.11 * i), 7));
  const yard = (x: number, y: number, w: number): string => `M${x - 14} ${y - 2}L${x + w / 2} ${y - 9}L${x + w + 14} ${y - 10}L${x + w + 14} ${y - 6}L${x + w / 2} ${y}L${x - 14} ${y + 2}Z`;
  const set = [[418, 40, 116, 62], [556, 52, 88, 50], [430, -28, 94, 54], [562, -16, 72, 50]] as const;
  const lantern = (x: number, y: number): string => block(burst(x, y, 7, 34, 11, 6, x, 175, 365), LAMP) + block(`M${x - 7} ${y + 9}L${x - 8} ${y - 6}L${x} ${y - 14}L${x + 8} ${y - 6}L${x + 7} ${y + 9}L${x + 2} ${y + 12}L${x + 2} ${y + 24}L${x - 2} ${y + 24}L${x - 2} ${y + 12}Z`, NIGHT) + block(`M${x - 4} ${y + 6}L${x - 4} ${y - 5}L${x + 4} ${y - 5}L${x + 4} ${y + 6}Z`, HOT);
  return block('M0 0H800V240H0Z', MID) + block('M0 0H800V8L520 20L300 10L90 26L0 20Z', NIGHT) + block(level(0, 4, 800, 34, 9, 380, 9, 2), NIGHT) + block(level(0, 40, 800, 60, 9, 300, 9, 12), DEEP) + block(level(0, 80, 800, 116, 13, 280, 12, 6), SEA)
    + block('M376 90L380 -10L389 -10L392 90ZM474 130L478 -10L490 -10L494 130ZM594 130L597 -10L607 -10L611 130ZM640 128L744 80L747 85L650 140Z', NIGHT)
    + block(set.map(([x, y, w, h]) => sail(x, y, w, h)).join(''), PAPER, round(8)) + block(set.map(([x, y, w, h]) => creases(x, y, w, h)).join(''), MID) + block(set.map(([x, y, w]) => yard(x, y, w)).join(''), NIGHT)
    + block(knife('322 48 356 50 408 66 412 90 456 100 460 116 560 124 566 106 628 110 672 116 654 136 646 188 352 212', 4), NIGHT)
    + block(side(0, 0.02, 1, 0.1, 1, 0.16, 0, 0.12) + 'M346 58L406 74L407 80L348 67Z', COLZA) + block(side(0.02, 0.3, 0.7, 0.32, 0.02, 0.36) + side(0.3, 0.44, 0.98, 0.4, 0.3, 0.49), MID)
    + block([0.05, 0.19, 0.32, 0.45, 0.57, 0.69, 0.8].map((u) => side(u, 0.58, u + 0.085, 0.575, u + 0.085, 1.1, u, 1.1) + side(u + 0.018, 0.66, u + 0.018, 1.1, u + 0.067, 1.1, u + 0.067, 0.66)).join(''), COLZA)
    + block(stern(-0.05, 0, 0.2, -0.1, 0.5, -0.17, 0.8, -0.1, 1.05, 0, 1.05, 0.33, 1.04, 0.65, 1.04, 1.04, -0.04, 1.04, -0.04, 0.65, -0.05, 0.33), NIGHT, round(9))
    + block(stern(-0.03, 0.02, 0.5, -0.13, 1.02, 0.02, 1.02, 0.33, 1.02, 0.65, 1.02, 1, -0.02, 1, -0.02, 0.65, -0.02, 0.33), RED)
    + block(stern(-0.05, 0, 0.2, -0.1, 0.5, -0.17, 0.8, -0.1, 1.05, 0, 1.04, 0.06, 0.8, -0.03, 0.5, -0.08, 0.2, -0.03, -0.04, 0.06) + [0.3, 0.61, 0.91].map((v) => stern(-0.05, v, 0.5, v, 1.05, v, 1.05, v + 0.045, 0.5, v + 0.05, -0.05, v + 0.045)).join(''), COLZA)
    + block(rows.map((w) => w[2]).join(''), COLZA)
    + block(rows.map((w) => w[0]).join(''), HOT, ` stroke="${NIGHT}" stroke-width="5" paint-order="stroke"`) + block(rows.map((w) => w[1]).join(''), NIGHT)
    + lantern(217, 31) + lantern(268, 14) + lantern(320, 27)
    + block('M0 206L236 204L360 205L660 184L800 180V240H0Z', NIGHT) + block(waves(207, 2, 15, 6), MID) + block(level(200, 208, 150, 32, 11, 100, 6, 3), LAMP)
    + block(level(600, 100, 200, 84, 8, 240, 11, 4) + level(420, 190, 340, 12, 4, 240, 7, 8), SEA);
}

/** A ship's lantern standing on its foot at x, y. */
const lit = (x: number, y: number, k: number): string => placed(x, y, `scale(${k})`, block('M-15 0L-13 -28L-19 -31L-11 -37L-6 -46L6 -46L11 -37L19 -31L13 -28L15 0Z', NIGHT) + block('M-10 -6L-9 -28L9 -28L10 -6Z', LAMP) + block('M-4 -6L-3 -26L3 -26L4 -6Z', HOT));

function pilot(): string {
  const [X, Y] = [216, 128];
  const coat = knife('288 190 294 146 316 126 362 112 440 112 480 124 504 146 512 190', 2);
  const beard = knife('355 60 362 74 382 80 418 80 438 74 446 60 452 88 446 116 432 136 418 142 402 158 388 144 370 138 354 116 348 88', 4);
  const smoke = 'M556 66L566 50L560 36L572 22L566 8L574 -10L594 -10L584 8L590 24L576 38L580 52L564 68Z';
  const rolls = run(12, (i) => {
    const [x, y] = [606 + (i % 4) * 36, 32 + Math.floor(i / 4) * 40];
    return wild(i + 2) < 0.22 ? '' : placed(x, y, `rotate(${Math.round(80 * wild(i))})`, block('M-13 -5L-5 -13L6 -13L13 -5L13 6L5 13L-6 13L-13 5Z', i % 3 ? PAPER : COLZA) + block('M-8 -3L-3 -8L4 -8L8 -3L8 4L3 8L-2 4L3 3L3 -2L-2 -3L-4 1L-8 3Z', NIGHT));
  });
  const sheet = knife('262 176 556 174 598 190 660 250 128 250 226 190', 6);
  const lands = 'M250 190L286 184L300 189L290 197L300 204L276 212L262 206L244 210L232 203ZM404 181L440 180L462 186L450 192L460 199L432 203L414 196L396 193ZM500 199L532 194L560 201L570 212L546 217L530 212L512 216L496 208ZM392 216L426 213L446 221L440 231L410 233L388 227Z';
  const track = [[384, 232, -170], [364, 228, -166], [466, 190, 22], [484, 199, 26], [580, 205, -24], [598, 197, -22], [484, 224, 172], [464, 227, 172]].map(([x, y, deg]) => cut(x!, y!, deg!, 17, 7)).join('');
  return block('M0 0H800V240H0Z', NIGHT) + block(burst(X, Y, 0, 640, 22, 90, 6), DEEP) + block(burst(X, Y, 10, 380, 24, 58, 12) + knife('300 70 370 -10 520 -10 540 60 520 150 320 150', 3), MID) + block(burst(X, Y, 30, 250, 20, 11, 24), SEA)
    // Every coast he has sailed, rolled up.
    + block(knife('578 6 748 4 752 134 580 136', 3), NIGHT) + block('M584 50L748 48L748 53L584 55ZM584 90L748 88L748 93L584 95ZM584 130L750 128L750 135L584 137ZM580 6L587 6L588 136L581 136ZM744 4L751 4L752 134L745 134Z', RED) + rolls
    + block('M0 172L800 168V240H0Z', RED) + block('M0 170L800 166L800 173L0 177Z', NIGHT) + block(cut(20, 200, 2, 180, 5) + cut(700, 190, 178, 90, 4) + cut(790, 218, 181, 130, 5) + cut(60, 226, 0, 60, 4), NIGHT)
    + block(burst(X, Y, 20, 104, 28, 12, 8), LAMP)
    + `<g transform="translate(-4 -2)">${block(coat, LAMP)}</g>` + block(coat, DEEP, round(5)) + block(teeth(506, 188, 480, 122, 8, 26, 3), NIGHT)
    + block('M372 116L346 124L356 158L388 188L398 188ZM430 116L456 124L446 158L414 188L404 188Z', MID, round(4)) + block('M330 150L338 148L340 156L331 158ZM334 170L342 168L344 176L335 178ZM468 150L476 148L478 156L469 158ZM464 170L472 168L474 176L465 178Z', COLZA)
    // His head, and all that beard.
    + block('M358 44L354 74L372 92L430 92L446 74L442 44Z', PAPER, round(7)) + block('M352 56L344 58L343 72L352 78ZM448 56L456 58L457 72L448 78Z', PAPER, round(4))
    + block(beard, PAPER, round(6)) + block(run(9, (i) => cut(364 + i * 9, 108 + 12 * Math.sin((i / 8) * Math.PI) - 6 * wild(i), 104 - i * 3.6, 18 + 16 * wild(i * 3) + 10 * Math.sin((i / 8) * Math.PI), 4.6)), MID)
    + block('M386 95L400 91L414 95L410 106L400 109L390 106Z', NIGHT)
    + block('M400 84L386 80L368 86L352 100L372 99L388 96L400 90L412 96L428 99L448 100L432 86L414 80Z', PAPER, round(4))
    + block('M396 54L390 76L395 83L405 83L410 76L404 54Z', COLZA, round(3))
    + block('M366 66L374 61L386 63L387 67L375 66L367 70ZM434 66L426 61L414 63L413 67L425 66L433 70Z', NIGHT) + block('M360 58L372 50L390 53L388 58L374 57ZM440 58L428 50L410 53L412 58L426 57Z', PAPER, round(3))
    + block('M348 40L340 22L360 6L400 0L442 6L462 22L452 40Z', NIGHT) + block('M350 21L366 10L398 6L370 16L356 32Z', LAMP) + block('M348 34L452 34L450 46L350 46Z', RED) + block('M344 46L400 42L456 46L466 56L432 52L400 51L368 52L334 56Z', NIGHT) + block('M392 30L400 22L408 30L408 40L400 46L392 40Z', COLZA, round(3))
    // One hand on the chart, the other busy with the story.
    + block(sheet, PAPER, round(8)) + block(lands, MID) + block(track, RED) + block('M598 188L612 184L686 250L650 250L588 192Z', PAPER, round(6)) + block('M602 191L668 250L664 250L598 194Z', NIGHT)
    + block('M296 142L276 158L262 180L278 196L322 204L334 188L306 176L322 160Z', DEEP, round(5)) + block('M320 206L326 186L334 188L328 208Z', RED, round(3)) + block('M328 190L346 188L362 194L390 199L390 204L368 204L374 209L360 214L342 213L326 206Z', PAPER, round(5)) + block('M348 200L366 204L348 204Z', NIGHT)
    + block('M492 134L512 150L526 168L546 164L552 122L530 120L524 138L506 126Z', DEEP, round(5)) + block('M528 122L527 113L553 114L553 124Z', RED, round(3))
    + block('M530 116L524 98L528 84L538 80L552 82L558 92L554 116Z', PAPER, round(5)) + block('M526 92L542 94L541 97L526 96ZM526 101L542 102L541 105L528 104Z', NIGHT)
    + block('M550 90L520 78L496 70L494 74L518 84L546 98Z', NIGHT) + block('M544 70L568 70L566 92L556 100L546 94Z', RED, round(5)) + block('M546 70L552 64L562 64L566 70Z', LAMP) + block(smoke, SEA)
    + lit(X, 172, 1.25);
}

function hull(): string {
  const side = knife('172 34 188 40 206 58 250 78 302 92 356 100 350 116 372 124 356 140 380 150 358 166 376 178 352 192 366 208 290 210 244 202 212 180 190 138 176 88', 3);
  // Where her planks are gone the ribs stand by themselves, and few of them whole.
  const rib = (i: number): string => {
    const x = 392 + i * 37;
    const top = [92, 66, 0, 0, 60, 82, 104][i]!;
    if (!top) return knife(`${x - 2} 212 ${x - 13} 186 ${x - 14} ${184 - i} ${x - 9} ${189 - i} ${x - 5} ${178 - i} ${x - 1} 190 ${x + 12} 212`, i);
    const lean = 8 + i * 2.6;
    return knife(`${x} 212 ${x - 13} 176 ${x - 10} 134 ${x + lean - 6} ${top + 6} ${x + lean + 2} ${top - 7} ${x + lean + 7} ${top + 8} ${x + 3} 136 ${x} 174 ${x + 14} 212`, i);
  };
  const far = run(8, (i) => knife(`${370 + i * 36} 200 ${386 + i * 36} 160 ${388 + i * 36} ${112 + 14 * wild(i)} ${395 + i * 36} ${110 + 14 * wild(i)} ${394 + i * 36} 162 ${380 + i * 36} 204`));
  const cask = (x: number, y: number, turn: number, k: number): string => placed(x, y, `rotate(${turn}) scale(${k})`, block('M-26 -14L-12 -19L12 -19L26 -14L28 0L26 14L12 19L-12 19L-26 14L-28 0Z', RED, round(7)) + block('M-17 -18L-12 -19L-10 0L-12 19L-17 17L-15 0ZM17 -18L12 -19L14 0L12 19L17 17L20 0Z', NIGHT) + block('M-9 -14L10 -14L10 -10L-8 -10Z', COLZA));
  const keeper = placed(692, 198, 'scale(1.2)', block('M-14 20L-12 -10L-6 -20L8 -20L14 -10L15 20L6 20L2 4L-3 20Z', DEEP, round(5)) + block('M-7 -19L-8 -33L0 -38L9 -33L8 -19Z', PAPER, round(4)) + block('M-11 -29L-7 -42L4 -46L13 -39L13 -29Z', RED, round(4)) + block('M-8 -12L-28 -14L-28 -6L-8 -2Z', DEEP, round(4)));
  return block('M0 0H800V240H0Z', MID) + block('M0 0H800V10L560 22L330 8L110 26L0 16Z', DEEP) + block(level(0, 8, 800, 40, 7, 330, 9, 3), DEEP) + block(level(0, 36, 800, 54, 9, 300, 9, 15), SEA)
    + block('M0 92L300 94L800 91V112H0Z', NIGHT) + block(level(0, 95, 800, 12, 7, 240, 3, 8), SEA) + block(level(0, 103, 800, 8, 5, 300, 6, 2), PAPER)
    // The bar, and what water the tide has left on it.
    + block(knife('-10 118 120 109 330 113 560 108 810 114 810 250 -10 250', 5), COLZA) + block(level(0, 124, 800, 110, 26, 90, 3.4, 9), NIGHT)
    + block(knife('20 150 80 142 140 146 156 153 110 160 40 160', 2) + knife('676 140 742 133 800 138 800 152 730 150', 2) + knife('60 214 160 206 230 212 250 222 170 232 80 228', 6), NIGHT) + block(knife('32 151 80 145 132 149 142 153 108 157 46 157', 2) + knife('690 140 742 136 800 141 800 148 734 147', 2) + knife('76 215 160 209 222 214 236 221 170 228 90 225', 6), SEA)
    + block(knife('196 198 260 190 650 194 700 206 640 222 520 226 300 224 220 214', 3), NIGHT)
    + block(knife('330 98 420 114 520 118 600 108 652 90 652 130 636 176 612 206 340 210', 4), NIGHT) + block(far, DEEP)
    // What is worth carrying off.
    + block(knife('424 116 536 110 536 119 424 125', 2), RED, round(4)) + block('M478 118L486 118L486 128L478 128Z', RED) + placed(482, 124, 'scale(1.1)', block('M-7 0L7 0L13 8L17 28L25 38L-25 38L-17 28L-13 8Z', LAMP, round(5)) + block('M-5 38L5 38L3 46L-3 46Z', LAMP) + block('M-19 29L19 29L21 33L-21 33ZM-3 5L-8 9L-11 26L-7 26Z', NIGHT))
    + block([0, 1, 2, 3, 4, 5, 6].map(rib).join(''), PAPER, round(6)) + block(run(7, (i) => cut(386 + i * 37, 200, -98, 50, 4)), MID)
    + block(knife('612 74 666 52 676 56 672 118 656 172 634 208 616 208 626 176 612 158 630 132 616 112 628 94', 3), RED, round(8)) + block(cut(664, 88, 164, 44, 6) + cut(664, 122, 168, 34, 6) + cut(656, 158, 170, 30, 6), NIGHT)
    + block(knife('200 204 330 208 640 206 640 218 330 222 214 216', 7), RED, round(6))
    + block(side, RED, round(10)) + block([[190, 74, 350, 122, 9], [196, 104, 352, 142, 6], [204, 136, 360, 164, 6], [220, 168, 356, 186, 7]].map(([x, y, u, v, w]) => cut(x!, y!, (Math.atan2(v! - y!, u! - x!) * 180) / Math.PI, Math.hypot(u! - x!, v! - y!), w!)).join('') + 'M262 116L292 124L290 140L272 138L258 128ZM226 152L246 156L244 166L230 162Z', NIGHT)
    + block('M160 24L176 20L190 42L186 90L198 138L220 182L250 206L230 208L202 184L180 140L170 90L172 48Z', NIGHT) + block(cut(180, 38, -152, 96, 9), NIGHT)
    // A stump of mast, and the last of a sail.
    + block('M296 96L286 20L298 14L302 22L310 18L316 100Z', NIGHT) + block('M244 34L352 22L353 29L245 41Z', NIGHT) + block('M302 30L348 25L342 48L334 42L330 66L320 52L312 74L306 54Z', PAPER, round(5))
    + cask(560, 208, 12, 0.94) + cask(322, 210, -5, 0.94) + placed(-34, 0, '', block('M412 212L430 208L474 208L492 212L476 218L426 218Z', NIGHT) + block('M424 212L427 186L434 168L450 161L466 168L473 186L476 212Z', SEA, round(7)) + block('M436 168L464 168L467 173L433 173ZM431 178L469 178L470 182L430 182ZM426 200L474 200L475 204L426 204Z', NIGHT) + block('M438 186L462 186L464 196L436 196Z', HOT, round(4)) + block('M440 167L450 163L455 165L444 169ZM429 191L434 186L433 199L428 199Z', PAPER))
    + block(burst(656, 196, 12, 46, 16, 9, 5), LAMP) + lit(656, 214, 0.72) + keeper;
}

function chandler(): string {
  const kinds = [
    ['M-13 0L-11 -25L-17 -28L-9 -34L-5 -42L5 -42L9 -34L17 -28L11 -25L13 0Z', 'M-8 -5L-7 -25L7 -25L8 -5Z'],
    ['M-12 0L-10 -6L-18 -14L-18 -26L-9 -36L-5 -42L5 -42L9 -36L18 -26L18 -14L10 -6L12 0Z', 'M-6 -7L-13 -15L-13 -25L-6 -32L6 -32L13 -25L13 -15L6 -7Z'],
    ['M-10 0L-10 -40L-14 -43L-6 -50L6 -50L14 -43L10 -40L10 0Z', 'M-6 -5L-6 -39L6 -39L6 -5Z'],
  ] as const;
  const one = (x: number, y: number, k: number, kind: number, on: boolean): string => (on ? block(burst(x, y - 20 * k, 14 * k, 46 * k, 11, 10 * k, x), LAMP) : '')
    + placed(x, y, `scale(${k})`, block(kinds[kind]![0], on ? NIGHT : MID, on ? '' : round(4)) + block(kinds[kind]![1], on ? LAMP : DEEP) + (on ? block('M-3 -8L-2 -24L2 -24L3 -8Z', HOT) : block('M-5 -12L3 -26L6 -26L-3 -10Z', SEA)));
  const hung = [[40, 0.9, 0, 1], [96, 1, 1, 1], [150, 0.8, 2, 0], [206, 1.1, 0, 1], [268, 0.9, 1, 1], [532, 0.95, 0, 1], [594, 1.05, 2, 1], [650, 0.85, 1, 0], [706, 1, 0, 1], [762, 0.9, 1, 1]] as const;
  const stood = [[28, 1, 1, 0], [84, 1, 0, 1], [140, 1.05, 1, 1], [196, 0.95, 2, 0], [618, 0.95, 0, 0], [666, 1.05, 0, 1], [724, 1, 2, 1], [778, 0.9, 1, 0]] as const;
  const spec = 'M-12 -5L-5 -11L5 -11L12 -5L12 5L5 11L-5 11L-12 5Z';
  return block('M0 0H800V240H0Z', NIGHT) + block(burst(400, 100, 0, 560, 30, 60, 5), DEEP) + block(burst(400, 90, 30, 250, 26, 34, 14), MID)
    + hung.map(([x, k, kind, on], i) => block(`M${x - 1.5} 0L${x + 1.5} 0L${x + 1.5} 20L${x - 1.5} 20Z`, COLZA) + one(x, 58 + (i % 3) * 7, k, kind, on === 1)).join('')
    + block('M0 154L284 151L284 160L0 163ZM516 151L800 154L800 163L516 160Z', RED, round(6))
    + stood.map(([x, k, kind, on]) => one(x, 151, k, kind, on === 1)).join('')
    // The man himself, with a lantern in one hand and what he would give for yours in the other.
    + block(knife('330 206 324 150 344 124 380 112 420 112 456 124 476 150 470 206'), PAPER, round(8)) + block('M362 118L380 112L420 112L438 118L446 206L354 206Z', RED, round(5)) + block('M388 112L400 136L412 112Z', PAPER) + block('M397 136L403 136L404 206L396 206Z', NIGHT) + block('M408 146L414 146L414 152L408 152ZM408 164L414 164L414 170L408 170Z', COLZA)
    + block('M362 60L368 32L384 20L416 20L432 32L438 60L434 90L416 112L400 118L384 112L366 90Z', PAPER, round(8)) + block('M362 70L352 64L350 48L358 36L368 34L366 52ZM438 70L448 64L450 48L442 36L432 34L434 52Z', SEA, round(4))
    + placed(384, 62, '', block(spec, NIGHT) + block('M-8 -3L-3 -7L4 -7L8 -3L8 4L3 7L-4 7L-8 3Z', LAMP) + block('M-6 -1L-1 -6L2 -6L-5 3Z', HOT)) + placed(416, 62, '', block(spec, NIGHT) + block('M-8 -3L-3 -7L4 -7L8 -3L8 4L3 7L-4 7L-8 3Z', LAMP) + block('M-6 -1L-1 -6L2 -6L-5 3Z', HOT)) + block('M394 60L406 60L406 63L394 63ZM370 48L380 44L394 47L393 51L380 49ZM430 48L420 44L406 47L407 51L420 49ZM384 26L402 24L396 28ZM382 34L410 31L400 36Z', NIGHT)
    + block('M396 64L392 80L400 85L408 80L404 64Z', PAPER, round(3)) + block('M400 88L386 84L370 92L358 84L362 98L378 102L400 95L422 102L438 98L442 84L430 92L414 84Z', NIGHT) + block('M388 101L412 101L406 107L394 107Z', RED)
    + block(burst(262, 128, 24, 92, 24, 12, 3), LAMP)
    + block('M340 128L322 152L304 172L276 170L276 186L312 192L346 168Z', PAPER, round(6)) + block('M460 128L478 152L496 172L524 172L524 188L488 192L454 168Z', PAPER, round(6)) + block(cut(332, 150, 128, 30, 5) + cut(468, 150, 52, 30, 5), MID)
    + block('M0 194L800 192V240H0Z', RED) + block('M0 190L800 187L800 197L0 200Z', COLZA, round(6)) + block(run(9, (i) => cut(30 + i * 94, 204, 90 + 3 * wild(i), 40, 4)), NIGHT)
    + placed(262, 164, 'scale(1.35)', block('M-15 0L-13 -28L-19 -31L-11 -37L-6 -46L6 -46L11 -37L19 -31L13 -28L15 0Z', NIGHT) + block('M-10 -6L-9 -28L9 -28L10 -6Z', LAMP) + block('M-4 -6L-3 -26L3 -26L4 -6Z', HOT))
    + block('M282 164L262 164L240 166L236 172L250 176L256 182L282 186Z', PAPER, round(5)) + block('M518 170L536 170L550 176L566 174L570 180L552 188L520 188Z', PAPER, round(5))
    + [[552, 172], [549, 165], [554, 158], [550, 151]].map(([x, y]) => block(`M${x! - 17} ${y}L${x! - 12} ${y! - 5}L${x! + 12} ${y! - 5}L${x! + 17} ${y}L${x! + 12} ${y! + 5}L${x! - 12} ${y! + 5}Z`, COLZA, round(5))).join('');
}

function yard(): string {
  // Seen a little from ahead: the near side of each frame bows one way, and the far side the other.
  const frame = (i: number): readonly [number, number, number, number] => {
    const t = i / 8;
    return [214 + i * 35, 192 + t * 10, 20 + 22 * Math.sin((0.2 + 0.8 * t) * Math.PI * 0.62), 140 - 34 * Math.sin(t * Math.PI) + 4 * wild(i)];
  };
  const arm = (i: number, way: number, w: number): string => {
    const [x, y, wide, high] = frame(i);
    const at = (u: number, v: number, off: number): string => `${r(x + way * u * wide + off)} ${r(y - v * high)}`;
    const [out, back] = [[[0, 0], [0.7, 0.16], [1, 0.42], [1, 0.74], [0.86, 1]], [[0.86, 1], [1, 0.74], [1, 0.42], [0.62, 0.2], [0, 0]]];
    return `M${out!.map(([u, v]) => at(u!, v!, -w / 2)).join('L')}L${back!.map(([u, v]) => at(u!, v!, w / 2)).join('L')}Z`;
  };
  const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const skin = (lo: number, hi: number): string => {
    const at = (i: number, v: number): string => { const [x, y, wide, high] = frame(i); return `${r(x - wide * (v < 0.4 ? 0.25 + v * 1.9 : 1) - 3)} ${r(y - v * high)}`; };
    return `M${nine.map((i) => at(i, lo)).join('L')}L${[...nine].reverse().map((i) => at(i, hi)).join('L')}Z`;
  };
  const caps = nine.map((i) => { const [x, y, wide, high] = frame(i); return [x - wide * 0.86, x + wide * 0.86].map((a) => `M${r(a - 8)} ${r(y - high + 3)}L${r(a - 5)} ${r(y - high - 5)}L${r(a + 4)} ${r(y - high - 6)}L${r(a + 8)} ${r(y - high + 2)}Z`).join(''); }).join('');
  const prop = (x: number, y: number, u: number, v: number): string => { const n = 4.4; return `M${x - n} ${y}L${u - n} ${v}L${u + n} ${v}L${x + n} ${y}Z`; };
  const flakes = run(46, (i) => { const [x, y, s] = [800 * wild(i * 7 + 1), 226 * wild(i * 3 + 2), 1.6 + 2 * wild(i)]; return `M${r(x - s)} ${r(y)}L${r(x)} ${r(y - s)}L${r(x + s)} ${r(y)}L${r(x)} ${r(y + s)}Z`; });
  return block('M0 0H800V240H0Z', DEEP) + block(level(0, 6, 800, 60, 8, 330, 10, 4), NIGHT) + block(level(0, 70, 800, 70, 10, 280, 9, 11), MID)
    + block(knife('-10 160 -10 132 60 118 120 128 190 112 280 126 420 116 540 128 640 112 720 122 810 108 810 160', 2), NIGHT) + block('M0 146L800 142V240H0Z', NIGHT) + block(level(0, 150, 260, 36, 7, 130, 5, 6), MID)
    // Snow over everything, and the ways running down through it to the water.
    + block(knife('150 206 240 180 420 166 560 160 810 156 810 250 60 250', 4), PAPER) + block(level(300, 176, 520, 58, 9, 120, 4, 7), SEA)
    + block(knife('70 226 200 204 560 210 640 206 646 216 560 222 210 218 84 240', 2), NIGHT) + block(run(9, (i) => `M${196 + i * 48} 206L${206 + i * 48} 206L${200 + i * 48} 224L${188 + i * 48} 224Z`), NIGHT)
    // The shed. There is still somebody in.
    + block(knife('566 176 566 104 694 100 694 176', 2), RED, round(8)) + block(run(5, (i) => `M${588 + i * 22} 104L${591 + i * 22} 104L${591 + i * 22} 174L${588 + i * 22} 174Z`), NIGHT) + block(burst(630, 136, 20, 54, 18, 9, 4), LAMP) + block('M612 118L648 117L648 154L612 154Z', LAMP, round(8)) + block('M627 118L632 118L632 154L627 154ZM612 133L648 133L648 137L612 137Z', NIGHT)
    + block('M664 34L682 33L682 72L664 72Z', RED, round(6)) + block(knife('546 108 574 66 684 60 716 102 700 110 640 105 600 112', 3), PAPER, round(8)) + block('M660 38L662 28L684 27L687 37Z', PAPER) + block(cut(590, 80, 116, 26, 4) + cut(620, 76, 112, 32, 4) + cut(660, 74, 82, 30, 4), SEA) + block('M676 24L684 8L678 -10L700 -10L694 10L686 26Z', MID)
    // Shores, frames, and as far as the planks had got.
    + block(prop(160, 214, 200, 110) + prop(196, 222, 236, 122) + prop(250, 226, 286, 128), COLZA, round(5))
    + block(nine.map((i) => arm(i, 1, 9)).join(''), NIGHT) + block(nine.map((i) => arm(i, 1, 4)).join(''), MID)
    + nine.map((i) => block(arm(i, -1, 11), COLZA, round(6))).join('') + block(caps, PAPER)
    + block(skin(0.02, 0.18) + skin(0.21, 0.36) + skin(0.39, 0.52), RED, round(4)) + block(knife('180 188 214 196 520 206 560 200 560 212 510 216 210 208', 2), RED, round(6))
    + block('M184 196L166 160L156 110L152 40L160 28L170 38L172 104L184 154L204 192Z', RED, round(7)) + block('M150 40L154 24L168 24L173 38Z', PAPER)
    + block(prop(330, 232, 352, 138) + prop(420, 232, 436, 136) + prop(492, 230, 506, 140), COLZA, round(6))
    + block('M500 210L532 164L536 60L550 56L558 66L556 170L536 214Z', RED, round(7)) + block('M533 62L536 50L552 48L560 64Z', PAPER)
    // A saw, left on its horse.
    + block('M590 222L604 190L612 190L600 222ZM628 222L616 190L624 190L640 222ZM658 220L670 188L678 188L668 220ZM696 220L682 188L690 188L706 220ZM592 186L702 182L702 191L592 195Z', NIGHT) + block('M590 187L600 180L640 181L700 176L705 182L592 188Z', PAPER) + block('M602 168L676 146L684 170L678 169L676 175L670 172L667 178L661 174L658 180L652 176L649 182L643 178L640 184L634 180L631 186L625 182L622 187Z', SEA, round(4)) + block('M674 144L688 134L706 134L716 144L714 160L700 172L684 172ZM688 146L690 160L698 160L704 152L701 145Z', COLZA, `${round(5)} fill-rule="evenodd"`)
    + block(flakes, PAPER);
}

function waiting(): string {
  /** A sail rolled up tight along its yard, and tied. */
  const furled = (m: number, y: number, w: number): readonly [string, string, string] => {
    const n = Math.round(w / 11);
    const at = (i: number): number => m - w / 2 + (w * i) / n;
    return [`M${r(m - w / 2 - 9)} ${y - 1}L${m} ${y - 4}L${r(m + w / 2 + 9)} ${y - 2}L${r(m + w / 2 + 9)} ${y + 2}L${r(m - w / 2 - 9)} ${y + 3}Z`,
      `M${r(at(0))} ${y + 1}L${r(at(n))} ${y}L${run(n, (i) => `${r(at(n - i - 0.5))} ${r(y + 9 + 2 * wild(i + m))}L${r(at(n - i - 1))} ${y + 7}L`)}${r(at(0))} ${y + 2}Z`,
      run(n - 1, (i) => `M${r(at(i + 1) - 1.6)} ${y - 1}L${r(at(i + 1) + 1.6)} ${y - 1}L${r(at(i + 1) + 1)} ${y + 10}L${r(at(i + 1) - 1)} ${y + 10}Z`)];
  };
  /** A ship lying to her anchor, seen from the side with her bow to the left. */
  const ship = (x: number, y: number, k: number, trim: string): string => {
    const masts = [[-60, 118, 52], [6, 136, 60], [68, 108, 46]] as const;
    const yards = masts.flatMap(([m, h, w]) => [furled(m, -h + 14, w), furled(m, -h + 48, w * 1.3)]);
    return placed(x, y, `scale(${k})`, block(masts.map(([m, h]) => `M${m - 4} -20L${m - 2.4} ${-h - 10}L${m + 2.4} ${-h - 10}L${m + 4} -20ZM${m} ${-h + 4}L${m + 27} -24L${m + 30} -24L${m + 2} ${-h + 4}ZM${m} ${-h + 44}L${m - 24} -28L${m - 21} -28L${m + 2} ${-h + 48}Z`).join('') + 'M-182 -66L-104 -36L-104 -26L-183 -61ZM-180 -64L-62 -116L-62 -113L-176 -62ZM-142 -48L-61 -80L-61 -77L-138 -46Z', NIGHT)
      + block(yards.map((f) => f[0]).join(''), NIGHT) + block(yards.map((f) => f[1]).join(''), PAPER, round(5)) + block(yards.map((f) => f[2]).join(''), NIGHT)
      + block('M-118 -42L-98 -38L-54 -28L40 -26L74 -30L80 -46L122 -52L118 -18L106 18L-84 18L-103 -4Z', NIGHT) + block('M-108 -26L-52 -15L40 -13L115 -28L112 -19L40 -3L-54 -5L-104 -15Z', trim)
      + (k > 0.6 ? block('M86 -42L95 -43L94 -34L85 -33ZM100 -44L110 -45L109 -36L99 -35Z', HOT) : ''));
  };
  const cable = (x: number, y: number, u: number, v: number, w: number): string => `M${x} ${y}L${u} ${v}L${u + w * 1.4} ${v}L${x + w} ${y + 2}Z`;
  return block('M0 0H800V240H0Z', COLZA) + block(burst(302, 160, 40, 560, 30, 44, 5, 180, 360), LAMP)
    + block('M0 0H800V8L620 20L420 10L250 24L90 14L0 24Z', NIGHT) + block(level(0, 6, 800, 34, 7, 300, 8, 2), NIGHT) + block(level(0, 36, 800, 104, 11, 240, 8, 13), RED)
    + block('M256 166L259 138L275 118L296 110L318 112L336 124L347 142L349 166Z', HOT)
    + block(knife('-10 168 -10 146 60 134 120 148 176 150 214 168', 3) + knife('590 168 640 148 710 138 752 146 810 128 810 168', 3), RED)
    + ship(196, 162, 0.3, RED) + ship(690, 162, 0.44, RED)
    + block('M0 166L800 164V240H0Z', DEEP) + block(level(0, 172, 800, 66, 15, 190, 5, 5), NIGHT) + block(level(254, 169, 96, 66, 15, 84, 5, 7), LAMP) + block(level(0, 178, 800, 60, 9, 120, 3, 21), SEA)
    + ship(212, 184, 0.62, COLZA) + ship(482, 194, 1.12, RED)
    + block(cable(143, 178, 104, 208, 2.6) + cable(366, 186, 304, 233, 4), PAPER, round(4))
    // One of them has found something to do meanwhile.
    + block('M582 142L648 118L649 120L584 146ZM647 119L649 119L649 206L647 206Z', NIGHT) + placed(118, 24, 'scale(.8 .84)', block('M572 142L574 130L584 128L592 134L592 144L580 152Z', MID, round(4)) + block('M576 130L574 119L579 114L588 114L591 121L588 130Z', PAPER, round(3)) + block('M571 121L574 112L583 107L592 112L595 119L583 120Z', RED, round(3)))
    + block(level(120, 194, 180, 8, 4, 130, 4, 3) + level(360, 215, 250, 10, 5, 190, 5, 4), NIGHT)
    // The post that shows how far the water has still to come.
    + block('M680 250L681 92L688 82L706 82L713 92L714 250Z', PAPER, round(8)) + block(run(6, (i) => `M681 ${100 + i * 26}L713 ${99 + i * 26}L713 ${111 + i * 26}L681 ${112 + i * 26}Z`), RED) + block('M680 164L714 163L714 214L680 214Z', NIGHT) + block('M686 166L708 165L708 175L686 176ZM686 190L708 189L708 200L686 201Z', MID) + block('M660 214L686 209L722 209L744 215L712 221L676 220Z', SEA) + block('M676 222L718 221L716 240L678 240Z', DEEP);
}

function anchorage(): string {
  const [X, Y] = [402, 178];
  /** A ship's bows, seen from the water under them. */
  const bows = (x: number, y: number, k: number, side: string, trim: string, sails: string, near = false): string => {
    const head = (a: number): string => placed(a, -66 + Math.abs(a) * 0.14, '', block('M-5 8L-6 -5L-2 -10L4 -9L6 -4L5 8Z', PAPER, round(4)) + block('M-7 -4L-5 -11L1 -14L7 -10L8 -4Z', a % 3 ? MID : COLZA, round(3)));
    return placed(x, y, `scale(${k})`, block('M-4 -50L-3 -190L3 -190L4 -50ZM-62 -100L0 -106L62 -100L62 -95L0 -99L-62 -95ZM-50 -144L0 -149L50 -144L50 -140L0 -143L-50 -140ZM-58 -50L-4 -128L-2 -126L-50 -48ZM58 -50L4 -128L2 -126L50 -48Z', NIGHT)
      + block('M-56 -98L0 -103L56 -98L50 -87L38 -92L24 -86L10 -92L-4 -86L-20 -92L-34 -86L-48 -90ZM-44 -142L0 -146L44 -142L38 -133L24 -137L10 -132L-6 -137L-22 -132L-36 -136Z', sails, round(4))
      + (near ? [-45, -25, 22, 39, 57].map(head).join('') : '')
      + block('M-72 -50L-40 -57L0 -62L40 -57L72 -50L68 -18L50 26L22 64L-22 64L-50 26L-68 -18Z', side, round(8))
      + block('M-70 -40L-40 -46L0 -51L40 -46L70 -40L69 -31L0 -41L-69 -31Z', trim) + block('M-65 -12L-34 -20L0 -24L34 -20L65 -12L62 -6L0 -17L-62 -6ZM-52 20L0 8L52 20L48 27L0 15L-48 27Z', NIGHT) + (near ? block(teeth(72, -48, 24, 64, 9, 26, x), NIGHT) : '')
      + block('M-34 -36L-22 -38L-22 -28L-34 -26ZM34 -36L22 -38L22 -28L34 -26Z', NIGHT) + block('M-30 -28L-27 -28L-32 64L-38 64Z', NIGHT)
      + block('M-7 -66L7 -66L5 64L-5 64Z', NIGHT) + block('M-6 -46L-5 -84L5 -84L6 -46Z', trim, round(5)) + block('M-9 -86L-4 -94L4 -94L9 -86L5 -78L-5 -78Z', trim, round(5)) + block('M-4 -86L0 -90L4 -86L0 -82Z', NIGHT));
  };
  return block('M0 0H800V240H0Z', NIGHT) + block(burst(X, Y, 0, 620, 30, 74, 9, 180, 360), DEEP) + block(burst(X, Y, 10, 270, 26, 40, 4, 180, 360), MID)
    + [[58, 128, 0.62], [232, 124, 0.56], [318, 118, 0.5], [486, 118, 0.5], [574, 124, 0.56], [744, 128, 0.62]].map(([x, y, k]) => bows(x!, y!, k!, DEEP, NIGHT, MID)).join('')
    + [[146, 146, 0.84], [404, 122, 0.72], [660, 146, 0.84]].map(([x, y, k]) => bows(x!, y!, k!, MID, DEEP, SEA)).join('')
    + block('M0 176L800 174V240H0Z', NIGHT) + block(waves(186, 3, 18, 4), DEEP)
    + bows(272, 154, 1.12, RED, COLZA, PAPER, true) + bows(538, 154, 1.12, SEA, PAPER, PAPER, true)
    + block(level(200, 222, 400, 10, 6, 150, 5, 6), MID) + block(level(330, 208, 150, 30, 10, 100, 5, 3), LAMP)
    // Somebody has come out to them with a light.
    + block(burst(X, Y - 6, 18, 86, 26, 11, 7), LAMP) + block('M399 214L399 164L405 164L405 214Z', NIGHT)
    + block('M424 218L422 200L430 190L444 187L456 192L462 204L462 218Z', MID, round(5)) + block('M432 188L431 176L437 170L447 170L452 177L450 188Z', PAPER, round(4)) + block('M426 180L430 168L441 162L452 166L456 179L442 182Z', RED, round(4))
    + lit(X, Y + 14, 0.8) + block(knife('352 204 420 214 500 208 490 234 372 236'), RED, round(8)) + block(knife('360 212 420 221 496 216 494 221 420 227 364 218'), NIGHT);
}

function opposite(): string {
  /** A light with its keeper out on the gallery, from the lantern down. */
  const tower = (wall: string, band: string, glass: string, flame: string, coat: string): string => block('M-30 62L30 62L46 240L-46 240Z', wall, round(8)) + block('M-34 92L34 88L37 122L-38 128ZM-42 160L42 155L45 190L-46 196Z', band) + block('M29 60L36 60L52 240L22 240L16 60Z', NIGHT)
    + block('M-24 34L-24 -20L24 -20L24 34Z', glass, round(8)) + block('M-10 30L-13 4L0 -16L13 4L10 30Z', flame) + block('M-11 -20L-7 -20L-7 34L-11 34ZM7 -20L11 -20L11 34L7 34Z', NIGHT) + block('M-33 -18L-22 -36L0 -50L22 -36L33 -18ZM-4 -48L-3 -62L3 -62L4 -48Z', band, round(7))
    + block('M-56 46L82 46L82 54L36 58L28 68L-28 68L-36 58L-56 54Z', NIGHT) + block('M-54 24L80 24L80 27L-54 27ZM-54 24L-51 24L-51 48L-54 48ZM-36 24L-33 24L-33 48L-36 48ZM36 24L39 24L39 48L36 48ZM77 24L80 24L80 48L77 48Z', NIGHT)
    + block('M46 48L44 14L50 2L60 -2L70 3L74 16L74 48Z', coat, round(5)) + block('M53 -2L51 -14L56 -20L66 -20L70 -13L68 -2Z', PAPER, round(4)) + block('M47 -11L51 -22L60 -28L70 -24L75 -11L62 -9Z', band, round(4)) + block('M66 6L82 -8L88 -28L96 -26L92 -4L76 18Z', coat, round(4)) + block('M87 -27L85 -36L88 -44L98 -44L100 -35L96 -25Z', PAPER, round(4));
  const [X, Y, U, V] = [258, 92, 562, 98];
  const stars = run(26, (i) => { const [x, y, s] = [800 * wild(i * 7 + 3), 96 * wild(i * 3 + 1), 1.6 + 1.7 * wild(i)]; return Math.abs(x - U) < 64 || Math.abs(x - X) < 120 ? '' : `M${r(x - s * 1.6)} ${r(y)}L${r(x)} ${r(y - s)}L${r(x + s * 1.6)} ${r(y)}L${r(x)} ${r(y + s)}Z`; });
  return block('M0 0H800V240H0Z', NIGHT) + block(burst(X, Y, 0, 330, 26, 60, 3), DEEP) + block(burst(X, Y, 20, 190, 22, 30, 10), MID) + block(burst(U, V, 0, 170, 22, 30, 8), DEEP)
    + block(stars, PAPER)
    // It stands on nothing, and the water shows it all the same.
    + block(burst(U, V, 8, 56, 24, 7, 12), HOT) + placed(U, V, 'scale(-.46 .46)', tower(SEA, MID, HOT, PAPER, MID)) + block('M0 146L800 144V240H0Z', NIGHT) + block('M300 145L800 143L800 145L520 147Z', MID)
    + block(level(300, 154, 200, 80, 14, 130, 4, 6) + level(640, 154, 160, 80, 9, 130, 4, 3), DEEP) + block(level(326, 152, 84, 84, 13, 80, 5, 8), LAMP)
    + block(level(U - 14, 152, 28, 84, 15, 62, 5, 5), HOT) + block(level(U - 26, 156, 52, 80, 9, 60, 3, 12), SEA)
    + block(burst(X, Y, 26, 132, 30, 13, 5), LAMP)
    + block(knife('50 250 84 216 150 196 200 186 322 190 352 212 394 226 406 250', 4), DEEP, round(8)) + block(teeth(394, 226, 322, 190, 7, 22, 2), NIGHT)
    + placed(X, Y, '', tower(PAPER, RED, LAMP, HOT, MID));
}

export const SCENES: Readonly<Record<StopId, string>> = {
  slack: slack(), quay: quay(), seed: seed(), rich: rich(), pilot: pilot(), hull: hull(), chandler: chandler(), yard: yard(),
  waiting: waiting(), anchorage: anchorage(), opposite: opposite(),
};
