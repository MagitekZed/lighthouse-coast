// One ink, two plates: every mark carries the colour it prints in by day and the
// colour it prints in by night. The shaders pick between them per pixel, so a mark
// inside a beam turns back into its daytime self.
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
  ink: 0x1d2b36, paper: 0xf6f2e2, magenta: 0xa81e63, danger: 0xc8371f, lost: 0x9a5a16, roof: 0xb4583a,
  colza: 0xf4c20d, rock: 0x8c7b5a,
  nPaper: 0xe8efe4, nDeep: 0x123440, nLand: 0x0b1e29, nQuiet: 0x6f9ca0, nMagenta: 0xff7db4,
  nDanger: 0xff7a5c, warm: 0xfff3cf, amber: 0xf2b45a,
} as const;

export const INK = {
  /** Working ink: dark by day, paper-pale by night. */
  main: ink(HEX.ink, 1, HEX.nPaper, 1),
  /** Printed furniture that should sit back. */
  quiet: ink(HEX.ink, 0.62, HEX.nQuiet, 0.8),
  faint: ink(HEX.ink, 0.17, HEX.nQuiet, 0.16),
  hachure: ink(0x7d6436, 0.9, HEX.nQuiet, 0.42),
  /** Body of a symbol, knocked out of whatever is underneath. */
  paper: ink(HEX.paper, 1, HEX.nDeep, 1),
  casing: ink(HEX.paper, 0.6, HEX.nDeep, 0.55),
  magenta: ink(HEX.magenta, 1, HEX.nMagenta, 1),
  danger: ink(HEX.danger, 1, HEX.nDanger, 1),
  lost: ink(HEX.lost, 1, HEX.amber, 0.7),
  /** Washes multiply what is under them. */
  light: ink(0xfff2c6, 0.85, 0xffffff, 0),
  blush: ink(0xf8c4bc, 0.6, 0xffffff, 0),
  lantern: ink(0xd98a00, 1, HEX.warm, 1),
  pale: ink(HEX.paper, 1, HEX.nPaper, 1),
  shade: ink(HEX.ink, 1, HEX.nLand, 1),
  roof: ink(HEX.roof, 1, 0x2a4a55, 1),
  roofLit: ink(0xc97050, 1, 0x35596a, 1),
  colza: ink(HEX.colza, 1, 0x8c8a3c, 0.85),
  soil: ink(0xd8b14a, 1, 0x1b3a38, 1),
  track: ink(0x5b4a2c, 0.95, HEX.nQuiet, 0.75),
  trackBed: ink(HEX.paper, 0.45, HEX.nDeep, 0.5),
  stone: ink(HEX.rock, 1, 0x5d8085, 1),
} as const;
