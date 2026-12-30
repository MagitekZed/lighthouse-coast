// What is said of the rule a coast changes, of nights that change part-way, and of the night that ends a
// run. No DOM: testable headless. What holds in each part of a night is asked of the forecast, or of the night itself.
import type { Forecast, Part } from '../game/forecast';
import { lastLight, type Failing, type Hour } from '../game/hours';
import type { Fate, Night } from '../game/night';
import type { Session } from '../game/session';
import { LASTS } from '../game/twists';
import { LAST } from '../game/tuning';
import type { Building, LastId, MapDef, NightDef, Vec2 } from '../game/types';
import type { IconName } from './dress';
import { compass, FAINT, inTrouble, inWords, plural, within } from './words';

export const LAST_ICON: Readonly<Record<LastId, IconName>> = { storm: 'storm', dark: 'dark', ship: 'liner' };

type Tonight = Pick<Session, 'def' | 'map'>;
const burning = (built: readonly Building[]): Building[] => built.filter((b) => b.kind === 'lamp' && b.fuelled);
const back = (a: Hour, b: Hour): boolean => a.sea.currentX * b.sea.currentX + a.sea.currentY * b.sea.currentY < 0;

/** One of these standing this much further one way than all the others, in world units, can be told by that. */
const APART = 40;
const SIDES: readonly (readonly [string, (p: Vec2) => number])[] = [['northern', (p) => -p.y], ['southern', (p) => p.y], ['western', (p) => -p.x], ['eastern', (p) => p.x]];
const UNTOLD = 'one of your lamps';
/** Does it stand well between the other two, the way that they lie furthest apart? */
function isBetween(b: Vec2, others: readonly Vec2[]): boolean {
  if (others.length !== 2) return false;
  const [p, q] = others as [Vec2, Vec2];
  const of = Math.abs(p.x - q.x) > Math.abs(p.y - q.y) ? (v: Vec2): number => v.x : (v: Vec2): number => v.y;
  return Math.min(Math.abs(of(b) - of(p)), Math.abs(of(b) - of(q))) >= APART && (of(b) - of(p)) * (of(b) - of(q)) < 0;
}
/** A lamp by where it stands among the others: "your southern lamp". The chart marks it as well, where it cannot be told so. */
export function lampName(b: Building, lamps: readonly Building[]): string {
  const others = lamps.filter((x) => x.id !== b.id);
  if (others.length === 0) return 'your lamp';
  const [side, by] = SIDES.map(([name, of]) => [name, of(b) - Math.max(...others.map(of))] as const).reduce((x, y) => (y[1] > x[1] ? y : x));
  if (by < APART) return isBetween(b, others) ? 'your middle lamp' : UNTOLD;
  return `your ${others.length === 1 ? side : side.replace('ern', 'ernmost')} lamp`;
}
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** A moment of the night, given as a share of it. */
export function whenText(share: number): string {
  const near = ([[1 / 4, 'a quarter of the way through the night'], [1 / 3, 'a third of the way through the night'], [1 / 2, 'at midnight'],
    [2 / 3, 'two thirds of the way through the night'], [3 / 4, 'three quarters of the way through the night']] as const)
    .map(([at, says]) => ({ off: Math.abs(share - at), says })).reduce((a, b) => (b.off < a.off ? b : a));
  if (near.off < 0.035) return near.says;
  return share < 0.25 ? 'early in the night' : share < 0.5 ? 'before midnight' : share < 0.7 ? 'after midnight' : 'late in the night';
}
const spellText = (from: number, to: number): string =>
  (Math.abs(from - 1 / 3) + Math.abs(to - 2 / 3) < 0.05 ? 'for the middle third of the night' : 'for a while in the middle of the night');

/** What becomes of this lamp tonight, and when. */
function failing(b: Pick<Building, 'id'>, { parts }: Forecast, def: NightDef): { how: Failing; from: number; to: number } | null {
  const first = parts.findIndex((p) => p.hour.failing.has(b.id));
  if (first < 0) return null;
  const end = lastLight(def);
  const again = parts.slice(first).find((p) => !p.hour.failing.has(b.id));
  return { how: parts[first]!.hour.failing.get(b.id)!, from: parts[first]!.hour.from / end, to: again ? again.hour.from / end : Infinity };
}
/** On the card of a lamp: when it goes out tonight, or burns low. Null where nothing happens to it. */
export function failText(b: Building, f: Forecast, def: NightDef): string | null {
  const x = b.kind === 'lamp' ? failing(b, f, def) : null;
  if (!x) return def.last === 'dark' && b.kind === 'lamp' && b.fuelled && f.parts.length > 0 ? 'Tonight this is the lamp that burns until dawn.' : null;
  if (x.how === 'low') return `Tonight it burns low ${spellText(x.from, x.to)}, because it is your only one.`;
  return x.to === Infinity ? `Tonight it goes out ${whenText(x.from)}, and stays out.` : `Tonight it goes out ${spellText(x.from, x.to)}.`;
}
/** The same in a few words, for one about to be built. */
export function wouldFailText(b: Building, f: Forecast, def: NightDef): string | null {
  const x = failing(b, f, def);
  // Whoever has one in hand wants to know how long it would last, and a phone has no room for more.
  return x && (x.how === 'low' ? 'Would burn low for a while tonight' : x.to === Infinity ? `Would go out ${whenText(x.from).replace(/^(.*) of the way through the night$/, 'after $1 of the night')}` : 'Would be the one to go out tonight');
}

/** What a part of the night is called on the strip: its half of the storm, or how many lamps burn in it. The second word may be left out where there is no room. */
export function partName(f: Forecast, i: number, built: readonly Building[], def: NightDef): readonly [string, string] {
  if (def.last === 'storm') return [i === 0 ? 'Before midnight' : 'After midnight', ''];
  const how = [...f.parts[i]!.hour.failing.values()];
  const n = burning(built).length - how.length;
  return how.includes('low') ? ['Low', ''] : [String(n), n === 1 ? ' lamp' : ' lamps'];
}
/** What holds in one part of the night, or for `null`, what will change in the course of it. */
export function partText(f: Forecast, i: number | null, built: readonly Building[], def: NightDef): string {
  const lamps = burning(built);
  const called = (id: number): string => lampName(lamps.find((b) => b.id === id)!, lamps);
  const ids = (k: number): number[] => [...f.parts[k]!.hour.failing.keys()];
  const low = f.parts.some((p) => [...p.hour.failing.values()].includes('low'));
  if (i === null) {
    const spell = (): string => spellText(f.parts[1]!.hour.from / lastLight(def), f.parts[1]!.to / lastLight(def));
    if (def.last === 'storm') return 'At midnight the tide turns right round, and runs harder.';
    if (low) return `Your only lamp burns low ${spell()}.`;
    if (def.last !== 'dark') return `${upper(called(ids(1)[0]!))} goes out ${spell()}.`;
    const left = lamps.find((b) => !ids(f.parts.length - 1).includes(b.id))!;
    return `Your lamps go out one after another. ${upper(lampName(left, lamps))} burns until dawn.`;
  }
  const { hour } = f.parts[i]!;
  if (def.last === 'storm') {
    const to = compass(Math.atan2(hour.sea.currentY, hour.sea.currentX));
    return i === 0 ? `Before midnight the tide runs ${to}.` : `After midnight it runs ${to}, and harder, and lamps reach less far.`;
  }
  const out = i === 0 ? [] : ids(i).filter((id) => !ids(i - 1).includes(id));
  const left = lamps.length - ids(i).length;
  if (out.length > 0) {
    const name = called(out[0]!);
    const gone = def.last !== 'dark' ? `${upper(name)} is out` : i > 1 && name === UNTOLD ? 'Another lamp has gone out' : `${upper(name)} has gone out`;
    return low ? 'Your only lamp burns low, and reaches less far.' : `${gone}. ${left === 1 ? 'One lamp still burns' : `${left} lamps still burn`}.`;
  }
  if (i > 0) return low ? 'Your lamp burns as brightly as before.' : `${upper(called(ids(i - 1)[0]!))} burns again.`;
  return low ? 'At first your lamp burns as usual.' : lamps.length === 2 ? 'At first both lamps burn.' : `At first all ${lamps.length} lamps burn.`;
}
/** The ships in trouble tonight, as the panel counts them, shared out among its parts: the largest remainders are rounded up, so that they add up. */
export function sharesOf(f: Pick<Forecast, 'trouble'> & { readonly parts: readonly Pick<Part, 'trouble'>[] }): number[] {
  const shares = f.parts.map((p) => Math.floor(p.trouble));
  const left = inTrouble(f) - shares.reduce((a, n) => a + n, 0);
  const most = f.parts.map((p, i) => ({ i, rest: p.trouble - shares[i]! })).sort((a, b) => b.rest - a.rest);
  for (const { i } of most.slice(0, left)) shares[i]!++;
  return shares;
}
/** A risk too small to have a share of the count is still a risk. */
export const isRisky = (f: Forecast, i: number): boolean => sharesOf(f)[i]! > 0 || inTrouble(f.parts[i]!) > 0;
/** And what it costs if nobody lends a hand. Empty where the chart can say nothing at all. */
export function partCost(f: Forecast, i: number): string {
  if (f.ships === 0) return '';
  const n = sharesOf(f)[i]!;
  const said = !isRisky(f, i) ? 'No trouble' : n === 0 || f.trouble < 0.5 ? FAINT : `${plural(n, 'ship')} in trouble`;
  return f.unknown > 0 ? `${said} on charted water` : said;
}

/** Where and when the Great Ship comes, and how she would fare by herself. Null when she does not sail. */
export function linerText({ liner }: Pick<Forecast, 'liner'>, { def, map }: Tonight): string | null {
  const her = def.ships.find((c) => c.kind === 'liner');
  if (!her) return null;
  const comes = `${LASTS.ship.name}, by ${within(map.lanes[her.lane]!.name)} around midnight`;
  if (liner === null) return `${comes}: that water is uncharted`;
  if (liner === 0) return `${comes}: she can come in without you`;
  // The forecast sails her only so many times, so neither end of the scale is ever certain.
  return `${comes}: ${liner > 0.97 ? 'strikes unless you help her' : `${Math.max(1, Math.min(9, Math.round(liner * 10)))} in 10 she strikes without you`}`;
}

/** Of a run's last coast: how its last night ends the watch, and by which channel the Great Ship comes. */
export function lastText({ nights, lanes }: Pick<MapDef, 'nights' | 'lanes'>): string {
  const def = nights.at(-1)!;
  const her = def.ships.find((c) => c.kind === 'liner');
  return LASTS[def.last!].text + (her ? ` She comes in by ${within(lanes[her.lane]!.name)}.` : '');
}

/** Of a lamp in sea smoke. */
export const smokeText = ({ turningReach }: Session['rules']): string | null =>
  (turningReach === 1 ? null : `Sea smoke: turning by itself it reaches ${Math.round((1 - turningReach) * 100)}% less, in your hand as far as ever.`);

// ── At night ─────────────────────────────────────────────────────────────────
/** Seconds for which a change is told, by the clock on the wall. */
const NEWS = 7;
type Told = Pick<Night, 'hours' | 'hour' | 't' | 'arrivals' | 'liner'>;
const HER_FATE: Readonly<Record<Fate, string>> = {
  home: 'The Great Ship is home', scraped: 'The Great Ship is home', lost: `The Great Ship is lost, and ${inWords(LAST.ship.lanterns).toLowerCase()} lanterns with her`,
};
/** Reads out what has just changed, while it is news. */
export function newsReader(): (n: Told, built: readonly Building[], speed: number) => string | null {
  // The night keeps no hour for what became of the Great Ship, so it is noted here. Of a night taken up again that is old news.
  let night: Told | null = null;
  let fate: Fate | undefined;
  let since = -Infinity;
  return (n, built, speed) => {
    if (n !== night) [night, fate, since] = [n, n.liner, -Infinity];
    if (n.liner !== fate) [fate, since] = [n.liner, n.t];
    const sighted = n.arrivals.find((a) => a.kind === 'liner')?.t ?? Infinity;
    const fresh = (at: number): boolean => at <= n.t && n.t - at <= NEWS * speed;
    if (fate && fresh(since)) return HER_FATE[fate];
    return fresh(sighted) ? 'The Great Ship is in sight' : hourText(n, built, fresh);
  };
}
function hourText({ hours, hour }: Told, built: readonly Building[], fresh: (at: number) => boolean): string | null {
  if (!hours || hour === 0) return null;
  const [was, now] = [hours[hour - 1]!, hours[hour]!];
  if (!fresh(now.from)) return null;
  if (back(was, now)) return 'The tide has turned';
  const lamps = burning(built);
  const b = lamps.find((x) => was.failing.get(x.id) !== now.failing.get(x.id));
  if (!b) return null;
  const how = now.failing.get(b.id);
  return `${upper(lampName(b, lamps))} ${how === 'out' ? 'is out' : how === 'low' ? 'burns low' : was.failing.get(b.id) === 'low' ? 'burns well again' : 'is lit'}`;
}

/** How the night goes round the dial. `share`: how much of the round is over at this second of it. `marks`: when something changes, or the Great Ship comes, in seconds; and whether she has. */
export function roundOf(n: Pick<Night, 'hours' | 'arrivals' | 't'> | null, def: NightDef): { readonly share: (t: number) => number; readonly marks: readonly number[]; readonly sighted: boolean | undefined } {
  const her = n?.arrivals.find((a) => a.kind === 'liner')?.t;
  const marks = [...(n?.hours ?? []).slice(1).map((x) => x.from), ...(her === undefined ? [] : [her])];
  // With something to wait for, a round is what the clocks beside the lamps go by. Any other night is told by its ships, and ends a little short.
  const [last, whole] = marks.length > 0 ? [lastLight(def), 1] : [n?.arrivals.at(-1)?.t ?? 1, 0.97];
  return { share: (t) => Math.min(1, t / last) * whole, marks, sighted: her === undefined ? undefined : her <= n!.t };
}
/** What the marks on the dial's rim stand for, as far as the night has come. `sighted`: is the Great Ship in sight yet? Undefined where she does not sail. */
export function rimText(hours: readonly Hour[], hour: number, sighted?: boolean): string {
  if (sighted !== undefined) return sighted ? ' The Great Ship has come in sight.' : ' The mark on the rim is when the Great Ship comes in sight.';
  if (hours.length < 2) return '';
  if (hours.some((x, i) => i > 0 && back(hours[i - 1]!, x))) return hour === 0 ? ' The mark on the rim is midnight, when the tide turns.' : ' The tide has turned.';
  const left = hours.length - 1 - hour;
  const now = hours[hour]!.failing;
  if (hours.at(-1)!.failing.size > 0) {
    return `${now.size === 0 ? '' : ` ${now.size === 1 ? 'One lamp is' : `${now.size} lamps are`} out.`}${left === 0 ? '' : ` ${now.size === 0 ? plural(left, 'lamp') : `${left} more`} will go out tonight, at the ${left === 1 ? 'mark' : 'marks'} on the rim.`}`;
  }
  const low = [...hours[1]!.failing.values()].includes('low');
  return hour === 0 ? ` At the first mark on the rim a lamp ${low ? 'burns low' : 'goes out'}, and at the second it burns ${low ? 'well ' : ''}again.`
    : hour === 1 ? ` A lamp ${low ? 'burns low' : 'is out'} until the second mark on the rim.` : '';
}
