import { density, GRADES, Quality } from './quality';

const PAGE = { width: 1920, height: 1080, screen: 1 };
/** Runs frames as long as `slow(level)` seconds for so many seconds, and lists the grades passed through. */
function play(q: Quality, seconds: number, slow: (level: number) => number, page = PAGE): number[] {
  const seen = [q.level];
  for (let t = 0; t < seconds;) {
    const dt = slow(q.level);
    t += dt;
    if (q.frame(dt, page)) seen.push(q.level);
  }
  return seen;
}

describe('grades of print', () => {
  it('never change on a fast computer, nor for a hitch or a slow second', () => {
    const q = new Quality();
    expect(play(q, 60, () => 1 / 60)).toEqual([0]);
    play(q, 1.2, () => 0.05);
    expect(play(q, 20, () => 1 / 60)).toEqual([0]);
    for (let i = 0; i < 40; i++) {
      q.frame(i % 2 ? 0.2 : 1, PAGE);
      play(q, 0.6, () => 1 / 60);
    }
    expect(q.level).toBe(0);
  });

  it('step down until frames are quick, passing over grades that would change nothing', () => {
    const q = new Quality();
    // 1920 x 1080 has too few pixels for the second grade to make any difference.
    expect(play(q, 30, (l) => (l >= 3 ? 1 / 60 : 0.03))).toEqual([0, 2, 3]);
    const big = new Quality();
    expect(play(big, 30, (l) => (l >= 1 ? 1 / 60 : 0.03), { width: 3840, height: 2160, screen: 1 })).toEqual([0, 1]);
  });

  it('go straight down on a very slow one, and stay there', () => {
    const q = new Quality();
    expect(play(q, 30, (l) => [0.13, 0.13, 0.1, 0.06, 0.035][l]!)).toEqual([0, 2, 4]);
    const crawl = new Quality();
    expect(play(crawl, 30, (l) => [0.46, 0.22, 0.09, 0.06, 0.038][l]!, { width: 3840, height: 2160, screen: 1 })).toEqual([0, 2, 4]);
  });

  it('come back up when the trouble has passed, less and less often if it returns', () => {
    const q = new Quality();
    play(q, 8, (l) => (l >= 2 ? 1 / 60 : 0.03));
    expect(q.level).toBe(2);
    const seen = play(q, 600, (l) => (l >= 2 ? 1 / 60 : 0.03));
    expect(seen.filter((l) => l === 0).length).toBeGreaterThan(0);
    expect(seen.length).toBeLessThan(12);
    expect(play(q, 2000, () => 1 / 60).at(-1)).toBe(0);
  });

  it('give the good picture back where nothing helps, as on a screen that shows 30 a second', () => {
    const q = new Quality();
    const seen = play(q, 60, () => 1 / 30);
    expect(seen.at(-1)).toBe(0);
    expect(play(q, 600, () => 1 / 30)).toEqual([0]);
  });

  it('hold where they are told to', () => {
    const q = new Quality();
    q.hold(3);
    expect(play(q, 20, () => 0.1)).toEqual([3]);
    q.hold(null);
    expect(play(q, 20, () => 0.1).length).toBeGreaterThan(1);
  });

  it('never print finer than the screen or the budget', () => {
    for (const g of GRADES) {
      for (const [w, h, screen] of [[390, 844, 3], [1920, 1080, 1], [3840, 2160, 1], [1280, 800, 2]] as const) {
        const d = density(g, w, h, screen);
        expect(d).toBeLessThanOrEqual(Math.min(2, screen));
        expect(w * h * d * d).toBeLessThanOrEqual(g.pixels * 1.0001);
      }
    }
  });
});
