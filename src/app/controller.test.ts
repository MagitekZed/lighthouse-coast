// The Long Watch and the challenges as the controller keeps them: slots of their own, and nothing earned that
// belongs to the campaign. No browser: the page is a handful of stubs.
import { vi } from 'vitest';
import { json } from '../game/testkit';
import { beginDay, hold, lightLamps, place, quoteAt, saveSession, setFacing, takeBoon, type Session } from '../game/session';
import type { GiftId } from '../game/gifts';
import { CELL, COLS, ROWS, TAU } from '../game/tuning';
import type { Building, Emitter } from '../game/types';
import { lineOfSight } from '../game/geometry';
import { makeShip } from '../game/ships';
import { worksAt } from '../game/world';
import { CAMPAIGN } from '../game/maps';
import { DEALS } from '../game/maps/deals';
import { challengeId } from '../game/deal';
import { Controller } from './controller';
import type { Dresser } from './dresser';
import { load, loadRun, openSlots, readRun } from './save';
import { letterFor, pageFor, PAPERS } from './story';
import { aheadOf, answerStop, chooseCoast, choicesOf, crewOf, leaveCoast, legOf, newRun, saveRun, stepRun, type Run } from '../game/run';
import { rng } from '../game/rng';
import { STOP_IDS, type ChoiceId, type StopId } from '../game/stops';
import { isOpen, partIndex, type IAudio, type IRenderer, type IUi } from './view';
import { waitingPrints } from '../ui/prints';

const disk = new Map<string, string>();
let full = false;
const heard: string[] = [];
type Listener = (e: unknown) => void;
const page = new Map<string, Listener>();
const listen = { addEventListener: (type: string, f: Listener) => page.set(type, f) };
/** The chart hears for itself. Its pixels are world units here. */
const chart = new Map<string, Listener>();
const mount = {
  addEventListener: (type: string, f: Listener) => chart.set(type, f),
  getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture: () => {},
};

beforeEach(() => {
  // Runs draw their year from it, and a test should fail every time or never.
  vi.spyOn(Math, 'random').mockImplementation(rng(7));
  disk.clear();
  heard.length = 0;
  page.clear();
  chart.clear();
  full = false;
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError');
      disk.set(k, v);
    },
    removeItem: (k: string) => disk.delete(k),
  });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('window', listen);
  vi.stubGlobal('document', { ...listen, hidden: false });
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** A fresh visit to the page. */
function visit(): Controller {
  const c = new Controller();
  const nothing = (): void => {};
  c.start(
    mount as unknown as HTMLElement,
    { draw: nothing, events: nothing, clearOf: () => false, toScreen: () => ({ x: 0, y: 0, scale: 1 }), toWorld: (x: number, y: number) => ({ x, y }) } as unknown as IRenderer,
    { update: nothing, panels: [] } as unknown as IUi,
    { unlock: nothing, events: nothing, update: nothing, play: (s: string) => heard.push(s) } as unknown as IAudio,
    { wearing: 'linocut' } as unknown as Dresser,
  );
  return c;
}
const run = (c: Controller) => c.view.run!;
/** What is in the run's slot. */
const kept = () => loadRun(openSlots().run);
const progress = () => JSON.parse(disk.get('lighthouse-coast:4')!).progress;
/** Let the moment pass in which a double press does nothing. */
const wait = (c: Controller): void => { (c as unknown as { settled: number }).settled = 1; };
/** Take a gift, if one waits. */
const choose = (c: Controller): void => {
  if (!c.current.boons[0]) return;
  c.actions.choose(c.current.boons[0]);
  c.actions.takeGift();
  wait(c);
};
const key = (k: string, more: object = {}): void => page.get('keydown')!({ key: k, code: k === ' ' ? 'Space' : k, preventDefault: () => {}, ...more });
const mouse = (type: string, x: number, y: number, more: object = {}): void =>
  chart.get(type)!({ pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y, preventDefault: () => {}, ...more });
/** Take up the run, or begin one at this coast of its first three. */
const begin = (c: Controller, i = 0): void => {
  c.actions.playRun();
  if (c.view.screen !== 'watch') return;
  wait(c);
  c.actions.chooseCoast(i);
  c.actions.sailOn();
  wait(c);
};
const setOut = (c: Controller, i = 0): void => { begin(c, i); choose(c); };
/** From a coast that is left on to the next, by this road and with this answer on the way: unless told, one that changes little. */
function onward(c: Controller, i = 0, answer: ChoiceId | null = null): void {
  c.actions.skipCount();
  wait(c);
  c.actions.lookAhead();
  c.actions.chooseCoast(i);
  wait(c);
  c.actions.sailOn();
  if (run(c).stage !== 'stop') return;
  wait(c);
  c.actions.chooseAnswer(answer ?? choicesOf(run(c)).find((x) => ['watch', 'guide', 'pass'].includes(x.choice))!.choice);
  c.actions.answer();
}
/** On to the last dawn of the coast in hand, whatever becomes of its ships. */
function keepCoast(c: Controller): void {
  for (;;) {
    c.current.lives = 50;
    choose(c);
    c.actions.lightLamps();
    c.actions.setSpeed(1);
    for (let i = 0; i < 400 && (c.current.phase === 'dusk' || c.current.phase === 'night'); i++) c.advance(1);
    if (c.current.phase !== 'dawn') return;
    choose(c);
    c.actions.beginDay();
    wait(c);
    c.advance(0.02);
  }
}

describe('a run put away and taken up again', () => {
  /** A coast that is kept with no ship at sea, a gift taken wherever one is held out. */
  const keep = (r: Run, look: (r: Run) => void): void => {
    const gift = (): void => { if (r.session.boons[0]) { look(r); takeBoon(r.session, r.session.boons[0]); } };
    for (;;) {
      gift();
      look(r);
      lightLamps(r.session);
      r.session.night = { ...r.session.night!, arrivals: [] };
      while (r.session.phase === 'dusk' || r.session.phase === 'night') stepRun(r, 1 / 20);
      gift();
      look(r);
      if (r.session.phase === 'won') return;
      beginDay(r.session);
    }
  };
  const same = (r: Run): void => {
    const saved = json(saveRun(r));
    const again = readRun(json(saved));
    expect(again, `${r.stage} ${r.session.phase} ${r.calls.join()} ${r.answers.map((a) => a.choice).join()}`).not.toBeNull();
    expect(json(saveRun(again!))).toEqual(saved);
    expect([again!.session.rules, again!.session.map, again!.session.forecast]).toEqual([r.session.rules, r.session.map, r.session.forecast]);
  };
  /** On the way to the second coast, by this stop. */
  const at = (stop: StopId): Run => {
    const drawn = newRun(11);
    const r: Run = { ...drawn, ways: drawn.ways.map((places, leg) => places.map((p) => ({ ...p, roads: p.roads.map((x) => (leg === 0 ? { ...x, stop } : x)) }))) };
    chooseCoast(r, 0);
    keep(r, () => {});
    leaveCoast(r);
    chooseCoast(r, 0);
    return r;
  };

  it('is the same at every stage of a whole run', () => {
    const r = newRun(11);
    const stages = new Set<string>();
    const look = (x: Run): void => { stages.add(`${x.stage} ${x.session.phase}`); same(x); };
    look(r);
    for (;;) {
      chooseCoast(r, aheadOf(r).length - 1);
      look(r);
      if (r.stage === 'stop') { answerStop(r, choicesOf(r).find((c) => c.refusal === null)!.choice); look(r); }
      keep(r, look);
      leaveCoast(r);
      look(r);
      if (r.stage === 'over') break;
    }
    expect([...stages].sort()).toEqual(['coast dawn', 'coast day', 'coast won', 'leaving won', 'over won', 'setting-out day', 'stop won']);
    expect(r.calls).toHaveLength(3);
  }, 60_000);

  it('is the same at every stop, after every answer, and in the night that follows', () => {
    for (const stop of STOP_IDS) {
      const r = at(stop);
      same(r);
      const choices = json(choicesOf(r));
      expect(choicesOf(readRun(json(saveRun(r)))!), stop).toEqual(choices);
      for (const c of choices.filter((x) => x.refusal === null)) {
        const there = readRun(json(saveRun(r)))!;
        expect(answerStop(there, c.choice), c.choice).toBe(true);
        same(there);
        lightLamps(there.session);
        for (let i = 0; i < 400; i++) stepRun(there, 1 / 20);
        same(there);
      }
    }
  }, 60_000);

  it('is refused where the way, the stops or the answers are not what they were', () => {
    const r = at('opposite');
    answerStop(r, 'swap');
    const good = json(saveRun(r));
    expect(readRun(json(good))).not.toBeNull();
    const elsewhere = STOP_IDS.find((s) => !r.ways[0]![0]!.roads.some((x) => x.stop === s))!;
    const harms: Record<string, (d: ReturnType<typeof JSON.parse>) => void> = {
      'a road that leads nowhere': (d) => { d.ways[1][2].roads[0].to = 9; },
      'a road that leads back over the edge': (d) => { d.ways[1][2].roads[1].to = -1; },
      'a road without an end': (d) => { delete d.ways[1][2].roads[0].to; },
      'a place with no road on': (d) => { d.ways[1][2].roads = []; },
      'a place whose roads are lost': (d) => { delete d.ways[2][0].roads; },
      'a road beyond the last coast': (d) => { d.ways[3][0].roads = [{ to: 0, stop: 'quay' }]; },
      'water nobody knows': (d) => { d.ways[2][0].water = 'mud'; },
      'water by a name that every object has': (d) => { d.ways[2][0].water = 'toString'; },
      'no water': (d) => { delete d.ways[1][3].water; },
      'a stop nobody knows, on a road not taken': (d) => { d.ways[1][3].roads[0].stop = 'tavern'; },
      'a call nobody knows': (d) => { d.calls = ['tavern']; },
      'a call that no road there makes': (d) => { d.calls = [elsewhere]; d.answers[0].stop = elsewhere; },
      'no calls': (d) => { d.calls = []; },
      'a call too many': (d) => { d.calls.push('quay'); },
      'calls that are lost': (d) => { delete d.calls; },
      'an answer to another stop': (d) => { d.answers[0].stop = elsewhere; },
      'a place that no road taken leads to': (d) => { d.path[1] = 3; },
      'a gift sent that nobody knows': (d) => { d.answers[0].gives = 'anchor'; },
      'a gift come back that nobody knows': (d) => { d.answers[0].takes = 'toString'; },
      'a trade that nobody knows': (d) => { d.answers[0].learns = 'pirates'; },
      'a gift in the books that nobody knows': (d) => { d.accounts[0].gifts = ['anchor']; },
      'a leg short': (d) => { d.ways = d.ways.slice(0, 1); },
    };
    for (const [what, harm] of Object.entries(harms)) {
      const d = json(good);
      harm(d);
      expect(readRun(d), what).toBeNull();
    }
  });
});

describe('a buoy in hand', () => {
  it('goes to the shallow square beside the one pointed at, and only once', () => {
    const c = visit();
    c.actions.playMap(CAMPAIGN.find((m) => m.id === 'haar')!);
    wait(c);
    c.actions.putAway();
    // On the sand off the Skerries, in a square whose middle is deep.
    const at = [676, 596] as const;
    expect(c.current.world.shallows.has(14 * COLS + 16)).toBe(false);
    c.actions.chooseTool('buoy');
    mouse('pointermove', ...at);
    expect(c.view.ghost).toMatchObject({ kind: 'buoy', cell: { col: 17, row: 14 }, quote: { refusal: null } });
    mouse('pointerdown', ...at);
    mouse('pointerup', ...at);
    expect(c.current.buildings.map((b) => [b.kind, b.cell])).toEqual([['buoy', { col: 17, row: 14 }]]);
    // The second half of a double press finds that square taken, and looks for no other.
    c.current.oil = 99;
    mouse('pointerdown', ...at);
    mouse('pointerup', ...at);
    expect(c.current.buildings).toHaveLength(1);
    expect(c.view.ghost?.quote.refusal).toBe('taken');
    // A lighthouse is still judged by the square under the pointer.
    c.actions.chooseTool('lamp');
    mouse('pointermove', ...at);
    expect(c.view.ghost).toMatchObject({ cell: { col: 16, row: 14 }, quote: { refusal: 'water' } });
  });
});

describe('a run in the controller', () => {
  it('refuses a save whose damage would only show later', () => {
    const c = visit();
    setOut(c);
    keepCoast(c);
    c.actions.leaveCoast();
    onward(c);
    wait(c);
    for (let k = 0; k < COLS * ROWS && c.current.buildings.length === 0; k++) place(c.current, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1);
    c.actions.lightLamps();
    c.advance(20);
    page.get('pagehide')!({});
    const slot = 'lighthouse-coast:4:run:6';
    const good = disk.get(slot)!;
    expect(kept()).not.toBeNull();
    const damage = (harm: (d: ReturnType<typeof JSON.parse>) => void): void => {
      const d = JSON.parse(good);
      harm(d);
      disk.set(slot, JSON.stringify(d));
      expect(kept()).toBeNull();
    };
    expect(JSON.parse(good).session.night.ships.length).toBeGreaterThan(0);
    damage((d) => { d.accounts[0] = null; });
    damage((d) => { delete d.accounts[0].income; });
    damage((d) => { d.accounts[0].home = null; });
    // The way, and what was settled on it.
    damage((d) => { d.ways[2][0].twist = 'toString'; });
    damage((d) => { d.ways[3][0].nights[2].last = 'length'; });
    damage((d) => { delete d.ways[3][0].nights[2].last; });
    damage((d) => { d.path = [0]; });
    damage((d) => { d.path[1] = 7; });
    damage((d) => { d.answers = []; });
    damage((d) => { d.answers[0].oil = null; });
    for (const field of ['oil', 'sends', 'choice']) for (const bad of [undefined, 'length']) damage((d) => { d.answers[0][field] = bad; });
    damage((d) => { d.answers[0].learns = 'pirates'; });
    damage((d) => { Object.assign(d.answers[0], { gives: d.accounts[0].gifts[0], takes: d.accounts[0].gifts[0] }); });
    for (const field of ['fields', 'carried']) for (const bad of [undefined, 'two']) damage((d) => { d.accounts[0][field] = bad; });
    damage((d) => { delete d.seed; });
    damage((d) => { delete d.ways[3][0].seed; });
    damage((d) => { d.ways[1][1].roads[0].to = 'length'; });
    for (const bad of [undefined, 'fast']) damage((d) => { d.ways[3][0].nights[1].currentSpeed = bad; });
    damage((d) => { d.ways[3][0].nights[1].weather = 'snow'; });
    damage((d) => { delete d.woken; });
    damage((d) => { d.ways[1][1].roads[0].stop = 'tavern'; });
    damage((d) => { d.ways[3][0].coast = 'atlantis'; });
    damage((d) => { d.ways[2][0].flip = 'sideways'; });
    damage((d) => { d.ways[3][0].leg = 0; });
    damage((d) => { delete d.ways[3][0].nights[2].ships[0].kind; });
    damage((d) => { d.ways[3][0].nights[2].ships[0].count = null; });
    // With a Dream in hand the morning has to be one that can be woken to.
    const dreamt = JSON.parse(good);
    Object.assign(dreamt.answers[0], { stop: 'slack', choice: 'sleep' });
    dreamt.calls = ['slack'];
    dreamt.ways[0][dreamt.path[0]].roads.find((x: { to: number }) => x.to === dreamt.path[1]).stop = 'slack';
    disk.set(slot, JSON.stringify(dreamt));
    expect(kept()).not.toBeNull();
    damage((d) => { delete d.session.morning.buildings; });
    for (const field of ['oil', 'lives', 'nightIndex']) damage((d) => { d.session.morning[field] = null; });
    const { ways, calls, answers } = dreamt;
    damage((d) => { Object.assign(d, { ways, calls, answers }); d.session.morning.reports = [null]; });
    damage((d) => { Object.assign(d, { ways, calls, answers }); d.session.morning.reports = [{ night: 0, home: 1 }]; });
    damage((d) => { d.accounts[0].crew = ['pirates']; });
    damage((d) => { d.stage = 'stop'; });
    damage((d) => { d.session.night.ships[0] = null; });
    damage((d) => { delete d.session.night.ships[0].lane; });
    damage((d) => { delete d.session.night.ships[0].kind; });
    damage((d) => { d.session.night.ships[0].lamps = [1]; });
    damage((d) => { delete d.session.night.ships[0].since; });
    // Gifts nobody knows, and lamps and bells that have lost what gifts ask of them.
    damage((d) => { d.accounts[0].gifts[0] = 'anchor'; });
    damage((d) => { delete d.accounts[0].gifts; });
    damage((d) => { d.session.gifts = [{ id: 'patron', night: 0 }]; });
    damage((d) => { d.session.boons = ['toString']; });
    damage((d) => { d.session.boons = ['lash', 'free', 'hall']; });
    for (const field of ['reach', 'grasp', 'free', 'fed', 'ember', 'spin']) damage((d) => { delete d.session.night.emitters[0][field]; });
    damage((d) => { d.session.night.emitters = []; });
    damage((d) => { delete d.session.night.bells; });
    damage((d) => { d.session.night.bells = [{ x: 1, y: 1, awake: 0 }]; });
    damage((d) => { d.session.night.lashed = { emitter: 999, target: { x: 1, y: 1 } }; });
    damage((d) => { d.session.night.lashed = { emitter: d.session.night.emitters[0].id, target: { x: null, y: 1 } }; });
    damage((d) => { delete d.session.night.lashed; });
    damage((d) => { delete d.session.night.minding; });
    damage((d) => { d.session.night.minding = { emitter: d.session.night.emitters[0].id, ship: 1, target: { x: 1, y: 1 }, left: null }; });
  });

  it('comes back to the very moment of the night it was closed on, paused', () => {
    const c = visit();
    setOut(c);
    c.actions.lightLamps();
    c.advance(17.3);
    expect(c.current.phase).toBe('night');
    page.get('pagehide')!({});
    const was = json(saveSession(c.current));
    const again = visit();
    expect(again.view.screen).toBe('title');
    again.actions.resume();
    expect(again.view.paused).toBe(true);
    expect(json(saveSession(again.current))).toEqual(was);
    again.actions.setPaused(false);
    again.advance(5);
    c.advance(5);
    expect(json(saveSession(again.current))).toEqual(json(saveSession(c.current)));
  });

  it('gives no second try, by day or by night', () => {
    const c = visit();
    setOut(c);
    const s = c.current;
    const refused = (): void => {
      const was = json(saveSession(s));
      c.actions.retryNight();
      c.actions.restartCoast();
      expect(c.current).toBe(s);
      expect(json(saveSession(s))).toEqual(was);
    };
    refused();
    c.actions.lightLamps();
    c.advance(20);
    expect(s.phase).toBe('night');
    refused();
  });

  it('never touches the campaign: no coast opened, marked or left in progress', () => {
    const c = visit();
    c.actions.playMap(CAMPAIGN[1]!);
    const { underway, resume } = json(progress());
    setOut(c);
    keepCoast(c);
    c.actions.leaveCoast();
    c.actions.skipCount();
    expect(progress()).toMatchObject({ marks: {}, unlocked: 0, bestNights: 0, underway, resume, last: 'run' });
    expect(Object.keys(JSON.parse(disk.get('lighthouse-coast:4')!).coasts)).toEqual([CAMPAIGN[1]!.id]);
    // And each is still there to go back to.
    c.actions.playMap(CAMPAIGN[1]!);
    expect(c.current.map.id).toBe(CAMPAIGN[1]!.id);
    setOut(c);
    expect(run(c).stage).toBe('leaving');
  });

  it('counts a coast out, and a double press on the button that skips it does not sail on', () => {
    const c = visit();
    setOut(c);
    keepCoast(c);
    c.actions.leaveCoast();
    expect(c.view.count).toBe(0);
    c.actions.lookAhead();
    c.actions.skipCount();
    c.actions.lookAhead();
    expect(c.view.choosing).toBe(false);
    expect(run(c)).toMatchObject({ leg: 0, stage: 'leaving' });
    // A visit later there is nothing left to skip.
    const again = visit();
    again.actions.resume();
    expect(run(again).stage).toBe('leaving');
    expect(again.view.count).toBe(Infinity);
  });

  it('keeps a finished run on record and clears its slot once it is left', () => {
    const c = visit();
    setOut(c);
    // A coast has to be kept, or there is nothing to remember.
    keepCoast(c);
    c.actions.leaveCoast();
    onward(c);
    expect(run(c).leg).toBe(1);
    // The button to sail on may lie where the lamps are lit.
    c.actions.lightLamps();
    expect(c.current.phase).toBe('day');
    wait(c);
    c.current.lives = 1;
    c.actions.lightLamps();
    c.advance(200);
    expect(run(c).stage).toBe('over');
    expect(c.current.phase).toBe('lost');
    expect(progress().watches).toHaveLength(1);
    // Closed before the last sheet was read, it is there again, and is not counted twice.
    const again = visit();
    again.actions.resume();
    expect(run(again).stage).toBe('over');
    expect(again.view.paused).toBe(false);
    again.actions.openTitle();
    expect(again.view.run).toBeNull();
    expect(kept()).toBeNull();
    expect(progress().watches).toHaveLength(1);
  });

  it('gives the last night its dawn report before the end, and records the run then', () => {
    const c = visit();
    setOut(c);
    const watch = run(c);
    Object.assign(watch, { ways: watch.ways.slice(0, 1) });
    keepCoast(c);
    expect([c.current.phase, watch.stage]).toEqual(['won', 'coast']);
    expect(progress().watches).toHaveLength(0);
    c.actions.leaveCoast();
    expect(watch.stage).toBe('over');
    expect(progress().watches).toMatchObject([{ coasts: 1 }]);
    c.actions.leaveCoast();
    expect(progress().watches).toHaveLength(1);
  });

  it('counts a coast as kept if the run is given up on its last dawn', () => {
    const c = visit();
    setOut(c);
    keepCoast(c);
    c.actions.giveUpRun();
    expect(progress().watches).toMatchObject([{ coasts: 1 }]);
  });

  it('records the coasts of a run that is given up, and empties the slot', () => {
    const c = visit();
    setOut(c);
    keepCoast(c);
    c.actions.leaveCoast();
    c.actions.giveUpRun();
    // Another way is laid out at once, and is there again on the next visit.
    expect(c.view.screen).toBe('watch');
    expect(run(c)).toMatchObject({ leg: 0, stage: 'setting-out', path: [] });
    expect(progress().watches[0]).toMatchObject({ coasts: 1 });
    const { ways } = kept()!;
    const again = visit();
    again.actions.openWatch();
    expect(run(again).ways).toEqual(ways);
    // It is nothing to continue, and counts for nothing if it is dropped.
    again.actions.resume();
    expect(again.view.screen).toBe('watch');
    again.actions.newRun();
    expect(progress().watches).toHaveLength(1);
  });

  describe('on the way', () => {
    /** A coast kept and its books closed. */
    const left = (): Controller => {
      const c = visit();
      setOut(c, 1);
      keepCoast(c);
      c.actions.leaveCoast();
      return c;
    };

    it('begins at the coast that was marked, and at none before one is', () => {
      const c = visit();
      c.actions.openWatch();
      wait(c);
      c.actions.sailOn();
      expect(run(c).stage).toBe('setting-out');
      c.actions.chooseCoast(3);
      expect(c.view.fork).toBeNull();
      c.actions.chooseCoast(2);
      c.actions.chooseCoast(0);
      c.actions.chooseCoast(1);
      c.actions.sailOn();
      expect(run(c)).toMatchObject({ stage: 'coast', path: [1] });
      expect(c.current.map.run!.from).toBe(run(c).ways[0]![1]!.coast);
      expect(c.view.screen).toBe('play');
    });

    it('asks for a road and then for an answer, by keyboard too, each confirmed by itself', () => {
      const c = left();
      key('Enter'); // skips the count
      wait(c);
      key('Enter');
      expect(c.view.choosing).toBe(true);
      wait(c);
      key('Enter');
      expect(run(c).stage).toBe('leaving');
      key('2');
      expect(c.view.fork).toBe(1);
      key('1');
      key('Enter');
      const [road] = run(c).ways[0]![1]!.roads;
      expect(run(c)).toMatchObject({ stage: 'stop', path: [1, road!.to], calls: [road!.stop], leg: 0 });
      expect(c.view).toMatchObject({ fork: null, answer: null, choosing: false });
      // The other half of a double press gives no answer.
      const choices = choicesOf(run(c));
      const n = choices.findIndex((x) => x.refusal === null);
      key(String(n + 1));
      key('Enter');
      expect(run(c).stage).toBe('stop');
      wait(c);
      key('Enter');
      expect(run(c)).toMatchObject({ stage: 'coast', leg: 1, answers: [{ choice: choices[n]!.choice }] });
      expect(c.current.map.run!.from).toBe(legOf(run(c), 1).coast);
      c.actions.lightLamps();
      expect(c.current.phase).toBe('day');
    });

    it('is taken up again wherever it was put down', () => {
      const c = left();
      c.actions.skipCount();
      wait(c);
      c.actions.lookAhead();
      const again = visit();
      again.actions.resume();
      expect(run(again).stage).toBe('leaving');
      wait(again);
      again.actions.lookAhead();
      again.actions.chooseCoast(1);
      wait(again);
      again.actions.sailOn();
      const third = visit();
      third.actions.resume();
      const road = run(third).ways[0]![1]!.roads[1]!;
      expect(run(third)).toMatchObject({ stage: 'stop', path: [1, road.to], calls: [road.stop] });
      expect(third.view.answer).toBeNull();
      wait(third);
      third.actions.chooseAnswer(choicesOf(run(third)).find((x) => x.refusal === null)!.choice);
      third.actions.answer();
      expect(run(third)).toMatchObject({ stage: 'coast', leg: 1 });
      expect(kept()).toMatchObject({ stage: 'coast', leg: 1 });
    });

    it('asks for a road to the last coast too, where both lead to the same place by different stops', () => {
      const c = left();
      onward(c);
      for (let k = 0; k < 2; k++) {
        wait(c);
        keepCoast(c);
        c.actions.leaveCoast();
        if (k === 0) onward(c);
      }
      c.actions.skipCount();
      wait(c);
      c.actions.lookAhead();
      expect([c.view.fork, run(c).stage]).toEqual([null, 'leaving']);
      const [one, other] = aheadOf(run(c));
      expect([one!.to, other!.to, one!.stop === other!.stop]).toEqual([0, 0, false]);
      c.actions.chooseCoast(1);
      wait(c);
      c.actions.sailOn();
      expect(run(c)).toMatchObject({ stage: 'stop', leg: 2 });
      expect([run(c).path.length, run(c).calls[2]]).toEqual([4, other!.stop]);
    });

    /** On the second coast with a Dream in hand, and one lantern. */
    const asleep = (): Controller => {
      for (let seed = 1; ; seed++) {
        const r = newRun(seed);
        const road = r.ways[0]![0]!.roads.findIndex((x) => x.stop === 'slack');
        if (road < 0) continue;
        disk.set('lighthouse-coast:4:run:6', JSON.stringify(saveRun(r)));
        const c = visit();
        setOut(c);
        keepCoast(c);
        c.actions.leaveCoast();
        onward(c, road, 'sleep');
        wait(c);
        c.current.lives = 1;
        return c;
      }
    };
    const night = (c: Controller): void => { c.actions.lightLamps(); c.advance(300); };

    it('lets the crew wake once from a coast that was lost, and not after that', () => {
      const c = asleep();
      const { oil } = c.current;
      night(c);
      expect([run(c).stage, c.current.phase]).toEqual(['coast', 'lost']);
      expect(progress().watches).toHaveLength(0);
      const again = visit();
      again.actions.resume();
      expect(again.current.phase).toBe('lost');
      again.actions.wake();
      expect(again.current).toMatchObject({ phase: 'day', nightIndex: 0, oil, reports: [] });
      expect(kept()).toMatchObject({ woken: true });
      wait(again);
      again.current.lives = 1;
      night(again);
      expect(run(again).stage).toBe('over');
      expect(progress().watches).toHaveLength(1);
      again.actions.wake();
      expect(run(again).stage).toBe('over');
    });

    it('ends the watch where a loss is let stand', () => {
      const c = asleep();
      night(c);
      c.actions.giveIn();
      expect(run(c).stage).toBe('over');
      expect(progress().watches).toMatchObject([{ coasts: 1 }]);
      expect(kept()!.stage).toBe('over');
      c.actions.giveIn();
      expect(progress().watches).toHaveLength(1);
      expect(crewOf(run(c))).toEqual([]);
    });
  });

  it('saves each thing built, and plays on when nothing can be saved', () => {
    const c = visit();
    setOut(c);
    expect(c.view.unsaved).toBe(false);
    expect(kept()!.session.seed).toBe(c.current.seed);
    full = true;
    c.actions.setPaused(true);
    expect(c.view.unsaved).toBe(true);
    c.actions.openTitle();
    c.actions.resume();
    expect(c.view.screen).toBe('play');
    expect(c.view.run).not.toBeNull();
  });

  describe('while gifts are on offer', () => {
    /** On the first morning, with the coast's name said. */
    const morning = (): Controller => {
      const c = visit();
      begin(c);
      c.advance(3.1);
      return c;
    };

    it('marks one with a number, changes it, and takes it only with Enter', () => {
      const c = morning();
      const [a, b] = c.current.boons;
      key('1');
      expect(c.view.choice).toBe(a);
      key('2');
      expect(c.view.choice).toBe(b);
      expect(c.current.gifts).toEqual([]);
      key('4');
      expect(c.view.choice).toBe(b);
      key('Enter');
      expect(c.current).toMatchObject({ phase: 'day', boons: [], gifts: [{ id: b, night: 0 }] });
      expect(c.view.choice).toBeNull();
      expect(kept()!.session.gifts).toEqual(c.current.gifts);
      // The numbers choose tools again.
      key('1');
      expect(c.view.tool).toBe('lamp');
    });

    it('hears no key before the gifts are shown, and takes nothing that is not marked', () => {
      const c = visit();
      begin(c);
      key('1');
      expect(c.view.choice).toBeFalsy();
      c.advance(3.1);
      key('Enter');
      c.actions.takeGift();
      expect(c.current.boons).toHaveLength(3);
    });

    it('puts them aside for a look at the chart, builds nothing meanwhile, and brings them back', () => {
      const c = morning();
      key('Escape');
      expect(c.view).toMatchObject({ aside: true, paused: false });
      const { oil } = c.current;
      c.actions.chooseTool('lamp');
      mouse('pointermove', 700, 500);
      mouse('pointerdown', 700, 500);
      mouse('pointerup', 700, 500);
      c.actions.lightLamps();
      expect(c.view).toMatchObject({ tool: null, ghost: null, selected: null });
      expect(c.current).toMatchObject({ phase: 'day', oil, buildings: [] });
      // From the chart Enter only brings them back. Nothing is taken unseen.
      key('Enter');
      expect(c.view.aside).toBe(false);
      expect(c.current.boons).toHaveLength(3);
      key('Escape');
      key('3');
      expect(c.view).toMatchObject({ aside: false, choice: c.current.boons[2] });
      key('Escape');
      key('Escape');
      expect(c.view.paused).toBe(true);
    });

    it('takes one at the first dawn and begins the day with it, in one press', () => {
      const c = visit();
      setOut(c);
      c.current.lives = 50;
      c.actions.lightLamps();
      c.advance(300);
      expect(c.current.phase).toBe('dawn');
      const three = [...c.current.boons];
      expect(three).toHaveLength(3);
      c.actions.beginDay();
      expect(c.current.phase).toBe('dawn');
      key('2');
      key('Enter');
      expect(c.current).toMatchObject({ phase: 'day', nightIndex: 1, boons: [] });
      expect(c.current.gifts.at(-1)!.id).toBe(three[1]);
    });

    it('does not light the lamps with the second half of a double press', () => {
      const c = visit();
      begin(c);
      c.actions.choose(c.current.boons[0]!);
      c.actions.takeGift();
      c.actions.lightLamps();
      expect(c.current.phase).toBe('day');
      wait(c);
      c.actions.lightLamps();
      expect(c.current.phase).toBe('dusk');
    });

    it('holds out the same ones after the page is closed, with none marked', () => {
      const c = morning();
      key('1');
      page.get('pagehide')!({});
      const again = visit();
      again.actions.resume();
      expect(again.current.boons).toEqual(c.current.boons);
      expect(again.view.choice).toBeFalsy();
      again.actions.choose(again.current.boons[1]!);
      again.actions.takeGift();
      expect(kept()!.session.gifts).toHaveLength(1);
    });
  });

  describe('with a lamp tied in place', () => {
    /** At night on a run, with these gifts, one lamp and a press on the water that has taken it in hand. */
    function night(...ids: GiftId[]): { c: Controller; tower: { x: number; y: number }; water: { x: number; y: number } } {
      const c = visit();
      begin(c);
      const s = c.current;
      for (const id of ids) {
        s.boons = [id];
        choose(c);
      }
      let lamp: Building | null = null;
      for (let k = 300; k < COLS * ROWS && !lamp; k++) lamp = place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1);
      s.lives = 99;
      s.oil = 40;
      c.actions.lightLamps();
      c.advance(5);
      expect(s.phase).toBe('night');
      return { c, tower: { x: lamp!.x, y: lamp!.y }, water: { x: lamp!.x + 150, y: lamp!.y + 90 } };
    }
    const held = (c: Controller): boolean => c.current.night!.hold !== null;
    const tied = (c: Controller) => c.current.night!.lashed;

    it('ties it with the other mouse button, and letting the first one go does nothing more', () => {
      const { c, tower, water } = night('lash');
      mouse('pointerdown', water.x, water.y);
      expect(held(c)).toBe(true);
      c.advance(1);
      mouse('mousedown', water.x, water.y, { button: 2 });
      expect(held(c)).toBe(false);
      expect(tied(c)!.target).toEqual(water);
      mouse('contextmenu', water.x, water.y, { button: 2 });
      mouse('pointermove', water.x + 90, water.y);
      mouse('pointerup', water.x + 90, water.y);
      c.advance(1);
      expect(held(c)).toBe(false);
      expect(tied(c)!.target).toEqual(water);
      // On open water the other button does nothing. On its tower it lets the lamp loose.
      mouse('mousedown', water.x, water.y, { button: 2 });
      expect(tied(c)).not.toBeNull();
      mouse('mousedown', tower.x, tower.y, { button: 2 });
      expect(tied(c)).toBeNull();
    });

    it('ties it with a second finger, wherever that lands, and a tap on its tower lets it loose', () => {
      const { c, tower, water } = night('lash');
      mouse('pointerdown', water.x, water.y, { pointerType: 'touch' });
      mouse('pointerdown', 20, 20, { pointerType: 'touch', pointerId: 2 });
      expect(tied(c)!.target).toEqual(water);
      expect(held(c)).toBe(false);
      for (const pointerId of [2, 1]) mouse('pointerup', water.x, water.y, { pointerType: 'touch', pointerId });
      c.advance(0.5);
      expect(tied(c)!.target).toEqual(water);
      mouse('pointerdown', tower.x, tower.y, { pointerType: 'touch', pointerId: 3 });
      c.advance(0.1);
      mouse('pointerup', tower.x, tower.y, { pointerType: 'touch', pointerId: 3 });
      expect(tied(c)).toBeNull();
    });

    it('ties it with L while Space holds it, and with the button on screen', () => {
      const { c, water } = night('lash');
      for (let i = 0; i < 20 && c.current.night!.ships.length === 0; i++) c.advance(1);
      key(' ');
      expect(held(c)).toBe(true);
      key('l');
      expect(tied(c)).not.toBeNull();
      page.get('keyup')!({ code: 'Space' });
      key(' ', { repeat: true });
      expect(held(c)).toBe(false);
      mouse('pointerdown', water.x, water.y);
      c.actions.lash();
      expect(tied(c)!.target).toEqual(water);
    });

    it('ties nothing without the gift', () => {
      const { c, water } = night('glass');
      mouse('pointerdown', water.x, water.y);
      mouse('mousedown', water.x, water.y, { button: 2 });
      key('l');
      c.actions.lash();
      expect(held(c)).toBe(true);
      expect(tied(c)).toBeNull();
    });

    it('gives the free seconds from empty casks, once for each press', () => {
      const { c, tower, water } = night('free');
      const n = c.current.night!;
      n.oil = c.current.oil = 0;
      mouse('pointerdown', tower.x, tower.y);
      mouse('pointermove', water.x, water.y);
      c.advance(1);
      expect(held(c)).toBe(true);
      c.advance(3);
      expect(held(c)).toBe(false);
      // Back in step it could give them again, but not to a press that has had them.
      c.advance(9);
      mouse('pointermove', water.x + 5, water.y);
      c.advance(1);
      expect(n.emitters[0]!.free).toBeGreaterThan(0);
      expect(held(c)).toBe(false);
      mouse('pointerup', water.x, water.y);
      mouse('pointerdown', water.x, water.y);
      expect(held(c)).toBe(true);
    });
  });

  describe('when a lamp goes out', () => {
    /** The first dark hour about to fall, two lamps standing, and a place on a channel that both could light. */
    function dusk(): { c: Controller; first: Building; second: Building; water: { x: number; y: number } } {
      const c = visit();
      setOut(c);
      const s = c.current;
      s.def = { ...s.def, last: 'dark' };
      s.oil = 400;
      const { world: w } = s;
      const sees = (b: { x: number; y: number }, p: { x: number; y: number }): boolean => Math.hypot(b.x - p.x, b.y - p.y) < 380 && lineOfSight(b.x, b.y, p.x, p.y, w.occluders);
      const cells = Array.from({ length: COLS * ROWS }, (_, k) => ({ col: k % COLS, row: Math.floor(k / COLS) }));
      const water = w.lanes[0]!.points.find((p) => cells.filter((x) => sees(worksAt('lamp', x), p) && quoteAt(s, 'lamp', x).refusal === null).length > 12)!;
      for (const x of cells) if (s.buildings.length < 2 && sees(worksAt('lamp', x), water)) place(s, 'lamp', x, 1);
      Object.assign(s, { lives: 99, oil: 60 });
      wait(c);
      c.actions.lightLamps();
      c.advance(5);
      const { night: n } = s;
      const [, dark] = n!.hours!;
      const first = s.buildings.find((b) => dark!.failing.has(b.id))!;
      const second = s.buildings.find((b) => b.kind === 'lamp' && b !== first)!;
      // The first is to answer the press, and nothing is to run dry.
      n!.t = dark!.from - 0.5;
      n!.emitters.find((e) => e.id === first.id)!.free = 9;
      return { c, first, second, water: { x: water.x, y: water.y } };
    }
    const inHand = (c: Controller): number | undefined => c.current.night!.hold?.emitter;

    it('gives the press that held it to another, until the finger is lifted', () => {
      const { c, first, second, water } = dusk();
      mouse('pointerdown', water.x, water.y);
      const was = inHand(c);
      // Whichever answered: only the one that fails is of interest.
      if (was !== first.id) {
        mouse('pointerup', water.x, water.y);
        hold(c.current, water, first.id);
        (c as unknown as { press: number }).press = 1;
        c.view.pointer = water;
      }
      expect(inHand(c)).toBe(first.id);
      c.advance(1);
      expect(c.current.night!.hour).toBe(1);
      expect(inHand(c)).toBe(second.id);
      mouse('pointerup', water.x, water.y);
      c.advance(0.2);
      expect(inHand(c)).toBeUndefined();
    });

    it('never starts a hold that nobody asks for, and none again once the oil has run dry', () => {
      const { c, second, water } = dusk();
      c.advance(1);
      expect(inHand(c)).toBeUndefined();
      c.current.night!.oil = 0.05;
      c.current.night!.emitters.forEach((e) => { e.free = 0; });
      mouse('pointerdown', water.x, water.y);
      expect(inHand(c)).toBe(second.id);
      c.advance(1);
      expect(inHand(c)).toBeUndefined();
    });

    it('answers a press on its dead tower with a lamp that burns', () => {
      const { c, first, second } = dusk();
      c.advance(1);
      second.facing = 0;
      mouse('pointerdown', first.x, first.y);
      expect([second.id, undefined]).toContain(inHand(c));
      expect((c as unknown as { grabbed: Building | null }).grabbed).toBeNull();
    });
  });

  it('shows one part of a night that changes, and all of it again on another day', () => {
    const c = visit();
    setOut(c);
    const s = c.current;
    c.actions.showPart(1);
    expect(c.view.part ?? null).toBeNull();
    s.def = { ...s.def, last: 'dark' };
    s.oil = 400;
    for (let k = 300; k < COLS * ROWS && s.buildings.length < 3; k++) place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1);
    c.actions.showPart(2);
    expect(partIndex(s.forecast, c.view)).toBe(2);
    // The same hour, the one lamp burning, though now there is another to go out before it.
    for (let k = 300; k < COLS * ROWS && s.buildings.length < 4; k++) place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1);
    expect(partIndex(s.forecast, c.view)).toBe(3);
    // With a fifth in hand the strip has a part more, and it is that strip which is pressed.
    const g = s.buildings.at(-1)!;
    const forecast = { ...s.forecast, parts: [...s.forecast.parts, s.forecast.parts.at(-1)!] };
    c.view.ghost = { ...g, quote: quoteAt(s, 'lamp', g.cell), aiming: false, forecast };
    for (const i of [1, 4, 0, 3]) {
      c.actions.showPart(i);
      expect(partIndex(forecast, c.view)).toBe(i);
    }
    c.view.ghost = null;
    wait(c);
    c.actions.lightLamps();
    expect(c.view.part).toBeNull();
  });

  describe('with two hands', () => {
    /** A night with that gift and two lamps, and a place that both can reach wherever they have been put. */
    function night() {
      const c = visit();
      begin(c);
      const s = c.current;
      s.boons = ['two'];
      choose(c);
      s.oil = 500;
      for (let k = 300, n = 0; k < COLS * ROWS && n < 2; k++) if (place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1)) n++;
      s.lives = 99;
      c.actions.lightLamps();
      c.advance(5);
      const n = s.night!;
      const [one, two] = n.emitters as [Emitter, Emitter];
      return { c, s, n, lit: { x: (one.x + two.x) / 2, y: one.y + 150 } };
    }

    it('leaves the lamp on the ship when the press ends, and the next press takes another', () => {
      const { c, s, n, lit } = night();
      Object.assign(n.ships[0] ?? n.ships[n.ships.push(makeShip(s.world, 900, 'sloop', 0)) - 1]!, { state: 'aground', groundT: 0, ...lit });
      const ship = n.ships[0]!;
      mouse('pointerdown', lit.x, lit.y);
      c.advance(1.5);
      const first = n.hold!.emitter;
      mouse('pointerup', lit.x, lit.y);
      c.advance(0.1);
      expect(n.hold).toBeNull();
      expect(n.minding).toMatchObject({ emitter: first, ship: ship.id });
      // Open water off to one side that no ridge hides from the other lamp.
      const other = n.emitters.find((e) => e.id !== first)!;
      const aside = [-250, 250].flatMap((x) => [20, 80, -40].map((y) => ({ x: lit.x + x, y: lit.y + y })))
        .find((p) => Math.hypot(p.x - other.x, p.y - other.y) < other.grasp && lineOfSight(other.x, other.y, p.x, p.y, s.world.occluders))!;
      mouse('pointerdown', aside.x, aside.y);
      expect(n.hold!.emitter).not.toBe(first);
      expect(n.minding).not.toBeNull();
    });

    it('goes on to another ship with the next press of Space, and back to the first only where F leads or there is no other', () => {
      const { c, s, n, lit } = night();
      const aground = (id: number, dx: number) => ({
        ...makeShip(s.world, id, 'sloop', 0), state: 'aground' as const, groundT: 902 - id, x: lit.x + dx, y: lit.y,
      });
      // Three ships, the first in the worst trouble.
      n.ships = [aground(900, 0), aground(901, 60), aground(902, -60)];
      const press = (seconds = 0.4): void => { key(' '); c.advance(seconds); page.get('keyup')!({ code: 'Space' }); };
      const inHand = (): number => n.ships.find((x) => x.x === n.hold!.target.x)!.id;
      press();
      expect(n.minding!.ship).toBe(900);
      key(' ');
      expect([inHand(), n.minding!.ship]).toEqual([901, 900]);
      page.get('keyup')!({ code: 'Space' });
      // Whoever is looked after comes last, however bad her trouble.
      key('f');
      key(' ');
      expect([inHand(), n.minding!.ship]).toEqual([902, 900]);
      page.get('keyup')!({ code: 'Space' });
      // With only two of them she is the next after the other.
      n.ships.pop();
      key('f');
      key('f');
      key(' ');
      expect([inHand(), n.minding]).toEqual([900, null]);
      page.get('keyup')!({ code: 'Space' });
      // Alone, she is the only one to come back to.
      n.ships.splice(1);
      press();
      key(' ');
      expect(inHand()).toBe(900);
    });
  });

  it('finds the match for a pair, by the button and by the hand, and only with that gift', () => {
    const second = (...ids: GiftId[]): { c: Controller; s: Session; b: Building; match: number } => {
      disk.clear();
      const c = visit();
      begin(c);
      const s = c.current;
      for (const id of ids) {
        s.boons = [id];
        takeBoon(s, id);
      }
      s.boons = [];
      s.oil = 500;
      for (let k = 0; k < COLS * ROWS && s.buildings.length < 2; k++) place(s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, (5 / 64) * TAU);
      const [a, b] = s.buildings as [Building, Building];
      return { c, s, b, match: a.facing + Math.PI };
    };
    // One press turns three stops, and the match lies one stop on.
    const near = (match: number): number => match - TAU / 64;
    const on = second('pair');
    setFacing(on.s, on.b.id, near(on.match));
    on.c.actions.turn(on.b.id, TAU / 24);
    expect(on.b.facing).toBeCloseTo(on.match);
    // And on past it with the next.
    on.c.actions.turn(on.b.id, TAU / 24);
    expect(on.b.facing).toBeCloseTo(on.match + (3 * TAU) / 64);
    const off = second();
    setFacing(off.s, off.b.id, near(off.match));
    off.c.actions.turn(off.b.id, TAU / 24);
    expect(off.b.facing).toBeCloseTo(near(off.match) + (3 * TAU) / 64);

    // Two that could be matched, one stop apart: whichever is pointed at.
    const three = second('pair');
    const other = three.s.buildings[0]!;
    for (let k = 0; k < COLS * ROWS && three.s.buildings.length < 3; k++) place(three.s, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, other.facing + TAU / 64);
    const third = three.s.buildings[2]!;
    three.c.view.selected = three.b.id;
    three.c.view.aiming = true;
    for (const to of [other.facing, third.facing].map((f) => f + Math.PI)) {
      mouse('pointermove', three.b.x + 300 * Math.cos(to), three.b.y + 300 * Math.sin(to));
      three.c.advance(0.02);
      expect(Math.cos(three.b.facing - to)).toBeCloseTo(1, 6);
    }

    // Dragging the handle to a bearing one stop off.
    const aim = ({ c, s, b, match }: ReturnType<typeof second>, more: object = {}): number => {
      setFacing(s, b.id, near(match) - 0.5);
      c.view.selected = b.id;
      c.view.aiming = true;
      mouse('pointermove', b.x + 300 * Math.cos(near(match)), b.y + 300 * Math.sin(near(match)), more);
      c.advance(0.02);
      return b.facing;
    };
    expect(aim(second('pair'))).toBeCloseTo(on.match);
    expect(aim(second())).toBeCloseTo(near(on.match));
    expect(aim(second('pair'), { shiftKey: true })).toBeCloseTo(near(on.match));
  });

  it('says nothing has been settled when the chart is blind', () => {
    const c = visit();
    begin(c);
    c.current.boons = ['blind'];
    choose(c);
    heard.length = 0;
    for (let k = 0; k < COLS * ROWS && c.current.buildings.length === 0; k++) {
      c.actions.chooseTool('lamp');
      const p = { x: (k % COLS + 0.5) * CELL, y: (Math.floor(k / COLS) + 0.5) * CELL };
      mouse('pointermove', p.x, p.y);
      mouse('pointerdown', p.x, p.y);
      mouse('pointerup', p.x, p.y);
      if (c.view.tool) c.actions.chooseTool(null);
    }
    expect(c.current.buildings).toHaveLength(1);
    expect(heard).toContain('place');
    expect(heard).not.toContain('solved');
  });

  it('clears away a run from an earlier make of the game', () => {
    disk.set('lighthouse-coast:4:run', '{"seed":1}');
    disk.set('lighthouse-coast:4:run:2', '{"seed":1}');
    disk.set('lighthouse-coast:4:run:3', '{"seed":1}');
    expect(visit().view.run).toBeNull();
    expect([...disk.keys()]).toEqual([]);
  });

  describe('with the game open in two tabs', () => {
    /** The window's listeners belong to whichever tab opened last, so each is kept with its tab. */
    const tab = () => { const c = visit(); return { c, hear: new Map(page) }; };
    const night = (c: Controller) => { c.actions.lightLamps(); c.current.lives = 50; c.advance(300); };

    it('never lets the one left behind put an older moment back', () => {
      const a = tab();
      setOut(a.c);
      const b = tab();
      b.c.actions.resume();
      night(b.c);
      expect(b.c.current.phase).toBe('dawn');
      a.hear.get('pagehide')!({});
      expect(kept()!.session.phase).toBe('dawn');
      // It has stopped playing, and goes on from where the other one is.
      expect(a.c.view.screen).toBe('title');
      a.c.actions.resume();
      expect(a.c.current.phase).toBe('dawn');
    });

    it('gives a lost run no second life', () => {
      const a = tab();
      setOut(a.c);
      const b = tab();
      b.c.actions.resume();
      b.c.current.lives = 1;
      b.c.actions.lightLamps();
      b.c.advance(300);
      expect(run(b.c).stage).toBe('over');
      a.c.actions.setPaused(true);
      expect(kept()!.stage).toBe('over');
      b.c.actions.openTitle();
      a.hear.get('storage')!({});
      expect(a.c.view.run).toBeNull();
      expect(kept()).toBeNull();
    });

    it('keeps what the campaign earned in the other', () => {
      const a = tab();
      setOut(a.c);
      const b = tab();
      b.c.actions.playMap(CAMPAIGN[0]!);
      for (let i = 0; i < CAMPAIGN[0]!.nights.length; i++) {
        b.c.current.lives = 50;
        b.c.actions.lightLamps();
        b.c.advance(300);
        b.c.actions.beginDay();
        wait(b.c);
        b.c.advance(0.02);
      }
      expect(b.c.current.phase).toBe('won');
      a.c.actions.tell('behind');
      expect(progress()).toMatchObject({ told: ['behind'], unlocked: 1, marks: { [CAMPAIGN[0]!.id]: { kept: true } } });
    });
  });

  describe('along the campaign', () => {
    const [first, second] = CAMPAIGN as unknown as [typeof CAMPAIGN[number], typeof CAMPAIGN[number]];
    const last = CAMPAIGN.at(-1)!;
    /** Put away what is being read, once it has been there long enough. */
    const putAway = (c: Controller): void => { wait(c); c.actions.putAway(); };
    function win(c: Controller): void {
      for (let i = 0; i < c.current.map.nights.length; i++) {
        c.current.lives = 50;
        wait(c);
        c.actions.lightLamps();
        c.advance(400);
        if (c.current.phase === 'dawn') c.actions.beginDay();
        c.advance(0.02);
      }
      expect(c.current.phase).toBe('won');
    }

    it('holds a new coast still until its letter has been put away, and gives each letter once', () => {
      const c = visit();
      c.actions.playMap(first);
      expect(c.view.reading).toBe(letterFor(first.id));
      const { clock } = c.current;
      const frame = (dt: number): void => (c as unknown as { frame(dt: number): void }).frame(dt);
      for (let i = 0; i < 60; i++) frame(0.05);
      expect(c.current.clock).toBe(clock);
      putAway(c);
      expect(c.view.reading).toBeNull();
      expect(progress().told).toEqual([letterFor(first.id)!.id]);
      frame(0.05);
      expect(c.current.clock).toBeGreaterThan(clock);
      c.actions.openCharts();
      c.actions.playMap(first);
      expect(c.view.reading).toBeNull();
    });

    it('gives the page of a coast that is kept, and then the letter for the next, and a double press skips neither', () => {
      const c = visit();
      c.actions.playMap(first);
      putAway(c);
      win(c);
      expect(c.view.reading).toBeNull();
      c.actions.playMap(second);
      expect([c.view.reading, c.current.map.id]).toEqual([pageFor(first.id), first.id]);
      c.actions.putAway();
      expect(c.view.reading).toBe(pageFor(first.id));
      putAway(c);
      expect([c.view.reading, c.current.map.id]).toEqual([letterFor(second.id), second.id]);
      c.actions.putAway();
      expect(c.view.reading).toBe(letterFor(second.id));
      putAway(c);
      expect(c.view.reading).toBeNull();
    });

    it('gives the last page before The Long Watch, which has no letters of its own', () => {
      const c = visit();
      c.actions.playMap(last);
      putAway(c);
      win(c);
      c.actions.openWatch();
      expect([c.view.reading, c.view.screen]).toEqual([pageFor(last.id), 'play']);
      putAway(c);
      expect([c.view.reading, c.view.screen]).toEqual([null, 'watch']);
      setOut(c);
      expect(c.view.reading).toBeNull();
      keepCoast(c);
      c.actions.leaveCoast();
      c.actions.openCharts();
      expect(c.view.reading).toBeNull();
    });

    it('still gives a page that was never read when the next coast is opened', () => {
      const c = visit();
      c.actions.playMap(first);
      putAway(c);
      win(c);
      const again = visit();
      again.actions.playMap(second);
      expect(again.view.reading).toBe(pageFor(first.id));
      putAway(again);
      expect(again.view.reading).toBe(letterFor(second.id));
    });

    it('goes on from a campaign that was finished before it grew, with the Sea Chart still on the wall', () => {
      const before = CAMPAIGN.slice(0, -1);
      const marks = { kept: true, allHome: false, clockwork: false, steadyHand: false };
      disk.set('lighthouse-coast:4', JSON.stringify({
        progress: { marks: Object.fromEntries(before.map((m) => [m.id, marks])), unlocked: before.length - 1, printsSeen: ['chart'], told: PAPERS.filter((p) => p.coast !== last.id).map((p) => p.id) },
        settings: { print: 'chart' },
      }));
      const c = visit();
      expect(c.view.settings.print).toBe('chart');
      c.actions.playMap(last);
      expect([c.view.reading, c.current.map.id]).toEqual([letterFor(last.id), last.id]);
      putAway(c);
      win(c);
      c.actions.openCharts();
      expect(c.view.reading).toBe(pageFor(last.id));
    });

    it('keeps the Sea Chart for whoever finished nine coasts and never went to look at it, and for nobody else', () => {
      const marks = { kept: true, allHome: false, clockwork: false, steadyHand: false };
      const nine = CAMPAIGN.slice(0, CAMPAIGN.findIndex((m) => m.id === 'long-gallery'));
      const waiting = () => waitingPrints(load(openSlots().file).progress);
      const wallOf = (coasts: typeof nine, unlocked: number): Controller => {
        disk.set('lighthouse-coast:4', JSON.stringify({ progress: { marks: Object.fromEntries(coasts.map((m) => [m.id, marks])), unlocked, told: PAPERS.map((p) => p.id) } }));
        return visit();
      };
      const c = wallOf(nine, 8);
      expect(waiting().map((p) => p.id)).toEqual(['chart']);
      // It is still there once a win has moved the campaign on.
      c.actions.playMap(nine.at(-1)!);
      win(c);
      expect(progress().unlocked).toBe(9);
      expect(waiting().map((p) => p.id)).toEqual(['chart']);
      // Nine kept since there were ten, or eight with the ninth open.
      wallOf(nine, 9);
      expect(waiting()).toEqual([]);
      const d = wallOf(nine.slice(0, -1), 8);
      expect(waiting()).toEqual([]);
      d.actions.playMap(nine.at(-1)!);
      win(d);
      expect(waiting()).toEqual([]);
    });

    it('has the eleventh coast open for whoever finished ten, and the Sea Chart still theirs, seen or not', () => {
      const oxbow = CAMPAIGN.findIndex((m) => m.id === 'oxbow');
      const ten = CAMPAIGN.slice(0, oxbow);
      const marks = Object.fromEntries(ten.map((m) => [m.id, { kept: true, allHome: true, clockwork: false, steadyHand: false }]));
      const challenges = { [first.id]: { kept: true, clean: false } };
      const told = PAPERS.filter((p) => p.coast !== 'oxbow').map((p) => p.id);
      for (const printsSeen of [[], ['chart']]) {
        // As it was written down when the tenth was kept: that was the last, and opened no other.
        disk.set('lighthouse-coast:4', JSON.stringify({ progress: { marks, challenges, unlocked: 9, prints: ['chart'], printsSeen, told }, settings: { print: 'chart' } }));
        const c = visit();
        expect(c.view.settings.print).toBe('chart');
        expect(waitingPrints(load(openSlots().file).progress).map((p) => p.id)).toEqual(printsSeen.length > 0 ? [] : ['chart']);
        expect(CAMPAIGN.map((_, i) => isOpen(load(openSlots().file).progress, i))).toEqual(CAMPAIGN.map((_, i) => i <= oxbow));
        c.actions.playMap(CAMPAIGN[oxbow]!);
        expect([c.view.reading, c.current.map.id]).toEqual([letterFor('oxbow'), 'oxbow']);
        putAway(c);
        expect(progress()).toMatchObject({ marks, challenges, prints: ['chart'], told: [...told, letterFor('oxbow')!.id] });
      }
    });

    it('takes nothing from somebody part-way, for whom the Sea Chart comes with the last coast there is', () => {
      const seven = CAMPAIGN.slice(0, 7);
      const marks = Object.fromEntries(seven.map((m) => [m.id, { kept: true, allHome: false, clockwork: true, steadyHand: false }]));
      disk.set('lighthouse-coast:4', JSON.stringify({ progress: { marks, unlocked: 7, told: PAPERS.slice(0, 14).map((p) => p.id) } }));
      const c = visit();
      c.actions.playMap(CAMPAIGN[7]!);
      putAway(c);
      c.current.lives = 50;
      c.actions.lightLamps();
      c.advance(400);
      c.actions.beginDay();
      c.advance(0.02);
      const { underway, resume, unlocked } = progress();
      expect([underway, resume.night, unlocked]).toEqual([{ [CAMPAIGN[7]!.id]: 2 }, 2, 7]);
      const again = visit();
      again.actions.resume();
      expect([again.current.map.id, again.current.nightIndex]).toEqual([CAMPAIGN[7]!.id, 1]);
      expect(CAMPAIGN.map((_, i) => isOpen(load(openSlots().file).progress, i))).toEqual(CAMPAIGN.map((_, i) => i <= 7));
      // From there to the end: ten coasts are not all of them any more.
      for (const map of CAMPAIGN.slice(7)) {
        expect(waitingPrints(load(openSlots().file).progress)).toEqual([]);
        again.actions.playMap(map);
        while (again.view.reading) putAway(again);
        win(again);
      }
      expect(waitingPrints(load(openSlots().file).progress).map((p) => p.id)).toEqual(['chart']);
    });

    it('puts a letter away with Enter or Escape, but not with a key held down', () => {
      const c = visit();
      c.actions.playMap(first);
      wait(c);
      key('Enter', { repeat: true });
      expect(c.view.reading).not.toBeNull();
      key('Enter');
      expect(c.view.reading).toBeNull();
      c.actions.playMap(second);
      wait(c);
      key('Escape');
      expect([c.view.reading, c.view.paused]).toEqual([null, false]);
    });
  });

  describe('a challenge', () => {
    const [first, second] = CAMPAIGN as unknown as [typeof CAMPAIGN[number], typeof CAMPAIGN[number]];
    const FILE = 'lighthouse-coast:4';
    const slot = `${FILE}:challenge:${second.id}`;
    const id = challengeId(second.id);
    const marks = { kept: true, allHome: false, clockwork: false, steadyHand: false };
    /** A visit by somebody who has kept these coasts. */
    const veteran = (...coasts: string[]): Controller => {
      disk.set(FILE, JSON.stringify({ progress: { marks: Object.fromEntries(coasts.map((x) => [x, marks])), unlocked: coasts.length } }));
      return visit();
    };
    const take = (): Controller => { const c = veteran(first.id, second.id); c.actions.playChallenge(second); return c; };
    const dealt = (c: Controller): number => c.current.map.dealt!.seed;
    /** Through a night, whatever becomes of its ships. */
    const night = (c: Controller, lives = 50): void => {
      c.current.lives = lives;
      wait(c);
      c.actions.lightLamps();
      c.advance(400);
    };
    const win = (c: Controller): void => {
      while (c.current.phase !== 'won') {
        night(c);
        if (c.current.phase === 'dawn') c.actions.beginDay();
        c.advance(0.02);
      }
    };

    it('goes on with a night that was saved before nights had hours, at dusk or later', () => {
      const c = take();
      wait(c);
      c.actions.lightLamps();
      for (const wait of [1, 12]) {
        c.advance(wait);
        const seed = dealt(c);
        c.actions.openTitle();
        const saved = JSON.parse(disk.get(slot)!);
        expect(saved.night).not.toHaveProperty('hour');
        expect(saved.night).not.toHaveProperty('hours');
        // Nor does a wrong one, whoever wrote it, do any harm.
        saved.night.hour = 9;
        disk.set(slot, JSON.stringify(saved));
        c.actions.playChallenge(second);
        expect([c.current.seed, c.view.paused]).toEqual([seed, true]);
        c.actions.setPaused(false);
        c.advance(3);
        expect(c.current.night!.hour).toBe(0);
      }
    });

    it('opens once its coast is kept, dealt from the list, with no letter', () => {
      const c = veteran(first.id);
      c.actions.playChallenge(second);
      expect(c.view.screen).toBe('title');
      c.actions.playChallenge(first);
      expect(c.view.screen).toBe('play');
      expect(c.current.map).toMatchObject({ id: challengeId(first.id), dealt: { from: first.id } });
      expect(DEALS[first.id]).toContain(dealt(c));
      expect(c.current.seed).toBe(dealt(c));
      expect([c.view.reading, c.current.phase, c.current.rules.uncharted, c.current.forecast.lanes]).toEqual([null, 'day', 'all', []]);
    });

    it('stands beside the coast itself, each where it was left', () => {
      const c = take();
      c.actions.playMap(second);
      night(c);
      c.actions.beginDay();
      c.advance(0.02);
      c.actions.playChallenge(second);
      expect(c.current.nightIndex).toBe(0);
      expect(progress()).toMatchObject({ underway: { [second.id]: 2, [id]: 1 }, resume: { mapId: id, name: second.name, night: 1, challenge: true }, last: 'coast' });
      expect(Object.keys(JSON.parse(disk.get(FILE)!).coasts)).toEqual([second.id]);
      const seed = dealt(c);
      c.actions.playMap(second);
      expect([c.current.map.id, c.current.nightIndex]).toEqual([second.id, 1]);
      expect(progress().resume.challenge).toBeUndefined();
      c.actions.playChallenge(second);
      expect(dealt(c)).toBe(seed);
    });

    it('comes back to the very moment of the night it was closed on, paused, by Continue and from the index', () => {
      const c = take();
      wait(c);
      c.actions.lightLamps();
      c.advance(17.3);
      page.get('pagehide')!({});
      const was = json(saveSession(c.current));
      expect(was.phase).toBe('night');
      for (const back of [(d: Controller) => d.actions.resume(), (d: Controller) => d.actions.playChallenge(second)]) {
        const again = visit();
        back(again);
        expect(again.view.paused).toBe(true);
        expect(json(saveSession(again.current))).toEqual(was);
      }
      const d = visit();
      d.actions.resume();
      d.actions.setPaused(false);
      for (const x of [d, c]) x.advance(5);
      expect(json(saveSession(d.current))).toEqual(json(saveSession(c.current)));
    });

    it('is saved as the night goes on, for a page that never says it is closing', () => {
      const c = take();
      wait(c);
      c.actions.lightLamps();
      const at = (): { phase: string; phaseT: number } => JSON.parse(disk.get(slot)!);
      expect(at().phase).toBe('dusk');
      c.advance(5);
      const { phaseT } = at();
      const frame = (dt: number): void => (c as unknown as { frame(dt: number): void }).frame(dt);
      for (let i = 0; i < 30; i++) frame(0.2);
      expect(at().phase).toBe('night');
      expect(at().phaseT).toBeGreaterThan(phaseT + 3);
    });

    it('remembers a night begun twice, but not a day begun twice', () => {
      const c = take();
      c.actions.retryNight();
      expect(c.current.twice).toBe(false);
      wait(c);
      c.actions.lightLamps();
      c.advance(1);
      c.actions.retryNight();
      expect([c.current.phase, c.current.twice]).toEqual(['day', true]);
      const again = visit();
      again.actions.resume();
      expect(again.current.twice).toBe(true);
      win(again);
      expect(progress().challenges).toEqual({ [second.id]: { kept: true, clean: false } });
    });

    it('waits on a coast that was lost, and trying the night again counts', () => {
      const c = take();
      night(c, 1);
      expect(c.current.phase).toBe('lost');
      const again = visit();
      again.actions.resume();
      expect([again.current.phase, again.view.paused]).toEqual(['lost', false]);
      again.actions.retryNight();
      expect([again.current.phase, again.current.twice]).toEqual(['day', true]);
    });

    it('is dealt afresh when it is begun again, and whenever the last one is over', () => {
      const c = take();
      const seen = [dealt(c)];
      const next = (): void => {
        expect(dealt(c)).not.toBe(seen.at(-1));
        expect([c.current.nightIndex, c.current.phase, c.current.twice]).toEqual([0, 'day', false]);
        seen.push(dealt(c));
      };
      c.actions.lightLamps();
      c.actions.restartCoast();
      next();
      win(c);
      c.actions.restartCoast();
      next();
      win(c);
      const later = visit();
      later.actions.playChallenge(second);
      expect(dealt(later)).not.toBe(seen.at(-1));
    });

    it('earns its badges for good, and touches nothing of the campaign', () => {
      const c = take();
      const { marks: had, unlocked } = progress();
      win(c);
      expect(c.current.marks).toBeNull();
      const clean = c.current.reports.every((r) => r.lost === 0);
      expect(progress()).toMatchObject({ marks: had, unlocked, told: [], resume: null, underway: {}, challenges: { [second.id]: { kept: true, clean } } });
      expect(disk.has(slot)).toBe(false);
      // Nor does a page of the log lie at the end of it.
      c.actions.openCharts();
      expect([c.view.reading, c.view.screen]).toEqual([null, 'charts']);
      expect(disk.has(slot)).toBe(false);
      disk.set(FILE, JSON.stringify({ progress: { ...progress(), challenges: { [second.id]: { kept: true, clean: true } } } }));
      const again = visit();
      again.actions.playChallenge(second);
      again.actions.lightLamps();
      again.actions.retryNight();
      win(again);
      expect(progress().challenges).toEqual({ [second.id]: { kept: true, clean: true } });
    });

    it('gives Continue back to whatever was played before it, and the other way round', () => {
      const c = veteran(first.id, second.id);
      const third = CAMPAIGN[2]!;
      c.actions.playMap(first);
      c.actions.playMap(third);
      night(c);
      c.actions.beginDay();
      c.advance(0.02);
      c.actions.playChallenge(second);
      win(c);
      expect(progress()).toMatchObject({ resume: { mapId: third.id, name: third.name, night: 2 }, underway: { [first.id]: 1, [third.id]: 2 } });
      const again = visit();
      again.actions.resume();
      expect([again.current.map.id, again.current.nightIndex]).toEqual([third.id, 1]);
      again.actions.playChallenge(second);
      again.actions.playMap(third);
      win(again);
      expect(progress().resume).toEqual({ mapId: id, name: second.name, night: 1, challenge: true });
      again.actions.openCharts();
      again.actions.resume();
      expect(again.current.map.id).toBe(id);
    });

    it('is over once it is won, whatever is asked from the pause menu', () => {
      const c = take();
      win(c);
      c.actions.setPaused(true);
      c.actions.retryNight();
      expect([c.current.phase, disk.has(slot), progress().underway]).toEqual(['won', false, {}]);
    });

    it('leaves a run as it was, and is left so by one', () => {
      const c = take();
      const seed = dealt(c);
      const before = disk.get(slot);
      setOut(c);
      expect(progress().last).toBe('run');
      expect(disk.get(slot)).toBe(before);
      const sailing = disk.get('lighthouse-coast:4:run:6');
      c.actions.playChallenge(second);
      expect(dealt(c)).toBe(seed);
      win(c);
      expect(disk.get('lighthouse-coast:4:run:6')).toBe(sailing);
      expect(c.view.run!.stage).toBe('coast');
    });

    it('gives a tab left behind no second try', () => {
      const a = take();
      const hear = new Map(page);
      const b = visit();
      b.actions.resume();
      night(b);
      expect(b.current.phase).toBe('dawn');
      const now = disk.get(slot);
      hear.get('pagehide')!({});
      expect(a.view.screen).toBe('title');
      expect(disk.get(slot)).toBe(now);
      a.actions.resume();
      expect(a.current.phase).toBe('dawn');
    });

    it('drops a damaged save and deals again', () => {
      const c = take();
      for (let k = 0; k < COLS * ROWS && c.current.buildings.length === 0; k++) place(c.current, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1);
      wait(c);
      c.actions.lightLamps();
      c.advance(20);
      page.get('pagehide')!({});
      const [good, file] = [disk.get(slot)!, disk.get(FILE)!];
      expect(JSON.parse(good).night.ships.length).toBeGreaterThan(0);
      const opened = (text: string): Controller => {
        disk.set(slot, text);
        disk.set(FILE, file);
        const d = visit();
        d.actions.resume();
        return d;
      };
      expect(opened(good).current.phase).toBe('night');
      const harms: ((d: ReturnType<typeof JSON.parse>) => void)[] = [
        ...['seed', 'oil', 'lives', 'nightIndex', 'phase', 'phaseT', 'night', 'morning', 'buildings', 'reports', 'twice', 'mapId'].map((k) => (d: Record<string, unknown>) => { d[k] = null; }),
        ...['seed', 'oil', 'buildings', 'reports', 'twice', 'mapId'].map((k) => (d: Record<string, Record<string, unknown>>) => { delete d['morning']![k]; }),
        (d) => { d.seed = d.morning.seed = 1.5; }, (d) => { d.nightIndex = 9; }, (d) => { d.phase = 'won'; }, (d) => { d.reports = [{ night: 0 }]; },
        (d) => { d.night.ships[0].lane = 7; }, (d) => { d.night.ships[0].kind = 'raft'; }, (d) => { d.night.emitters = []; }, (d) => { d.boons = ['lash']; },
        (d) => { d.buildings = [null]; }, (d) => { d.morning.buildings = [null]; }, (d) => { delete d.night; },
        (d) => { d.night.arrivals.at(-1).lane = 7; }, (d) => { d.night.arrivals.at(-1).kind = 'raft'; },
        (d) => { delete d.buildings[0].path; }, (d) => { d.buildings[0].path = [null]; }, (d) => { d.buildings[0].lens = 'cracked'; }, (d) => { d.buildings[0].paid = null; },
        (d) => { d.morning.buildings = [{ ...d.buildings[0], kind: 'raft' }]; }, (d) => { d.morning.buildings = [{ ...d.buildings[0], cell: { col: 1 } }]; },
      ];
      for (const text of ['', '{', '5', '[]', '{}', 'null', ...harms.map((harm) => { const d = JSON.parse(good); harm(d); return JSON.stringify(d); })]) {
        const d = opened(text);
        expect([d.current.phase, d.current.nightIndex, d.current.twice, d.current.map.id], text.slice(0, 200)).toEqual(['day', 0, false, id]);
      }
    }, 60_000);
  });

  it('starts clean from a damaged slot', () => {
    const c = visit();
    setOut(c);
    const good = JSON.parse(disk.get('lighthouse-coast:4:run:6')!);
    for (const bad of ['', '{', '5', '[]', '{}', 'null', JSON.stringify({ ...good, leg: 9 }), JSON.stringify({ ...good, accounts: 3 }),
      JSON.stringify({ ...good, session: { ...good.session, oil: null } }), JSON.stringify({ ...good, session: { ...good.session, phase: 'night', night: null } }),
      JSON.stringify({ ...good, ways: [] }), JSON.stringify({ ...good, session: null }),
      JSON.stringify({ ...good, ways: good.ways.map((ls: object[], i: number) => (i === 2 ? ls.map((l) => ({ ...l, lanes: 'x' })) : ls)) })]) {
      disk.set('lighthouse-coast:4:run:6', bad);
      const d = visit();
      expect(d.view.run).toBeNull();
      setOut(d);
      expect(run(d).stage).toBe('coast');
    }
  });
});

describe('a coast with flat water', () => {
  const oxbow = CAMPAIGN.find((m) => m.rules?.flat === 'company')!;
  const open = (): Controller => {
    const c = visit();
    c.actions.playMap(oxbow);
    if (c.view.reading) { wait(c); c.actions.putAway(); }
    return c;
  };

  it('is gone on with where it was left, with a lamp left dark from its card until dusk', () => {
    disk.set('lighthouse-coast:4', JSON.stringify({ progress: { unlocked: CAMPAIGN.indexOf(oxbow) } }));
    const c = open();
    c.actions.lightLamps();
    for (let i = 0; i < 400 && c.current.phase !== 'dawn'; i++) c.advance(1);
    c.actions.beginDay();
    const { id } = c.current.buildings[0]!;
    c.actions.setDark(id, true);
    c.advance(0.02);
    const again = open().current;
    expect(again).toMatchObject({ map: oxbow, nightIndex: 1 });
    expect(again.buildings).toEqual(c.current.buildings);
    expect(again.buildings[0]).toMatchObject({ id, dark: true, fuelled: false, nights: oxbow.preset![0]!.nights! + 1 });
  });
});
