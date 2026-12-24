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
  ink: 0x211a15, paper: 0xf8efd9, magenta: 0x9a1642, danger: 0xc02a10, lost: 0x8f4a0c, roof: 0xb9593a,
  colza: 0xf0bb1c, rock: 0xcdbf9c,
  nPaper: 0xefe4c8, nDeep: 0x0a121a, nLand: 0x05080c, nQuiet: 0x7f98a4, nMagenta: 0xffc65c,
  nDanger: 0xff6d4a, warm: 0xffe9b4, amber: 0xf2b45a,
} as const;

export const INK = {
  /** Working ink: dark by day, paper-pale by night. */
  main: ink(HEX.ink, 1, HEX.nPaper, 1),
  /** Dark on both plates: for line work inside a symbol that has a pale body. */
  etch: ink(HEX.ink, 1, 0x05080c, 1),
  /** Printed furniture that should sit back. */
  quiet: ink(HEX.ink, 0.62, HEX.nQuiet, 0.62),
  faint: ink(HEX.ink, 0.1, HEX.nQuiet, 0.055),
  rose: ink(0x5a2b22, 0.85, HEX.nQuiet, 0.34),
  roseFill: ink(0x9a1642, 0.75, HEX.nQuiet, 0.3),
  hachure: ink(0x35271a, 0.92, HEX.nQuiet, 0.34),
  /** Fields, walls, trees and cottages: all but gone at night, so a beam finds them. */
  scene: ink(0x44361f, 0.74, HEX.nQuiet, 0.12),
  sceneSoft: ink(0x54462c, 0.5, HEX.nQuiet, 0.065),
  scenePaper: ink(0xf4ebcd, 1, 0x070b10, 1),
  sceneRoof: ink(0xc67a55, 0.95, 0x0c1218, 1),
  leaf: ink(0xb9c08a, 1, 0x090f13, 1),
  washGreen: ink(0x9fb06c, 0.36, 0, 0),
  washOchre: ink(0xe2b458, 0.34, 0, 0),
  washRose: ink(0xd8977a, 0.26, 0, 0),
  /** Body of a symbol, knocked out of whatever is underneath. */
  paper: ink(HEX.paper, 1, HEX.nDeep, 1),
  casing: ink(HEX.paper, 0.82, 0x070d14, 0.7),
  magenta: ink(HEX.magenta, 1, HEX.nMagenta, 1),
  danger: ink(HEX.danger, 1, HEX.nDanger, 1),
  lost: ink(HEX.lost, 1, HEX.amber, 0.7),
  /** Washes multiply what is under them. */
  light: ink(0xffeaae, 0.6, 0xffffff, 0),
  blush: ink(0xffc8a2, 0.62, 0xffffff, 0),
  lantern: ink(0xd98a00, 1, HEX.warm, 1),
  gold: ink(0xd39a1e, 1, 0xffc65c, 1),
  pale: ink(HEX.paper, 1, HEX.nPaper, 1),
  /** Towers and sails keep a little of the moon. */
  tower: ink(0xfdf7e6, 1, 0xb4b9b4, 1),
  towerDark: ink(0x9a1642, 1, 0x4b5359, 1),
  sail: ink(0xfdf7e6, 1, 0xd2d2c4, 1),
  sailDim: ink(0xd9cfb8, 1, 0x59656c, 1),
  hull: ink(0x33231a, 1, 0x2c373f, 1),
  stripe: ink(0xf3dfae, 1, 0xefe4c8, 1),
  shade: ink(HEX.ink, 1, HEX.nLand, 1),
  roof: ink(HEX.roof, 1, 0x28343c, 1),
  roofLit: ink(0xd98a62, 1, 0x3a4850, 1),
  wall: ink(0xfaf1da, 1, 0x141d25, 1),
  colza: ink(HEX.colza, 1, 0x77703a, 0.9),
  soil: ink(0xe8cf7c, 1, 0x11191c, 1),
  track: ink(0x35271a, 0.95, HEX.nQuiet, 0.6),
  trackBed: ink(HEX.paper, 0.8, 0x070b10, 0.8),
  stone: ink(HEX.rock, 1, 0x4a5a62, 1),
} as const;
