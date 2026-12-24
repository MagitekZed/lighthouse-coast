import { WORLD_H, WORLD_W } from '../../game/tuning';
import { layChart, opening } from './surround';

const WINDOWS = [[1066, 877], [1440, 900], [1920, 1080], [1024, 768], [2560, 1080], [844, 390], [768, 1024], [390, 844]] as const;

describe('the sheet round the chart', () => {
  it.each(WINDOWS)('shows the whole chart, as large as it goes, at %i x %i', (w, h) => {
    const { s, x, y } = layChart(w, h, false);
    expect(x).toBeGreaterThanOrEqual(-1e-6);
    expect(y).toBeGreaterThanOrEqual(-1e-6);
    expect(x + WORLD_W * s).toBeLessThanOrEqual(w + 1e-6);
    expect(y + WORLD_H * s).toBeLessThanOrEqual(h + 1e-6);
    expect(Math.min(w - WORLD_W * s, h - WORLD_H * s)).toBeCloseTo(0);
  });
  it.each(WINDOWS)('runs the title picture off every edge at %i x %i', (w, h) => {
    const { s, x, y } = layChart(w, h, true);
    expect(Math.max(x, y)).toBeLessThan(0);
    expect(x + WORLD_W * s).toBeGreaterThan(w);
    expect(y + WORLD_H * s).toBeGreaterThan(h);
  });
  it.each([...WINDOWS, [1280, 800], [1024, 640]] as const)('keeps a frame in sight on every side at %i x %i', (width, height) => {
    const fit = layChart(width, height, false);
    const [x0, y0, x1, y1] = opening({ width, height, dpr: 1, fit });
    // Either there is a margin for it, or it takes a few pixels of the chart's rim.
    for (const side of [fit.x + x0 * fit.s, fit.y + y0 * fit.s, width - fit.x - x1 * fit.s, height - fit.y - y1 * fit.s]) expect(side).toBeGreaterThanOrEqual(7 - 1e-6);
    expect(Math.max(x0, y0) * fit.s).toBeLessThanOrEqual(11 + 1e-6);
  });
});
