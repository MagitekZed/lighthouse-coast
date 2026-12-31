// The deals a challenge is drawn from: seeds of `challengeOf`, coast by coast, that bots have played on two seed
// sets and found fair on both. `npm run solve deals <coast> [from] [count] [seedSet]` tries more, and CLAUDE.md says
// when all of them have to be tried again.

export const DEALS: Readonly<Record<string, readonly number[]>> = {
  'first-light': [
    2, 4, 5, 8, 16, 23, 29, 31, 32, 35, 37, 53, 57, 59, 62, 69, 70, 76, 77, 84, 94, 110, 111, 114, 117, 122, 126,
  ],
  'two-clocks': [
    7, 8, 9, 10, 12, 13, 14, 17, 19, 24, 26, 28, 33, 36, 37, 38, 40, 48, 54, 57, 58, 59, 64, 67, 68, 70, 71,
  ],
  'blind-side': [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 23, 27, 29, 33, 36, 38, 40, 41, 46, 50, 52, 55, 65, 67, 69, 70,
  ],
  'yellow-fields': [
    2, 4, 8, 9, 13, 14, 15, 17, 19, 23, 24, 25, 26, 27, 28, 29, 30, 33, 34, 36, 37, 39, 44, 47, 48, 52, 53, 55, 56,
  ],
  'stepping-stones': [
    2, 3, 4, 5, 8, 15, 24, 25, 29, 31, 34, 36, 39, 40, 42, 46, 47, 48, 52, 54, 55, 58, 60, 61, 62, 67, 68, 69, 70, 72, 73, 74, 75, 76,
    78, 84,
  ],
  'haar': [
    // Few deals that open The Haaf first are hard enough, so those were looked for by themselves, as far as seed 500.
    6, 7, 16, 27, 31, 33, 38, 42, 43, 44, 47, 55, 56, 68, 70, 72, 73, 75, 81, 88, 93, 98, 99, 106, 109, 112, 113, 118, 120, 125,
    127, 129, 152, 157, 185, 190, 200, 204, 230, 242, 258, 279, 291, 296,
  ],
  'old-station': [
    // Fewer of these open the Old Deep first: the old lamps suit it, and many such deals are too easy.
    1, 5, 14, 16, 33, 36, 39, 40, 41, 55, 61, 64, 77, 82, 87, 88, 91, 218, 331, 341, 366, 370, 419, 445, 496, 497, 498, 499, 525,
    528, 530, 532, 534, 535, 545, 546, 547, 553, 560, 563, 564,
  ],
  'shifting-bar': [
    2, 3, 8, 9, 10, 12, 15, 18, 20, 22, 31, 38, 42, 47, 48, 49, 53, 55, 56, 60, 61, 63, 64, 69, 74, 75, 76, 77, 79, 80, 82, 84, 86,
    87, 91, 95, 100,
  ],
  'equinox': [
    2, 12, 13, 18, 20, 22, 24, 27, 28, 30, 34, 35, 36, 42, 47, 49, 51, 53, 54, 56, 57, 58, 61, 62, 63, 65, 68, 70, 77, 82, 83, 85,
    89,
  ],
  'long-gallery': [
    // About one seed in four was fair: with all the water uncharted, a chain of mirrors has to be judged by eye.
    1, 2, 3, 10, 13, 14, 16, 20, 35, 36, 43, 44, 50, 51, 53, 60, 65, 66, 67, 68, 69, 72, 81, 91,
  ],
  'oxbow': [
    // 2, 5 and 11 were fair too, but a builder who knows nothing of flat water does as well on them as one who does.
    6, 10, 12, 15, 19, 26, 27, 28, 29, 30, 31, 42, 43, 44, 49, 50, 52, 54, 55, 67, 70, 71, 75, 76, 80, 81, 85, 91, 92,
  ],
};

/** The next attempt at a coast: any of its deals but the last one played. */
export function drawDeal(coast: string, last: number | undefined, r: () => number): number {
  const all = DEALS[coast]!;
  const others = all.filter((seed) => seed !== last);
  const from = others.length > 0 ? others : all;
  return from[Math.floor(r() * from.length)]!;
}
