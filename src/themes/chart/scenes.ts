// What is met between two coasts of a run: four engravings, 800 by 240, for the head of the sheet that asks about it.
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
};
