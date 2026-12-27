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
    1, 6, 7, 10, 12, 16, 17, 19, 26, 27, 31, 33, 38, 42, 43, 44, 46, 47, 49, 51, 55, 56, 58, 60, 62, 65, 67, 68, 69, 70, 72, 73, 75, 81,
    84,
  ],
  'old-station': [
    // Half of them open the Old Deep first. The old lamps suit it, so few such deals are hard enough, and it took 500 seeds to find these.
    1, 5, 8, 14, 16, 18, 27, 28, 29, 31, 33, 34, 36, 39, 40, 41, 55, 58, 60, 61, 64, 72, 77, 78, 82, 87, 88, 91, 218, 224, 292,
    295, 305, 331, 332, 341, 347, 360, 366, 370, 375, 395, 419, 429, 445, 476, 477, 482, 487,
  ],
  'shifting-bar': [
    2, 3, 6, 8, 9, 10, 12, 15, 18, 20, 21, 22, 25, 29, 31, 35, 36, 37, 38, 41, 42, 44, 47, 48, 49, 53, 54, 55, 56, 58, 59, 60,
  ],
  'equinox': [
    1, 2, 3, 5, 12, 13, 14, 15, 17, 18, 20, 22, 24, 27, 28, 30, 31, 34, 35, 36, 42, 45, 47, 48, 49, 51, 53, 54, 56,
  ],
};

/** The next attempt at a coast: any of its deals but the last one played. */
export function drawDeal(coast: string, last: number | undefined, r: () => number): number {
  const all = DEALS[coast]!;
  const others = all.filter((seed) => seed !== last);
  const from = others.length > 0 ? others : all;
  return from[Math.floor(r() * from.length)]!;
}
