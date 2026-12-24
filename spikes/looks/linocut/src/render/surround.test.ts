import { WORLD_H, WORLD_W } from '../game/tuning';
import { layChart } from './surround';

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
});
