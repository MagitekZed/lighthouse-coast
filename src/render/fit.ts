import { WORLD_H, WORLD_W } from '../game/tuning';
import type { Fit } from './print';

/** Windows this narrow are laid out as a phone is. */
export const PHONE = 760;
/** How deep the panels along the top are there, in css pixels. */
const PHONE_TOP = 170;
/** On a phone the chart hangs just under the top panels, so that whatever is said about it has the sea below to itself. Elsewhere, `rest`. */
export const phoneRest = (width: number, height: number, rest: number): number =>
  (width <= PHONE ? Math.min(0.5, PHONE_TOP / Math.max(1, height - (width * WORLD_H) / WORLD_W)) : rest);

/** The whole chart, as large as it goes. `rest` is how the room left over is shared: 0 all below, 1 all above. */
export function fitChart(width: number, height: number, rest = 0.5): Fit {
  const s = Math.min(width / WORLD_W, height / WORLD_H);
  return { s, x: (width - WORLD_W * s) / 2, y: (height - WORLD_H * s) * rest };
}

/** Runs off every edge of the page by a little, so the chart's own rim is out of sight. */
export function coverPage(width: number, height: number): Fit {
  const s = Math.max(width / WORLD_W, height / WORLD_H) * 1.03;
  return { s, x: (width - WORLD_W * s) / 2, y: (height - WORLD_H * s) / 2 };
}

/** Towers, ships and crosses stand this much larger than usual on a chart too small to show them well, up to `most`. */
export const stature = (scale: number, most: number): number => Math.max(1, Math.min(most, 0.5 / scale));
