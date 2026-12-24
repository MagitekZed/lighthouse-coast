// A thumbnail of each print, small enough to load with the game: one headland, drawn 160 by
// 90, in the manner of each. The settings show these, and a locked print shows its own only
// where a passing beam falls on it.

export interface Scrap {
  readonly day: string;
  /** All that can be made out of it in the dark. */
  readonly night: string;
}

const HEADLAND = 'M160 0V52L147 58L138 50L126 53L119 43L106 45L99 34L88 35L82 23L69 21L64 9L52 0Z';
const RIDGE = 'M112 12L128 7L146 14L149 27L134 34L119 27Z';
const LANE = 'M-4 66C40 74 74 60 104 66S150 80 164 76';
const ring = (n: number, r0: number, r1: number): string =>
  Array.from({ length: n }, (_, i) => { const c = Math.cos((i / n) * 6.283); const s = Math.sin((i / n) * 6.283); return `M${(c * r0).toFixed(1)} ${(s * r0).toFixed(1)}L${(c * r1).toFixed(1)} ${(s * r1).toFixed(1)}`; }).join('');

/** Rows of cut waves. */
const CUTS = Array.from({ length: 60 }, (_, i) => {
  const x = (i % 10) * 18 + (Math.floor(i / 10) % 2) * 9 - 6;
  const y = 14 + Math.floor(i / 10) * 14;
  return `M${x - 6} ${y}Q${x} ${y + 5} ${x + 6} ${y}Q${x} ${y + 8} ${x - 6} ${y}Z`;
}).join('');

export const LINOCUT_SCRAP: Scrap = {
  day: `<path fill="#5aa0a0" d="M0 0H160V90H0Z"/><path fill="#f4e9cf" d="${CUTS}"/>
    <path fill="#15130f" stroke="#f4e9cf" stroke-width="5" paint-order="stroke" d="${HEADLAND}"/>
    <path fill="#f2ab27" d="M112 30L124 6L130 16L136 9L151 31ZM74 8l9 2-8 1ZM88 18l9 2-8 1ZM96 7l8 2-7 1ZM112 38l9 2-8 1ZM140 42l9 2-8 1Z"/><path fill="#f4e9cf" d="M112 30L124 6L125 20L119 30ZM132 30L136 9L137 22Z"/>
    <path fill="none" stroke="#15130f" stroke-width="4.5" stroke-dasharray="9 5" d="${LANE}"/>
    <path fill="#15130f" d="M84 50L88 20H100L104 50Z"/><path fill="#f4e9cf" d="M87 47L90 24H98L101 47Z"/><path fill="#cf3019" d="M89.3 30H98.6L99.4 36H88.6ZM88 41H100.4L101 47H87.3ZM88 14L94 7L100 14Z"/><path fill="#f2ab27" stroke="#15130f" stroke-width="2" d="M90 14H98V22H90Z"/>`,
  night: `<path fill="#07090b" d="M0 0H160V90H0Z"/><path fill="#14363f" d="${CUTS}"/><path fill="#040506" d="${HEADLAND}"/>`,
};

export const CHART_SCRAP: Scrap = {
  day: `<path fill="#eaf1ef" d="M0 0H160V90H0Z"/><path fill="none" stroke="#d2e6e8" stroke-width="34" d="${HEADLAND}"/><path fill="none" stroke="#b4d7df" stroke-width="15" d="${HEADLAND}"/>
    <path fill="#e2c67a" stroke="#1d2b36" stroke-width="1.6" d="${HEADLAND}"/><path fill="#d1ae5c" stroke="#7d6436" stroke-width="3" stroke-dasharray=".8 1.6" d="${RIDGE}"/>
    <path fill="none" stroke="#1d2b36" stroke-width="1.1" d="${LANE}"/><path fill="none" stroke="#1d2b36" stroke-opacity=".17" d="M40 0V90M120 0V90M0 45H160"/>
    <g transform="translate(34 40)" stroke="#a81e63" fill="none" stroke-opacity=".75"><circle r="15" stroke-width=".7"/><path stroke-width=".8" d="${ring(24, 12.5, 15)}"/><path fill="#a81e63" stroke="none" d="M0-13L2-2 13 0 2 2 0 13-2 2-13 0-2-2Z"/></g>
    <path fill="#a81e63" d="M92 27L79 45Q75 50 81 49Z"/><circle cx="93" cy="26" r="4" fill="#f6f2e2" stroke="#1d2b36" stroke-width="1.6"/>`,
  night: `<path fill="#123440" d="M0 0H160V90H0Z"/><path fill="#0b1e29" stroke="#1d4a54" d="${HEADLAND}"/>`,
};
