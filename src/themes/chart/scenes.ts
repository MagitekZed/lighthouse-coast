// What is met between two coasts of a run: engravings, 800 by 240, for the head of the sheet that asks about it.
import type { StopId } from '../../game/stops';
import { at, C, disc, hatch, pen, plate, rows, shape, turned, wash, wild } from './stamps';

const ALL = 'M0 0H800V240H0Z';
/** Cloth, mist and timber by night, and timber in lamplight. */
const N = { cloth: '#a9c0c0', dim: '#7f9da0', mist: '#2b5562', wood: '#33434c', lit: '#7a6a45', grain: '#b38a12' } as const;
/** Lamplight on the air: strokes round it, longer and shorter, over so much of a circle from the top. */
const rays = (x: number, y: number, r0: number, r1: number, n: number, seed = 0, share = 1): string => Array.from({ length: n }, (_, i) => {
  const a = -1.571 + ((i + 0.5) / n - 0.5) * 6.283 * share;
  const r = r0 + (r1 - r0) * (i % 2 ? 0.3 + 0.2 * wild(i + seed) : 0.6 + 0.4 * wild(i + seed));
  return `M${at(x + Math.cos(a) * r0)} ${at(y + Math.sin(a) * r0)}L${at(x + Math.cos(a) * r)} ${at(y + Math.sin(a) * r)}`;
}).join('');
/** A ship's lantern, hung from x, y. */
const lantern = (x: number, y: number, k = 1): string => turned(`translate(${x} ${y})scale(${k})`,
  pen('M0 0v5M-5 10a5 5 0 0 1 10 0', 1.6, C.land), shape('M-8 13h16l2 20h-20Z', C.warm, 1.6), shape('M-9 13l5-5h8l5 5ZM-11 33h22v4h-22Z', C.land, 1.2), wash('M0 18c5 6 4 12 0 13c-4-1-5-7 0-13Z', C.colza));
/** Rules across the sky. */
const sky = (y0: number, y1: number, n: number, seed: number): string =>
  Array.from({ length: n }, (_, i) => `M0 ${at(y0 + (y1 - y0) * ((i + 0.5) / n))}H${at(150 + 500 * wild(i + seed))}m${at(12 + 40 * wild(i * 3 + seed))} 0H800`).join('');
/** Grains along a line, `gap` apart. */
const grains = (d: string, w: number, gap: number): string => `<path d="${d}" stroke="${N.grain}" stroke-width="${w}" stroke-dasharray="0 ${gap}"/>`;
const over = (y: number): string => `matrix(1 0 0-1 0 ${y * 2})`;

const MOON = 'M626.6 27.3A20 20 0 1 0 651.6 57.5A20 20 0 0 1 626.6 27.3Z';
const FAR = 'M0 96V90L40 86 90 88 140 92 210 96ZM800 96V84L760 82 720 88 660 91 640 96Z';
const HULL = 'M130 122Q330 178 576 104C560 146 536 176 512 194H192C162 176 142 150 130 122Z';

/** The Rich Ship's masts: on each, two yards with their sails half drawn up under them. */
const masts = (...where: readonly (readonly [x: number, foot: number, half: number, down: number])[]): string => {
  const sails = where.flatMap(([x, , w, d]) => [[x, d - 6, w * 0.8, 24], [x, d + 42, w, 26]] as const);
  const poles = where.map(([x, foot]) => `M${x} ${foot}V-4`).join('');
  const yards = sails.map(([x, y, w]) => `M${at(x - w - 7)} ${y}h${at(w * 2 + 14)}`).join('');
  return pen(poles, 8) + pen(poles, 4.5, C.hill)
    + shape(sails.map(([x, y, w, h]) => `M${at(x - w)} ${y}h${at(w * 2)}c5 10 2 17-2 ${h}${`q${at(-w / 3)} 11 ${at(-w * 0.64)} 0`.repeat(3)}c-6-7-1-14 0-${h}Z`).join(''), N.dim, 1.3)
    + pen(sails.map(([x, y, w, h], i) => [-1, 1].map((k) => `M${at(x + (k * w) / 3)} ${y + h - 1}q${2 - k * 3}-12 ${1 - k}-${h - 5}`).join('') + (i % 2 ? hatch([x + w * 0.5, y + 4, x + w, y + 4, x + w, y + h, x + w * 0.5, y + h], 0, 5, 0.5) : '')).join(''), 0.9)
    + pen(yards, 5) + pen(yards, 2.4, C.hill);
};

/** A row of her stern windows, all alight. */
const lit = (y0: number, y1: number, x0: number, x1: number, n: number): string => {
  const w = (x1 - x0) / n;
  const each = (f: (x: number) => string): string => Array.from({ length: n }, (_, i) => f(x0 + w * i + 3.5)).join('');
  const [g, h] = [w - 7, y1 - y0];
  return shape(each((x) => `M${at(x)} ${y1}v${5 - h}q${at(g / 2)}-9 ${at(g)} 0v${h - 5}Z`), C.warm, 1.6)
    + pen(each((x) => `M${at(x + g / 2)} ${y0 + 2}v${h - 3}M${at(x + 1)} ${at(y0 + h * 0.6)}h${at(g - 2)}`), 1.2, C.hill);
};
/** The three great lanterns on her rail. */
const poop = (...where: readonly (readonly [number, number])[]): string => {
  const each = (d: string): string => where.map(([x, y]) => `M${x} ${y}${d}`).join('');
  return pen(each('v-7'), 3, C.hill) + shape(each('m-5-7h10l3-16h-16Z'), C.warm, 1.5) + wash(each('m-10-22h20l-7-7h-6ZM').replaceAll('ZM', 'Z'), C.colza) + pen(each('m0-9v-8'), 2.4, C.colza);
};

const PORTS = [[426, 174, 20], [470, 173, 18], [512, 173, 17], [552, 172, 15], [590, 172, 14], [626, 171, 12], [660, 171, 10]] as const;

/** A ship lying to her anchor, all her sails rolled up along their yards; her cable leads away from us to the left. */
const moored = (x: number, y: number, k: number, near: boolean): string => {
  const [hull, cloth] = near ? [C.soft, N.cloth] : [N.mist, '#1b4350'];
  const yards = [[-62, -78, 34], [-62, -116, 25], [2, -86, 40], [2, -130, 29], [66, -80, 32], [66, -114, 23]] as const;
  const each = (f: (x: number, y: number, w: number) => string): string => yards.map(([a, b, w]) => f(a, b, w)).join('');
  const rig = 'M-62-20V-142M2-16V-162M66-20V-138M-116-36L-172-62';
  return turned(`translate(${x} ${y})scale(${k})`,
    pen('M-172-62L-62-138M-118-36L-62-104M-62-140L2-104M2-160L66-104M66-136L120-46M2-160L-40-20M2-160L44-20M66-136L96-26M66-136L38-20M-62-140L-90-26M-62-140L-34-20', 1.1 / k, near ? C.nLine : N.mist),
    pen(rig, near ? 7 : 5, near ? C.ink : hull), near ? pen(rig, 3.8, C.hill) : '',
    pen(each((a, b, w) => `M${a - w - 5} ${b}h${w * 2 + 10}`), 4.4, near ? C.ink : hull), near ? pen(each((a, b, w) => `M${a - w - 5} ${b}h${w * 2 + 10}`), 2, C.hill) : '',
    shape(each((a, b, w) => `M${a - w} ${b + 1}h${w * 2}q3 6-3 8${`q${at(-w / 3 + 1)} 6 ${at(-w * 0.667 + 2)} 0`.repeat(3)}q-6-2-3-8Z`), cloth, near ? 1.5 : 2.4, near ? C.ink : hull),
    near ? pen(each((a, b, w) => [-0.66, -0.33, 0, 0.33, 0.66].map((t) => `M${at(a + w * t)} ${b - 2}l-1.5 12`).join('')), 1.2, C.soft) : '',
    shape('M-124-40C-70-22 60-20 124-48C124-28 116-8 106 0H-96C-110-8-120-22-124-40Z', hull, 2, near ? C.ink : hull),
    near ? pen('M-119-28C-70-11 60-9 121-34M-112-16C-70-2 60 0 116-18', 1.4) + pen(hatch([20, -16, 116, -36, 108, -4, 20, -2], 0, 4, 0.5), 1) + pen('M-124-40C-70-22 60-20 124-48', 6) + pen('M-124-40C-70-22 60-20 124-48', 3.2, C.land) + pen('M-70-16h.1M-46-14h.1M-22-13h.1M2-12h.1M26-13h.1M50-14h.1M74-17h.1', 5, C.nLand) : '',
    pen('M-114-22Q-150 6-186 8', 1.6 / k, near ? N.cloth : C.nLine), pen('M-196 8q10 5 20 0M-120 4H130M-90 10H96', 1.4 / k, C.nLine),
    pen(rays(-116, -60, 9, 24, 14, 5), 1.2 / k, C.hill), near ? lantern(-116, -72, 0.72) : wash(disc(-116, -60, 5), C.warm));
};
/** A ship from ahead, with no more light on her than the sky's. */
const bows = (x: number, y: number, k: number, tone: string, edge = tone): string => {
  const rig = 'M0-50V-176M-40-88H40M-32-122H32M-22-152H22';
  return turned(`translate(${at(x)} ${at(y)})scale(${k.toFixed(2)})`,
    pen('M-32-54L-3-120 0-172 3-120 32-54M-20-56L-2-120M20-56L2-120', 0.9 / k, edge), pen(rig, 5, edge), edge === tone ? '' : pen(rig, 2.8, tone),
    pen('M-37-85H37M-29-119H29M-20-149H20', 6.5, edge), edge === tone ? '' : pen('M-37-85H37M-29-119H29M-20-149H20', 4, tone),
    shape('M-42-62C-20-50 20-50 42-62C42-30 26-6 0 4C-26-6-42-30-42-62Z', tone, 1.3 / k, edge),
    edge === tone ? '' : pen('M0-54V3M-40-48C-20-37 20-37 40-48', 1.1 / k, edge));
};
/** A light and whoever keeps it, seen from outside. The one opposite is the same picture turned about, so its lines are drawn `w` times as thick. */
const post = (w: number): string => {
  const rail = 'M128 164V122M170 164V122M272 164V122M366 164V122M124 122H370M124 142H370';
  return shape('M146 28L214-6 282 28V38H146Z', C.nLand, 1.6 * w, C.nLine) + shape('M164 38H264V164H164Z', '#22343e', 1.6 * w, C.nLine)
    + pen(rays(214, 98, 34, 60, 24, 8), 1.2 * w, C.hill) + shape('M214 52C240 62 246 82 246 98S240 134 214 144C188 134 182 114 182 98S188 62 214 52Z', C.warm, 2) + pen('M190 74H238M185 84H243M185 112H243M190 122H238M198 64H230M198 132H230', 2, C.hill)
    + wash('M214 88C222 98 220 108 214 110C206 108 206 98 214 88Z', C.colza) + pen('M197 38V164M231 38V164', 3.4, C.nLand)
    + shape('M120 164H372V176H290V240H150V176H120Z', C.nLand, 1.4 * w, C.nLine)
    + turned('translate(322 164)', shape('M-17 0C-20-34-18-56-9-62H9C18-56 20-34 17 0Z', C.nLand, 1.4 * w, C.nLine), pen('M-9-62C-18-56-20-34-17 0M-8.7-74C-10-69-8-64-5-62', 2 * w, C.hill), shape(disc(0, -70, 9.5), C.nLand, 1.4 * w, C.nLine), shape('M-17-74C-12-92 12-92 17-74Q0-68-17-74Z', C.nLand, 1.4 * w, C.nLine))
    + pen(rail, 4.6, C.nLand) + pen(rail, 1.8 * w, C.nLine);
};

export const SCENES: Readonly<Record<StopId, string>> = {
  slack: plate(
    wash(ALL, C.nSea), pen(sky(0, 92, 17, 2), 0.8, N.mist), wash('M0 96H800V240H0Z', C.nLand),
    wash(FAR, C.nLand), turned(over(96), wash(FAR, '#071720')), pen('M0 96H800', 1, C.nLine),
    wash(MOON, C.warm), turned(over(96), wash(MOON, C.warm)),
    pen('M0 118H90M590 170H740M20 150H110M620 188H800M0 212H96M650 222H770', 0.7, N.mist),
    turned(over(194), wash(HULL, '#1c323d'), pen('M146 143Q340 192 562 128M166 166Q340 204 544 152', 1.2, C.nLand)), pen('M192 194.5H512', 1.2, C.nLine),
    pen(rays(346, 122, 26, 96, 30, 0, 0.72), 1, C.hill),
    // Asleep against the stern, knees up.
    shape('M272 150C282 126 294 106 304 104C314 104 318 122 326 152Z', C.soft, 1.6), pen('M306 112C312 122 314 136 316 150', 1.2),
    shape('M196 112C214 96 244 108 262 124C276 136 284 146 288 156H196C186 142 186 122 196 112Z', N.dim, 1.6), pen(hatch([196, 124, 210, 116, 240, 150, 196, 150], 60, 4, 0.4), 1),
    shape('M212 128C230 124 250 128 264 140C258 148 246 148 238 144C228 142 216 142 210 138Z', N.dim, 1.6),
    shape(disc(200, 102, 12), C.land, 1.6), wash('M197 91C185 93 184 112 199 114C203 108 200 98 197 91Z', C.soft), pen('M201 103q5 1 2 6', 1.4), turned('translate(206 95)rotate(42)', shape('M-13 0C-13-17 13-17 13 0Z', C.hill, 1.6), pen('M-13-3H13', 3), shape(disc(0, 0, 27, 4.5), C.hill, 1.6)),
    wash('M388 190V0H398V190Z', C.hill), pen('M395 0V160M388 0V160M398 0V160', 1.4),
    shape('M398-4H548C544 30 552 56 540 78C534 92 524 86 514 96C502 108 492 92 478 104C464 116 452 98 438 110C424 122 410 108 398 114Z', N.cloth, 1.6),
    pen('M424 0C428 40 418 76 426 108M448 0C444 36 456 70 448 103M476 0C482 40 470 74 478 100M504 0C500 34 512 66 504 98M528 0C530 30 522 60 528 86', 1.4, C.soft),
    pen(hatch([428, 0, 442, 0, 448, 60, 442, 102, 432, 106, 426, 60], 0, 3.6, 0.5) + hatch([482, 0, 498, 0, 504, 60, 498, 96, 484, 98, 476, 60], 0, 3.6, 0.5), 0.9, C.soft),
    shape(HULL, N.lit, 2), pen('M146 143Q340 192 562 128M166 166Q340 204 544 152', 1.4),
    pen(hatch([430, 160, 566, 122, 540, 162, 512, 190, 390, 192], 0, 3.2, 0.4) + hatch([136, 134, 176, 150, 200, 190, 180, 184, 150, 160], 0, 3.2, 0.4), 1), pen('M130 122Q330 178 576 104', 6), pen('M130 122Q330 178 576 104', 3, C.land),
    // And another, of whom only this can be seen.
    ...[[458, 0], [488, -8]].map(([x, y], i) => turned(`translate(${x} ${y})`, shape('M-9 142C-10 128 10 126 11 138L9 160H-6Z', C.soft, 1.6), i
      ? shape('M-6 159H9L10 172C18 174 22 178 20 182H-6Z', C.paper, 1.5) + pen('M-5 164H9M-5 169H9M1 181C1 177 6 174 10 175', 1.8, C.magenta)
      : shape('M-8 158H11V172C20 173 25 177 24 184H-8Z', C.ink, 1.6, C.nLand) + pen('M-6 162H9M-5 181H20', 1.2, C.nLine))),
    pen('M388 88H352q-6 0-6 6v4', 4.5), pen('M388 88H352q-6 0-6 6v4', 2, C.land), lantern(346, 98, 1.05),
  ),
  quay: plate(
    wash(ALL, C.nSea), pen(sky(0, 84, 15, 5), 0.8, N.mist), wash('M0 84H800V146H0Z', N.mist), wash('M0 108H800V146H0Z', '#5d8b91'), pen(sky(76, 112, 7, 9), 1.4, N.mist), pen(sky(108, 140, 6, 12), 0.8, C.nLine),
    wash('M0 146V112h26l12-10 12 10h30v-16l14-8 14 8v20h34l10-8 10 8h22v12h34v18ZM800 146V104h-24l-14-12-14 12h-20v10h-30l-12-10-12 10h-26v14h-40v18Z', C.nLand),
    pen('M16 124h5M36 124h5M88 108h5M88 120h5M136 126h5M166 126h5M752 116h5M770 116h5M700 124h5M660 128h5', 3.4, N.mist),
    wash('M0 146H800V240H0Z', C.nSea), pen(rows(0, 430, 149, 236, 12, 90, 3), 1, C.nLine), pen('M0 146H800', 1.2, C.nLand),
    // The quay, and what boats would be made fast to.
    wash('M392 170L432 154H800V240H392Z', C.nLand), wash('M392 170L432 154H800V174H408Z', N.wood), wash('M408 174H800V240H408Z', '#22343e'), wash('M392 170L408 174V240H392Z', C.hill),
    pen(`M408 196H800M408 218H800${[450, 520, 580, 652, 720, 778].map((x, i) => `M${x} 174v22M${x - 34 + i * 3} 196v22M${x + 8} 218v22`).join('')}M392 194l16 2M392 217l16 1`, 1.6, C.nLand), pen('M408 174H800', 1.6, C.nLine),
    pen(hatch([410, 178, 446, 178, 420, 238, 410, 238], 0, 4, 0.5), 1.2, C.hill),
    [600, 714].map((x) => shape(`M${x - 11} 166V122q11-8 22 0V166q-11 5-22 0Z`, C.nLand, 1.4, C.nLine) + pen(`M${x - 6} 126V160`, 1.8, C.nLine)).join(''),
    pen('M588 148c8 5 18 5 26 0M588 153c8 5 18 5 26 0M614 152C640 176 680 178 703 144', 2.2, C.land),
    // Himself.
    shape('M448 66C456 54 468 50 480 50S504 54 512 66C522 92 528 126 534 164C510 170 450 170 428 164C434 126 438 92 448 66Z', C.nLand, 1.4, C.nLine), pen('M462 166l-2 6h12M498 166l2 6h12', 4, C.nLand),
    pen('M480 56C476 90 472 130 474 166M500 80C508 110 512 140 516 162M490 100C494 126 496 146 498 164M456 92C452 120 446 146 444 160', 1.2, C.nLine), pen('M467 88h0M465 102h0M464 116h0', 4, C.hill), pen('M447 70C438 96 434 128 429 162', 2.6, C.land),
    shape('M452 62C436 66 418 74 400 76L402 92C424 94 446 92 462 86Z', C.nLand, 1.4, C.nLine), pen('M403 91C424 93 440 91 456 87', 2.4, C.land), shape('M404 75l-7 1 1 17 8 1Z', C.soft, 1.2, C.nLand),
    shape('M398 80c-6-3-14-3-18 1l-3 6c8 2 14 4 21 4Z', C.land, 1.4, C.nLand),
    shape('M462 30H498L502 52C494 60 466 60 458 52Z', '#050f15', 1), shape('M452 60C458 46 464 46 470 54L480 62 492 54C498 46 504 48 510 60L496 70 480 64 464 70Z', C.nLand, 1.2, C.nLine),
    shape('M464 28L467 4C474 0 488 0 494 4L497 28Z', C.nLand, 1.4, C.nLine), shape('M436 33C454 24 508 24 526 33C508 42 454 42 436 33Z', C.nLand, 1.4, C.nLine), pen('M465 22C474 26 488 26 496 22', 3, C.soft), pen('M438 34C452 41 474 41 482 40', 2, C.land),
    pen(rays(376, 70, 17, 34, 18, 4), 1.6, C.warm), shape(disc(376, 70, 12), C.colza, 2, C.nLand), pen(disc(376, 70, 8), 1.2, C.hill), pen('M370 66a7 7 0 0 1 6-3', 2, C.warm),
    // The boat that has come in below him.
    pen(rays(306, 158, 22, 66, 30, 7), 1.1, C.hill), pen('M250 200V20M250 60L356 196M250 40L176 196', 2, C.ink), wash('M246 30h8V200h-8Z', C.hill), shape('M254 42C263 46 268 56 260 67C272 76 272 92 261 99C274 108 273 124 261 131C270 140 268 156 254 166Z', N.cloth, 1.4), pen('M254 67h7M254 99h8M254 131h8', 2.4), pen('M258 74q5 8 1 20M258 106q6 8 1 20M257 50q3 6 0 12M258 138q3 8-1 18', 1.1, C.soft),
    shape('M200 206C200 184 206 176 216 176S232 184 232 206Z', C.soft, 1.6), shape(disc(216, 168, 9), C.ink, 1.6), shape('M202 169C203 152 229 152 230 169Q216 173 202 169Z', C.hill, 1.6), pen('M204 165Q216 169 228 165', 1.4),
    shape('M166 190Q270 214 372 186C366 210 352 226 338 236H204C184 224 172 208 166 190Z', N.lit, 2), pen('M176 206Q270 226 364 202M192 222Q270 236 350 218', 1.4), pen(hatch([172, 200, 230, 210, 240, 236, 206, 236], 0, 3.6, 0.4), 1), pen('M166 190Q270 214 372 186', 6), pen('M166 190Q270 214 372 186', 3, C.land),
    pen('M290 204V134q0-6 6-6h10v8', 4), pen('M290 204V134q0-6 6-6h10v8', 1.8, C.land), lantern(306, 138), pen(disc(412, 171, 5, 3), 2.2, C.nLine), pen('M372 188C388 198 394 182 409 172', 2.2, C.land), pen('M120 218h34M96 226h52M128 233h50M150 238.5H380', 1.6, C.hill),
  ),
  seed: plate(
    wash(ALL, C.nLand), wash('M0 0H800V168H0Z', C.nSea), pen(sky(0, 166, 24, 3), 0.8, N.mist), pen(rows(0, 800, 172, 238, 8, 100, 6), 1, N.mist),
    pen('M470 80V-4', 13), pen('M470 80V-4', 9.5, C.hill), pen('M474 80V0', 2), pen('M486 16L262 6', 8), pen('M486 16L262 6', 5, C.hill), pen('M470 0L742 78M470 0L700 78M470 0L660 78', 1.4, C.nLine),
    // Her cargo.
    shape('M356 140C392 112 430 96 470 66C500 42 526 32 548 32S592 50 620 66C660 90 700 84 760 70L742 150H360Z', C.colza, 2),
    pen(hatch([560, 38, 580, 48, 640, 84, 700, 92, 690, 120, 584, 90], 24, 5, 0.6), 1.4, N.grain),
    grains('M408 118Q470 84 540 44M400 128Q480 96 556 50M430 122Q500 92 560 62M470 118Q520 98 560 80M500 118Q540 104 566 96M650 96Q700 100 740 84', 2.8, 8.5),
    pen('M612 66L636 16M627 12l18 8', 5.5), pen('M612 66L636 16M627 12l18 8', 2.6, C.land),
    // The barrel, and the book.
    shape('M272 84H372Q382 110 374 140H270Q262 110 272 84Z', N.lit, 2), pen('M296 84Q291 110 296 140M322 84V140M348 84Q353 110 348 140', 1.4), pen('M268 104H376', 5), pen('M268 104H376', 2.4, C.nLine),
    shape('M222 82L248 48H396L422 82C390 76 350 78 322 88C294 78 254 76 222 82Z', C.ink, 1.6), shape('M322 82C296 70 258 70 230 76L254 44C280 38 306 40 322 50C338 40 364 38 390 44L414 76C386 70 348 70 322 82Z', C.paper, 1.8),
    pen('M322 50V82', 1.6), pen('M262 50C280 46 298 48 312 54M258 57C278 52 296 54 312 61M253 64C274 59 294 61 312 68M248 71C270 66 292 67 312 75M332 54C346 48 364 46 382 50M332 61C348 54 366 52 386 57M332 68C350 61 370 59 391 64M332 75C352 67 374 66 396 71', 1.4, C.soft), pen('M296 47V71M350 47V70', 1, C.magenta),
    pen(rays(322, 24, 24, 56, 16, 2, 0.6), 1.2, C.hill), lantern(322, 6, 0.92),
    // The hull, as round as a tub.
    shape('M196 92Q470 172 770 58C768 128 730 190 660 216H310C246 194 206 150 196 92Z', C.soft, 2), pen('M202 116Q470 196 764 84M214 142Q470 214 748 116M236 168Q470 226 724 148M266 194Q470 230 692 182', 1.8),
    pen(hatch([580, 142, 766, 78, 748, 132, 700, 192, 660, 214, 580, 214], 0, 4, 0.5) + hatch([200, 106, 240, 120, 290, 210, 250, 186, 214, 146], 0, 4, 0.4), 1.1),
    pen('M200 112Q470 192 766 80', 7), pen('M200 112Q470 192 766 80', 3.6, C.hill), pen('M196 92Q470 172 770 58', 11), pen('M196 92Q470 172 770 58', 7, C.land),
    // It runs over her side like sand.
    wash('M430 100C470 80 540 72 580 92C556 112 548 150 560 188C566 204 582 212 606 222H414C432 214 450 204 456 190C468 158 456 134 430 100Z', C.colza), pen('M443.8 119.3C459.8 143.9 465.6 164.4 456 190C450 204 432 214 414 222M567.6 106C553.6 127.2 550.4 157.6 560 188C566 204 582 212 606 222', 1.8),
    pen('M474 112C466 140 484 164 470 196M492 108C488 140 498 170 490 204M512 106C516 140 508 168 516 204M532 108C532 140 526 164 540 196', 1.4, N.grain), grains('M482 110C476 140 492 168 478 212M502 108C502 140 504 170 502 214M523 108C526 140 516 168 530 212M452 212H568M440 218H590', 2.8, 8.5),
    turned('translate(690 104)rotate(-7)', [[8, C.ink], [3.6, C.nLine]].map(([w, ink]) => pen(`${disc(0, -3, 4.5)}M0 2V46M-13 11H13M-19 30Q-15 45 0 47Q15 45 19 30M-19 30l-4 5M19 30l4 5`, Number(w), String(ink))).join('')),
    wash('M0 218H800V240H0Z', C.nLand), pen('M330 226H400M620 226H700M280 233H440M590 234H720M60 228H180', 1.4, N.mist), pen('M420 223H604M450 230H576M480 236H540', 1.8, C.hill),
  ),
  rich: plate(
    wash(ALL, C.nSea), pen(sky(0, 184, 18, 8), 0.9, N.mist), wash('M0 180H800V240H0Z', C.nLand),
    masts([626, 128, 40, 4], [531, 120, 45, 0], [436, 100, 40, 8]), pen('M700 112L790 66', 7), pen('M700 112L790 66', 3.5, C.hill), pen('M626 0L786 68M626 42L744 88M436 0L392 72M531 0L470 104M531 0L590 118M626 0L672 114', 1.2, C.nLine),
    // Her side, going away from us.
    shape('M392 74C450 104 560 122 640 116C670 114 700 104 718 96C716 130 706 160 690 190L396 204Z', C.soft, 2),
    pen('M394 108C460 130 580 142 708 124M395 128C460 146 580 156 704 140', 4), pen('M394 108C460 130 580 142 708 124M395 128C460 146 580 156 704 140', 1.8, C.land), pen('M392 74C450 104 560 122 640 116C670 114 700 104 718 96', 3, C.land),
    pen(hatch([396, 150, 690, 160, 690, 190, 396, 200], 0, 6, 0.5), 1),
    pen(PORTS.map(([x, y, w]) => `M${x} ${y}l2-9h${w}l-2 9`).join(''), 1.4), shape(PORTS.map(([x, y, w]) => `M${x} ${y + 2}h${w}v26h-${w}Z`).join(''), C.nLand, 1.4, C.hill),
    // Her stern, with every window lit.
    shape('M396 84H418V186H392ZM392 84L396 66 408 56 418 84Z', C.hill, 1.8), shape('M401 90H413V108H401ZM400 120H412V142H400Z', C.warm, 1.4), pen('M407 90V108M406 120V142', 1),
    shape('M234 66C240 48 262 50 274 42C290 28 342 26 360 38C372 46 394 44 400 62L392 204H252Z', C.hill, 2),
    pen('M248 62C256 54 276 56 286 48C300 38 334 36 348 46C358 54 378 52 388 60M256 63q16 9 30-4 15 15 31 0 16 15 31 0 14 12 32 3', 2, C.colza), pen('M317 48h0M286 57h0M348 57h0', 6, C.colza), pen('M238 72H398', 5), pen('M238 72H398', 2.4, C.colza),
    lit(78, 98, 242, 395, 6), pen('M238 108H395', 13), pen('M236 103H398M236 113H398', 2, C.colza), `<path d="M239 108H396" stroke="${C.land}" stroke-width="8" stroke-linecap="butt" stroke-dasharray="2.4 5"/>`,
    lit(120, 146, 249, 393, 5), pen('M246 152H396', 6), pen('M246 152H396', 2.6, C.colza), lit(158, 176, 254, 392, 5),
    poop([258, 50], [317, 32], [378, 44]),
    // The sea is at her ports.
    wash('M0 189H800V240H0Z', C.nLand), shape(`M224 194${Array.from({ length: 13 }, (_, i) => { const w = 7 + 5 * wild(i + 3); return `q${at(w)}-${at(w * (0.6 + 0.4 * wild(i + 21)))} ${at(w * 2)} 0t${at(w * 2)} 0`; }).join('')}`, C.nLand, 1.4, C.nLine), pen(rows(0, 800, 196, 238, 5, 150, 1), 1, N.mist),
    pen(rows(244, 402, 200, 239, 6, 44, 5, 0.7), 2.2, C.warm), pen(rows(230, 414, 203, 238, 4, 42, 11), 1.6, C.hill),
    ['M-10 150C90 132 180 156 300 160S180 178 90 174S0 170-10 166Z', 'M470 158C560 142 660 160 810 140V176C700 186 600 176 470 158Z', 'M430 66C520 54 640 74 810 56V78C700 88 560 84 430 66Z', 'M-10 84C60 74 140 86 226 92C140 102 60 100-10 100Z'].map((d) => `<path d="${d}" fill="${C.nLine}" fill-opacity=".45"/>`).join(''),
    pen('M0 160H220M30 167H160M540 160H800M600 168H760M520 68H800M600 75H740M0 92H150', 1, C.nLine),
  ),
  pilot: plate(
    // His cabin: boards, a window on the water, and a lamp over the table.
    wash(ALL, C.nSea), pen(Array.from({ length: 13 }, (_, i) => `M${i * 66 - 10} 0V240`).join(''), 1.4, C.nLand), pen(sky(0, 150, 20, 14), 0.7, N.mist), wash('M0 0H800V9H0Z', C.nLand), pen('M0 9H800', 1.2, C.nLine),
    shape('M558 34H664V112H558Z', C.nLand, 6, N.lit), pen('M555 31H667V115H555Z', 1.2), wash('M561 82H661V109H561Z', '#071720'), pen('M561 82H661', 1, C.nLine), pen('M570 92h30M622 98h32M580 103h22', 0.8, N.mist), pen(rays(632, 78, 5, 15, 10, 3), 1, C.hill), wash(disc(632, 78, 3), C.warm), pen('M611 34V112M558 72H664', 3.4, N.lit),
    pen(rays(236, 64, 28, 92, 34, 9), 1.1, C.hill), pen('M236 9V34', 2, C.hill), lantern(236, 34, 1.35),
    // Himself, in the middle of a story.
    turned('translate(400 176)scale(.9)translate(-400-176)', shape('M322 176C322 132 336 112 372 104H428C464 112 478 132 478 176Z', C.soft, 2), pen('M352 176C350 156 350 144 354 132M448 176C450 156 450 146 446 134', 1.4), pen(hatch([436, 110, 462, 118, 476, 150, 476, 174, 446, 174], 0, 4, 0.5), 1),
    shape('M376 100L400 132 424 100 434 108 408 158V176H392V158L366 108Z', C.nLand, 1.6), pen('M384 160h0M384 172h0M416 160h0M416 172h0', 5, C.hill),
    shape('M377 48H423V78C420 96 380 96 377 78Z', C.land, 1.8), shape('M374 60c-8-2-8 14 1 15ZM426 60c8-2 8 14-1 15Z', C.land, 1.6),
    shape('M376 64C368 94 378 122 400 134C422 122 432 94 424 64C421 76 416 80 408 80H392C384 80 379 76 376 64Z', C.paper, 1.8), shape('M390 92Q400 86 411 92Q409 104 400 104T390 92Z', C.nLand, 1.4),
    pen('M382 92C383 106 389 116 396 124M418 92C417 106 411 116 404 124M388 104C390 112 394 118 398 122M377 84C378 96 380 104 384 110M423 84C422 96 420 104 416 110', 1.1, C.soft),
    shape('M400 82C392 78 384 82 378 92C388 95 396 93 400 88C404 93 412 95 422 92C416 82 408 78 400 82Z', C.paper, 1.4), shape('M396 64Q392 78 400 80T404 64Z', C.hill, 1.4), pen('M387 65h1.6M412 65h1.6', 3),
    shape('M366 40C364 22 380 16 400 16S436 22 434 40L426 50H374Z', C.nLand, 1.6, C.nLine), pen('M375 44Q400 38 425 44', 3, C.hill), shape('M372 51Q400 41 428 51Q414 60 400 59T372 51Z', C.nLand, 1.4, C.nLine), pen(disc(400, 31, 4), 1.8, C.colza)),
    // The table, and one chart of all the coasts there are.
    wash('M150 158H650L744 240H56Z', N.lit), pen('M150 158H650', 2.4, C.land), pen('M118 186H220M88 212H200M590 186H680M610 212H708M70 228H150M640 230H726', 1.2, C.ink), pen(hatch([600, 162, 646, 162, 730, 236, 640, 236], 0, 5, 0.6), 0.9),
    shape('M250 166H552L606 240H198Z', C.paper, 2), wash('M264 172H352C356 180 330 184 336 194S310 206 318 218C324 228 300 232 304 240H216Z', C.shallow), wash('M264 172H336C340 178 314 182 320 192S292 204 300 216C306 226 282 232 286 240H216Z', C.land),
    wash('M539 172H470C462 178 490 180 482 190S512 200 508 212C504 224 526 230 522 240H588Z', C.shallow), wash('M539 172H486C478 178 506 180 498 190S528 200 524 212C520 224 542 230 538 240H588Z', C.land),
    pen('M282 184l6-7 6 7M268 204l8-9 8 9M246 226l9-10 9 10M286 196l5-6 5 6M512 184l6-7 6 7M534 202l8-9 8 9M546 226l9-10 9 10', 1.3, C.soft), pen('M264 172H539M264 172L216 240M539 172L588 240', 1),
    pen('M336 172C340 178 314 182 320 192S292 204 300 216C306 226 282 232 286 240M486 172C478 178 506 180 498 190S528 200 524 212C520 224 542 230 538 240', 1.8), pen('M352 172C356 180 330 184 336 194S310 206 318 218C324 228 300 232 304 240M470 172C462 178 490 180 482 190S512 200 508 212C504 224 526 230 522 240', 0.9, C.soft),
    wash(disc(392, 214, 15, 5), C.shallow), shape(disc(392, 213, 9, 3), C.land, 1.4), wash(disc(438, 194, 12, 4), C.shallow), shape(disc(438, 193, 7, 2.4), C.land, 1.4),
    `<path d="M414 240C408 222 424 214 426 206S404 200 402 192S412 180 410 170" stroke="${C.magenta}" stroke-width="2.4" stroke-dasharray="7 5"/>`, [[336, 200], [494, 184], [520, 222], [310, 226]].map(([x, y]) => wash(disc(x!, y!, 4.4, 2.6), C.magenta) + pen(rays(x!, y!, 6, 10, 7, x), 1.1, C.magenta)).join(''),
    shape('M250 166C236 162 236 176 246 176M552 166C566 162 566 176 556 176', C.soft, 1.6),
    // One hand on the chart, the other in the air.
    turned('translate(400 176)scale(.9)translate(-400-176)', shape('M332 132C316 146 312 164 322 182L348 194 356 178 344 166C348 158 350 150 350 144Z', C.soft, 2), pen('M320 158q8 4 14 2M322 170q8 2 14-2', 1.2), shape('M344 192L354 176 362 180C372 180 380 184 388 190C390 194 386 195 382 193L370 189C374 194 372 200 366 200C358 200 350 197 344 192Z', C.land, 1.6), pen('M370 189L360 186M366 200q-4-1-6-5', 1.2),
    shape('M462 122C482 134 498 128 504 104L526 110C524 146 500 172 466 164Z', C.soft, 2), pen('M476 140q12 2 20-6M480 152q14-2 24-14', 1.2), shape('M503 105L506 92C504 84 508 76 514 74L532 72C538 76 538 84 534 92L527 111Z', C.land, 1.6), pen('M534 78L518 79M535 85L519 86M532 92L518 92', 1.4),
    pen('M494 81L546 64', 5), pen('M494 81L546 64', 2.2, C.hill), shape('M541 52L556 49 561 66Q552 74 544 68Z', N.lit, 1.8), pen('M553 42c-8-7 8-10 1-18M560 39c-4-6 7-8 3-14', 1.4, C.nLine)),
  ),
  hull: plate(
    // The sea has gone a long way out.
    wash(ALL, C.nSea), pen(sky(0, 92, 16, 21), 0.8, N.mist), turned('translate(-486 0)', wash(MOON, C.warm)), wash('M0 88H800V124H0Z', C.nLand), wash('M0 88V82L70 80 130 84 190 88ZM800 88V79L720 78 650 84 610 88Z', '#071720'), pen(rows(0, 800, 92, 118, 5, 70, 4), 0.9, N.mist), pen(rows(118, 170, 91, 116, 5, 18, 2), 1.4, N.cloth), pen('M0 88H800', 1, C.nLine),
    // The bar, and what water is left on it.
    wash('M0 128C120 112 250 118 400 114S660 110 800 124V240H0Z', N.lit), pen('M0 128C120 112 250 118 400 114S660 110 800 124', 2.2, C.land),
    pen(rows(0, 220, 134, 236, 12, 60, 8, 0.5) + rows(580, 800, 134, 236, 12, 60, 12, 0.5), 1.2, C.hill), pen(rows(0, 800, 205, 238, 5, 80, 17, 0.4), 1.2, C.hill),
    ['M20 168C60 158 120 164 146 170C120 180 50 182 20 168Z', 'M640 214C690 200 760 206 800 212V228C740 232 670 230 640 214Z', 'M664 146C700 140 760 142 786 148C752 156 690 154 664 146Z'].map((d) => shape(d, C.nLand, 1.4, C.nLine)).join(''), pen('M52 170h40M690 214h50M760 220h24M700 148h36', 1.2, N.cloth),
    turned('rotate(-9 400 170)',
      // What is left of her masts.
      pen('M330 120L306 30M452 116L436 18', 11), pen('M330 120L306 30M452 116L436 18', 7, C.hill), pen('M302 34l8-10 1 8 7-8-2 12M431 22l4-12 5 8 5-9 1 14', 2, C.hill), pen('M406 40L476 28', 6), pen('M406 40L476 28', 3, C.hill), shape('M412 40L470 30C468 46 474 58 466 74L458 60 450 82 440 64 430 72 424 56C416 52 412 48 412 40Z', N.dim, 1.4), pen('M426 40C428 48 426 54 428 62M446 36C446 50 448 60 446 68', 1, C.soft), pen('M306 30L214 104M452 60L560 88', 1.2, C.nLine),
      shape('M186 88C300 124 480 124 632 66C628 118 604 168 560 204H254C216 176 194 136 186 88Z', C.soft, 2),
      // Her planks are off amidships.
      wash('M298 126L332 120 366 126 398 119 432 124 462 117C470 130 462 140 470 152S458 172 462 184L430 196 392 190 350 198 316 190C306 178 316 166 306 154S304 138 298 126Z', '#071720'),
      [[352, 194, 22, 0], [396, 195, 21, 1], [373, 158, 20, 2]].map(([x, y, r]) => shape(disc(x!, y! - 6, r!, r! * 0.92), N.lit, 1.8) + pen(disc(x!, y! - 6, r! - 5, r! * 0.92 - 5), 1.4, C.land) + pen(`M${x! - 5} ${y! - 20}v28M${x! + 5} ${y! - 20}v28`, 1.2)).join(''),
      pen('M318 116C312 144 316 172 326 200M444 114C452 144 450 170 440 200M484 112C494 142 492 170 480 192M282 112C274 140 280 170 294 202', 9), pen('M318 116C312 144 316 172 326 200M444 114C452 144 450 170 440 200', 5.4, C.hill), shape('M462 117L632 66C628 118 604 168 560 204H456L462 184C458 172 478 168 470 152S470 130 462 117ZM298 126L186 88C194 136 216 176 254 204H330L316 190C306 178 316 166 306 154S304 138 298 126Z', C.soft, 1.8),
      pen('M190 108C230 122 262 130 296 134M196 132C232 146 270 152 304 154M208 156C240 168 280 172 312 172M228 180C256 188 290 190 318 190M468 132C530 122 590 104 630 86M470 152C530 144 586 126 624 108M464 172C520 164 574 148 612 132M462 188C510 184 560 174 594 160', 1.5),
      pen(hatch([500, 130, 626, 90, 610, 140, 562, 202, 470, 202], 0, 4.4, 0.5), 1), pen('M186 88C220 99 256 107 292 112M470 108C528 100 584 84 632 66', 8), pen('M186 88C220 99 256 107 292 112M470 108C528 100 584 84 632 66', 4.4, C.land),
      // Her bell still hangs.
      pen('M506 104V56H546V96', 6), pen('M506 104V56H546V96', 3, C.hill), shape('M512 85C518 80 514 64 526 64S534 80 540 85Z', C.colza, 1.6), pen('M526 58V64M526 86v5', 2.8)),
    // She has settled into the sand, and thrown out a cask and a lens.
    wash('M186 214C230 200 280 210 330 206S430 212 480 200S580 184 626 190C660 196 640 216 620 240H200C190 232 180 220 186 214Z', N.lit), pen('M196 212C236 200 280 210 330 206S430 212 480 200S580 184 622 188', 2, C.land), pen('M240 214h50M330 215h70M470 210h60M560 200h40', 1.2, C.hill),
    shape('M500 222L506 210H550L556 222Z', C.colza, 1.8), shape(disc(528, 194, 25), C.colza, 2), shape(disc(528, 194, 20), C.shallow, 1.4), pen(disc(528, 194, 15) + disc(528, 194, 10), 1.2, C.soft), shape(disc(528, 194, 5), C.paper, 1.3), pen('M514 184a17 17 0 0 1 9-7M541 205a17 17 0 0 1-8 5', 2.4, C.paper), pen('M488 224Q528 232 568 222', 3, C.land),
    // Somebody has walked out to her.
    pen(rays(242, 194, 24, 62, 26, 6, 0.8), 1.2, C.hill), lantern(242, 178, 1.05), pen(Array.from({ length: 7 }, (_, i) => `M${218 - i * 27} ${222 + (i % 2) * 6 + i}l-6 1`).join(''), 4, C.ink),
  ),
  chandler: plate(
    wash(ALL, C.nLand), wash('M0 0H800V120H0Z', C.nSea), pen(sky(0, 116, 18, 25), 0.8, N.mist), wash('M0 196V74h22l24-22 24 22h22v-14h12v14h30v122ZM800 196V60h-28l-22-20-22 20h-26v-16h-12v16h-26v136Z', C.nLand), pen('M34 96h8M34 120h8M96 104h8M708 88h8M748 88h8M748 116h8', 6, C.nSea),
    // The house.
    wash('M150 0H650V198H150Z', '#22343e'), pen(Array.from({ length: 12 }, (_, i) => `M${i % 2 ? 152 : 150} ${i * 17 + 6}h${20 + 14 * wild(i)}M${648 - 26 * wild(i + 9)} ${i * 17 + 6}H650`).join(''), 1.4, C.nLand), pen('M150 0V198M650 0V198', 1.4, C.nLine),
    // Row on row of them, all lit.
    wash('M190 44H506V178H190Z', N.lit), pen('M190 108H506M190 174H506', 7), pen('M190 108H506M190 174H506', 3.4, C.land),
    Array.from({ length: 18 }, (_, i) => { const x = 205.5 + Math.floor((i % 9) / 3) * 105.5 + (i % 3) * 36; const k = [1.05, 0.88, 1.12, 0.96][(i * 5) % 4]!; const y = (i < 9 ? 104 : 170) - 37 * k; return wash(disc(x, y + 18 * k, 16.5, 17), '#a98c45') + lantern(Number(at(x)), Number(at(y)), k); }).join(''),
    pen('M190 44H506V178H190ZM295.5 44V178M400.5 44V178', 9), pen('M190 44H506V178H190ZM295.5 44V178M400.5 44V178', 5, C.hill), shape('M178 178H518L526 190H170Z', C.hill, 1.8),
    // The keeper of it, at his half door.
    wash('M540 60H626V196H540Z', C.warm), pen(hatch([542, 62, 624, 62, 624, 140, 542, 140], 0, 7, 0.6), 1, C.land),
    shape('M552 160C550 118 558 104 574 100H592C608 104 616 118 614 160Z', C.soft, 1.8), shape('M566 104L572 120H594L600 104 602 160H564Z', C.paper, 1.5), shape(disc(583, 86, 14, 15), C.land, 1.7), shape('M570 90C570 108 596 108 596 90C590 95 576 95 570 90Z', C.soft, 1.3), pen('M578 84h.1M588 84h.1', 2.8), shape('M568 80C566 62 600 62 598 80Q583 74 568 80Z', C.magenta, 1.5), pen('M579 92q4 3 8 0', 1.2, C.paper),
    shape('M538 146H628V198H538Z', C.hill, 2), pen('M548 154V192M568 154V192M598 154V192M618 154V192', 1.2), pen('M534 145H632', 8), pen('M534 145H632', 4.4, C.land), pen('M540 60V198M626 60V198M538 58H628', 5), pen('M540 60V198M626 60V198M538 58H628', 2.4, C.hill),
    shape('M556 118C544 126 542 138 548 146L558 142C556 136 558 132 564 128Z', C.soft, 1.6), shape('M610 118C622 116 634 112 640 104L648 112C642 124 630 132 612 134Z', C.soft, 1.6), shape(disc(648, 104, 6), C.land, 1.5), shape(disc(553, 143, 6, 5), C.land, 1.5),
    pen(rays(650, 128, 22, 54, 24, 12), 1.1, C.hill), lantern(650, 110, 1.05),
    // His awning.
    shape(`M166 14H634L652 40${'q-12.5 14-25 0'.repeat(20)}Z`, C.paper, 2), Array.from({ length: 10 }, (_, i) => { const x = 177 + i * 50; const top = 166 + ((x - 152) / 500) * 468; return shape(`M${at(top)} 14h23.400L${x + 25} 40q-12.5 14-25 0Z`, C.magenta, 1.2); }).join(''), pen('M166 14H634', 5), pen('M166 14H634', 2.4, C.hill),
    // What falls on the stones.
    wash('M0 197H800V240H0Z', C.nLand), pen('M0 197H800', 1.4, C.nLine), pen(rows(60, 760, 202, 238, 6, 60, 9, 0.5), 1, N.mist), pen(rows(180, 520, 201, 238, 7, 46, 5, 0.6), 2, C.hill), pen(rows(214, 484, 203, 230, 4, 40, 15), 2, C.warm), pen(rows(550, 700, 201, 238, 6, 36, 2), 1.8, C.hill),
  ),
  yard: plate(
    // Winter, and nobody at work.
    wash(ALL, C.nSea), pen(sky(0, 120, 20, 31), 0.8, N.mist), wash('M470 122H800V240H470Z', C.nLand), pen(rows(560, 800, 128, 236, 10, 60, 6), 1, N.mist), wash('M560 122C610 108 700 104 800 112V122Z', '#071720'), pen('M560 122H800', 1, C.nLine),
    wash('M0 116C60 100 150 104 230 112S420 116 520 120L610 134 720 214 730 240H0Z', N.cloth), pen('M0 116C60 100 150 104 230 112S420 116 520 120L610 134 720 214 730 240', 1.6, C.paper),
    pen(rows(20, 640, 196, 238, 5, 60, 13, 0.4) + rows(10, 160, 130, 196, 5, 40, 3, 0.4), 1.3, N.dim),
    // The shed. There is somebody in.
    wash('M34 60H142V126H34Z', '#22343e'), pen('M52 62V124M70 62V124M106 62V124M124 62V124', 1.4, C.nLand), wash('M22 66L50 26H128L156 66Z', C.nLand), wash('M20 62L50 20H128L158 62C150 68 142 60 134 65S116 60 108 65 88 59 78 65 58 60 48 66 28 60 20 62Z', C.paper), wash('M102 8H116V28H102Z', C.nLand), wash('M100 4H118V10H100Z', C.paper), pen('M109-2c-6-6 8-8 0-16', 1.4, C.nLine),
    shape('M76 80H102V104H76Z', C.warm, 3, C.nLand), pen('M89 80V104M76 92H102', 2, C.nLand), pen(rays(89, 92, 20, 34, 18, 5), 1, C.hill), wash('M74 128H104L116 142H62Z', C.warm),
    turned('rotate(5 400 160)',
      // The way down to the water.
      wash('M196 196H748V208H196Z', C.nLand), shape('M190 192H750V200H190Z', N.lit, 1.6), pen('M192 191H748', 2.6, C.paper), pen('M230 208v20M300 208v18M370 208v15M440 208v13M510 208v13M580 208v16M650 208v24', 7, C.nLand),
      [252, 316, 380, 444, 508].map((x) => shape(`M${x - 11} 176H${x + 11}V192H${x - 11}Z`, N.lit, 1.6)).join(''),
      // Her far side, seen between her ribs.
      pen(Array.from({ length: 13 }, (_, i) => { const x = 236 + i * 26; return `M${x} ${at(72 + 0.0011 * (x - 400) ** 2 - 6)}V150`; }).join(''), 4, C.nLand),
      pen('M218 62Q400 118 566 56', 3, C.nLand),
      // Keel, stem, sternpost and ribs, and as many planks as were done before the cold.
      shape('M196 52L208 48C212 100 226 142 262 164H540L556 40H568L560 176H254C216 156 198 108 196 52Z', C.hill, 2),
      Array.from({ length: 13 }, (_, i) => { const x = 230 + i * 26; const y = at(80 - 0.0011 * (x - 400) ** 2 - 4 * wild(i + 2)); const foot = 400 + (x - 400) * 0.84; return pen(`M${x} ${y}C${at(x - 5)} 110 ${at(foot)} 140 ${at(foot)} 156`, 9) + pen(`M${x} ${y}C${at(x - 5)} 110 ${at(foot)} 140 ${at(foot)} 156`, 5.6, C.land) + pen(`M${x - 2} ${y}h4`, 5, C.paper); }).join(''),
      shape('M212 112Q400 146 552 118L546 166H254C232 154 218 136 212 112Z', C.soft, 2), pen('M216 124Q400 156 551 128M224 138Q400 164 549 142M238 152Q400 170 548 154', 1.8), pen(hatch([450, 138, 548, 124, 544, 164, 440, 164], 0, 4, 0.5), 1),
      pen('M204 84Q400 122 560 82', 5), pen('M204 84Q400 122 560 82', 2.4, C.hill), pen('M212 111Q400 145 552 117', 2.4, C.paper), pen('M197 50L207 46M556 38H568', 5, C.paper),
      // Shores, to hold her until spring.
      pen('M244 120L212 192M334 134L318 192M424 136L434 192M514 126L546 192', 8), pen('M244 120L212 192M334 134L318 192M424 136L434 192M514 126L546 192', 4.4, C.hill)),
    // An adze, left where it was last used.
    shape('M602 186L608 216H652L658 186Z', N.lit, 1.8), pen('M616 196v14M632 194v16M646 198v10', 1.2), pen('M634 182L664 122', 6.5), pen('M634 182L664 122', 3.4, C.land), shape('M614 186C616 172 626 170 642 178L637 190C628 184 620 184 614 186Z', C.soft, 1.7), wash('M596 188C600 178 616 184 626 184S640 188 648 184 662 182 664 190C652 194 612 194 596 188Z', C.paper), pen('M660 122l8-3', 5, C.paper), wash('M592 218C610 210 650 210 668 218C654 224 606 224 592 218Z', C.paper),
    pen(Array.from({ length: 60 }, (_, i) => `M${at(800 * wild(i + 40))} ${at(190 * wild(i * 3 + 7))}h.1`).join(''), 3.2, C.paper),
  ),
  waiting: plate(
    wash(ALL, C.nSea), pen(sky(0, 150, 20, 18), 0.8, N.mist), wash('M0 118H800V152H0Z', N.mist), pen(sky(122, 148, 5, 9), 0.9, C.nLine), wash('M0 152V138L60 132 150 136 240 142 330 152ZM800 152V134L720 130 640 138 560 152Z', C.nLand), wash('M0 152H800V240H0Z', C.nLand), pen('M0 152H800', 1.2, C.nLine),
    // The moon that they are waiting for.
    pen(rays(516, 78, 44, 66, 40, 3), 1, C.nLine), wash(disc(516, 78, 36), C.warm), pen('M498 66q8-6 15-2M522 90q10 2 14-6M504 92q5 5 10 4', 1.4, C.land), pen(rows(478, 556, 156, 238, 9, 34, 5, 0.7), 2, C.warm),
    moored(78, 161, 0.46, false), moored(196, 156, 0.34, false),
    pen(rows(0, 800, 160, 238, 9, 90, 3), 0.9, N.mist),
    moored(668, 180, 0.66, true), moored(340, 194, 1, true),
  ),
  anchorage: plate(
    // Not a lamp among them.
    wash(ALL, C.nSea), pen(sky(0, 116, 16, 41), 0.8, N.mist), wash('M0 116H800V240H0Z', C.nLand), pen('M0 116H800', 1, N.mist),
    [36, 92, 150, 212, 262, 318, 366, 420, 470, 528, 584, 640, 702, 758].map((x, i) => bows(x, 124 + 3 * wild(i), 0.44 + 0.08 * wild(i + 7), '#1d4552')).join(''), wash('M0 122C160 112 300 126 460 118S700 112 800 122V132H0Z', C.nLand),
    [64, 186, 296, 508, 612, 738].map((x, i) => bows(x, 156 + 6 * wild(i + 3), 0.72 + 0.1 * wild(i), '#0f2935', N.mist)).join(''), pen(rows(0, 800, 160, 238, 8, 80, 23), 1, N.mist),
    bows(128, 214, 1.25, C.nLand, C.nLine), bows(264, 198, 1.02, C.nLand, C.nLine), bows(552, 200, 1.06, C.nLand, C.nLine), bows(690, 216, 1.3, C.nLand, C.nLine),
    // The nearest of them have seen the one that has come.
    pen('M176 152C172 180 156 202 134 216M303 146C300 172 286 192 270 200M512 146C516 172 530 194 546 202M640 150C644 182 662 206 684 218', 2.4, C.hill), pen('M143 146h.1M155 144h.1M163 141h.1M276 143h.1M288 140h.1M521 139h.1M530 142h.1M541 142h.1M655 142h.1M667 146h.1', 5.4, C.land),
    turned('translate(0-14)', pen(rays(408, 142, 26, 92, 40, 8), 1.2, C.hill), pen('M408 204V118q0-6 6-6h6', 4.5), pen('M408 204V118q0-6 6-6h6', 2.2, C.land), lantern(420, 114, 1.1),
    shape('M368 208C368 184 374 174 384 174S400 184 400 208Z', C.soft, 1.7), shape(disc(384, 166, 9), C.land, 1.6), shape('M369 164C371 148 397 148 399 164Q384 168 369 164Z', C.hill, 1.6),
    shape('M346 196Q410 212 474 194C468 212 460 222 450 230H370C358 222 350 210 346 196Z', N.lit, 2), pen('M352 208Q410 222 468 206M362 220Q410 230 458 218', 1.4), pen('M346 196Q410 212 474 194', 6), pen('M346 196Q410 212 474 194', 3, C.land), pen(rows(340, 482, 230, 240, 3, 40, 2, 0.7), 2, C.hill)),
  ),
  opposite: plate(
    wash(ALL, C.nLand), wash('M0 0H800V126H0Z', C.nSea), pen(sky(0, 122, 18, 51), 0.8, N.mist), wash('M0 126V122L200 118 380 120 430 112 470 104 520 100 590 102 640 110 700 116 800 118V126Z', '#071720'), pen('M0 126H800', 1, C.nLine), pen(rows(0, 800, 130, 238, 12, 110, 5), 1, N.mist),
    // Theirs looks straight at us, all the way over the water.
    pen(rows(512, 598, 130, 238, 14, 30, 3, 0.7), 2, C.warm), pen(rows(492, 618, 134, 238, 9, 26, 9), 1.6, C.hill), pen(rays(555, 68, 30, 78, 44, 6), 1.2, C.hill), turned('translate(555 119)scale(-.36 .36)translate(-214-240)', post(2.2)), pen(rays(555, 68, 13, 30, 22, 2), 1.4, C.warm), wash(disc(555, 68, 9), C.warm),
    // Ours has turned away.
    `<path d="M214 96L-20 10V190Z" fill="${C.warm}" fill-opacity=".2"/>`, pen('M160 78L0 22M160 90L0 66M160 104L0 128M160 114L0 172', 1, C.hill), post(1),
  ),
};
