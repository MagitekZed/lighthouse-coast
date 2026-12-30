import type { Ghost, View } from '../app/view';
import type { GiftId } from '../game/gifts';
import { clockBearing } from '../game/light';
import { CAMPAIGN } from '../game/maps';
import { newSession, place, quoteAt, setCounter, setFacing, setLens, step, type Session } from '../game/session';
import { at, coast } from '../game/testkit';
import { BUOY_RADIUS, CELL, COLS, DT, GIFT, LAST, LENS, MIRROR, PERIOD, ROWS, TAU, TWIST, WORLD_H, WORLD_W } from '../game/tuning';
import type { BuildKind } from '../game/types';
import { worksAt } from '../game/world';
import { callAt, onSheet } from './lay';
import { buildSpots, hourShown, planInHand, ReachCache, rehearsal, type PlannedLight } from './plan';

const aboard = (...gifts: GiftId[]): Session => newSession(coast({ run: { leg: 1, from: 'test', water: 'fair', seed: 5, gifts, crew: [], pledge: null } }));
const looking = (over: Partial<View> = {}): View => ({
  screen: 'play', tool: null, ghost: null, selected: null, hover: null, aiming: false, pointer: null, reach: null, paused: false, speed: 1,
  settings: { music: 0, effects: 0, reducedMotion: false, dimLight: false }, run: null, count: 0, unsaved: false, ...over,
});
const ghost = (s: Session, kind: BuildKind, col: number, row: number, facing: number): Ghost =>
  ({ kind, cell: at(col, row), ...worksAt(kind, at(col, row)), facing, quote: quoteAt(s, kind, at(col, row)), aiming: true, forecast: null });
const light = (s: Session, view: View): PlannedLight => {
  const plan = planInHand(s, view, new ReachCache());
  if (plan?.kind !== 'light') throw new Error('no light in hand');
  return plan.light;
};
const RANGE = LENS.standard.range;

describe('the dots that show where a tool can go', () => {
  it.each(CAMPAIGN)('stand in every cell that would take it on $name, and in no other', (map) => {
    const s = newSession({ ...map, unlocks: ['lamp', 'mirror', 'buoy', 'field'], opensAtNight: false }, 7);
    s.oil = 9999;
    for (let k = 0, built = 0; k < COLS * ROWS && built < 3; k += 37) if (place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 0)) built++;
    for (const tool of ['lamp', 'mirror', 'buoy', 'field'] as const) {
      const dots = new Set(buildSpots(s.world, s, tool).map((p) => `${(p.x - CELL / 2) / CELL},${(p.y - CELL / 2) / CELL}`));
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
        expect(dots.has(`${col},${row}`), `${tool} ${col},${row}`).toBe(quoteAt(s, tool, { col, row }).refusal === null);
      }
    }
  });

  it('are all gone once the one great light stands', () => {
    const s = aboard('great');
    expect(buildSpots(s.world, s, 'lamp').length).toBeGreaterThan(0);
    place(s, 'lamp', at(10, 5));
    expect(buildSpots(s.world, s, 'lamp')).toEqual([]);
    expect(buildSpots(s.world, s, 'mirror').length).toBeGreaterThan(0);
  });
});

describe('the light in hand', () => {
  it('snaps to its partner when it is aimed exactly opposite, and lengthens the partner too', () => {
    const s = aboard('pair');
    const b = place(s, 'lamp', at(10, 5), 1)!;
    const near = looking({ ghost: ghost(s, 'lamp', 20, 5, 1 + Math.PI - 0.05) });
    const exact = looking({ ghost: ghost(s, 'lamp', 20, 5, 1 + Math.PI) });
    expect(light(s, near)).toMatchObject({ range: RANGE, partners: [] });
    expect(light(s, exact).range).toBeCloseTo(RANGE * GIFT.pairReach);
    expect(light(s, exact).partners).toEqual([b]);
    expect(rehearsal(s, exact)[0]!.far / rehearsal(s, near)[0]!.far).toBeCloseTo(GIFT.pairReach);
    // The one in hand is drawn by itself: only what stands is seen to turn.
    expect(rehearsal(s, exact)).toHaveLength(1);
  });

  it('reaches further in the hand with the burning glass, and says so only then', () => {
    const s = aboard('glass');
    const b = place(s, 'lamp', at(10, 5), 1)!;
    const { grasp, range } = light(s, looking({ selected: b.id }));
    expect(range).toBe(RANGE);
    expect(grasp!.range).toBe(RANGE * GIFT.heldReach);
    const plain = aboard('lash');
    const c = place(plain, 'lamp', at(10, 5), 1)!;
    expect(light(plain, looking({ selected: c.id })).grasp).toBeNull();
  });

  it('shows the great light no further than the edge of the chart', () => {
    const s = aboard('great');
    const b = place(s, 'lamp', at(10, 5), 1)!;
    const { outline, grasp } = light(s, looking({ selected: b.id }));
    expect(grasp).toBeNull();
    outline.forEach((v, i) => {
      expect(v).toBeGreaterThan(-0.01);
      expect(v).toBeLessThan((i % 2 ? WORLD_H : WORLD_W) + 0.01);
    });
    // Right into the furthest corner.
    expect(outline.some((v, i) => i % 2 === 0 && v > WORLD_W - 1 && outline[i + 1]! > WORLD_H - 1)).toBe(true);
  });

  it('is promised to a mirror that only another mirror can feed', () => {
    for (const [gift, fed] of [['hall', true], ['lash', false]] as const) {
      const s = aboard(gift);
      place(s, 'lamp', at(5, 5), 0);
      const first = place(s, 'mirror', at(15, 5), 0)!;
      expect(planInHand(s, looking({ selected: first.id }), new ReachCache())).not.toBeNull();
      const far = looking({ ghost: ghost(s, 'mirror', 15 + Math.floor(MIRROR.range / CELL), 5, 1) });
      expect(planInHand(s, far, new ReachCache()) !== null).toBe(fed);
    }
  });

  it('shows how far a bell will be heard once it is woken', () => {
    const woken = (...gifts: GiftId[]): unknown => {
      const s = aboard(...gifts);
      const before = planInHand(s, looking({ ghost: ghost(s, 'buoy', 10, 15, 0) }), new ReachCache());
      // Nothing is lit yet, so nothing could wake it.
      expect(before).toMatchObject({ kind: 'buoy', woken: 0 });
      place(s, 'lamp', at(10, 5), 1);
      return planInHand(s, looking({ ghost: ghost(s, 'buoy', 10, 15, 0) }), new ReachCache());
    };
    expect(woken('bells')).toMatchObject({ kind: 'buoy', woken: BUOY_RADIUS * GIFT.wokenReach });
    expect(woken('lash')).toMatchObject({ kind: 'buoy', woken: 0 });
  });
});

describe('one part of a night that changes', () => {
  const dark = (last: 'dark' | 'storm', ...cols: number[]): Session => {
    const map = coast({});
    const s = newSession({ ...map, startOil: 9999, nights: map.nights.map((n) => ({ ...n, last })) });
    for (const col of cols) place(s, 'lamp', at(col, 5), 1);
    return s;
  };

  it('is asked for by nobody unless a part is chosen', () => {
    const s = dark('dark', 10, 20);
    expect(s.forecast.parts.length).toBeGreaterThan(1);
    expect(hourShown(s, looking())).toBeNull();
    expect(rehearsal(s, looking())).toHaveLength(2);
  });

  it('shows no light from a lamp that is out in it', () => {
    const s = dark('dark', 10, 20);
    const part = s.forecast.parts.length - 1;
    const [out] = [...s.forecast.parts[part]!.hour.failing.keys()];
    const other = s.buildings.find((b) => b.id !== out)!;
    expect(rehearsal(s, looking({ part })).map((r) => r.x)).toEqual([other.x]);
    expect(planInHand(s, looking({ part, selected: out! }), new ReachCache())).toBeNull();
    expect(light(s, looking({ part, selected: other.id })).range).toBe(RANGE);
    expect(light(s, looking({ part: 0, selected: out! })).range).toBe(RANGE);
  });

  it('shows a lamp that burns low in it, and one in the storm, at no more than its reach then', () => {
    const only = dark('dark', 10);
    const low = only.forecast.parts.findIndex((p) => p.hour.failing.size > 0);
    expect(light(only, looking({ part: low, selected: only.buildings[0]!.id })).range).toBeCloseTo(RANGE * TWIST.badOil.low);
    expect(rehearsal(only, looking({ part: low }))[0]!.far).toBeLessThan(rehearsal(only, looking({ part: 0 }))[0]!.far);
    const storm = dark('storm', 10);
    expect(light(storm, looking({ part: 1, selected: storm.buildings[0]!.id })).range).toBeCloseTo(RANGE * LAST.storm.reach);
  });
});

describe('a ring that runs off the chart', () => {
  it('is drawn only where it is on it, in one piece where it can be', () => {
    expect(onSheet(800, 500, 200)).toEqual([[0, TAU]]);
    const [part, ...rest] = onSheet(WORLD_W, 500, 200);
    expect(rest).toEqual([]);
    expect(part![0]).toBeCloseTo(Math.PI / 2, 1);
    expect(part![1]).toBeCloseTo((3 * Math.PI) / 2, 1);
    // Wide enough to leave the chart by the top and the foot, it comes in two.
    expect(onSheet(800, 500, 600)).toHaveLength(2);
    expect(onSheet(800, 500, 2000)).toEqual([]);
  });
});

describe('the call of the horn', () => {
  it('goes out to the edge of its earshot, and only then does the edge ring, and falls quiet before the next', () => {
    expect(callAt(0, true)).toEqual({ out: 0, loud: 0 });
    const early = callAt(0.5, true);
    expect(early.out).toBeGreaterThan(0.5);
    expect([early.out! < 1, early.loud]).toEqual([true, 0]);
    expect(callAt(1.1, true)).toEqual({ out: null, loud: 1 });
    for (const moving of [true, false]) for (const since of [PERIOD / 2, Infinity]) expect(callAt(since, moving)).toEqual({ out: null, loud: 0 });
    // With nothing moving there is no ring on its way, so the edge says it at once.
    expect(callAt(0, false)).toEqual({ out: null, loud: 1 });
  });
});

describe('lamps rehearsing by day', () => {
  it('turn the way they will by night', () => {
    const s = aboard('counter');
    const on = place(s, 'lamp', at(10, 5), 1)!;
    const back = place(s, 'lamp', at(20, 5), 2)!;
    setCounter(s, back.id, true);
    for (let i = 0; i < 90; i++) step(s, DT);
    expect(rehearsal(s, looking()).map(({ angle, spin }) => ({ angle, spin }))).toEqual([
      { angle: clockBearing(on.facing, s.clock), spin: 1 }, { angle: clockBearing(back.facing, s.clock, -1), spin: -1 },
    ]);
  });

  it('show both beams of a twin lens', () => {
    const s = aboard('pair');
    const b = place(s, 'lamp', at(10, 5), 1)!;
    setLens(s, b.id, 'twin');
    setFacing(s, b.id, 2);
    expect(rehearsal(s, looking())).toHaveLength(2);
  });
});
