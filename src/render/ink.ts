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
