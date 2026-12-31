// The coast plays itself. Reads the session and its events; never changes them.
import { shownPart, type IAudio, type UiSound, type View } from '../app/view';
import type { Building, Ship, ShipKind, SimEvent } from '../game/types';
import type { Session } from '../game/session';
import { hushed, inFlat } from '../game/flat';
import { pullOf, settled, type Night } from '../game/night';
import { coastOf } from '../game/deal';
import { isSettled } from '../game/forecast';
import { isFaint } from '../game/light';
import type { Hour } from '../game/hours';
import { LAST, PERIOD } from '../game/tuning';
import { Bed } from './Bed';
import { HORIZON, pulseGap, pulseNote, strikesIn } from './danger';
import { Graph, type Voice } from './Graph';
import { Music, type Mood } from './Music';
import { paletteFor, TURN, type Ease, type Herald } from './phrases';
import {
  BEAT, crossNotes, failNotes, GRID, handPassed, holdNotes, homeNotes, lampNote, LINER, panAt, pentatonic, quantise,
} from './theory';
import {
  adrift, buoyBell, click, glass, harbourHorn, holdTone, horn, knell, knock, linerHorn, mellow, pulse, rope, surge, wash, wokenBell,
  type HoldTone,
} from './voices';

const LOOKAHEAD = 0.25;
/** Seconds between looks at the state of the coast. */
const LOOK_STEP = 0.05;
/** Seconds for which the music stays uneasy after a scare. */
const UNEASE = 6;
const HORN_EVERY = 4;
/** Where there is flat water a bell rings to itself every so many seconds, each a little slower than the last, and this loud. */
const TOLL = { every: 4, apart: 0.37, level: 0.5 };
/** Shortest time from one ship's cross bearings to the next that is heard, seconds. */
const CROSS_GAP = 1.5;
/** Between the strokes of the bell for the Great Ship, seconds. */
const TOLL_GAP = 2 * BEAT;
/** Shortest repeat of the same small sound, seconds. */
const UI_GAP = 0.06;

const openContext = (): AudioContext | null =>
  typeof AudioContext === 'undefined' ? null : new AudioContext({ latencyHint: 'interactive' });

export class CoastAudio implements IAudio {
  private ctx: AudioContext | null = null;
  private graph: Graph | null = null;
  private bed: Bed | null = null;
  private music: Music | null = null;
  private failed = false;

  private screen: View['screen'] = 'title';
  private paused = false;
  /** Audio time of beat 0. Reset at nightfall so the bar and the lamps agree. */
  private origin = 0;
  private beat = 0;
  private lookAt = 0;
  private hornAt = 0;
  private lastClock = 0;
  private night: Night | null = null;
  private atNight = false;
  private streak = 0;
  /** Dusk, dawn or the turn of the tide, waiting for the next frame to say which coast it is on. */
  private herald: Herald | null = null;
  private threat: { readonly ship: Ship; readonly left: number } | null = null;
  private pulseAt = 0;
  private lastPulse: Voice | null = null;
  private uneasyUntil = 0;
  private hold: { emitter: number; tone: HoldTone } | null = null;
  private readonly heard = new Set<number>();
  /** When each bell next rings to itself, by its place among them. */
  private tolls: number[] = [];
  /** When each throttled sound last played. */
  private readonly played = new Map<string, number>();

  constructor(private readonly open: () => AudioContext | null = openContext) {}

  unlock(): void {
    if (this.failed) return;
    if (!this.ctx) {
      try {
        const ctx = this.open();
        if (!ctx) throw new Error('no WebAudio');
        this.graph = new Graph(ctx);
        this.bed = new Bed(this.graph);
        this.music = new Music(this.graph);
        this.ctx = ctx;
      } catch {
        this.failed = true;
        this.graph = null;
        return;
      }
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => this.wake());
      }
    }
    this.wake();
  }

  /** Run while the tab is visible; stand still while it is not. */
  private wake(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (hidden) ctx.suspend().catch(() => undefined);
    else if (ctx.state !== 'running') ctx.resume().catch(() => undefined);
  }

  /** The graph, only while time is really passing: nothing may pile up on a stopped clock. */
  private live(): Graph | null {
    return this.ctx?.state === 'running' ? this.graph : null;
  }

  private allow(key: string, now: number, gap: number): boolean {
    if (now - (this.played.get(key) ?? -Infinity) < gap) return false;
    this.played.set(key, now);
    return true;
  }

  // ── Things that just happened ──────────────────────────────────────────────
  events(events: readonly SimEvent[], session: Readonly<Session>): void {
    const g = this.live();
    if (!g || events.length === 0) return;
    this.enter(session.night);
    const now = g.ctx.currentTime;
    const t = quantise(now, this.origin);
    for (const e of events) {
      if (e.type === 'flash') this.flash(g, t, e, session);
      else if (this.screen === 'play') this.happen(g, now, t, e, session);
    }
  }

  private flash(g: Graph, t: number, e: SimEvent & { type: 'flash' }, session: Readonly<Session>): void {
    // A ship sailing into what is left of a light has not been found by a lamp.
    const from = session.night?.emitters.find((x) => x.id === e.emitter);
    if (from && isFaint(from)) return;
    const mirror = session.buildings.find((b) => b.id === e.emitter)?.kind === 'mirror';
    const lane = session.night?.ships.find((s) => s.id === e.ship)?.lane ?? 0;
    const own = lampNote(orderOf(session.buildings, e.emitter), lane) + (mirror ? 12 : 0);
    // A trembling beam edge, or fast time, must not become a flood of notes.
    if (!this.allow(`flash ${e.emitter} ${e.ship}`, t, 0.9) || !this.allow(`note ${own}`, t, GRID * 1.5)) return;
    const note = this.peal(g, own, t);
    if (note === null) return;
    this.music?.heard(note, t);
    // The fewer that burn, the more each has to carry.
    const burning = burningNow(session);
    glass(g, t, note, panAt(e.x), (mirror ? 0.11 : 0.19) * (this.screen === 'play' ? 1 : 0.5) * (1.4 - 0.4 * burning), mirror);
    if (burning < 1 && lampsLit(session.night) === 1 && note >= 57 && g.air.held(note - 12, t) < 2.2) mellow(g, t, note - 12, panAt(e.x), 0.06, 2.6);
  }

  /** One note struck again and again would never fall silent: after a while its octaves answer, then nobody. */
  private peal(g: Graph, own: number, t: number): number | null {
    if (g.air.held(own, t) < 2.2) return own;
    const octaves = [own, own + 12, own - 12].filter((n) => n >= 50 && n <= 98);
    const note = octaves.reduce((a, b) => (g.air.held(b, t) < g.air.held(a, t) ? b : a));
    return g.air.held(note, t) < 3 ? note : null;
  }

  private happen(g: Graph, now: number, t: number, e: SimEvent, session: Readonly<Session>): void {
    switch (e.type) {
      case 'spawn': {
        const kind = kindOf(session.night, e.ship);
        if (kind === 'derelict') adrift(g, t, panAt(e.x), [...homeNotes(1)].reverse());
        if (kind === 'liner') {
          this.music?.quiet(t + 3.5);
          linerHorn(g, t, panAt(e.x), LINER.horn, 0.15);
        }
        break;
      }
      case 'aground':
        // Joins the call already repeating, unless there has been none for a while.
        this.hornAt = Math.min(Math.max(t, this.hornAt - HORN_EVERY + 1.5), this.hornAt || Infinity);
        break;
      case 'refloat':
        wash(g, t, panAt(e.x), 0.1, 300, 1300, 1.3);
        mellow(g, t, 57, panAt(e.x), 0.11, 1.2, 'effects', true);
        mellow(g, t + GRID * 3, 62, panAt(e.x), 0.12, 2, 'effects', true);
        break;
      case 'home': {
        const scraped = session.night?.ships.find((s) => s.id === e.ship)?.scraped ?? false;
        this.streak = scraped ? 1 : this.streak + 1;
        if (kindOf(session.night, e.ship) === 'liner') {
          this.welcome(g, t, panAt(e.x), scraped);
          break;
        }
        const [a, b] = homeNotes(this.streak);
        mellow(g, t, a, panAt(e.x), 0.11, 1.1, 'effects', true);
        mellow(g, t + GRID * 2, b, panAt(e.x), 0.13, 2.2, 'effects', true);
        break;
      }
      case 'foundered':
        this.streak = 0;
        if (kindOf(session.night, e.ship) === 'liner') {
          this.toll(g, t, panAt(e.x));
          break;
        }
        g.duck(t, PERIOD);
        this.music?.quiet(t + PERIOD * 2);
        if (this.allow('knell', t, 1)) knell(g, t, panAt(e.x));
        break;
      case 'lash':
        rope(g, now, panAt(session.buildings.find((b) => b.id === e.emitter)?.x ?? 0));
        break;
      case 'mind': {
        // The lamp says its own note again, and the one above it, as it is left to itself.
        const ship = session.night?.ships.find((s) => s.id === e.ship);
        const note = lampNote(orderOf(session.buildings, e.emitter), ship?.lane ?? 0);
        glass(g, t, note, panAt(ship?.x ?? 0), 0.08);
        glass(g, t + GRID * 3, note + 12, panAt(ship?.x ?? 0), 0.05);
        break;
      }
      case 'horn':
        harbourHorn(g, t, panAt(session.world.harbour.x));
        break;
      case 'crossed': {
        const lamps = session.night?.ships.find((s) => s.id === e.ship)?.lamps;
        if (!lamps || !this.allow('crossed', t, CROSS_GAP)) break;
        for (const n of crossNotes(Math.min(...lamps.map((id) => orderOf(session.buildings, id))))) glass(g, t, n, panAt(e.x), 0.075);
        break;
      }
      case 'woken':
        // It speaks for itself: no need to ring again for the ships that hear it now.
        this.played.set('buoy', now);
        if (this.allow('woken', now, 0.6)) wokenBell(g, t, panAt(e.x));
        break;
      case 'dry':
        wash(g, now, 0, 0.12, 2400, 200, 0.9);
        knock(g, now + 0.05, 130, 0.12);
        break;
      case 'turned':
        this.herald = 'turn';
        break;
      case 'out': case 'low': case 'relit':
        this.falter(g, t, e.type, e.emitter, session.buildings);
        break;
    }
  }

  /** The Great Ship is in: she sounds her horn, and its chord climbs out of it. One that struck on the way has only the first of it. */
  private welcome(g: Graph, t: number, pan: number, scraped: boolean): void {
    this.music?.quiet(t + 4);
    if (!scraped) linerHorn(g, t, pan, LINER.horn, 0.1);
    const notes = scraped ? LINER.home.slice(0, 3) : LINER.home;
    notes.forEach((n, i) => mellow(g, t + i * GRID * 3, n, pan * (1 - i / 6), 0.11, 2.8, 'effects', true));
  }

  /** The Great Ship is gone: the bell once for every lantern she puts out, the last stroke lower, and a longer silence round it. */
  private toll(g: Graph, t: number, pan: number): void {
    const strokes = LAST.ship.lanterns;
    const last = t + (strokes - 1) * TOLL_GAP;
    g.duck(t, last - t + PERIOD);
    this.music?.quiet(last + PERIOD * 2);
    this.played.set('knell', last);
    for (let i = 0; i < strokes; i++) knell(g, t + i * TOLL_GAP, pan, i === strokes - 1 ? 45 : 50);
  }

  /** A lamp goes out and its note falls away; burning low it only dips; lit again, it climbs back. */
  private falter(g: Graph, t: number, how: 'out' | 'low' | 'relit', id: number, buildings: readonly Building[]): void {
    const pan = panAt(buildings.find((b) => b.id === id)?.x ?? 0);
    const [own, below, last] = failNotes(orderOf(buildings, id));
    if (how === 'low') {
      mellow(g, t, own, pan, 0.07, 1.4, 'effects', true);
      mellow(g, t + GRID * 3, below, pan, 0.05, 2, 'effects', true);
    } else if (how === 'out') {
      glass(g, t, own, pan, 0.13, false, true);
      glass(g, t + GRID * 2, below, pan, 0.1, false, true);
      glass(g, t + GRID * 5, last, pan, 0.075, false, true);
      wash(g, t, pan, 0.05, 1600, 200, 1.2);
    } else {
      [last, below, own].forEach((n, i) => glass(g, t + GRID * 2 * i, n, pan, 0.07 + 0.02 * i, false, true));
      wash(g, t, pan, 0.04, 300, 1600, 0.9);
    }
  }

  // ── Every frame ────────────────────────────────────────────────────────────
  update(session: Readonly<Session>, view: Readonly<View>): void {
    this.screen = view.screen;
    this.paused = view.paused;
    const from = this.lastClock;
    this.lastClock = session.clock;
    const g = this.live();
    if (!g || !this.bed || !this.music) return;
    const now = g.ctx.currentTime;
    g.sweep(now);

    this.enter(session.night);
    const playing = view.screen === 'play';
    const night = playing && session.phase === 'night' ? session.night : null;
    if (night && !this.atNight) {
      this.origin = now - night.t;
      this.beat = Math.ceil(night.t / BEAT);
    }
    this.atNight = night !== null;

    if (now >= this.lookAt) {
      this.lookAt = now + LOOK_STEP;
      g.setVolumes(view.settings.music, view.settings.effects, now);
      this.bed.set(!playing ? 'clear' : night && hasTurned(night) ? 'storm' : session.def.weather, playing && (session.phase === 'dusk' || night !== null), now, night?.hold != null && onFlat(session, night));
      this.threat = night ? nearestThreat(session, night) : null;
    }
    const mood = this.mood(session, playing, now);
    if (this.herald) this.announce(g, this.music, this.herald, mood, now);
    this.herald = null;
    this.music.update(mood, now, this.origin, this.paused);
    if (night && !this.paused) this.beats(g, now);
    this.warn(g, view.speed, now);
    this.keepHold(g, session, night, now);
    this.watchShips(g, night, now);
    this.swing(g, night, now);

    if (playing && session.phase === 'day' && session.clock - from < 0.5) {
      // Where the chart shows a part of the night in which a lamp is out, that lamp says nothing.
      const failing = shownPart(view.ghost?.forecast ?? session.forecast, view)?.hour.failing;
      this.rehearse(g, session.buildings, from, session.clock, now, failing);
    }
  }

  private enter(night: Night | null): void {
    if (night === this.night) return;
    this.night = night;
    this.streak = 0;
    this.hornAt = 0;
    this.tolls = [];
    this.heard.clear();
    this.played.clear();
  }

  private mood(session: Readonly<Session>, playing: boolean, now: number): Mood {
    const palette = paletteFor(coastOf(session.map), session.nightIndex);
    if (playing && session.phase !== 'night') {
      const wrecked = (session.reports.at(-1)?.lost ?? 0) > 0;
      // Uncharted water promises nothing, and neither may the music.
      const settled = session.phase === 'day' ? isSettled(session.forecast) : !wrecked;
      const ease: Ease = settled ? 'safe' : session.phase === 'day' ? 'even' : 'tense';
      return { night: session.phase === 'dusk', ease, palette, burning: 1 };
    }
    const ships = (session.night?.ships ?? []).filter((s) => s.state === 'sailing' || s.state === 'aground');
    if (this.threat || ships.some((s) => s.state === 'aground')) this.uneasyUntil = now + UNEASE;
    const ease: Ease = now < this.uneasyUntil ? 'tense' : ships.every((s) => s.fix > 0) ? 'safe' : 'even';
    return { night: true, ease, palette, burning: burningNow(session) };
  }

  /** Each coast has four notes of its own: they fall at dusk and climb at dawn. */
  private announce(g: Graph, music: Music, kind: Herald, mood: Mood, now: number): void {
    const t = quantise(now, this.origin);
    if (kind === 'turn') {
      this.turnTide(g, t, mood.palette.motif);
      music.herald(kind, mood, t);
      return;
    }
    const notes = kind === 'dusk' ? mood.palette.motif : [...mood.palette.motif].reverse();
    const gap = GRID * (kind === 'dusk' ? 4 : 3);
    notes.forEach((n, i) => mellow(g, t + i * gap, n, 0, 0.09, 2.4, 'effects', true));
    if (kind === 'dusk') wash(g, now, 0, 0.09, 1200, 220, 3);
    else wash(g, now, 0, 0.07, 300, 1500, 2.4);
    music.herald(kind, mood, t);
  }

  /** The tide turns: the four notes fall as they did at dusk, only lower, and then turn and come back, over one great wave. */
  private turnTide(g: Graph, t: number, motif: readonly number[]): void {
    surge(g, t, 0.24);
    const low = motif.map((n) => n - 12);
    low.forEach((n, i) => mellow(g, t + i * GRID * 4, n, 0, 0.12, 2.2, 'effects', true));
    [...low].reverse().forEach((n, i) => mellow(g, t + TURN * BEAT + i * GRID * 4, n, 0, 0.1 + 0.015 * i, 2.6, 'effects', true));
  }

  private beats(g: Graph, now: number): void {
    // After a stall, carry on from the present rather than play what was missed.
    this.beat = Math.max(this.beat, Math.ceil((now - this.origin) / BEAT));
    for (; this.origin + this.beat * BEAT < now + LOOKAHEAD; this.beat++) {
      click(g, this.origin + this.beat * BEAT, this.beat % 2 ? 1500 : 1900, this.beat % 8 ? 0.012 : 0.02, 'effects');
    }
  }

  /** Knocks that quicken and climb as a lost ship nears the rock, and stop the moment it is lit. */
  private warn(g: Graph, speed: number, now: number): void {
    const { threat } = this;
    if (!threat || this.paused || threat.ship.fix > 0 || threat.ship.state !== 'sailing') {
      if (this.lastPulse && this.lastPulse.end > now) this.lastPulse.cut(now);
      this.lastPulse = null;
      this.pulseAt = 0;
      return;
    }
    const gap = pulseGap(threat.left / speed);
    this.pulseAt = Math.min(this.pulseAt, now + gap);
    if (now < this.pulseAt) return;
    const near = 1 - threat.left / HORIZON;
    this.lastPulse = pulse(g, now, pulseNote(threat.left), panAt(threat.ship.x), 0.07 + 0.08 * near);
    this.pulseAt = now + gap;
  }

  /** Follows the state, not the events, so a tone can never be left hanging. */
  private keepHold(g: Graph, session: Readonly<Session>, night: Night | null, now: number): void {
    const emitter = night?.hold?.emitter;
    if (this.hold && this.hold.emitter !== emitter) {
      this.hold.tone.resolve(now);
      this.hold = null;
    }
    if (emitter !== undefined && !this.hold) {
      const x = session.buildings.find((b) => b.id === emitter)?.x ?? 0;
      const tone = holdTone(g, now, panAt(x), holdNotes(orderOf(session.buildings, emitter)));
      if (tone) this.hold = { emitter, tone };
    }
    this.hold?.tone.hush(this.paused, now);
    this.hold?.tone.tend(now);
  }

  private watchShips(g: Graph, night: Night | null, now: number): void {
    if (!night || this.paused) return;
    let stranded = null;
    for (const s of night.ships) {
      if (s.state === 'aground' && s.groundT > (stranded?.groundT ?? -1)) stranded = s;
      if (!s.heard || s.state !== 'sailing') {
        this.heard.delete(s.id);
      } else if (!this.heard.has(s.id)) {
        this.heard.add(s.id);
        if (this.allow('buoy', now, 0.3)) buoyBell(g, quantise(now, this.origin), panAt(s.x));
      }
    }
    if (!stranded) {
      this.hornAt = 0;
    } else if (this.hornAt < now + LOOKAHEAD) {
      const t = this.hornAt > 0 ? Math.max(now, this.hornAt) : quantise(now, this.origin);
      horn(g, t, panAt(stranded.x));
      this.hornAt = t + HORN_EVERY;
    }
  }

  /** The bells keep on by themselves where there is flat water, so that they can be missed: one that it hushes is only silent. */
  private swing(g: Graph, night: Night | null, now: number): void {
    if (!night || this.paused || night.rules.flat === 'none') return;
    night.bells.forEach((b, i) => {
      const gap = TOLL.every + i * TOLL.apart;
      const due = this.tolls[i] ?? now + (i * TOLL.every) / night.bells.length;
      this.tolls[i] = due;
      if (now < due) return;
      if (!hushed(night.flat, b)) buoyBell(g, now, panAt(b.x), TOLL.level);
      this.tolls[i] = Math.max(due + gap, now);
    });
  }

  /**
   * By day each lamp sounds as the clock hand passes its facing: alternation can be heard before dusk.
   * One that turns against the clock does too. Its facing is its mark on the dial, and the hand is
   * seen to pass it; and lamps that turn the same way stay as far apart by night as they sound here.
   */
  private rehearse(g: Graph, buildings: readonly Building[], from: number, to: number, now: number, failing?: Hour['failing']): void {
    for (const b of buildings) {
      if (b.kind !== 'lamp' || b.dark || failing?.get(b.id) === 'out') continue;
      const struck = handPassed(from, to, b.facing) || (b.lens === 'twin' && handPassed(from, to, b.facing + Math.PI));
      if (struck && this.allow(`lamp ${b.id}`, now, 0.5)) {
        glass(g, quantise(now, this.origin), lampNote(orderOf(buildings, b.id), 0), panAt(b.x), 0.045);
      }
    }
  }

  // ── Interface ──────────────────────────────────────────────────────────────
  play(sound: UiSound, step = 0): void {
    const g = this.live();
    if (!g) return;
    const now = g.ctx.currentTime;
    if (!this.allow(sound, now, UI_GAP)) return;
    const t = quantise(now, this.origin);
    if (sound === 'won' || sound === 'lost') this.music?.quiet(t + PERIOD * 1.5);
    const chime = (at: number, note: number, level: number, decay: number): void =>
      mellow(g, t + at, note, 0, level, decay, 'effects', true);
    switch (sound) {
      case 'hover': click(g, now, 900, 0.018); break;
      case 'tick': click(g, now, 1300, 0.035); break;
      case 'press': knock(g, now, 330, 0.1); break;
      case 'place': knock(g, now, 210, 0.18); knock(g, now + 0.09, 260, 0.1); break;
      case 'remove': knock(g, now, 240, 0.14); knock(g, now + 0.1, 170, 0.14); break;
      case 'refuse': knock(g, now, 125, 0.16); knock(g, now + 0.13, 115, 0.12); break;
      case 'coin': click(g, now, 1100 + 30 * Math.min(step, 24), 0.05); break;
      case 'lantern': glass(g, now, pentatonic(step + 2), 0, 0.13); break;
      case 'cask': knock(g, now, 170, 0.18); mellow(g, now + 0.05, pentatonic(step), 0, 0.09, 1.6, 'effects', true); break;
      case 'solved': chime(0, 72, 0.08, 1.2); chime(GRID * 3, 74, 0.11, 2.6); break;
      case 'dusk': case 'dawn': this.herald = sound; break;
      case 'won': [62, 67, 69, 71, 74, 81].forEach((n, i) => chime(i * GRID * 3, n, 0.1, 3.2)); break;
      case 'lost': [69, 65, 64, 62, 50].forEach((n, i) => chime(i * GRID * 6, n, 0.1, 3)); break;
    }
  }
}

/** Asked of the hours, not of the event, so that a night taken up again after midnight sounds as it did. */
const hourNow = (night: Night | null): Hour | undefined => night?.hours?.[night.hour];

/** Does the water run against the way it ran at nightfall? */
function hasTurned(night: Night): boolean {
  const [first, now] = [night.hours?.[0]?.sea, hourNow(night)?.sea];
  return Boolean(first && now) && first!.currentX * now!.currentX + first!.currentY * now!.currentY < 0;
}

/** How much of tonight's light is left, as a share: a lamp that burns low counts half. */
function burningNow({ night, buildings }: Readonly<Session>): number {
  const failing = hourNow(night)?.failing;
  const lamps = buildings.filter((b) => b.kind === 'lamp' && b.fuelled);
  if (!failing?.size || lamps.length === 0) return 1;
  const share = { out: 0, low: 0.5 };
  return lamps.reduce((sum, b) => sum + (failing.has(b.id) ? share[failing.get(b.id)!] : 1), 0) / lamps.length;
}
const lampsLit = (night: Night | null): number => night?.emitters.filter((e) => e.kind === 'lamp' && e.on).length ?? 0;

const kindOf = (night: Night | null, ship: number): ShipKind | undefined => night?.ships.find((s) => s.id === ship)?.kind;

/** The lost ship that will strike soonest if nobody lights it. */
function nearestThreat(session: Readonly<Session>, night: Night): { ship: Ship; left: number } | null {
  let worst = null;
  for (const ship of night.ships) {
    const left = strikesIn(session.world, night.sea, ship, night.flat);
    if (left < (worst?.left ?? Infinity)) worst = { ship, left };
  }
  return worst;
}

/** Does the light in hand fall on flat water? */
function onFlat({ world }: Readonly<Session>, night: Night): boolean {
  const p = pullOf(world, night);
  return p !== null && settled(night) && inFlat(night.flat, p);
}

/** A lamp's place in the scale is its place in the order of building; mirrors count apart. */
function orderOf(buildings: readonly Building[], id: number): number {
  const kind = buildings.find((b) => b.id === id)?.kind;
  return Math.max(0, buildings.filter((b) => b.kind === kind).findIndex((b) => b.id === id));
}
