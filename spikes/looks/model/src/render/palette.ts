// Two lights on one model: every mark carries its colour in sunlight and its colour
// by moonlight. The shaders pick between them per pixel, so whatever a beam touches
// turns back into its daytime self.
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

const scale = (hex: number, k: number): number => {
  const c = (s: number): number => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
};
/** What moonlight leaves of a painted colour: little of it, and that little blue. */
const moonlit = (hex: number, k = 1): number => {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  const l = r * 0.3 + g * 0.5 + b * 0.2;
  const c = (v: number, tint: number): number => Math.min(255, Math.round((v * 0.45 + l * 0.55) * tint * k));
  return (c(r, 0.25) << 16) | (c(g, 0.33) << 8) | c(b, 0.47);
};
export const paint = (hex: number, k = 1, night = 1): Ink => ink(scale(hex, k), 1, moonlit(scale(hex, k), night), 1);

/** A round thing's tones from its lit side to its dark side. */
export const tones = (hex: number, night = 1): readonly Ink[] => [0.98, 1.06, 1, 0.86, 0.7, 0.56].map((k) => paint(hex, k, night));

export const HEX = {
  ink: 0x2b1d12, paper: 0xfff4da, danger: 0xd12a14, lost: 0xffb52e,
  nPaper: 0xfff1cf, nDeep: 0x050b15, nLand: 0x04070d,
  nDanger: 0xff6a4a, warm: 0xffd68a, gold: 0xffc95e,
} as const;

export const INK = {
  /** The white cord the lanes are laid with, and the dark it stands on. */
  cord: ink(0xfffaf0, 1, 0xfff0d2, 1),
  cordShade: ink(0x06232e, 0.62, 0x01040a, 0.8),
  thread: ink(0xfffaf0, 0.75, 0x86aec6, 0.62),
  casing: ink(0xfff6e0, 0.95, 0x01040a, 0.6),
  danger: ink(HEX.danger, 1, HEX.nDanger, 1),
  dangerDeep: ink(0x6b0f06, 0.75, 0x240503, 0.85),
  lost: ink(HEX.lost, 1, HEX.lost, 0.9),
  /** The keeper's own marks: brass on a dark seat. */
  aim: ink(0xffe9ad, 1, 0xffd98f, 1),
  seat: ink(0x26170a, 0.62, 0x01040a, 0.75),
  light: ink(0xffe9b0, 0.1, 0xffffff, 0),
  wedge: ink(0xffd070, 0.34, 0xffffff, 0),
  peg: ink(0x2a190b, 0.75, 0x2a190b, 0.7),
  pegRim: ink(0xfff2cf, 0.8, 0xfff2cf, 0.4),
  paper: ink(HEX.paper, 1, HEX.paper, 1),
  shadow: ink(0x0c1f26, 0.46, 0x000000, 0.5),
  shadowSea: ink(0x04222e, 0.42, 0x000000, 0.45),
  foam: ink(0xffffff, 0.9, 0xa9c9da, 0.6),
  // Lights, all added to what is behind them.
  lamp: ink(0xffd98a, 0.3, 0xffc766, 1),
  window: ink(0x5a4630, 1, 0xffcf73, 1),
  windowGlow: ink(0xffc766, 0, 0xffa53c, 0.6),
  ember: ink(0xff4a22, 0.8, 0xff3a16, 1),
  gold: ink(0xffc33a, 1, 0xffcf6a, 1),
  white: ink(0xffffff, 1, 0xfff6dd, 1),
  green: ink(0x2f9a5c, 1, 0x4dffa0, 1),
  outline: ink(0x2a1a10, 0.85, 0x02050b, 0.9),
  rose: ink(0xffffff, 0.2, 0x9cc4dc, 0.1),
} as const;
