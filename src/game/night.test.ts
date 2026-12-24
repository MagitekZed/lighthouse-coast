import { describe, expect, it } from 'vitest';
import type { SimEvent } from './types';
import { DT, FOUNDER, HAND_OIL, OMEGA, SHIP } from './tuning';
import { angleDiff } from './geometry';
import { clockBearing } from './light';
import { holdLight, pickLamp, releaseLight, schedule, stepNight, type Night } from './night';
import { buildWorld } from './world';
import { at, building, calm, coast, nightWith, reefAt, run } from './testkit';

const sloop = [{ t: 0, lane: 0, kind: 'sloop' as const }];
const open = buildWorld(coast());
/** In the dark a sloop drifts onto this reef every time. */
const snare = buildWorld(coast({ reefs: [{ x: 500, y: 585, r: 40 }] }));
const types = (n: Night) => n.events.map((e) => e.type);
const stepEmpty = (n: Night, b: Parameters<typeof stepNight>[2]) => stepNight(open, n, b, DT);
const last = <T extends SimEvent['type']>(n: Night, type: T) =>
  n.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type).at(-1);

describe('ships in the dark', () => {
  it('are lost but never harmed in open water, and still make the quay', () => {
    const n = nightWith([], calm(), sloop);
    run(open, n, []);
    expect(types(n)).toEqual(['spawn', 'lost', 'home']);
    expect(n).toMatchObject({ home: 1, scraped: 0, lost: 0, earned: SHIP.sloop.pay });
    const quay = open.lanes[0]!.points.at(-1)!;
    const home = last(n, 'home')!;
    expect(Math.hypot(home.x - quay.x, home.y - quay.y)).toBeLessThan(6);
  });

  it('ground on rock and founder after twelve seconds', () => {
    const n = nightWith([], calm(), sloop);
    let aground = 0;
    run(snare, n, [], Infinity, () => { if (n.ships[0]?.state === 'aground') aground += DT; });
    expect(types(n)).toEqual(['spawn', 'lost', 'aground', 'foundered']);
    expect(aground).toBeCloseTo(FOUNDER, 1);
    expect(n).toMatchObject({ home: 0, lost: 1, earned: 0 });
    expect(n.wrecks).toHaveLength(1);
  });

  it('stay on course by ear near a buoy', () => {
    const buoy = [building('buoy', at(9, 13))];
    const n = nightWith(buoy, calm({ weather: 'fog' }), sloop);
    run(snare, n, buoy);
    expect(n).toMatchObject({ home: 1, scraped: 0 });
  });
});

describe('rescue', () => {
  const grounded = (buildings: ReturnType<typeof building>[]): Night => {
    const n = nightWith(buildings, calm(), sloop);
    // Lamps are out until the ship strikes, so every case starts from the same wreck.
    for (const e of n.emitters) e.on = false;
    for (let i = 0; i < 3000 && n.ships[0]?.state !== 'aground'; i++) run(snare, n, buildings, DT);
    expect(n.ships[0]!.state).toBe('aground');
    for (const e of n.emitters) e.on = e.kind === 'lamp';
    return n;
  };

  it('never comes from passing beams, not even four a turn', () => {
    const sets = [
      [building('lamp', at(11, 6))],
      [building('lamp', at(11, 6), 0, 'twin')],
      [building('lamp', at(11, 6)), building('lamp', at(13, 6), Math.PI)],
    ];
    for (const lamps of sets) for (let turn = 0; turn < 8; turn++) {
      const set = lamps.map((b) => ({ ...b, facing: b.facing + (turn * Math.PI) / 4 }));
      const n = grounded(set);
      run(snare, n, set);
      expect(n.lost).toBe(1);
    }
  });

  it('comes from the hand in a couple of seconds, at half pay, and the ship gets clear away', () => {
    const lamps = [building('lamp', at(11, 6)), building('buoy', at(18, 12))];
    const n = grounded(lamps);
    const ship = n.ships[0]!;
    const from = n.t;
    while (ship.state === 'aground') {
      holdLight(snare, n, ship);
      run(snare, n, lamps, DT);
    }
    expect(n.t - from).toBeGreaterThan(2);
    expect(n.t - from).toBeLessThan(4);
    releaseLight(n);
    for (const e of n.emitters) e.on = false; // dark again at once: it must still regain the lane
    let off = Infinity;
    while (ship.returning) {
      run(snare, n, lamps, DT);
      expect(ship.state).toBe('sailing');
      expect(ship.lostFor).toBe(0);
      off = Math.hypot(ship.offX, ship.offY);
    }
    expect(off).toBeLessThan(4);
    run(snare, n, lamps);
    expect(n).toMatchObject({ home: 1, scraped: 1, lost: 0, earned: 3 });
    expect(types(n).filter((t) => t === 'aground')).toHaveLength(1);
  });

  it('is not undone at once by the same rock, however close the lane runs to it', () => {
    const w = buildWorld(coast({ reefs: reefAt(6.5) }));
    const n = nightWith([], calm(), sloop);
    run(w, n, [], DT);
    const ship = n.ships[0]!;
    Object.assign(ship, { s: 755, offY: 3, fix: 9 }); // on course, but only just wide of the lane
    for (let i = 0; i < 120 && ship.state === 'sailing'; i++) run(w, n, [], DT);
    expect(ship.state).toBe('aground');
    ship.refloatT = SHIP.sloop.refloat + 1;
    run(w, n, []);
    expect(types(n).filter((t) => t === 'aground')).toHaveLength(1);
    expect(n.home).toBe(1);
  });
});

describe('the hand', () => {
  const lamp = building('lamp', at(19, 6), 0.7);

  it('swings a lamp, burns oil, and lets it hurry back into step', () => {
    for (const lens of ['standard', 'twin'] as const) {
      const b = { ...lamp, lens };
      const n = nightWith([b], calm(), [], 50);
            const e = n.emitters[0]!;
      const tick = (s: number) => { for (let i = 0; i < s / DT; i++) stepEmpty(n, [b]); };
      tick(3);
      holdLight(open, n, { x: 700, y: 480 });
      tick(4);
      expect(angleDiff(e.bearing, Math.atan2(480 - e.y, 700 - e.x)) % (Math.PI * 2 / e.beams)).toBeCloseTo(0, 5);
      expect(n.oil).toBeCloseTo(50 - 4 * HAND_OIL, 5);
      expect(n.held).toBeCloseTo(4, 5);
      releaseLight(n);
      expect(e.held).toBe(false);
      tick(1.5);
      const lag = angleDiff(e.bearing, clockBearing(b.facing, n.t));
      expect(Math.abs(Math.sin((lag * e.beams) / 2))).toBeLessThan(1e-6);
      const before = e.bearing;
      tick(1);
      expect(e.bearing - before).toBeCloseTo(OMEGA, 5);
    }
  });

  it('lets go when the casks run dry, and cannot take hold again', () => {
    const n = nightWith([lamp], calm(), [], 1);
    holdLight(open, n, { x: 700, y: 480 });
    for (let i = 0; i < 180; i++) stepEmpty(n, [lamp]);
    expect(types(n).filter((t) => t !== 'flash')).toEqual(['hold', 'release', 'dry']);
    expect([n.oil, n.hold, n.emitters[0]!.held]).toEqual([0, null, false]);
    expect(n.held).toBeCloseTo(1 / HAND_OIL, 1);
    holdLight(open, n, { x: 700, y: 480 });
    expect(n.hold).toBeNull();
  });

  it('asks the lamp that can see the spot, then the one quickest to turn', () => {
    const near = building('lamp', at(19, 6), 0);
    const ready = building('lamp', at(16, 6), Math.PI / 2);
    const p = { x: 700, y: 480 };
    const n = nightWith([near, ready], calm(), []);
    expect(pickLamp(open, n.emitters, p)).toMatchObject({ emitter: { id: ready.id }, clear: true });
    // A wall just below the ready lamp: only the slower one can see the spot now.
    const walled = buildWorld(coast({ ridges: [[{ x: 640, y: 286 }, { x: 720, y: 286 }, { x: 720, y: 298 }, { x: 640, y: 298 }]] }));
    expect(pickLamp(walled, n.emitters, p)).toMatchObject({ emitter: { id: near.id }, clear: true });
    expect(pickLamp(open, n.emitters, { x: 700, y: 999 })?.clear).toBe(false);
    expect(pickLamp(open, [], p)).toBeNull();
    // Twin: the back beam is as good as the front one.
    const twin = building('lamp', at(16, 6), -Math.PI / 2, 'twin');
    expect(pickLamp(open, nightWith([near, twin], calm(), []).emitters, p)?.emitter.id).toBe(twin.id);
  });

  it('ignores a pointer that is nowhere', () => {
    const n = nightWith([lamp], calm(), []);
    holdLight(open, n, { x: NaN, y: 3 });
    expect(n.hold).toBeNull();
  });
});

describe('a night', () => {
  it('sounds every lamp that finds a ship, together or in turn', () => {
    const pair = [building('lamp', at(19, 6), 1), building('lamp', at(21, 6), 1)];
    const n = nightWith(pair, calm(), sloop);
    run(open, n, pair);
    const heard = pair.map((b) => n.events.filter((e) => e.type === 'flash' && e.emitter === b.id).length);
    expect(Math.min(...heard)).toBeGreaterThanOrEqual(1);
    expect(Math.abs(heard[0]! - heard[1]!)).toBeLessThanOrEqual(1);
  });

  it('is scheduled in order, in full, and the same every time', () => {
    const def = calm({ ships: [{ lane: 0, kind: 'sloop', count: 9 }, { lane: 0, kind: 'packet', count: 9 }] });
    for (let seed = 0; seed < 50; seed++) {
      const a = schedule(def, seed);
      expect(a).toHaveLength(18);
      expect(a[0]!.t).toBeGreaterThan(0);
      expect(a.every((x, i) => i === 0 || x.t > a[i - 1]!.t)).toBe(true);
      expect(schedule(def, seed)).toEqual(a);
    }
  });
});
