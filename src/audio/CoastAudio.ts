// The coast plays itself. Reads the session and its events; never changes them.
import type { IAudio, UiSound, View } from '../app/view';
import type { Building, SimEvent } from '../game/types';
import type { Session } from '../game/session';
import type { Night } from '../game/night';
import { hazardDistance } from '../game/world';
import { PERIOD } from '../game/tuning';
import { Bed } from './Bed';
import { Graph } from './Graph';
import {
  BEAT, CHORD_BEATS, GRID, handPassed, holdNotes, homeNotes, lampNote, panAt, pentatonic, quantise, worry,
} from './theory';
import {
  buoyBell, click, glass, holdTone, horn, knell, knock, mellow, wash, type HoldTone,
} from './voices';

const LOOKAHEAD = 0.25;
/** Seconds between adjustments of the bed. */
const BED_STEP = 0.05;
const HORN_EVERY = 4;
/** Shortest repeat of the same small sound, seconds. */
const UI_GAP = 0.06;

const openContext = (): AudioContext | null =>
  typeof AudioContext === 'undefined' ? null : new AudioContext({ latencyHint: 'interactive' });

export class CoastAudio implements IAudio {
  private ctx: AudioContext | null = null;
  private graph: Graph | null = null;
  private bed: Bed | null = null;
  private failed = false;

  private screen: View['screen'] = 'title';
  private paused = false;
  /** Audio time of beat 0. Reset at nightfall so the bar and the lamps agree. */
  private origin = 0;
  private beat = 0;
  private bedAt = 0;
  private hornAt = 0;
  private lastClock = 0;
  private night: Night | null = null;
  private atNight = false;
  private streak = 0;
  private hold: { emitter: number; tone: HoldTone } | null = null;
  private readonly heard = new Set<number>();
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
    const mirror = session.buildings.find((b) => b.id === e.emitter)?.kind === 'mirror';
    const lane = session.night?.ships.find((s) => s.id === e.ship)?.lane ?? 0;
    const note = lampNote(orderOf(session.buildings, e.emitter), lane) + (mirror ? 12 : 0);
    // A trembling beam edge, or fast time, must not become a flood of notes.
    if (!this.allow(`flash ${e.emitter} ${e.ship}`, t, 0.9) || !this.allow(`note ${note}`, t, GRID * 1.5)) return;
    glass(g, t, note, panAt(e.x), (mirror ? 0.11 : 0.19) * (this.screen === 'play' ? 1 : 0.5), mirror);
  }

  private happen(g: Graph, now: number, t: number, e: SimEvent, session: Readonly<Session>): void {
    switch (e.type) {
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
        const [a, b] = homeNotes(this.streak);
        mellow(g, t, a, panAt(e.x), 0.11, 1.1, 'effects', true);
        mellow(g, t + GRID * 2, b, panAt(e.x), 0.13, 2.2, 'effects', true);
        break;
      }
      case 'foundered':
        this.streak = 0;
        g.duck(t, PERIOD);
        if (this.allow('knell', t, 1)) knell(g, t, panAt(e.x));
        break;
      case 'dry':
        wash(g, now, 0, 0.12, 2400, 200, 0.9);
        knock(g, now + 0.05, 130, 0.12);
        break;
    }
  }

  // ── Every frame ────────────────────────────────────────────────────────────
  update(session: Readonly<Session>, view: Readonly<View>): void {
    this.screen = view.screen;
    this.paused = view.paused;
    const from = this.lastClock;
    this.lastClock = session.clock;
    const g = this.live();
    if (!g || !this.bed) return;
    const now = g.ctx.currentTime;
    g.sweep(now);

    this.enter(session.night);
    const playing = view.screen === 'play';
    const night = playing && session.phase === 'night' ? session.night : null;
    if (night && !this.atNight) {
      this.origin = now - night.t;
      this.beat = Math.ceil(night.t / BEAT);
      this.bed.nextChord(now);
    }
    this.atNight = night !== null;

    if (now >= this.bedAt) {
      this.bedAt = now + BED_STEP;
      g.setVolumes(view.settings.music, view.settings.effects, now);
      this.setBed(this.bed, session, night, playing, now);
    }
    this.beats(g, this.bed, now, night, playing && session.phase === 'day');
    this.keepHold(g, session, night, now);
    this.watchShips(g, night, now);

    if (playing && session.phase === 'day' && session.clock - from < 0.5) {
      this.rehearse(g, session.buildings, from, session.clock, now);
    }
  }

  private enter(night: Night | null): void {
    if (night === this.night) return;
    this.night = night;
    this.streak = 0;
    this.hornAt = 0;
    this.heard.clear();
    this.played.clear();
  }

  private setBed(bed: Bed, session: Readonly<Session>, night: Night | null, playing: boolean, now: number): void {
    let sailing = 0;
    let known = 0;
    let worst = 0;
    for (const s of night?.ships ?? []) {
      if (s.state !== 'sailing') continue;
      sailing++;
      if (s.fix > 0) known++;
      else worst = Math.max(worst, worry(s.lostFor, hazardDistance(session.world, s.x, s.y)));
    }
    bed.set({
      night: playing && (session.phase === 'dusk' || session.phase === 'night'),
      weather: playing ? session.def.weather : 'clear',
      known: sailing > 0 ? known / sailing : 0.6,
      worry: this.paused ? 0 : worst,
    }, now);
  }

  private beats(g: Graph, bed: Bed, now: number, night: Night | null, day: boolean): void {
    // After a stall, carry on from the present rather than play what was missed.
    this.beat = Math.max(this.beat, Math.ceil((now - this.origin) / BEAT));
    for (; this.origin + this.beat * BEAT < now + LOOKAHEAD; this.beat++) {
      const t = this.origin + this.beat * BEAT;
      if (this.beat > 0 && this.beat % CHORD_BEATS === 0) bed.nextChord(t);
      if (night && !this.paused) {
        click(g, t, this.beat % 2 ? 1500 : 1900, this.beat % 8 ? 0.012 : 0.02, 'effects');
      } else if (day && Math.random() < 0.2) {
        const step = Math.floor(Math.random() * 8);
        mellow(g, t, pentatonic(step), Math.random() - 0.5, 0.05, 1.8, 'music');
        if (Math.random() < 0.35) mellow(g, t + GRID * 4, pentatonic(step + 1), Math.random() - 0.5, 0.035, 1.8, 'music');
      }
    }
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

  /** By day each lamp sounds as the clock hand passes its facing: alternation can be heard before dusk. */
  private rehearse(g: Graph, buildings: readonly Building[], from: number, to: number, now: number): void {
    for (const b of buildings) {
      if (b.kind !== 'lamp') continue;
      const struck = handPassed(from, to, b.facing) || (b.lens === 'twin' && handPassed(from, to, b.facing + Math.PI));
      if (struck && this.allow(`lamp ${b.id}`, now, 0.5)) {
        glass(g, quantise(now, this.origin), lampNote(orderOf(buildings, b.id), 0), panAt(b.x), 0.045);
      }
    }
  }

  // ── Interface ──────────────────────────────────────────────────────────────
  play(sound: UiSound): void {
    const g = this.live();
    if (!g) return;
    const now = g.ctx.currentTime;
    if (!this.allow(sound, now, UI_GAP)) return;
    const t = quantise(now, this.origin);
    const chime = (at: number, note: number, level: number, decay: number): void =>
      mellow(g, t + at, note, 0, level, decay, 'effects', true);
    switch (sound) {
      case 'hover': click(g, now, 900, 0.018); break;
      case 'tick': click(g, now, 1300, 0.035); break;
      case 'press': knock(g, now, 330, 0.1); break;
      case 'place': knock(g, now, 210, 0.18); knock(g, now + 0.09, 260, 0.1); break;
      case 'remove': knock(g, now, 240, 0.14); knock(g, now + 0.1, 170, 0.14); break;
      case 'refuse': knock(g, now, 125, 0.16); knock(g, now + 0.13, 115, 0.12); break;
      case 'solved': chime(0, 72, 0.08, 1.2); chime(GRID * 3, 74, 0.11, 2.6); break;
      case 'dusk':
        [74, 69, 65, 62].forEach((n, i) => chime(i * GRID * 4, n, 0.09, 2.4));
        wash(g, now, 0, 0.09, 1200, 220, 3);
        break;
      case 'dawn':
        [62, 65, 69, 74].forEach((n, i) => chime(i * GRID * 3, n, 0.09, 2.6));
        wash(g, now, 0, 0.07, 300, 1500, 2.4);
        break;
      case 'won': [62, 67, 69, 71, 74, 81].forEach((n, i) => chime(i * GRID * 3, n, 0.1, 3.2)); break;
      case 'lost': [69, 65, 64, 62, 50].forEach((n, i) => chime(i * GRID * 6, n, 0.1, 3)); break;
    }
  }
}

/** A lamp's place in the scale is its place in the order of building; mirrors count apart. */
function orderOf(buildings: readonly Building[], id: number): number {
  const kind = buildings.find((b) => b.id === id)?.kind;
  return Math.max(0, buildings.filter((b) => b.kind === kind).findIndex((b) => b.id === id));
}
