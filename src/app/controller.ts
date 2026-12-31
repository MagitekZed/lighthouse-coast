// Turns input into commands, runs the fixed-step clock, and tells everyone else
// what happened. The only module that writes to the session.
import type { BuildKind, Building, Cell, MapDef, Ship, Vec2 } from '../game/types';
import { CELL, DT, TAU, WORLD_H, WORLD_W } from '../game/tuning';
import { angleDiff } from '../game/geometry';
import { matchesFor } from '../game/light';
import { footingAt } from '../game/build';
import { mooringAt, worksAt } from '../game/world';
import { isSettled } from '../game/forecast';
import { pickLamp } from '../game/night';
import { CAMPAIGN, LONG_WATCH, mapById } from '../game/maps';
import { drawDeal } from '../game/maps/deals';
import { challengeId, challengeOf } from '../game/deal';
import * as game from '../game/session';
import { aheadOf, answerStop, chooseCoast, choicesOf, giveIn, leaveCoast, newRun, saveRun, stepRun, wake, type Run } from '../game/run';
import { allowedPrint, FIRST_PRINT, keepPrints, type PrintId } from '../themes/prints';
import { attractSession } from './attract';
import type { Dresser } from './dresser';
import { beatsOf, type Beat, type Part } from './leaving';
import { letterFor, pageFor, type Paper } from './story';
import { dropOldRun, load, loadChallenge, loadRun, openSlots, restore, saveDay, type SaveFile, type Saved } from './save';
import {
  AIM_STOPS, grabRadius, handleReach, nextUp, offBuilding, offering, runInPlay, type Actions, type IAudio, type IRenderer, type IUi, type Progress, type Screen, type UiSound, type View,
} from './view';
import { watchOf, withWatch } from './watches';

const MAX_FRAME = 0.25;
/** Pressing this close to a tower at night takes that lamp: world units, or css pixels where those are more. */
const GRAB = { near: 2, finger: 8 };
/** A press this close to a ship's middle is on the ship, even where it lies in front of a tower. */
const ABOARD = 10;
/** A press that has moved no further than this is still only a press: world units, or css pixels where those are more. */
const STILL = { near: 14, finger: 8 };
/** How far outside a square that will do a building may be put down and still go there: css pixels, so it is on a phone that it tells. */
const SLACK = 9;
/** World units of dragging over which an aim passes from the press to the light itself. */
const LEAD = 140;
/** Seconds between saves of a run or a challenge while a night runs. */
const SAVE_EVERY = 2;
/**
 * The button that skips the count on leaving a coast then sails on, and on a phone those that begin a day,
 * take a gift or sail on lie where the lamps are lit: a double press must not do both.
 */
const SETTLE = 0.4;
/** An aim this near the bearing that makes a matched pair settles on it, in stops. */
const SETTLES = 1.5;
const COUNT_SOUND: Readonly<Record<Part, UiSound>> = {
  income: 'tick', dawn: 'cask', oil: 'cask', kept: 'cask', ship: 'coin', lantern: 'lantern', behind: 'tick', ahead: 'solved',
};

const snap = (a: number, free: boolean): number =>
  free ? a : (Math.round((a / TAU) * AIM_STOPS) / AIM_STOPS) * TAU;
/** The coast that something saved under this id is of: the coast itself, or its challenge. */
const sailedAs = (id: string): MapDef | undefined => mapById(id) ?? CAMPAIGN.find((m) => challengeId(m.id) === id);
/** Of the coasts and challenges in progress, the one played most recently. */
function lastLeft({ underway }: Progress): Progress['resume'] {
  const id = Object.keys(underway).filter(sailedAs).at(-1);
  return id === undefined ? null : { mapId: id, name: sailedAs(id)!.name, night: underway[id]!, ...(!mapById(id) && { challenge: true as const }) };
}
const aims = (k: BuildKind): boolean => k === 'lamp' || k === 'mirror';

export class Controller {
  readonly view: View & { print: PrintId };
  private readonly slots = openSlots();
  private save: SaveFile = load(this.slots.file);
  private readonly attract: game.Session;
  private session: game.Session;
  private renderer!: IRenderer;
  private ui!: IUi;
  private audio!: IAudio;
  private dresser!: Dresser;

  private accumulator = 0;
  private last = 0;
  private lastPhase: game.Phase = 'day';
  /** Who is pressing on the chart: one pointer, or the space bar. Everyone else waits. */
  private press: number | 'space' | null = null;
  private freeAim = false;
  private aimDirty = false;
  /** The press began on a good spot with a tool in hand; letting go will build. */
  private placing = false;
  /** Where the press began, the way its light faced, and how far the aim has passed from there to the light, 0..1. */
  private from: Vec2 = { x: 0, y: 0 };
  private began = 0;
  private lead = 0;
  /** Lamp grabbed directly at night: aim only once the pointer leaves the tower. */
  private grabbed: Building | null = null;
  /** The lamp grabbed has been in hand since this press began. Running dry ends that: it takes another press. */
  private took = false;
  /** Keyboard play: the pointer rides on this ship. */
  private following: number | null = null;
  private sinceSave = 0;
  /** What is told on leaving a coast; empty at any other time. Then seconds since the last of it, or since a day began. */
  private beats: readonly Beat[] = [];
  private settled = SETTLE;
  /** What was asked for when a page or a letter came first. */
  private after: (() => void) | null = null;

  constructor() {
    dropOldRun();
    this.attract = attractSession(LONG_WATCH);
    this.session = this.attract;
    this.view = {
      screen: 'title', tool: null, ghost: null, selected: null, hover: null, aiming: false,
      pointer: null, reach: null, paused: false, speed: 1, settings: this.save.settings,
      print: allowedPrint(this.save.settings.print, this.save.progress),
      run: loadRun(this.slots.run), count: Infinity, choice: null, aside: false, fork: null, choosing: false, answer: null, reading: null, unsaved: false,
    };
  }

  readonly actions: Actions = {
    openTitle: () => this.leave('title'),
    openCharts: () => this.moveOn(() => this.leave('charts')),
    openWatch: () => this.moveOn(() => {
      this.leave('watch');
      this.layOut();
    }),
    playMap: (map) => this.moveOn(() => this.open(map)),
    playChallenge: (map) => { if (this.save.progress.marks[map.id]?.kept) this.moveOn(() => this.openChallenge(map)); },
    resume: () => {
      if (nextUp(this.save.progress, this.view.run) === 'run') return this.actions.playRun();
      const { resume } = this.save.progress;
      const map = resume && sailedAs(resume.mapId);
      if (map && resume.challenge) this.openChallenge(map);
      else if (map) this.open(map);
    },
    chooseTool: (kind) => {
      if (!game.canWork(this.session)) return;
      this.press = null;
      this.placing = false;
      this.view.tool = this.view.tool === kind ? null : kind;
      this.view.selected = null;
      this.view.ghost = null;
      this.audio.play('press');
      this.point(this.view.pointer);
    },
    select: (id) => { this.view.selected = id; },
    setLens: (id, lens) => {
      this.changeBuild(() => game.setLens(this.session, id, lens), 'place');
    },
    remove: (id) => {
      this.changeBuild(() => game.remove(this.session, id), 'remove');
      this.view.selected = null;
      this.view.hover = null;
    },
    turn: (id, by) => {
      const b = this.session.buildings.find((x) => x.id === id);
      if (!b) return;
      // The first match on the way is where it stops: a press of the button turns further than a match is wide.
      const met = matchesFor(b, this.session.buildings, this.session.rules)
        .map((f) => angleDiff(f, b.facing)).filter((d) => d * by > 1e-6 && Math.abs(d) < Math.abs(by));
      const to = met.length > 0 ? b.facing + Math.sign(by) * Math.min(...met.map(Math.abs)) : snap(b.facing + by, false);
      this.changeBuild(() => { game.setFacing(this.session, id, to); return true; }, 'tick');
    },
    setDark: (id, dark) => { this.changeBuild(() => game.setDark(this.session, id, dark), 'tick'); },
    setCounter: (id, counter) => { this.changeBuild(() => game.setCounter(this.session, id, counter), 'tick'); },
    lash: () => this.tieLamp(),
    lightLamps: () => {
      if (!game.canWork(this.session) || this.settled < SETTLE) return;
      this.clearDay();
      game.lightLamps(this.session);
      if (this.exact) this.keep();
      this.audio.play('dusk');
    },
    showPart: (part) => {
      const { phase, def } = this.session;
      // The strip is that of tonight with whatever is in hand built.
      const { parts } = this.view.ghost?.forecast ?? this.session.forecast;
      // In the Long Dark an hour is known by how many lamps still burn, however many more are built.
      const at = part && def.last === 'dark' ? part - parts.length : part;
      if (phase !== 'day' || parts.length === 0 || this.view.part === at) return;
      this.view.part = at;
      this.audio.play('tick');
    },
    beginDay: () => {
      game.beginDay(this.session);
      this.view.speed = 1;
      this.settled = 0;
    },
    choose: (id) => {
      if (!this.session.boons.includes(id)) return;
      this.view.choice = id;
      this.view.aside = false;
      this.audio.play('press');
    },
    takeGift: () => {
      const { choice } = this.view;
      if (!choice || !this.session.boons.includes(choice)) return;
      game.takeBoon(this.session, choice);
      this.clearOffer();
      this.settled = 0;
      if (this.session.phase === 'dawn') this.actions.beginDay();
      this.keep();
      this.audio.play('place');
    },
    setAside: (aside) => { this.view.aside = aside && this.session.boons.length > 0; },
    // A run gives no second tries, and a challenge that is won is over.
    retryNight: () => { if (!this.run && !(this.session.map.dealt && this.session.phase === 'won')) this.begin(game.retryNight(this.session)); },
    restartCoast: () => {
      if (this.run) return;
      const { map } = this.session;
      if (!map.dealt) this.begin(game.newSession(map, this.seedFor(map)));
      else if (!this.meetChallenge()) this.deal(mapById(map.dealt.from)!, map.dealt.seed);
    },
    playRun: () => this.takeUp(),
    newRun: () => {
      this.meetRun();
      this.retire();
      this.leave('watch');
      this.dropRun();
      this.layOut();
    },
    giveUpRun: () => this.actions.newRun(),
    leaveCoast: () => {
      const { run } = this;
      if (!run || !leaveCoast(run)) return;
      // From the last coast there is nowhere to carry anything.
      if (run.stage === 'over') this.remember(run);
      else this.count(this.view.settings.reducedMotion ? Infinity : 0);
      this.clearOffer();
      this.keep();
      this.audio.play('press');
    },
    skipCount: () => {
      if (this.beats.length === 0) return;
      this.count(Infinity);
      this.audio.play('solved');
    },
    lookAhead: () => {
      const { run } = this;
      if (run?.stage !== 'leaving' || this.beats.length > 0 || this.settled < SETTLE) return;
      if (aheadOf(run).length === 1) return this.actions.sailOn();
      this.view.choosing = true;
      this.settled = 0;
      this.audio.play('press');
    },
    chooseCoast: (i) => {
      const { run } = this.view;
      if (!run || this.beats.length > 0 || !aheadOf(run)[i]) return;
      this.view.fork = i;
      this.audio.play('press');
    },
    sailOn: () => {
      const { run, fork } = this.view;
      if (!run || typeof fork !== 'number' || this.beats.length > 0 || this.settled < SETTLE || !chooseCoast(run, fork)) return;
      this.settled = 0;
      if (run.stage === 'coast') return this.takeUp();
      this.clearOffer();
      this.keep();
      this.audio.play('press');
    },
    chooseAnswer: (id) => {
      const { run } = this;
      if (!run || !choicesOf(run).some((c) => c.choice === id && c.refusal === null)) return;
      this.view.answer = id;
      this.audio.play('press');
    },
    answer: () => {
      const { run } = this;
      const { answer } = this.view;
      if (!run || !answer || this.settled < SETTLE || !answerStop(run, answer)) return;
      this.settled = 0;
      this.begin(run.session);
    },
    wake: () => {
      const { run } = this;
      if (!run || !wake(run)) return;
      this.settled = 0;
      this.begin(run.session);
    },
    giveIn: () => {
      const { run } = this;
      if (!run || !giveIn(run)) return;
      this.remember(run);
      this.saveRun();
      this.audio.play('press');
    },
    putAway: () => {
      const { reading } = this.view;
      if (!reading || this.settled < SETTLE) return;
      const { after } = this;
      this.stopReading();
      this.actions.tell(reading.id);
      this.audio.play('press');
      after?.();
    },
    tell: (note) => {
      if (this.save.progress.told.includes(note)) return;
      this.record(({ progress }) => { progress.told = [...new Set([...progress.told, note])]; });
    },
    setPaused: (paused) => {
      // Nothing is running once a run has ended, and there is nothing left to give up.
      if (this.run?.stage === 'over') return;
      this.view.paused = paused;
      if (!paused) return;
      this.letGo();
      if (this.exact) this.keep();
    },
    // The speed control appears where the dusk button was: a double click must not reach it.
    setSpeed: (speed) => { if (this.session.phase !== 'dusk') this.view.speed = speed; },
    setSettings: (next) => {
      const { settings } = this.view;
      const chosen = settings.print ?? FIRST_PRINT;
      Object.assign(settings, next);
      settings.print = allowedPrint(settings.print, this.save.progress);
      if (next.print && settings.print !== this.view.print) this.changePrint(settings.print, chosen);
      this.record();
    },
    seePrint: (id) => {
      if (this.save.progress.printsSeen?.includes(id)) return;
      this.record(({ progress }) => { progress.printsSeen = [...new Set([...(progress.printsSeen ?? []), id])]; });
      this.audio.play('solved');
    },
  };

  start(mount: HTMLElement, renderer: IRenderer, ui: IUi, audio: IAudio, dresser: Dresser): void {
    this.renderer = renderer;
    this.ui = ui;
    this.audio = audio;
    this.dresser = dresser;
    this.view.print = dresser.wearing ?? FIRST_PRINT;
    this.listen(mount);
    this.last = performance.now();
    const loop = (now: number): void => {
      requestAnimationFrame(loop); // first, so one bad frame can't stop the clock
      const dt = Math.min(MAX_FRAME, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  private changePrint(to: PrintId, chosen: PrintId): void {
    const { view } = this;
    view.print = to;
    this.dresser.wear(to).catch((err: unknown) => {
      console.error(err);
      // Offline, most likely. Stay as we are, unless something else has been chosen since.
      if (view.print !== to) return;
      view.print = this.dresser.wearing ?? to;
      view.settings.print = chosen;
      this.record();
    });
  }

  /** Dev only: skip ahead without waiting for real time. */
  advance(seconds: number): void {
    for (let t = 0; t < seconds; t += DT) this.tick();
    this.frame(0);
  }
  get current(): game.Session { return this.session; }

  private get run(): View['run'] { return runInPlay(this.session, this.view); }
  /** What is in play gives nothing for closing the page: it is saved as it stands, mid-night too. */
  private get exact(): boolean { return this.run !== null || this.session.map.dealt !== undefined; }

  private seedFor(map: MapDef): number {
    // Campaign nights are the same for everyone; each stay on Watch Island is its own year.
    return map.endless ? Math.floor(Math.random() * 1e9) : map.id.length * 7919 + 17;
  }

  // ── Frame ──────────────────────────────────────────────────────────────────
  private frame(dt: number): void {
    const { view } = this;
    if (!view.paused) {
      this.accumulator += dt * (this.session.phase === 'night' && view.screen === 'play' ? view.speed : 1);
      if (view.reading) this.accumulator = 0;
      while (this.accumulator >= DT) {
        this.accumulator -= DT;
        this.tick();
      }
      this.tally(dt);
      this.sinceSave += dt;
    }
    if (this.sinceSave >= SAVE_EVERY && this.exact && (this.session.phase === 'night' || this.session.phase === 'dusk')) this.keep();
    if (this.aimDirty) this.applyAim();
    this.trackNight();
    const s = this.session;
    const events = s.night?.events ?? [];
    if (events.length > 0) {
      this.renderer.events(events, s);
      this.audio.events(events, s);
      s.night!.events = [];
    }
    // Only a running night moves between steps; anything else would tremble.
    const alpha = s.phase === 'night' ? this.accumulator / DT : 1;
    this.renderer.draw(s, view, alpha, dt);
    this.ui.update(s, view, this.save.progress);
    // The panels of another coast are only measured now; its names must not jump a frame later.
    if (this.renderer.clearOf(this.ui.panels)) this.renderer.draw(s, view, alpha, 0);
    this.audio.update(s, view, dt);
  }

  private tick(): void {
    const { run } = this;
    const held = this.session.night?.hold?.emitter;
    if (run) stepRun(run, DT);
    else game.step(this.session, DT);
    if (held !== undefined && !this.session.night?.hold) this.passOn(held);
    if (this.view.screen !== 'play') {
      // The title coast never sleeps: roll straight into another quiet night.
      if (this.session.phase !== 'night') {
        const again = attractRestart(this.attract);
        this.session = again;
      }
      return;
    }
    if (this.session.phase !== this.lastPhase) this.onPhase(this.lastPhase, this.session.phase);
  }

  private onPhase(from: game.Phase, to: game.Phase): void {
    this.lastPhase = to;
    const s = this.session;
    if (from === 'night') this.letGo();
    // A press begun at dusk takes hold as soon as the lamps are lit.
    if (from === 'dusk' && this.press === 'space') this.holdNext();
    else if (from === 'dusk' && this.press !== null && this.view.pointer) this.pressNight(this.view.pointer);
    if (to === 'day' || (this.exact && to === 'night')) this.keep();
    if (to === 'dawn') this.audio.play('dawn');
    if (to === 'won' || to === 'lost') this.audio.play(to);
    if (to === 'dawn' || to === 'won' || to === 'lost') this.closeNight(s, to);
  }

  private closeNight(s: game.Session, phase: 'dawn' | 'won' | 'lost'): void {
    const { run } = this;
    if (run) {
      if (run.stage === 'over') this.remember(run);
      this.saveRun();
      return;
    }
    if (s.map.dealt) {
      if (!this.meetChallenge()) this.closeChallenge(s, s.map.dealt.from);
      return;
    }
    this.record(({ progress }) => {
      if (s.map.endless) {
        const nights = s.reports.length - (phase === 'lost' ? 1 : 0);
        const home = s.reports.reduce((a, r) => a + r.home, 0);
        progress.bestNights = Math.max(progress.bestNights, nights);
        progress.bestHome = Math.max(progress.bestHome, home);
      } else if (phase === 'won' && s.marks) {
        const old = progress.marks[s.map.id];
        progress.marks[s.map.id] = {
          kept: true,
          allHome: s.marks.allHome || (old?.allHome ?? false),
          clockwork: s.marks.clockwork || (old?.clockwork ?? false),
          steadyHand: s.marks.steadyHand || (old?.steadyHand ?? false),
        };
        const next = CAMPAIGN.indexOf(s.map) + 1;
        progress.unlocked = Math.max(progress.unlocked, Math.min(CAMPAIGN.length - 1, next));
        keepPrints(progress);
      }
    });
    if (phase === 'won' || (phase === 'lost' && s.map.endless)) this.forget(s.map);
    else this.keep();
  }

  /** A night of a challenge is over, whichever way it went. Nothing here counts for the campaign. */
  private closeChallenge(s: game.Session, coast: string): void {
    const won = game.badgesOf(s);
    if (!won) return this.keep();
    this.record(({ progress }) => { progress.challenges[coast] = { kept: true, clean: won.clean || (progress.challenges[coast]?.clean ?? false) }; });
    this.slots.challenges.get(coast)!.write(null);
    this.forget(s.map);
  }

  // ── Saving ─────────────────────────────────────────────────────────────────
  // The game may be open in another tab. Whichever writes builds on what the other has saved since,
  // and a tab left behind by its run, or its challenge, gives it up rather than put an older moment back.

  /** The settings are this tab's own. */
  private meetFile(): void {
    if (this.slots.file.changed) this.save = { ...load(this.slots.file), settings: this.view.settings };
  }

  /** Change what is kept, and save it. */
  private record(change: (save: SaveFile) => void = () => {}): void {
    this.meetFile();
    change(this.save);
    this.slots.file.write(this.save);
  }

  /** Save whatever is in play. */
  private keep(): void {
    if (this.view.screen !== 'play') return;
    if (this.run) this.saveRun();
    else if (this.session.map.dealt) this.saveChallenge(this.session, this.session.map.dealt.from);
    else this.keepCoast(this.saved());
  }

  private saveChallenge(s: game.Session, coast: string): void {
    // One that is won is over, and what it earned is on record.
    if (s.phase === 'won' || this.meetChallenge()) return;
    this.sinceSave = 0;
    this.view.unsaved = !this.slots.challenges.get(coast)!.write(game.saveSession(s));
    const { progress } = this.save;
    const night = s.nightIndex + 1;
    if (progress.underway[s.map.id] !== night || progress.resume?.mapId !== s.map.id || progress.last !== 'coast') this.record((save) => this.goOn(save, s.map, night));
  }

  /** Another tab has taken this challenge further, or ended it. This one stops playing it. */
  private meetChallenge(): boolean {
    const slot = this.slots.challenges.get(this.session.map.dealt?.from ?? '');
    if (!slot?.changed) return false;
    this.letGo();
    this.session = this.attract;
    this.leave('title');
    return true;
  }

  private saveRun(): void {
    if (this.meetRun()) return;
    this.sinceSave = 0;
    const { run } = this.view;
    this.view.unsaved = !this.slots.run.write(run && saveRun(run));
  }

  /** Take over the run as another tab has left it, if one has. This tab stops playing the old one. */
  private meetRun(): boolean {
    if (!this.slots.run.changed) return false;
    const playing = this.run !== null;
    this.view.run = loadRun(this.slots.run);
    this.clearOffer();
    if (playing) this.leave('title');
    return true;
  }

  private saved(): Saved {
    const s = this.session;
    return s.phase === 'dawn' ? { morning: game.dawnSnapshot(s), today: null } : saveDay(s);
  }

  private keepCoast(saved: Saved): void {
    const map = mapById(saved.morning.mapId);
    if (!map) return;
    const night = saved.morning.nightIndex + 1;
    this.record(({ coasts, progress }) => {
      coasts[map.id] = saved;
      this.goOn({ progress }, map, night);
    });
  }

  /** Note how far a coast has come, as the one to continue with. */
  private goOn({ progress }: Pick<SaveFile, 'progress'>, map: MapDef, night: number): void {
    // The one played most recently comes last.
    delete progress.underway[map.id];
    progress.underway[map.id] = night;
    progress.resume = { mapId: map.id, name: map.name, night, ...(map.dealt && { challenge: true as const }) };
    progress.last = 'coast';
  }

  private forget(map: MapDef): void {
    this.record(({ coasts, progress }) => {
      delete coasts[map.id];
      delete progress.underway[map.id];
      if (progress.resume?.mapId === map.id) progress.resume = lastLeft(progress);
    });
  }

  private remember(run: Run): void {
    this.record(({ progress }) => { progress.watches = withWatch(progress.watches, watchOf(run)); });
  }

  /** Pick a coast up where it was left, or start it. */
  private open(map: MapDef): void {
    const saved = this.save.coasts[map.id];
    const session = saved && restore(map, saved);
    if (saved && !session) this.forget(map);
    this.begin(session ?? game.newSession(map, this.seedFor(map)));
    if (this.session.nightIndex > 0) return;
    // The page left on the coast before this one, if the game was closed before it could be read.
    const before = CAMPAIGN[CAMPAIGN.indexOf(map) - 1];
    const missed = before && this.save.progress.marks[before.id]?.kept ? pageFor(before.id) : null;
    this.read(missed, () => this.read(letterFor(map.id)));
  }

  /** Take up a challenge at the very moment it was left, or deal one. It has no letters: those belong to the campaign. */
  private openChallenge(coast: MapDef): void {
    const session = loadChallenge(this.slots.challenges.get(coast.id)!, coast);
    if (!session) return this.deal(coast, this.save.dealt[coast.id]);
    this.goBack(session);
  }

  private deal(coast: MapDef, last: number | undefined): void {
    const seed = drawDeal(coast.id, last, Math.random);
    this.record(({ dealt }) => { dealt[coast.id] = seed; });
    this.begin(game.newSession(challengeOf(coast, seed)));
  }

  /** To the very step at which a run or a challenge was saved. */
  private goBack(session: game.Session): void {
    // Whoever was holding a lamp when it was saved has let go since.
    game.release(session);
    this.begin(session);
    // Nobody is dropped into a moving night.
    if (session.phase === 'dusk' || session.phase === 'night') this.view.paused = true;
  }

  /** From a campaign coast that is kept, its page of the log comes before anything else. */
  private moveOn(go: () => void): void {
    const { session: s, view } = this;
    this.read(view.screen === 'play' && !this.exact && s.phase === 'won' ? pageFor(s.map.id) : null, go);
  }

  /** Hold out something to read, unless it has been read before, and go on once it is put away. */
  private read(paper: Paper | null, after: (() => void) | null = null): void {
    if (!paper || this.save.progress.told.includes(paper.id)) return after?.();
    this.view.reading = paper;
    this.after = after;
    this.settled = 0;
  }
  private stopReading(): void {
    this.view.reading = null;
    this.after = null;
  }

  /** See that there is a way to look at: the run in progress, or a new one that has not set out. It is saved at once, so it stays as it was drawn. */
  private layOut(): void {
    this.meetRun();
    if (this.view.run) return;
    this.view.run = newRun(Math.floor(Math.random() * 2 ** 31));
    this.clearOffer();
    this.saveRun();
  }

  /** The run in progress, at the very moment it was left. One that has not set out has a coast to choose first. */
  private takeUp(): void {
    const { view } = this;
    this.meetRun();
    if (!view.run || view.run.stage === 'setting-out') return this.actions.openWatch();
    this.record(({ progress }) => { progress.last = 'run'; });
    this.goBack(view.run.session);
  }

  /** A run given up counts for the coasts it kept. One that ended is on record already, and is dropped on leaving it. */
  private retire(): void {
    const { run } = this.view;
    if (run && run.stage !== 'over') this.remember(run);
  }

  private dropRun(): void {
    this.view.run = null;
    this.saveRun();
    this.record(({ progress }) => { progress.last = 'coast'; });
  }

  private count(from: number): void {
    const last = this.view.run?.accounts.at(-1);
    this.view.count = from;
    this.beats = last && from < Infinity ? beatsOf(last) : [];
    this.settled = 0;
  }

  /** Tell what is due by now of what was earned on the coast just left. */
  private tally(dt: number): void {
    if (this.beats.length === 0) {
      this.settled += dt;
      return;
    }
    this.view.count += dt;
    const due = this.beats.filter((b) => b.at <= this.view.count);
    this.beats = this.beats.slice(due.length);
    const last = due.at(-1);
    if (last) this.audio.play(COUNT_SOUND[last.part], last.step);
  }

  private begin(session: game.Session): void {
    this.stopReading();
    this.session = session;
    this.lastPhase = session.phase;
    this.accumulator = 0;
    this.clearDay();
    this.clearOffer();
    Object.assign(this.view, { screen: 'play', paused: false, speed: 1, reach: null });
    this.keep();
    if (session.phase !== 'night') this.audio.play(session.phase !== 'dusk' ? 'dawn' : 'dusk');
  }

  private leave(screen: Exclude<Screen, 'play'>): void {
    this.stopReading();
    if (this.view.screen === 'play') {
      const { run, session: s } = this;
      this.letGo();
      if (run?.stage === 'over') this.dropRun();
      else if (this.exact || s.phase === 'day') this.keep();
      if (this.beats.length > 0) this.count(Infinity);
      this.clearDay();
      this.session = this.attract.phase === 'night' ? this.attract : attractRestart(this.attract);
    }
    Object.assign(this.view, { screen, paused: false, speed: 1, reach: null });
  }

  private clearDay(): void {
    Object.assign(this.view, { tool: null, ghost: null, selected: null, hover: null, aiming: false, part: null });
    this.press = null;
    this.placing = false;
    this.aimDirty = false;
  }

  /** Nothing is marked, of gifts, coasts or answers; but where there is one coast to go to, it is the one. */
  private clearOffer(): void {
    const { run } = this.view;
    Object.assign(this.view, { choice: null, aside: false, answer: null, choosing: false, fork: run && aheadOf(run).length === 1 ? 0 : null });
  }

  /** Run a build command, with the right sound, and note when it settles the chart. */
  private changeBuild(command: () => unknown, sound: 'place' | 'remove' | 'tick'): boolean {
    const before = this.session.forecast.trouble;
    const ok = Boolean(command());
    this.audio.play(ok ? sound : 'refuse');
    if (ok && before >= 0.5 && isSettled(this.session.forecast)) this.audio.play('solved');
    if (ok) this.keep();
    return ok;
  }

  // ── Day ────────────────────────────────────────────────────────────────────
  /** Facing a new light should start with: toward the nearest lane in use. */
  private facingFor(p: Vec2): number {
    let best = Infinity;
    let at: Vec2 = { x: WORLD_W / 2, y: WORLD_H / 2 };
    for (const c of this.session.def.ships) {
      for (const q of this.session.world.lanes[c.lane]?.points ?? []) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < best) { best = d; at = q; }
      }
    }
    return snap(Math.atan2(at.y - p.y, at.x - p.x), false);
  }

  private footing(kind: BuildKind, p: Vec2): Cell {
    const { world, buildings, rules } = this.session;
    return footingAt(world, buildings, kind, p, SLACK / this.renderer.toScreen(p).scale, rules);
  }

  private makeGhost(kind: BuildKind, cell: Cell, facing: number, aiming: boolean): void {
    const s = this.session;
    const quote = game.quoteAt(s, kind, cell);
    this.view.ghost = {
      kind, cell, ...worksAt(kind, cell), facing, quote, aiming,
      forecast: quote.refusal && quote.refusal !== 'oil' ? null : game.rehearse(s, kind, cell, facing),
    };
  }

  /** The building standing nearest to a point, no further off than `within`. */
  private buildingAt(p: Vec2, within = grabRadius(this.renderer.toScreen(p).scale) - CELL / 2): Building | null {
    let best: Building | null = null;
    let d = within;
    for (const b of this.session.buildings) {
      const k = offBuilding(b, p);
      if (k < d) { d = k; best = b; }
    }
    return best;
  }

  /** The lamp a press at night would take hold of. A ship as near the press as the tower is keeps it. */
  private lampAt(p: Vec2): Building | null {
    const near = Math.max(GRAB.near, GRAB.finger / this.renderer.toScreen(p).scale);
    const b = this.buildingAt(p, Math.min(near, ...this.afloat().map((x) => Math.max(0, Math.hypot(x.x - p.x, x.y - p.y) - ABOARD))));
    // One that has gone out is only a tower: the press is for whichever lamp can answer it.
    const out = this.session.night?.emitters.some((e) => e.id === b?.id && !e.on);
    return b?.kind === 'lamp' && !out ? b : null;
  }

  private onHandle(p: Vec2): Building | null {
    const b = this.session.buildings.find((x) => x.id === this.view.selected);
    if (!b || !aims(b.kind)) return null;
    const { scale } = this.renderer.toScreen(p);
    const hx = b.x + Math.cos(b.facing) * handleReach(scale);
    const hy = b.y + Math.sin(b.facing) * handleReach(scale);
    return Math.hypot(hx - p.x, hy - p.y) < grabRadius(scale) ? b : null;
  }

  private point(p: Vec2 | null): void {
    const { view } = this;
    view.pointer = p;
    if (view.screen !== 'play' || !game.canWork(this.session)) return;
    if (!p) {
      if (this.press === null) { view.ghost = null; view.hover = null; }
      return;
    }
    if (view.tool) {
      const g = view.ghost;
      if (g?.aiming) {
        this.aimDirty = true;
        return;
      }
      const cell = view.tool === 'buoy' ? mooringAt(this.session.world, p) : this.footing(view.tool, p);
      if (g && g.cell.col === cell.col && g.cell.row === cell.row && g.kind === view.tool) return;
      this.makeGhost(view.tool, cell, aims(view.tool) ? this.facingFor(worksAt(view.tool, cell)) : 0, false);
      return;
    }
    if (view.aiming) {
      this.aimDirty = true;
      return;
    }
    view.hover = (this.onHandle(p) ?? this.buildingAt(p))?.id ?? null;
  }

  private still(p: Vec2): number {
    return Math.max(STILL.near, STILL.finger / this.renderer.toScreen(p).scale);
  }

  /**
   * Where a new light points once the pointer has been dragged to `p`; null where that says nothing.
   * The press is on the foot, well below the lantern, so an aim begins as the way the pointer is
   * dragged and only then comes to run from the light through the pointer: no first move swings it.
   * Back where the press began it is only a press again, and the light faces as it did.
   */
  private dragged(light: Vec2, p: Vec2): number | null {
    const { from } = this;
    const still = this.still(p);
    const far = Math.hypot(p.x - from.x, p.y - from.y);
    if (far < still) {
      this.lead = 0;
      return this.began;
    }
    this.lead = Math.max(this.lead, Math.min(1, (far - still) / LEAD));
    const dx = p.x - from.x - (light.x - from.x) * this.lead;
    const dy = p.y - from.y - (light.y - from.y) * this.lead;
    return Math.hypot(dx, dy) < still ? null : snap(Math.atan2(dy, dx), this.freeAim);
  }

  /** The aim itself, or the bearing beside it that would make a matched pair. */
  private matched(b: Parameters<typeof matchesFor>[0], facing: number): number {
    if (this.freeAim) return facing;
    const { buildings, rules } = this.session;
    const off = (f: number): number => Math.abs(angleDiff(f, facing));
    const best = matchesFor(b, buildings, rules).sort((p, q) => off(p) - off(q))[0];
    return best !== undefined && off(best) < (SETTLES * TAU) / AIM_STOPS ? best : facing;
  }

  /** At most once per frame: each aim change re-runs the forecast. */
  private applyAim(): void {
    this.aimDirty = false;
    const { view } = this;
    const p = view.pointer;
    if (!p) return;
    if (view.ghost?.aiming) {
      const g = view.ghost;
      const to = this.dragged(g, p);
      // Before it is dragged it is only a press, and faces as it did.
      const facing = to === null || to === this.began ? to : this.matched({ id: this.session.nextId, kind: g.kind, lens: 'standard', facing: to, fuelled: true }, to);
      if (facing !== null && facing !== g.facing) this.makeGhost(g.kind, g.cell, facing, true);
    } else if (view.aiming) {
      const b = this.session.buildings.find((x) => x.id === view.selected);
      if (!b || Math.hypot(p.x - b.x, p.y - b.y) < 14) return;
      const facing = this.matched(b, snap(Math.atan2(p.y - b.y, p.x - b.x), this.freeAim));
      const now = ((facing % TAU) + TAU) % TAU;
      if (Math.abs(now - b.facing) > 1e-6) {
        this.changeBuild(() => { game.setFacing(this.session, b.id, facing); return true; }, 'tick');
      }
    }
  }

  private pressDay(p: Vec2): void {
    const { view } = this;
    if (!game.canWork(this.session)) return;
    this.from = p;
    this.lead = 0;
    if (view.tool) {
      this.point(p);
      const g = view.ghost;
      if (!g || g.quote.refusal) {
        this.audio.play('refuse');
        return;
      }
      if (aims(g.kind)) view.ghost = { ...g, aiming: true };
      this.began = g.facing;
      this.placing = true;
      return;
    }
    if (this.onHandle(p)) {
      view.aiming = true;
      return;
    }
    const b = this.buildingAt(p);
    if (b && b.id !== view.selected) this.audio.play('press');
    view.selected = b?.id ?? null;
  }

  private releaseDay(): void {
    const { view } = this;
    if (this.aimDirty) this.applyAim();
    view.aiming = false;
    const g = view.ghost;
    const placing = this.placing;
    this.placing = false;
    if (!placing || !g || g.kind !== view.tool) return;
    let placed: Building | null = null;
    this.changeBuild(() => (placed = game.place(this.session, g.kind, g.cell, g.facing)), 'place');
    view.ghost = null;
    if (!placed) return;
    // Fields and buoys come in runs; a lamp is one considered decision.
    if (aims(g.kind)) {
      view.tool = null;
      view.selected = (placed as Building).id;
    } else {
      this.point(view.pointer);
    }
  }

  // ── Night ──────────────────────────────────────────────────────────────────
  private pressNight(p: Vec2): void {
    this.following = null;
    this.from = p;
    this.took = false;
    this.grabbed = this.lampAt(p);
    if (!this.grabbed) game.hold(this.session, p);
  }

  private trackNight(): void {
    const { view, session: s } = this;
    if (view.screen !== 'play' || s.phase !== 'night' || !s.night) {
      view.reach = null;
      return;
    }
    if (this.following !== null) {
      const ship = this.afloat().find((x) => x.id === this.following);
      if (ship) view.pointer = { x: ship.x, y: ship.y };
      else if (this.press === 'space') this.holdNext();
      else this.following = null;
    }
    const p = view.pointer;
    if (this.press !== null && p) {
      const g = this.grabbed;
      if (!g) {
        // Keep an existing hold on target; never start a new one after running dry.
        if (s.night.hold) game.hold(s, p);
      } else if (offBuilding(g, p) > GRAB.near && (s.night.hold || (!this.took && this.moved(p)))) {
        game.hold(s, p, g.id);
        this.took ||= s.night.hold !== null;
      }
    }
    const held = s.night.hold;
    const e = held && s.night.emitters.find((x) => x.id === held.emitter);
    // Over a tower the pointer takes that lamp; it does not send light to its foot.
    const best = p && !this.grabbed && !this.lampAt(p) ? pickLamp(s.world, s.night, p) : null;
    view.reach = e ? { emitter: e, clear: true } : best;
  }

  /** The lamp in hand has gone out. Whoever is still pressing meant the ship and not the lamp, so another takes it up if it can. */
  private passOn(lamp: number): void {
    const { session: s, view } = this;
    if (this.press === null || s.phase !== 'night' || s.night?.emitters.find((e) => e.id === lamp)?.on !== false) return;
    this.grabbed = null;
    if (this.press === 'space') this.holdNext();
    else if (view.pointer) game.hold(s, view.pointer);
  }

  private moved(p: Vec2): boolean {
    return Math.hypot(p.x - this.from.x, p.y - this.from.y) > this.still(p);
  }

  /** Leave the lamp in hand tied where it points. The press that held it has done its work. */
  private tieLamp(): boolean {
    if (!game.lash(this.session)) return false;
    this.press = null;
    this.grabbed = null;
    this.following = null;
    return true;
  }

  /** Give the tied lamp back to the clockwork, if this is its tower. */
  private untie(p: Vec2): void {
    const tied = this.session.night?.lashed;
    if (!tied || this.lampAt(p)?.id !== tied.emitter) return;
    game.loose(this.session);
    this.audio.play('press');
  }

  private letGo(): void {
    this.press = null;
    this.grabbed = null;
    game.release(this.session);
    // Her lamp stays on her by itself, so the keyboard goes on to whoever needs a hand next.
    if (this.following !== null && this.session.night?.minding?.ship === this.following) this.followNext();
  }

  private afloat(): Ship[] {
    return (this.session.night?.ships ?? []).filter((x) => x.state === 'sailing' || x.state === 'aground');
  }

  /** Keyboard: go to the ship in most trouble; if already there, step to the next. */
  private followNext(): void {
    const minded = this.session.night?.minding?.ship;
    const need = (x: Ship): number => (x.id === minded ? -Infinity : worry(x));
    const ships = this.afloat().sort((a, b) => need(b) - need(a));
    const i = ships.findIndex((x) => x.id === this.following);
    const worst = ships[0];
    this.following = (worst && i > 0 && need(worst) >= LOST ? worst : ships[(i + 1) % ships.length])?.id ?? null;
  }

  /** Space bar: put a light on the ship in most trouble and keep it there. */
  private holdNext(): void {
    game.release(this.session);
    if (!this.afloat().some((x) => x.id === this.following)) {
      this.following = null;
      this.followNext();
    }
    const ship = this.afloat().find((x) => x.id === this.following);
    if (!ship) return this.letGo();
    this.view.pointer = { x: ship.x, y: ship.y };
    game.hold(this.session, this.view.pointer);
  }

  // ── Listeners ──────────────────────────────────────────────────────────────
  private listen(mount: HTMLElement): void {
    const at = (e: MouseEvent): Vec2 => {
      const r = mount.getBoundingClientRect();
      return this.renderer.toWorld(e.clientX - r.left, e.clientY - r.top);
    };
    const playing = (): boolean => this.view.screen === 'play' && !this.view.paused && !this.view.reading;

    mount.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (!playing()) return;
      // A second finger anywhere ties the lamp that the first is holding.
      if (e.pointerType === 'touch' && typeof this.press === 'number') return void this.tieLamp();
      if (e.button !== 0 || this.press !== null) return;
      mount.setPointerCapture(e.pointerId);
      this.press = e.pointerId;
      this.freeAim = e.shiftKey;
      const p = at(e);
      this.view.pointer = p;
      if (this.session.phase === 'day') this.pressDay(p);
      else if (this.session.phase === 'night') this.pressNight(p);
    });
    mount.addEventListener('pointermove', (e) => {
      if (!playing() || (this.press !== null && this.press !== e.pointerId)) return;
      this.freeAim = e.shiftKey;
      this.following = null;
      this.point(at(e));
    });
    mount.addEventListener('pointerup', (e) => {
      if (this.press !== e.pointerId) return;
      if (this.session.phase === 'day') this.releaseDay();
      // A tap on the tower of the tied lamp, with nothing taken in hand.
      if (this.grabbed && !this.took && !this.moved(at(e))) this.untie(at(e));
      this.letGo();
    });
    mount.addEventListener('pointercancel', (e) => {
      if (this.press !== e.pointerId) return;
      this.view.aiming = false;
      this.view.ghost = null;
      this.placing = false;
      this.letGo();
    });
    mount.addEventListener('pointerleave', () => { if (this.press === null) this.point(null); });
    // While one button is down, pressing another is no new `pointerdown`: only the mouse says so.
    mount.addEventListener('mousedown', (e) => {
      if (e.button === 2 && playing() && this.session.phase === 'night' && !this.tieLamp()) this.untie(at(e));
    });
    mount.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.view.tool) this.actions.chooseTool(null);
    });
    window.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });

    window.addEventListener('keydown', (e) => this.key(e));
    window.addEventListener('keyup', (e) => { if (e.code === 'Space' && this.press === 'space') this.letGo(); });
    window.addEventListener('chart-lost', () => { if (this.view.screen === 'play') this.actions.setPaused(true); });
    window.addEventListener('blur', () => this.letGo());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (this.view.screen === 'play' && this.session.phase === 'night' && !this.view.reading) this.actions.setPaused(true);
      if (this.exact) this.keep();
    });
    window.addEventListener('pagehide', () => { if (this.exact) this.keep(); });
    // Another tab has saved, or this one is back from the browser's own keeping.
    for (const type of ['storage', 'pageshow']) window.addEventListener(type, () => { this.meetFile(); this.meetRun(); this.meetChallenge(); });
  }

  private key(e: KeyboardEvent): void {
    this.audio.unlock();
    const { view, session: s, actions } = this;
    if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (view.screen !== 'play') {
      if (e.key === 'Escape' && view.screen !== 'title') actions.openTitle();
      // The first coasts are numbered like every choice after them.
      if (view.screen === 'watch' && view.run?.stage === 'setting-out' && aheadOf(view.run)[Number(e.key) - 1]) actions.chooseCoast(Number(e.key) - 1);
      return;
    }
    const onButton = e.target instanceof HTMLButtonElement;
    if (view.reading) {
      if (e.key === 'Escape' || (e.key === 'Enter' && !e.repeat && !onButton)) actions.putAway();
      return;
    }
    if (this.beats.length > 0 && !view.paused && (e.key === 'Escape' || (!onButton && (e.key === 'Enter' || e.code === 'Space')))) {
      e.preventDefault();
      return actions.skipCount();
    }
    if (e.key === 'Escape') {
      if (view.paused) actions.setPaused(false);
      else if (s.map.run && offering(s, view) && !view.aside) actions.setAside(true);
      else if (view.tool) actions.chooseTool(null);
      else if (view.selected !== null) actions.select(null);
      else actions.setPaused(true);
      return;
    }
    if (view.paused) return;
    if (e.key === 'p' || e.key === 'P') return actions.setPaused(true);
    if (s.boons.length > 0) {
      if (offering(s, view)) this.keyOffer(e, onButton);
    } else if (this.run && (this.run.stage === 'leaving' || this.run.stage === 'stop')) {
      this.keyWay(this.run, e, onButton);
    } else if (s.phase === 'day') {
      const kinds = (['lamp', 'mirror', 'buoy', 'field'] as const).filter((k) => game.canUse(s, k));
      const kind = kinds[Number(e.key) - 1];
      if (kind) actions.chooseTool(kind);
      const id = view.selected;
      if (id === null) return;
      if (e.key === 'Delete' || e.key === 'Backspace') actions.remove(id);
      if (e.key === 'ArrowLeft') actions.turn(id, -TAU / AIM_STOPS);
      if (e.key === 'ArrowRight') actions.turn(id, TAU / AIM_STOPS);
    } else if (s.phase === 'dusk' || s.phase === 'night') {
      if (e.key === '1' || e.key === '2' || e.key === '3') actions.setSpeed(Number(e.key) as 1 | 2 | 3);
      if (e.key === 'f' || e.key === 'F') this.followNext();
      if (e.key === 'l' || e.key === 'L') this.tieLamp();
      if (e.code === 'Space' && !onButton) {
        e.preventDefault();
        if (e.repeat || this.press !== null) return;
        this.press = 'space';
        if (s.phase === 'night') this.holdNext();
      }
    }
  }

  /** Numbers mark a gift and Enter takes it. Nothing is taken unseen: from the chart Enter only brings the gifts back. */
  private keyOffer(e: KeyboardEvent, onButton: boolean): void {
    const id = this.session.boons[Number(e.key) - 1];
    if (id) return this.actions.choose(id);
    if (e.key !== 'Enter' || e.repeat || onButton) return;
    if (this.view.aside) this.actions.setAside(false);
    else this.actions.takeGift();
  }

  /** The same for the way ahead, and for an answer on it. */
  private keyWay(run: Run, e: KeyboardEvent, onButton: boolean): void {
    const n = Number(e.key) - 1;
    const enter = e.key === 'Enter' && !e.repeat && !onButton;
    if (run.stage === 'leaving') {
      if (!this.view.choosing) return enter ? this.actions.lookAhead() : undefined;
      if (aheadOf(run)[n]) this.actions.chooseCoast(n);
      else if (enter) this.actions.sailOn();
      return;
    }
    const choice = choicesOf(run)[n];
    if (choice) this.actions.chooseAnswer(choice.choice);
    else if (enter) this.actions.answer();
  }
}

const LOST = 50;
/** How badly a ship needs the light. LOST or more means it is already in trouble. */
function worry(ship: Ship): number {
  return ship.state === 'aground' ? 2 * LOST + ship.groundT : ship.lostFor > 0 ? LOST + ship.lostFor : -ship.fix;
}

/** Same coast, same lamps, another night. */
function attractRestart(s: game.Session): game.Session {
  s.phase = 'day';
  s.night = null;
  s.reports = [];
  s.wrecks = [];
  s.boons = [];
  s.lives = s.map.lives;
  s.oil = 9999;
  game.lightLamps(s);
  s.phase = 'night';
  return s;
}
