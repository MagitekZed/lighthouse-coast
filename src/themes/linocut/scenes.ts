// The four odd meetings between two coasts, cut on blocks of 800 by 240. A narrow sheet may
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

export const SCENES: Readonly<Record<StopId, string>> = { slack: slack(), quay: quay(), seed: seed(), rich: rich() };
