// The Long Watch as the controller keeps it: its own slot, no second tries, nothing earned that
// belongs to the campaign. No browser: the page is a handful of stubs.
import { vi } from 'vitest';
import { json } from '../game/testkit';
import { saveSession } from '../game/session';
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

beforeEach(() => {
  disk.clear();
  heard.length = 0;
  page.clear();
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
});
afterEach(() => vi.unstubAllGlobals());

/** A fresh visit to the page. */
function visit(): Controller {
  const c = new Controller();
  const nothing = (): void => {};
  c.start(
    listen as unknown as HTMLElement,
    { draw: nothing, events: nothing, clearOf: () => false, toScreen: () => ({ x: 0, y: 0, scale: 1 }) } as unknown as IRenderer,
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
/** On to the last dawn of the coast in hand, whatever becomes of its ships. */
function keepCoast(c: Controller): void {
  for (;;) {
    c.current.lives = 50;
    c.actions.lightLamps();
    c.actions.setSpeed(1);
    for (let i = 0; i < 400 && (c.current.phase === 'dusk' || c.current.phase === 'night'); i++) c.advance(1);
    if (c.current.phase !== 'dawn') return;
    c.actions.beginDay();
    c.advance(0.02);
  }
}

describe('a run in the controller', () => {
  it('refuses a save whose damage would only show later', () => {
    const c = visit();
    c.actions.playRun();
    keepCoast(c);
    c.actions.leaveCoast();
    c.actions.skipCount();
    (c as unknown as { settled: number }).settled = 1;
    c.actions.sailOn();
    c.actions.lightLamps();
    c.advance(20);
    page.get('pagehide')!({});
    const slot = 'lighthouse-coast:4:run';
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
  });

  it('comes back to the very moment of the night it was closed on, paused', () => {
    const c = visit();
    c.actions.playRun();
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
    c.actions.playRun();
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
    c.actions.playRun();
    keepCoast(c);
    c.actions.leaveCoast();
    c.actions.skipCount();
    expect(progress()).toMatchObject({ marks: {}, unlocked: 0, bestNights: 0, underway, resume, last: 'run' });
    expect(Object.keys(JSON.parse(disk.get('lighthouse-coast:4')!).coasts)).toEqual([CAMPAIGN[1]!.id]);
    // And each is still there to go back to.
    c.actions.playMap(CAMPAIGN[1]!);
    expect(c.current.map.id).toBe(CAMPAIGN[1]!.id);
    c.actions.playRun();
    expect(run(c).stage).toBe('leaving');
  });

  it('counts a coast out, and a double press on the button that skips it does not sail on', () => {
    const c = visit();
    c.actions.playRun();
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
    c.actions.playRun();
    // A coast has to be kept, or there is nothing to remember.
    keepCoast(c);
    c.actions.leaveCoast();
    c.actions.skipCount();
    c.advance(1);
    (c as unknown as { settled: number }).settled = 1;
    c.actions.sailOn();
    expect(run(c).leg).toBe(1);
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
    c.actions.playRun();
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
    c.actions.playRun();
    keepCoast(c);
    c.actions.giveUpRun();
    expect(progress().watches).toMatchObject([{ coasts: 1 }]);
  });

  it('records the coasts of a run that is given up, and empties the slot', () => {
    const c = visit();
    c.actions.playRun();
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
    c.actions.playRun();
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

  describe('with the game open in two tabs', () => {
    /** The window's listeners belong to whichever tab opened last, so each is kept with its tab. */
    const tab = () => { const c = visit(); return { c, hear: new Map(page) }; };
    const night = (c: Controller) => { c.actions.lightLamps(); c.current.lives = 50; c.advance(300); };

    it('never lets the one left behind put an older moment back', () => {
      const a = tab();
      a.c.actions.playRun();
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
      a.c.actions.playRun();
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
      a.c.actions.playRun();
      const b = tab();
      b.c.actions.playMap(CAMPAIGN[0]!);
      for (let i = 0; i < CAMPAIGN[0]!.nights.length; i++) {
        b.c.current.lives = 50;
        b.c.actions.lightLamps();
        b.c.advance(300);
        b.c.actions.beginDay();
        b.c.advance(0.02);
      }
      expect(b.c.current.phase).toBe('won');
      a.c.actions.tell('behind');
      expect(progress()).toMatchObject({ told: ['behind'], unlocked: 1, marks: { [CAMPAIGN[0]!.id]: { kept: true } } });
    });
  });

  it('starts clean from a damaged slot', () => {
    const c = visit();
    c.actions.playRun();
    const good = JSON.parse(disk.get('lighthouse-coast:4:run')!);
    for (const bad of ['', '{', '5', '[]', '{}', 'null', JSON.stringify({ ...good, leg: 9 }), JSON.stringify({ ...good, accounts: 3 }),
      JSON.stringify({ ...good, session: { ...good.session, oil: null } }), JSON.stringify({ ...good, session: { ...good.session, phase: 'night', night: null } }),
      JSON.stringify({ ...good, route: [] }), JSON.stringify({ ...good, session: null }),
      JSON.stringify({ ...good, route: good.route.map((l: object, i: number) => (i === 2 ? { ...l, lanes: 'x' } : l)) })]) {
      disk.set('lighthouse-coast:4:run', bad);
      const d = visit();
      expect(d.view.run).toBeNull();
      d.actions.playRun();
      expect(run(d).stage).toBe('coast');
    }
  });
});
