// Five inks and a sheet of paper. Every mark carries the ink it prints in by day and the
// ink it prints in by night; the shaders pick between them per pixel, so a mark inside a
// beam turns back into its daytime self.
export interface Ink {
  readonly day: number;
  readonly night: number;
}

const pack = (hex: number, alpha: number): number =>
  ((Math.round(alpha * 255) << 24) | ((hex & 0xff) << 16) | (hex & 0xff00) | (hex >> 16)) >>> 0;

export const ink = (day: number, dayAlpha: number, night: number, nightAlpha: number): Ink => ({
  day: pack(day, dayAlpha),
  night: pack(night, nightAlpha),
});

export const HEX = {
  black: 0x15130f, paper: 0xf4e9cf, blue: 0x5aa0a0, yellow: 0xf2ab27, red: 0xcf3019,
  /** The same inks as they show at night. */
  nBlack: 0x07090b, nPaper: 0xf1e6ca, nBlue: 0x3f8088, nYellow: 0xffbe3d, nRed: 0xff4f2e,
} as const;
const H = HEX;

export const INK = {
  /** Working ink: dark by day, paper-pale by night. */
  main: ink(H.black, 1, H.nPaper, 1),
  /** The key block: black on both plates. */
  key: ink(H.black, 1, H.nBlack, 1),
  /** Paper showing on both plates. */
  paper: ink(H.paper, 1, H.nPaper, 1),
  /** Cleared ground round a mark, so it never tangles with the waves. */
  clear: ink(H.paper, 1, H.nBlack, 1),
  /** The compass: ornament, so it stays in the sea's own colour. */
  rose: ink(0x2f6c74, 1, 0x1b424c, 1),
  /** Rocks: plain to see at night, but never as bright as a ship. */
  rock: ink(H.black, 1, 0x86aaa3, 1),
  peak: ink(H.paper, 1, 0x3c666c, 1),
  quiet: ink(H.black, 0.85, H.nBlue, 1),
  blue: ink(H.blue, 1, H.nBlue, 1),
  red: ink(H.red, 1, H.nRed, 1),
  danger: ink(H.red, 1, H.nRed, 1),
  yellow: ink(H.yellow, 1, H.nYellow, 1),
  sail: ink(H.red, 1, H.nPaper, 1),
  /** Yellow by night only: what a lamp or a rescue throws. */
  spark: ink(H.red, 1, H.nYellow, 1),
  track: ink(0xe2cf9f, 1, 0x4c6b70, 1),
  wall: ink(H.paper, 1, 0x8ba39d, 1),
  roof: ink(H.red, 1, 0x7c2c20, 1),
  window: ink(H.black, 1, H.nYellow, 1),
  crop: ink(H.yellow, 1, 0x9a701f, 1),
  /** Washes multiply what is under them. */
  light: ink(0xffe9a8, 0.9, 0xffffff, 0),
} as const;
