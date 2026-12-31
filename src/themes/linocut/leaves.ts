// The strips across the pages of the log. Each is cut on a block 480 by 140: dark first, light
// gouged out of it, and the second colour a little out of line.
import type { StampId } from '../../ui/dress';

const INK = '#15130f';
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
const n = (v: number): string => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toString().replace('0.', '.');
/** Numbers of a path, run together where they can be: hundreds of marks have to stay small. */
const run = (...v: number[]): string => v.map(n).join(' ').replaceAll(' -', '-');
const cut = (fill: string, d: string): string => `<path fill="${fill}" d="${d}"/>`;
const slip = (fill: string, d: string, x = 1.6, y = 1.2): string => `<path fill="${fill}" d="${d}" transform="translate(${x} ${y})"/>`;
const ground = (fill: string): string => cut(fill, 'M-2-2h484v144H-2z');

/** One stroke of the gouge: in at x, y, broad a third of the way along, and out again to nothing. */
const nib = (x: number, y: number, long: number, w: number, a = 0): string => {
  const c = Math.cos(a) * long;
  const s = Math.sin(a) * long;
  const u = (Math.sin(a) * w) / 2;
  const v = (Math.cos(a) * w) / 2;
  return `M${run(x, y)}l${run(c * 0.3 + u, s * 0.3 - v, c * 0.7 - u, s * 0.7 + v, -u - c * 0.62, v - s * 0.62)}z`;
};
/** A wavelet: a peaked cut, hollow underneath. */
const chop = (x: number, y: number, w: number, h: number): string => `M${run(x - w, y)}l${run(w * 0.9, -h, w * 1.1, h * 1.1, -w, h * -0.5)}z`;
/** Rows of marks from the horizon down to the foot of the block, wider apart as they come nearer. */
const rows = (top: number, foot: number, count: number, seed: number, mark: (x: number, y: number, near: number, i: number) => string, gap = 54): string =>
  Array.from({ length: count }, (_, j) => {
    const near = (j + 0.6) / count;
    const y = top + (foot - top) * near ** 1.5;
    const step = gap * (0.42 + 0.9 * near);
    return Array.from({ length: Math.ceil(480 / step) + 1 }, (_, i) => {
      const k = seed + j * 37 + i;
      const x = (i + (j % 2) / 2 + 0.5 * wild(k)) * step - 10;
      return x > 486 ? '' : mark(x, y + (wild(k + 7) - 0.5) * 3 * near, near, k);
    }).join('');
  }).join('');
const inside = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
const choppy = (top: number, foot: number, count: number, seed: number, gap: number, calm: (x: number, y: number) => boolean = () => false): string =>
  rows(top, foot, count, seed, (x, y, near, k) => (calm(x, y) ? '' : chop(x, y, (4 + 13 * near) * (0.7 + 0.6 * wild(k + 3)), 1.6 + 6 * near)), gap);
/** Strokes thrown out from a light. */
const rays = (x: number, y: number, count: number, r0: number, r1: number, w: number, seed: number, from = 0, to = Math.PI * 2): string =>
  Array.from({ length: count }, (_, i) => {
    const a = from + ((i + 0.3 * wild(i + seed)) / count) * (to - from);
    const r = r0 * (0.9 + 0.3 * wild(i + seed + 5));
    return nib(x + Math.cos(a) * r, y + Math.sin(a) * r, (r1 - r0) * (0.35 + 0.65 * wild(i * 3 + seed)), w, a);
  }).join('');
/** A lighthouse standing on x, y; 88 tall at full size. */
const tower = (x: number, y: number, k: number): string => {
  const p = (...at: number[]): string => at.map((v, i) => n(i % 2 ? y + v * k : x + v * k)).join(' ');
  return `M${p(-11, 2)}L${p(-6.5, -60, -10, -61, -10.4, -66, -5.6, -66, -5.4, -77, -8.6, -77.4, -1, -87, 0, -91, 1.4, -87, 8.4, -76.6, 5.4, -77, 5.6, -66, 10.2, -65.4, 9.8, -60.4, 6.6, -60, 11.4, 2)}z`;
};
const pane = (x: number, y: number, k: number): string => `M${n(x - 3.6 * k)} ${n(y - 75.4 * k)}h${n(7.2 * k)}v${n(8.4 * k)}h${n(-7.2 * k)}z`;

function firstLight(): string {
  // Folds and stripes both run up from the hem, out over the widest part, and in to the tie.
  const gather = (seed: number, w: number, at: readonly number[]): string => at.map((u, i) => {
    const k = w * (0.7 + 0.6 * wild(i + seed));
    const x = (v: number, side: number): number => 126 + u * v + side * k;
    return `M${run(x(50, -1), 104)}L${run(x(61, -1), 72)} ${run(x(52, -1), 42)} ${run(x(10, 0), 19)} ${run(x(52, 1), 42)} ${run(x(61, 1), 72)} ${run(x(50, 1), 104)}z`;
  }).join('');
  return ground(COLZA)
    + cut(HOT, rays(352, 64, 22, 34, 190, 7, 3, Math.PI, Math.PI * 2) + 'M324 66L328 50 339 40 354 37 369 42 377 52 380 66z')
    + cut(SEA, 'M-2 65L120 64 300 66 482 64V142H-2z')
    + cut(DEEP, rows(70, 116, 4, 11, (x, y, near, k) => (Math.abs(x - 352) < 40 + 40 * near || inside(x + 16, y, 126, 80, 74, 60) ? '' : nib(x, y, 22 + 26 * near, 1.6 + 2.6 * near + wild(k))), 60))
    + cut(HOT, rows(66, 116, 7, 5, (x, y, near) => (Math.abs(x - 352) > 22 + 60 * near ? '' : nib(x - 14, y, 18 + 20 * near, 2 + 3 * near)), 30))
    // The frames of the lantern, and the shelf that runs round under them.
    + cut(INK, 'M-2-2H482V9L300 11 -2 8zM16-2H28L26 142H14zM223-2H234L236 142H223zM418-2H430L433 142H420zM-2 114L140 111 330 114 482 111V142H-2z')
    + cut(MID, rows(118, 140, 3, 8, (x, y, _, k) => nib(x, y, 18 + 20 * wild(k), 2), 80))
    // The glass, bundled up, with its lowest rings still showing.
    + cut(INK, 'M63 82L64 58 74 36 92 22 110 14 104 1 117 5 128-3 137 5 149 0 143 14 162 22 179 36 189 58 190 82 181 104 184 142H68L72 104z')
    + cut(SEA, 'M76 98H177V106H76zM75 109H178V116H75zM74 119H179V127H74z')
    + cut(HOT, 'M112 109H128L126 116H110zM110 119H124L122 127H108zM154 99H161L160 106H152zM156 109H162L161 116H155z') + cut(INK, 'M72 100L98 125 109 98z')
    + cut(PAPER, 'M67 81L68 59 78 39 94 26 113 18H140L160 26 176 39 185 59 186 81 178 101 164 98 150 104 136 99 118 105 104 98 97 119 82 104 75 101zM109 6L118 10 128 3 136 10 144 5 139 14H114z')
    + slip(RED, gather(3, 1.6, [-0.86, -0.74, -0.4, -0.26, 0.08, 0.22, 0.56, 0.7, 0.93]), 0.6, 0)
    + cut(INK, gather(9, 1.3, [-0.58, -0.1, 0.4, 0.82]) + 'M111 13L127 16 142 13 143 19 127 22 110 19zM69 50L96 57 127 59 158 57 184 50 185 54 158 61 127 63 96 61 67 54zM66 80L94 87 127 90 160 87 187 79V84L160 91 127 94 94 91 67 85zM96 58L99 58 129 92 126 93zM127 60L130 60 97 90 94 89zM157 58L160 58 130 92 127 91zM128 60L131 60 163 89 160 90z')
    + cut(INK, 'M158 60L166 52 173 55 169 60 162 61 171 72 168 74 158 63 150 74 147 72z')
    // The can and the loaf.
    + cut(INK, 'M258 124L264 88 276 70 277 60 289 60 290 70 296 77 327 40 334 44 302 90 307 124z') + cut(INK, 'M274 86L249 82 245 112 264 117 268 110 251 107 254 89 272 93z')
    + slip(RED, 'M263 118L268 90 280 75H287L297 90 301 118z', 1, 0.6)
    + cut(HOT, 'M269 113L272 93 279 84 276 112z')
    + cut(INK, 'M322 125L317 108 324 92 340 80 362 76 384 80 400 92 407 108 402 125z')
    + slip(COLZA, 'M326 120L322 108 328 95 342 85 362 81 382 85 396 96 402 108 397 120z', 0.6, 0.6)
    + cut(INK, [336, 355, 374].map((x) => nib(x, 111, 27, 7, -1.02)).join('') + nib(334, 117, 30, 3) + nib(372, 117, 24, 2.6))
    + cut(HOT, [334, 353, 372].map((x) => nib(x, 109.4, 26, 5.4, -1.02)).join(''));
}

function twoClocks(): string {
  const calm = (x: number, y: number): boolean => inside(x, y, 196, 79, 156, 19);
  const dry = (x: number, y: number): boolean => calm(x, y) || y > 170 - (x - 320) * 0.7;
  return ground(PAPER)
    + cut(MID, 'M-2-2H482V16L410 22 356 16 300 27 226 20 170 30 96 22 40 30 -2 24z')
    + cut(DEEP, 'M-2-2H482V6L400 13 330 7 262 15 180 8 104 14 30 9 -2 14z')
    + cut(PAPER, rows(3, 30, 4, 21, (x, y, _, k) => nib(x, y, 30 + 40 * wild(k), 2.4), 84))
    + cut(SEA, 'M10 38L70 35 130 38 80 40zM180 42L250 38 330 41 250 44z')
    + cut(DEEP, 'M-2 52L90 50 240 52 482 50V142H-2z')
    + cut(SEA, choppy(54, 138, 8, 31, 50, dry))
    + cut(PAPER, choppy(52, 134, 8, 77, 62, dry))
    + cut(SEA, 'M46 80L64 72 112 69 178 65 246 63 306 66 340 71 334 79 300 85 262 90 190 94 118 92 70 87z')
    + cut(PAPER, 'M66 81L128 76 196 78 126 80zM206 70L262 67 326 72 264 72zM166 90L226 85 284 84 224 88z')
    + cut(NIGHT, 'M322 142L338 126 362 122 378 108 404 112 436 104 460 112 482 108V142z' + tower(424, 112, 1.1))
    + cut(DEEP, pane(424, 112, 1.1))
    + cut(PAPER, 'M416 108L419.4 47 421.6 47 421 107zM420.4 29H421.8V38H420.4z')
    + cut(MID, nib(352, 128, 24, 4, 0.5) + nib(384, 116, 22, 4, 0.8) + nib(440, 112, 28, 5, 0.9) + nib(400, 122, 26, 4, 0.7) + nib(462, 118, 24, 4, 0.8));
}

function blindSide(): string {
  const calm = (x: number, y: number): boolean => inside(x, y, 318, 66, 84, 18) || y > 54 && (x < 226 || x > 396);
  return ground(NIGHT)
    + cut(HOT, 'M430 3L439 5 445 11 446 18 441 25 433 28 425 26 433 22 437 16 436 9z')
    + cut(MID, rows(4, 27, 3, 51, (x, y, _, k) => (Math.abs(x - 416) < 44 ? '' : nib(x, y, 24 + 30 * wild(k), 1.8)), 90))
    + cut(DEEP, 'M-2 31L200 30 482 32V142H-2z')
    + cut(SEA, choppy(33, 130, 9, 61, 43, calm))
    + cut(SEA, 'M240 70L254 60 296 56 348 52 386 56 400 64 376 71 336 79 284 81z')
    + cut(HOT, 'M258 67L298 62 334 63 300 66zM322 73L352 67 384 63 356 70z')
    // The two heads the channel runs between, and the lamp that was put out.
    + cut(NIGHT, 'M-2 74L40 76 96 79 150 70 184 61 216 57 244 62 262 76 270 98 262 142H-2zM482 52L446 56 414 66 386 74 372 88 366 108 342 142H482z') + cut(NIGHT, tower(400, 74, 0.46))
    + cut(MID, Array.from({ length: 15 }, (_, i) => nib(404 + 20 * (i % 5), 80 + 24 * Math.floor(i / 5) + 8 * wild(i), 14 + 10 * wild(i + 4), 3, 2.1)).join('') + Array.from({ length: 9 }, (_, i) => nib(190 + 8 * i, 58 + 5 * wild(i) + i, 14 + 14 * wild(i + 4), 3, 0.9)).join(''))
    // The hill, and who is on it.
    + cut(INK, 'M-2 100L40 90 90 84 140 82 190 88 240 104 280 124 300 142H-2z')
    + cut(SEA, Array.from({ length: 24 }, (_, i) => nib(6 + i * 12, 99 - 16 * Math.sin((i * 12 + 60) / 122) + (i > 15 ? (i - 15) * 4 : 0) + 6 * wild(i), 8 + 5 * wild(i), 2.6, -1.9 + 0.5 * wild(i + 3))).join(''))
    + `<g transform="translate(20 18) scale(.82)">${cut(INK, 'M84 98L88 78 93 66 103 58 108 54 106 44 109 34 115 29 114 23 119 18 127 19 130 25 129 30 136 35 139 44 136 54 143 58 151 67 156 79 160 98z')
      + cut(PAPER, 'M89 95L92 79 97 68 106 61 122 57 139 61 147 69 152 80 156 94 122 101z')
      + slip(RED, 'M92 75L121 81 151 75 153 81 121 88 90 81zM88 88L122 95 154 88 156 92 122 99 86 93z', 0.6, 0.6)
      + cut(INK, 'M121 60L127 80 123 101 117 79zM108 66L102 95 98 96zM137 66L146 93 142 95zM109 60L122 65 137 60 123 70z')
      + cut(SEA, 'M124 20L128 21 128 26 126 24zM128 32L135 37 137 45 134 53 130 55 133 46z')}</g>`;
}

function yellowFields(): string {
  return ground(NIGHT)
    + cut(DEEP, 'M-2 80L200 78 482 80V142H-2z')
    + cut(SEA, choppy(98, 142, 4, 91, 46, (x) => x < 130))
    + cut(LAMP, rays(94, 33, 22, 12, 62, 4, 6, 0.5, 5.9))
    + cut(HOT, 'M94 30L482-12V112L94 37z')
    + cut(LAMP, Array.from({ length: 13 }, (_, i) => nib(486, i * 9 - 8, -130 - 180 * wild(i + 2), 4 + 3 * wild(i), 0.0011 * (i * 9 - 41))).join(''))
    + cut(MID, rows(80, 100, 4, 14, (x, y, near) => (x < 240 + near * 160 ? '' : nib(x, y, 26, 2.4)), 40))
    // The ship, over on her side.
    + `<g transform="translate(350 88) rotate(15)">${cut(NIGHT, 'M-66-15L-50-12 42-12 82-24 83-22 64-10 50 8-46 10-60 0zM-23-74H-20V-12H-24zM20-66H23V-12H19zM-58-54L-24-68V-65L-57-51zM-62-18L-24-20V-17L-62-15zM22-22L52-28V-25zM22-62L80-24 79-22z')}${slip(RED, 'M-56-50L-26-62-26-22-40-21-46-30-50-20-59-19zM18-58L-14-46-17-19-4-21 4-32 8-20 17-20zM27-54L70-24 40-18 32-26 26-22z')}</g>`
    + cut(NIGHT, 'M246 142L254 108 264 104 270 112 284 98 296 110 312 101 330 111 352 104 372 113 390 100 404 112 418 104 432 114 448 106 470 118 482 112V142z')
    + cut(PAPER, 'M240 112L256 105 252 112zM272 111L286 95 296 107 285 102zM318 104L330 108 346 102 331 113zM376 111L391 97 402 108 390 104zM420 108L432 111 446 104 434 117z')
    // The boats going out to her.
    + [[236, 95, 0.72], [186, 119, 1.25]].map(([x = 0, y = 0, k = 1]) => `<g transform="translate(${x} ${y}) scale(${k})">${cut(NIGHT, 'M-31-11L31-12 19 8H-17zM-12-5L-13-13-9-17-11-21-8-25-4-23-4-18 1-10 0-5zM6-5L5-13 8-17 6-22 10-25 14-22 14-17 18-11 17-5z')}${cut(HOT, 'M-27-8L-12-5 12-5 27-9 17 4-15 5zM-4-23L-4-18 1-10-3-14-6-18zM14-22L14-17 18-11 13-14 12-18z')}${cut(NIGHT, 'M-5-13L-17 6-15 7-3-12zM13-13L2 6 4 7 15-12z')}${cut(HOT, 'M-17 6L-24 12-21 14-15 7zM2 6L-5 12-2 14 4 7z')}</g>`).join('')
    // The shore, and its fields.
    + cut(NIGHT, 'M-2 84L40 78 84 80 112 84 134 94 146 106 130 118 140 128 120 142H-2z' + tower(94, 97, 0.85))
    + cut(HOT, pane(94, 97, 0.85))
    + cut(COLZA, 'M-2 92L30 86 72 85 40 91 -2 98zM-2 104L44 94 92 88 60 98 -2 112zM-2 118L56 102 108 90 78 106 -2 128zM8 134L74 111 118 95 96 116 40 140z')
    + cut(PAPER, 'M88 94L91 47H98L101 94zM86 40H102V43H86z') + slip(RED, 'M90 62L91 53H97L98 60zM89 82L90 73 98 71 99 80z', 0.6, 0) + cut(NIGHT, 'M96 47H99L102 94H97z');
}

function steppingStones(): string {
  const calm = (x: number, y: number): boolean => inside(x, y, 322, 78, 112, 24) || inside(x, y, 160, 108, 66, 22);
  const stone = (x: number, y: number, k: number): string => `M${n(x - 34 * k)} ${n(y + 13 * k)}L${n(x - 26 * k)} ${n(y + 2 * k)} ${n(x - 10 * k)} ${n(y - 3 * k)} ${n(x + 12 * k)} ${n(y - 2 * k)} ${n(x + 24 * k)} ${n(y + 4 * k)} ${n(x + 35 * k)} ${n(y + 13 * k)}z`;
  const far = stone(92, 69, 0.56) + tower(92, 68, 0.52);
  const near = stone(430, 126, 1.6) + tower(432, 124, 1.25);
  return ground(NIGHT)
    // The two that are out stand black against what the third one throws.
    + cut(DEEP, 'M306 52L-2 54V24L120 26-2-2 40-6 170 2 150-8H470L450 4 482 4V54z')
    + cut(MID, 'M306 52L22 47 176 36 46 12 204 18 130-14 246-2 262-22H350L364-4 452-16 404 10 484 22 410 28 484 47z')
    + cut(LAMP, rays(306, 22, 30, 13, 78, 5.4, 2))
    + cut(DEEP, 'M-2 48L160 46 482 48V142H-2z')
    + cut(NIGHT, 'M-2 49V39L22 41 40 46 62 49zM146 48L170 43 204 45 224 48zM386 49L402 45 420 49z')
    + cut(SEA, choppy(50, 140, 8, 131, 46, calm))
    + cut(SEA, 'M212 80L226 69 262 62 312 57 368 59 414 64 432 73 416 84 380 94 326 101 268 99 230 91z')
    + cut(PAPER, 'M232 82L262 77 286 79 260 81zM340 68L376 64 408 69 374 70zM334 95L364 88 396 85 366 92z')
    + cut(LAMP, nib(284, 82, 46, 5) + nib(292, 88, 32, 4.6) + nib(284, 94, 40, 4)) + cut(HOT, nib(294, 82.4, 26, 3) + nib(298, 88.4, 18, 2.6))
    + slip(LAMP, far, 1.4, 0) + slip(LAMP, near, -2.2, 0)
    + cut(NIGHT, stone(306, 70, 0.62) + tower(306, 69, 0.66) + far + near)
    + cut(HOT, 'M301 17H311L312 26H300z')
    + cut(DEEP, pane(432, 124, 1.25) + pane(92, 68, 0.52))
    + cut(MID, nib(404, 130, 20, 4, 0.5) + nib(440, 130, 26, 4, 0.4))
    // The boat, going from one of them to the next, and the rower with her face to the light.
    + `<g transform="translate(166 109) scale(1.2)">${cut(NIGHT, 'M-52-12L-30-5H28L50-13 36 9 24 15H-30L-42 8zM-17-3L-17-15-9-27-1-31-3-38 1-44 8-45 14-40 13-32 8-28 12-22 23-18 21-13 8-15 7-3z')}${cut(PAPER, 'M-44-6L-30-2H28L43-7 32 6 22 10H-28L-37 6z')}${cut(NIGHT, 'M-40 1L-28 4H24L37 0 33 4 23 7H-28z')}${slip(RED, 'M-13-5L-13-14-6-24 1-26 5-20 3-5z', 0.5, 0)}${cut(LAMP, 'M9-44L14-40 13-32 10-30 11-38zM7-27L12-22 23-18 22-16 11-18z')}${cut(NIGHT, 'M20-18L23-14-29 17-32 13z')}${cut(HOT, 'M21-17L22-15-28 15-30 14zM-28 11L-26 17-42 25-47 21z')}</g>`;
}

function haar(): string {
  const buoy = (x: number, y: number, k: number, fill: string): string => `<g transform="translate(${x} ${y}) scale(${k})">${cut(fill, 'M-22-2L-17-10 17-10 22-2 15 8-14 8zM-15-9L-7-47-3-47-10-9zM10-9L3-47 7-47 15-9zM-10-45L-6-51-2-52 0-60 2-52 6-51 10-45z') + cut(fill, 'M-11-34H11V-31H-11zM-8-15L-6-20-4-29 0-32 4-29 6-20 8-15zM-1.6-16H1.6V-11H-1.6z')}</g>`;
  const bank = (y: number, ...at: number[]): string => at.map((x, i) => nib(x, y + 5 * i, 190 + 150 * wild(y + i), 4 + 5 * wild(y * 3 + i))).join('');
  return ground(SEA)
    + cut(PAPER, bank(4, 210, 330, 120) + bank(27, 300, 130, 390) + bank(49, 360, 180) + bank(64, 250))
    + buoy(424, 76, 0.72, MID)
    + cut(PAPER, bank(73, 380, 130))
    + buoy(340, 92, 0.95, DEEP)
    + cut(MID, 'M402 85L424 83 446 85 424 87z') + cut(DEEP, 'M312 102L340 99 370 102 340 105zM322 109L340 108 360 110 340 112z')
    + cut(PAPER, bank(99, 270, 120))
    + buoy(228, 118, 1.6, INK)
    + cut(INK, 'M178 134L228 129 280 134 228 138z')
    + cut(INK, 'M-2 142V126L8 122 22-2H92L108 122 130 126 138 142z')
    + cut(PAPER, 'M27 40L90 38 98 88 23 91z')
    + slip(RED, 'M27 44L89 42 96 84 24 87z', 1, 0)
    + cut(PAPER, 'M50 122L51 103 58 96 66 103 67 122z') + cut(INK, 'M53 122L54 105 58 100 63 105 64 122z')
    + cut(PAPER, 'M4 128L120 129 118 131 4 131zM-2 135L130 136 128 138-2 138z')
    // Fog is the same block as the air: it eats the tower from the top down.
    + cut(SEA, 'M-2-2H130V14L104 18 80 14 52 20 20 15-2 18z' + [22, 29, 36, 43, 51, 60, 70].map((y, i) => nib(i % 2 ? -14 : 128, y, 128 - 11 * i, 7.4 - 0.9 * i, i % 2 ? 0 : Math.PI)).join(''))
    + cut(PAPER, nib(-30, 12, 230, 6) + nib(150, 26, -190, 4) + nib(-20, 47, 130, 3.4) + nib(160, 113, 170, 4) + nib(420, 128, 120, 5) + nib(300, 122, 110, 4));
}

function oldStation(): string {
  const calm = (x: number, y: number): boolean => inside(x, y, 100, 107, 116, 23) || x > 262 && y > 70;
  const near = tower(312, 110, 1.12);
  return ground(DEEP)
    + cut(PAPER, Array.from({ length: 16 }, (_, i) => (Math.abs(470 * wild(i + 60) - 306) < 66 ? '' : nib(470 * wild(i + 60), 4 + 44 * wild(i + 80), 4, 1.6, 0.6))).join(''))
    + cut(NIGHT, 'M-2 64L200 62 482 64V142H-2z')
    + cut(MID, choppy(66, 142, 8, 231, 44, calm))
    + cut(LAMP, rays(312, 31, 30, 13, 56, 5, 4))
    + cut(NIGHT, 'M482 66L440 65 396 72 356 84 300 98 262 108 250 118 270 126 262 142H482z' + tower(382, 82, 0.7) + tower(428, 70, 0.46) + tower(458, 66, 0.3))
    + cut(SEA, 'M-4 107L28 95 98 89 168 94 208 106 172 120 100 127 28 121z')
    + cut(PAPER, 'M248 119L262 107 298 98 356 83 396 71 440 65 390 75 350 88 300 102 270 110z') + cut(MID, 'M256 132L274 126 266 136zM252 124L266 119 258 128z')
    + cut(HOT, 'M308 27L42 98 34 105 58 112 104 114 146 110 308 35z')
    + cut(LAMP, Array.from({ length: 9 }, (_, i) => { const u = (i + 0.5) / 9; const at = (r: number, o: number): string => run(308 - (258 - 100 * u) * r, 28 + 7 * u + (71 + 5 * u) * r + o); return `M${at(0.1 + 0.35 * wild(i + 4), 0)}L${at(0.8, -1.5)} ${at(0.9 + 0.12 * wild(i), 0)} ${at(0.76, 1.6)}z`; }).join(''))
    + cut(NIGHT, near) + cut(PAPER, 'M302 109L306 46H317L322 109z')
    + slip(RED, 'M304 62L305 50H317L318 60zM302 86L303 72 319 70 320 83zM301 107L302 97 321 94 322 107z', 0.6, 0)
    + cut(NIGHT, Array.from({ length: 10 }, (_, i) => `M324 ${47 + i * 6}V${52 + i * 6}L${run(317 - 4 * wild(i), 50 + i * 6)}z`).join(''))
    + cut(HOT, pane(312, 110, 1.12))
    + cut(MID, Array.from({ length: 14 }, (_, i) => nib(276 + 190 * wild(i + 7), 116 + 20 * wild(i * 3), 16 + 16 * wild(i), 3.4, 0.5 + 0.4 * wild(i))).join(''));
}

function shiftingBar(): string {
  const pole = (x: number, y: number, h: number, lean: number): string => {
    const [w, u, v] = [h * 0.035 + 0.6, x + lean * h, y - h];
    return `M${run(x - w, y)}L${run(u - w * 0.8, v)} ${run(u + w * 0.8, v)} ${run(x + w, y)}zM${run(u - w, v + h * 0.12)}L${run(u - h * 0.15, v - h * 0.1)} ${run(u - h * 0.06, v - h * 0.04)} ${run(u - h * 0.03, v - h * 0.17)} ${run(u + h * 0.03, v - h * 0.05)} ${run(u + h * 0.1, v - h * 0.14)} ${run(u + w, v + h * 0.12)}z`;
  };
  // Water left standing under each pole.
  const foot = (x: number, y: number, w: number): string => nib(x - w, y, w * 2.4, w * 0.24);
  return ground(PAPER)
    + cut(MID, 'M-2-2H482V30L420 36 350 30 280 38 200 31 120 39 60 33 -2 38z')
    + cut(DEEP, 'M-2-2H482V18L400 25 320 16 240 26 150 18 70 27 -2 20z')
    + cut(SEA, rows(4, 40, 4, 251, (x, y, _, k) => nib(x, y, 40 + 50 * wild(k), 2.6), 100))
    + cut(INK, 'M-2 48L90 45 170 48 260 47 350 44 482 47V51L240 51 -2 53z')
    // Water between the banks, and the dark side of each bank.
    + cut(INK, 'M56 74L150 81 290 81 392 85 424 95 400 94 290 90 140 90 66 82zM482 114L382 124 300 142H330L396 129 482 119zM142 52L262 55 334 60 260 59zM356 57L424 63 350 73 230 73 350 70 400 64zM-2 100L70 102 182 104 344 107 180 110 70 109-2 111z')
    + cut(SEA, 'M-2 55L140 54 260 57 330 60 280 64 160 62 -2 64zM482 55L400 54 360 58 420 65 350 73 230 73 110 70 60 76 150 85 290 85 390 89 420 97 340 107 180 105 70 104 -2 106V142H306L384 128 482 118V84L440 76 482 70z')
    + cut(MID, 'M60 76L150 85 290 85 390 89 420 97 400 95 290 92 140 92 70 82zM-2 106L70 104 180 105 340 107 200 112 80 112 -2 116z')
    + cut(PAPER, 'M120 130L190 126 268 129 190 132zM330 100L386 101 340 104zM160 77L240 76 290 78 230 80zM440 102L482 99V102z')
    + cut(MID, rows(94, 103, 2, 41, (x, y, _, k) => (x > 50 && x < 340 ? nib(x, y, 18 + 16 * wild(k), 1.8) : ''), 60) + nib(400, 134, 60, 3, -0.12) + nib(350, 138, 50, 3, -0.1) + nib(430, 126, 50, 2.4, -0.1))
    + cut(DEEP, foot(446, 112, 18) + foot(368, 84, 11) + foot(300, 74, 8) + foot(350, 63, 5))
    + cut(INK, pole(446, 112, 74, -0.17) + pole(368, 84, 48, 0.22) + pole(300, 74, 34, -0.26) + pole(350, 63, 22, 0.16) + pole(266, 60, 16, -0.12))
    + `<g transform="translate(200 112) scale(1.35)">${cut(INK, 'M-31-10L-16-7 14-7 31-12 20 4H-22zM-9-6L-11-19-9-27-4-31-4-33-10-34-9-37-5-37-3-43 4-43 6-37 11-36 10-33 5-33 5-31 9-27 11-18 9-6z')}${slip(RED, 'M-7-8L-8-19-6-25-1-29H3L7-25 8-18 7-8z', 0.5, 0)}${cut(INK, 'M0-23L1.4-23 2-8-1.6-8z')}${cut(INK, 'M-12-53L-9.6-53-25 14-28 13z')}${cut(INK, 'M-6-28L-20-23-21-18-7-18z')}${cut(DEEP, 'M-30 7L-10 5 26 7-6 9z')}</g>`
    // The dune it is all watched from.
    + cut(NIGHT, 'M-2 84L20 88 44 98 72 118 96 126 118 142H-2z')
    + cut(NIGHT, Array.from({ length: 16 }, (_, i) => nib(i * 6, 92 + i * 2.4 + (i > 8 ? 4 : 0), 16 + 14 * wild(i), 3.4, -1.4 + 0.7 * wild(i + 4))).join(''))
    + cut(COLZA, Array.from({ length: 12 }, (_, i) => nib(4 + 80 * wild(i + 5), 134 - 4 * wild(i), 14 + 12 * wild(i), 3, -1.5 + 0.6 * wild(i + 9))).join(''));
}

function equinox(): string {
  return ground(PAPER)
    + cut(COLZA, 'M-2 46L120 40 300 44 482 38V66H-2z')
    + cut(HOT, 'M220 60L300 50 482 46V62z')
    + cut(MID, 'M-2-2H482V10L430 24 360 20 300 34 220 26 130 42 60 36 -2 46z')
    + cut(DEEP, 'M-2-2H440L390 12 300 14 250 25 170 20 100 32 40 26 -2 34z')
    + cut(PAPER, Array.from({ length: 22 }, (_, i) => nib(480 * wild(i + 3), 2 + 34 * wild(i * 5), 40 + 50 * wild(i), 3, -0.16)).join(''))
    + cut(MID, 'M-2 62L70 58 130 63 210 57 280 62 360 56 420 61 482 57V142H-2z')
    + cut(PAPER, choppy(66, 84, 3, 261, 50))
    + cut(DEEP, 'M-2 90L50 80 120 78 180 88 250 98 330 92 390 78 440 74 482 80V142H-2z')
    + cut(NIGHT, 'M-2 88L20 80 44 84 60 72 88 74 104 84 124 88 142 102 100 108 -2 112z' + tower(74, 78, 0.86))
    + cut(DEEP, pane(74, 78, 0.86))
    + cut(COLZA, 'M78.6 76L77.4 28 79.4 28 81.6 76z')
    + `<g transform="translate(296 101) rotate(-6) scale(1.3)">${cut(PAPER, 'M-64-12L-46-11 52-11 72-19 52 14H-48z')}${cut(INK, 'M-61-10L-46-8H52L68-16 50 14H-46zM-46-8V-23L-41-26V-31H-34V-26L-28-22-22-26V-31H-15V-26L-10-23V-8zM-34-24V-37L-29-40V-45H-22V-40L-17-37V-24zM36-8V-24L41-28V-32H49V-28L55-24V-9zM5-8L4-22 8-30 9-33 3-35 4-38 8-39 11-46 19-46 22-39 27-37 26-34 21-33 21-30 28-23 31-8z')}${cut(INK, 'M10-31L-11-21-14-16-9-13 12-18z')}${cut(RED, 'M-43-9V-21L-38-24H-35L-30-21V-9zM-26-9V-21L-21-24H-18L-13-21V-9zM-31-26V-35L-27-38H-24L-20-35V-26zM39-9V-22L43-25H47L52-22V-10z')}${cut(HOT, 'M-41-11V-20L-38-22V-11zM-24-11V-20L-21-22V-11zM-29-27V-34L-26-36V-27zM41-11V-21L44-23V-11zM18-44L21-38 25-36 20-37zM20-29L26-22 29-10 24-20z')}${`<path fill="${COLZA}" stroke="${INK}" stroke-width="3" paint-order="stroke" d="M-15-20L-13-22 31 11 45 14 53 22 45 26 32 19 29 13z"/>`}</g>`
    + cut(DEEP, 'M170 142L190 118 230 104 290 109 344 103 400 88 450 92 482 104V142z')
    + cut(NIGHT, 'M-2 116L60 108 130 112 200 128 270 130 350 118 420 108 482 118V142H-2z')
    + cut(PAPER, 'M192 118L230 103 290 108 344 102 400 88 346 107 290 113 234 110zM20 113L62 108 128 112 180 124 126 117 62 113zM330 121L420 108 470 116 420 113zM56 80L20 86-2 96 22 92zM104 88L142 104 176 108 140 110z')
    + cut(SEA, rows(118, 142, 3, 281, (x, y, _, k) => nib(x, y + 6, 26 + 20 * wild(k), 3, wild(k) * 0.4 - 0.2), 70));
}

function longGallery(): string {
  const calm = (x: number, y: number): boolean => inside(x, y, 332, 113, 132, 21) || y < 92 && x > 346;
  /** Strokes along a beam, between where it leaves (a to b) and where it falls (c to d). */
  const along = (count: number, seed: number, w: number, [ax, ay, bx, by, cx, cy, dx, dy]: readonly [number, number, number, number, number, number, number, number]): string =>
    Array.from({ length: count }, (_, i) => {
      const u = (i + 0.5) / count;
      const [x, y, p, q] = [ax + (bx - ax) * u, ay + (by - ay) * u, cx + (dx - cx) * u, cy + (dy - cy) * u];
      const k = 0.08 + 0.42 * wild(i + seed);
      return nib(x + (p - x) * k, y + (q - y) * k, Math.hypot(p - x, q - y) * (0.36 + 0.2 * wild(i * 3 + seed)), w, Math.atan2(q - y, p - x));
    }).join('');
  return ground(DEEP)
    + cut(MID, Array.from({ length: 11 }, (_, i) => nib(150 + 190 * wild(i), 2 + 24 * wild(i * 5), 40 + 40 * wild(i), 2.6, -0.05)).join(''))
    // The far cliff shuts the reach off; what is round the corner of the near one can only be guessed at.
    + cut(NIGHT, 'M130 80L142 52 158 44 170 28 190 32 206 16 232 22 250 8 276 14 300 6 330 16 346 40 372 60 372 82z')
    + cut(MID, Array.from({ length: 16 }, (_, i) => nib(152 + 196 * wild(i + 9), 34 + 28 * wild(i * 3), 8 + 12 * wild(i + 4), 2.6, 1.35 + 0.3 * wild(i))).join(''))
    + cut(SEA, choppy(82, 140, 6, 41, 44, calm))
    + cut(LAMP, rays(366, 34, 26, 8, 46, 4.6, 6))
    + cut(NIGHT, 'M482-2H384L374 8 362 14 366 28 356 40 362 56 350 70 356 82 340 91 376 96 424 93 482 102z')
    + cut(MID, Array.from({ length: 18 }, (_, i) => nib(376 + 100 * wild(i), 6 + 66 * wild(i * 3), 12 + 14 * wild(i + 4), 3.6, 1.4 + 0.3 * wild(i))).join(''))
    + cut(SEA, 'M206 114L236 102 296 95 352 93 416 98 456 109 434 122 374 131 300 132 236 125z')
    + cut(PAPER, 'M360 125L398 119 440 108 416 120 382 127zM250 121L292 127 336 127 296 129zM408 101L438 107 428 109z')
    + cut(COLZA, 'M362 30L112 20 110 84 360 42z') + cut(LAMP, along(6, 3, 4.4, [362, 31, 361, 41, 122, 20, 122, 80]))
    + cut(HOT, 'M118 24L390 96 402 102 396 110 372 117 336 121 298 121 262 118 116 92z') + cut(LAMP, along(8, 12, 5, [120, 28, 118, 90, 392, 99, 280, 119]))
    // The ledge, and the glass wedged up on it.
    + cut(NIGHT, 'M-2-2H56L50 16 30 32 36 58 18 94 60 98 120 96 172 100 186 107 164 116 156 142H-2z')
    + cut(COLZA, 'M128 98L172 100 187 107 170 104 146 102z')
    + cut(INK, 'M66 98L72 52 73 18 86 5 110 1 132 14 138 40 134 73 127 98z')
    + slip(RED, 'M74 94L78 52 79 21 90 10 109 7 127 18 132 40 128 72 122 93z', 0.8, 0.4)
    + cut(HOT, 'M84 86L87 53 88 25 96 18 109 15 120 23 123 41 120 70 115 86z') + cut(SEA, 'M88 62L112 17 117 20 88 74zM90 80L118 32 119 38 98 80z')
    + cut(INK, 'M48 108L52 96 64 91 78 97 84 108zM112 107L117 97 130 94 142 100 146 108z') + cut(SEA, 'M54 104L57 97 65 94 72 99 62 100zM118 104L121 99 130 97 136 101 126 101z')
    // What was left of the soup.
    + cut(PAPER, 'M20 101L44 101 41 113 24 113z') + cut(RED, 'M22 104H43L42 107H23z') + cut(PAPER, 'M36 101L48 86 50 88 40 101z')
    + cut(MID, Array.from({ length: 13 }, (_, i) => nib(2 + 140 * wild(i), 116 + 14 * wild(i * 3), 14 + 14 * wild(i), 3.4, 0.6)).join('') + Array.from({ length: 8 }, (_, i) => nib(4 + 26 * wild(i), 4 + 9 * i, 12 + 8 * wild(i), 3, 1.4)).join(''));
}

function oxbow(): string {
  const [cx, cy, rx, ry] = [212, 104, 158, 30];
  /** Where the current goes that would have passed at y: it parts, and closes again behind. */
  const bent = (x: number, y: number): number => cy + Math.sign(y - cy) * Math.hypot(y - cy, ry / (1 + ((x - cx) / rx) ** 4));
  const race = (count: number, seed: number, w: number): string => rows(57, 140, count, seed, (x, y, near, k) => {
    const long = (30 + 44 * near) * (0.7 + 0.7 * wild(k + 2));
    const from = bent(x, y);
    return Math.abs(from - cy) < ry * 0.8 && Math.abs((x + long / 2 - cx) / rx) < 1.1 ? '' : nib(x, from, long, w * (0.7 + near), Math.atan2(bent(x + long, y) - from, long));
  }, 66);
  /** Another rock, out in the run of it, with the water broken white against its side. */
  const maid = (x: number, y: number, k: number): string => cut(NIGHT, `M${run(x - 24 * k, y + 6 * k)}L${run(x - 15 * k, y - 8 * k)} ${run(x - 2 * k, y - 15 * k)} ${run(x + 10 * k, y - 9 * k)} ${run(x + 25 * k, y + 6 * k)}z`)
    + cut(PAPER, `M${run(x - 36 * k, y + 5 * k)}L${run(x - 25 * k, y - 3 * k)} ${run(x - 21 * k, y + 2 * k)} ${run(x - 14 * k, y - 2 * k)} ${run(x - 8 * k, y + 4 * k)} ${run(x + 12 * k, y + 5 * k)} ${run(x + 56 * k, y + 12 * k)} ${run(x + 10 * k, y + 9 * k)} ${run(x - 20 * k, y + 8 * k)}z`);
  return ground(DEEP)
    + cut(MID, Array.from({ length: 16 }, (_, i) => nib(170 + 260 * wild(i), 4 + 40 * wild(i * 5), 50 + 50 * wild(i + 3), 2.8)).join('') + 'M-2 50L90 46 180 49 260 44 330 45V56H-2z')
    + cut(NIGHT, 'M290 57L304 44 320 31 342 21 370 15 402 15 432 23 456 34 482 41V60H290z')
    + cut(MID, Array.from({ length: 18 }, (_, i) => { const x = 322 + 150 * wild(i + 3); return nib(x, 27 + 17 * wild(i * 3), 9 + 8 * wild(i), 3, x < 370 ? 2.2 : 0.9); }).join(''))
    + cut(DEEP, 'M-2 55L200 53 482 55V142H-2z')
    + cut(NIGHT, race(6, 11, 6) + nib(-20, 101, 66, 4.6) + nib(8, 117, 62, 5, 0.18))
    + cut(SEA, race(7, 41, 3.2) + nib(-6, 90, 52, 4, -0.12) + nib(-14, 109, 60, 4.4, 0.08))
    + cut(PAPER, race(4, 77, 2.4) + nib(2, 99, 36, 3, -0.04))
    + maid(424, 98, 1) + maid(378, 72, 0.6)
    + cut(LAMP, rays(132, 37, 24, 14, 56, 5, 6))
    + cut(SEA, 'M54 104L78 90 132 80 208 75 286 78 340 88 370 101 348 116 290 128 210 134 128 129 74 118z')
    + cut(PAPER, 'M284 90L318 89 346 96 312 95zM282 121L322 112 352 104 318 118zM150 128L200 126 236 129 194 131z')
    + cut(LAMP, nib(86, 104, 48, 5) + nib(96, 111, 40, 4.6) + nib(88, 118, 46, 4)) + cut(HOT, nib(98, 104.4, 28, 3) + nib(106, 111.4, 20, 2.6))
    // The rock she sits on, with the light along its near edge.
    + cut(NIGHT, 'M130 119L143 105 156 107 176 92 236 92 254 91 262 99 276 101 296 119 252 124 176 124z')
    + cut(COLZA, 'M135 117L144 107.5 156 109.5 170 101 160 113 146 112z') + cut(MID, 'M254 95L260 101 273 104 266 107 254 103zM216 112L236 106 246 113 230 116zM180 110L196 114 184 119z')
    + `<g transform="translate(200 82) rotate(-7) scale(1.25)">${cut(NIGHT, 'M-64-21L-58-29-20-23 20-23 48-29 70-39 66-15 51 5 28 16-32 16-54 10z')}${cut(COLZA, 'M-56-22L-20-20 20-20 47-26 62-33 46-23 14-16-31-15z')}${cut(NIGHT, 'M-36-21H-28L-26-13H-38zM0-22H8L12-14H2zM30-26L38-27 44-18 36-16z')}${cut(PAPER, 'M-57-15L-31-9 14-9 45-15 63-26 58-12 45 3 26 11-31 11-50 6z')}${cut(NIGHT, 'M-55-8L-31-2 15-2 60-14 58-10 16 1-31 1-54-4zM-52 0L-31 5 20 5 50-3 47 0 20 7.6-31 7.6-51 3z')}${cut(NIGHT, 'M-57-20H-52V-33H-57zM-64-32H-45V-37H-64z')}${cut(HOT, 'M-60-37H-49V-48H-60z')}${cut(NIGHT, 'M-62-36L-61-49H-58.5V-36zM-48-36L-48-49H-51V-36zM-66-48L-58-56V-59H-51V-56L-43-48z')}${cut(RED, 'M-61-49.5L-56-54H-53L-48-49.5z')}</g>`;
}

export const LEAVES: Readonly<Record<StampId, string>> = {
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
