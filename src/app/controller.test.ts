// The Long Watch as the controller keeps it: its own slot, no second tries, nothing earned that
// belongs to the campaign. No browser: the page is a handful of stubs.
import { vi } from 'vitest';
import { json } from '../game/testkit';
import { place, saveSession, setFacing, takeBoon, type Session } from '../game/session';
import type { GiftId } from '../game/gifts';
import { CELL, COLS, ROWS, TAU } from '../game/tuning';
import type { Building } from '../game/types';
import { CAMPAIGN } from '../game/maps';
import { Controller } from './controller';
import type { Dresser } from './dresser';
import { loadRun, openSlots } from './save';
import type { IAudio, IRenderer, IUi } from './view';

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
afterEach(() => vi.unstubAllGlobals());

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
const setOut = (c: Controller): void => { c.actions.playRun(); choose(c); };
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

describe('a run in the controller', () => {
  it('refuses a save whose damage would only show later', () => {
    const c = visit();
    setOut(c);
    keepCoast(c);
    c.actions.leaveCoast();
    c.actions.skipCount();
    (c as unknown as { settled: number }).settled = 1;
    c.actions.sailOn();
    wait(c);
    for (let k = 0; k < COLS * ROWS && c.current.buildings.length === 0; k++) place(c.current, 'lamp', { col: k % COLS, row: Math.floor(k / COLS) }, 1);
    c.actions.lightLamps();
    c.advance(20);
    page.get('pagehide')!({});
    const slot = 'lighthouse-coast:4:run:2';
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
    for (const field of ['reach', 'grasp', 'free', 'ember', 'spin']) damage((d) => { delete d.session.night.emitters[0][field]; });
    damage((d) => { d.session.night.emitters = []; });
    damage((d) => { delete d.session.night.bells; });
    damage((d) => { d.session.night.bells = [{ x: 1, y: 1, awake: 0 }]; });
    damage((d) => { d.session.night.lashed = { emitter: 999, target: { x: 1, y: 1 } }; });
    damage((d) => { d.session.night.lashed = { emitter: d.session.night.emitters[0].id, target: { x: null, y: 1 } }; });
    damage((d) => { delete d.session.night.lashed; });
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
    c.actions.sailOn();
    c.actions.skipCount();
    c.actions.sailOn();
    expect(run(c).leg).toBe(0);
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
    c.actions.skipCount();
    c.advance(1);
    (c as unknown as { settled: number }).settled = 1;
    c.actions.sailOn();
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
    Object.assign(watch, { route: watch.route.slice(0, 1) });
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
    expect(c.view).toMatchObject({ screen: 'watch', run: null });
    expect(progress().watches[0]).toMatchObject({ coasts: 1 });
    expect(kept()).toBeNull();
    c.actions.newRun();
    expect(run(c)).toMatchObject({ leg: 0, stage: 'coast' });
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
      c.actions.playRun();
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
      c.actions.playRun();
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
      c.actions.playRun();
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
      c.actions.playRun();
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

  it('finds the match for a pair, by the button and by the hand, and only with that gift', () => {
    const second = (...ids: GiftId[]): { c: Controller; s: Session; b: Building; match: number } => {
      disk.clear();
      const c = visit();
      c.actions.playRun();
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
    c.actions.playRun();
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

  it('clears away a run from before there were gifts', () => {
    disk.set('lighthouse-coast:4:run', '{"seed":1}');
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

  it('starts clean from a damaged slot', () => {
    const c = visit();
    setOut(c);
    const good = JSON.parse(disk.get('lighthouse-coast:4:run:2')!);
    for (const bad of ['', '{', '5', '[]', '{}', 'null', JSON.stringify({ ...good, leg: 9 }), JSON.stringify({ ...good, accounts: 3 }),
      JSON.stringify({ ...good, session: { ...good.session, oil: null } }), JSON.stringify({ ...good, session: { ...good.session, phase: 'night', night: null } }),
      JSON.stringify({ ...good, route: [] }), JSON.stringify({ ...good, session: null }),
      JSON.stringify({ ...good, route: good.route.map((l: object, i: number) => (i === 2 ? { ...l, lanes: 'x' } : l)) })]) {
      disk.set('lighthouse-coast:4:run:2', bad);
      const d = visit();
      expect(d.view.run).toBeNull();
      setOut(d);
      expect(run(d).stage).toBe('coast');
    }
  });
});
