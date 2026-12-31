// Everything the UI says that depends on the state of play. No DOM: testable headless.
import type { BuildKind, Building, LastId, LensKind, NightDef, ShipKind, TwistId, WaterId, Weather } from '../game/types';
import type { Forecast } from '../game/forecast';
import type { Quote } from '../game/build';
import { RULES, type Rules } from '../game/rules';
import { handSeconds, isClean, type Badges, type NightReport, type Session } from '../game/session';
import { partnersOf } from '../game/light';
import { bravePays, keptPays, lastOf, sentBy, summaryOf, tradeOf, type Account, type Run } from '../game/run';
import { TRADES, type TradeId } from '../game/crew';
import type { GiftId } from '../game/gifts';
import type { IconName } from './dress';
import { askable, forfeit } from '../game/stops';
import type { Watch } from '../app/watches';
import type { Progress } from '../app/view';
import { basePrice, burnOf, feeders, needsTrack, REFUSAL_TEXT } from '../game/build';
import { seaOf } from '../game/hours';
import type { Sea } from '../game/ships';
import { LASTS, TWISTS } from '../game/twists';
import { FIX_TIME, LAST, RUN, STOP, TAU } from '../game/tuning';
import { companyOf, elsewhere } from '../game/flat';
import { RUN_LEGS, type Leg } from '../game/maps/run';

export const BUILD_ORDER: readonly BuildKind[] = ['lamp', 'mirror', 'buoy', 'field'];
export const BUILD_NAME: Readonly<Record<BuildKind, string>> = {
  lamp: 'Lighthouse', mirror: 'Mirror', buoy: 'Bell buoy', field: 'Colza field',
};
/** As the build tray says it. */
export const priceText = (kind: BuildKind, rules: Rules, built: readonly Building[] = []): string =>
  `${basePrice(built, kind, rules) || 'free'}${needsTrack(kind, rules) ? ' + track' : ''}`;
export const LENS_NAME: Readonly<Record<LensKind, string>> = { standard: 'Plain lens', twin: 'Twin lens', long: 'Long lens' };
export const LENS_TEXT: Readonly<Record<LensKind, string>> = {
  standard: 'One beam',
  twin: 'Two beams, shorter reach',
  long: 'One narrow beam, far reach',
};
export const KEEPER_NIGHTS = 15;

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

const POINTS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'] as const;
/** Radians, y-down, to the nearest of eight compass points. */
export const compass = (a: number): string => POINTS[((Math.round((a / TAU) * 8) % 8) + 8) % 8]!;

const flow = ({ currentX, currentY }: Sea): string | null => {
  const v = Math.hypot(currentX, currentY);
  return v < 1 ? null : `${compass(Math.atan2(currentY, currentX))}, ${v < 11 ? 'gentle' : v < 17 ? 'steady' : v < 23 ? 'strong' : 'fierce'}`;
};
/** How the tide runs in a part of the night, or over all of it: on the night of the Great Storm that is two tides. */
export function tideText(def: NightDef, rules: Rules = RULES, part?: Sea): string {
  const runs = flow(part ?? seaOf(def, rules));
  if (runs === null) return 'Slack tide';
  if (part || def.last !== 'storm') return `Tide runs ${runs}`;
  return `Tide ${compass(def.currentDir)}, then ${compass(def.currentDir + TAU / 2)} and harder`;
}
/** How long ships keep a course, where that is not as usual. */
export const crewsText = (fixTime: number): string => `Crews keep course ${fixTime.toFixed(1)} s instead of ${FIX_TIME}`;

/** Of a name in the middle of a sentence. */
export const within = (name: string): string => name.replace(/^The /, 'the ');
export const lastName = (id: LastId): string => within(LASTS[id].name);

const sails = (def: NightDef, kind: ShipKind): boolean => def.ships.some((c) => c.kind === kind);
export const hasDerelict = (def: NightDef): boolean => sails(def, 'derelict');
const shipsText = (def: NightDef): string => {
  const known = [...(hasDerelict(def) ? ['a derelict'] : []), ...(sails(def, 'liner') ? [lastName('ship')] : [])];
  return `${plural(def.ships.reduce((n, c) => n + c.count, 0), 'ship')}${known.length === 0 ? '' : `, ${known.length === 1 ? 'one' : 'two'} of them ${known.join(' and ')}`}`;
};

/** On a run or in a challenge, what the next night here brings: the water moves every night, and lanes open. Null on the last. */
export function tomorrowText({ map, nightIndex }: Pick<Session, 'map' | 'nightIndex'>): string | null {
  const next = nightIndex + 1;
  const def = map.nights[next];
  if (!(map.run || map.dealt) || !def) return null;
  const weather = def.weather === 'clear' ? '' : `, ${def.weather}`;
  const opening = map.lanes.filter((l, i) => l.opens === next && def.ships.some((c) => c.lane === i)).map((l) => `${l.name} opens.`);
  const tide = compass(def.currentDir) + (def.last === 'storm' ? ` until midnight and then ${compass(def.currentDir + TAU / 2)}` : '');
  return [`Tomorrow${def.last ? ` comes ${lastName(def.last)}` : ''}: ${shipsText(def)}, tide ${tide}${weather}.`, ...opening].join(' ');
}

const WEATHER_TEXT: Readonly<Record<Weather, string>> = {
  clear: 'Clear air',
  fog: 'Fog, beams fall short',
  gale: 'Gale, driving the tide',
};
/** The same over sea smoke, which the great light does not cross either. */
const SMOKE_TEXT: Readonly<Record<Weather, string>> = {
  clear: 'Clear air above the sea smoke', fog: 'Fog and sea smoke, beams fall short', gale: 'Gale and sea smoke, a driven tide',
};
export function weatherText(weather: Weather, { greatLight, turningReach }: Pick<Rules, 'greatLight' | 'turningReach'>): string {
  const smoke = turningReach < 1;
  if (greatLight && weather === 'fog') return smoke ? 'Fog cannot dim the great light, sea smoke can' : 'Fog, but the great light carries';
  return (smoke ? SMOKE_TEXT : WEATHER_TEXT)[weather];
}

/** Ships in trouble as a whole number: a faint risk still counts as one ship. */
export const inTrouble = (f: Pick<Forecast, 'trouble'>): number => (f.trouble < 0.02 ? 0 : Math.max(1, Math.round(f.trouble)));

/** Nothing is safe while the chart cannot answer for all of it. */
export const isSafe = (f: Forecast): boolean => inTrouble(f) === 0 && f.uncharted.length === 0;

/** Does the forecast name any trouble? Uncharted water is not trouble yet. */
export const isWarning = (f: Forecast): boolean => inTrouble(f) > 0;

export const FAINT = 'One ship may need your hand';
export function forecastText(f: Forecast): string {
  if (f.ships === 0 && f.unknown > 0) return 'The chart says nothing of tonight';
  if (isSafe(f)) return 'The coast can hold tonight';
  const n = inTrouble(f);
  const charted = n === 0 ? 'No trouble on charted water' : f.trouble < 0.5 ? FAINT : `${n} of ${plural(f.ships, 'ship')} in trouble without you`;
  return f.unknown === 0 ? charted : `${charted}. ${f.unknown} more ${f.unknown === 1 ? 'sails' : 'sail'} uncharted water.`;
}

/** The panel's word on tonight. Where no channel is charted and no marks can show it, that is how many ships take each. */
export function verdictText({ map, def, forecast, rules }: Pick<Session, 'map' | 'def' | 'forecast' | 'rules'>): string {
  const sailing = (lane: number): number => def.ships.reduce((n, c) => n + (c.lane === lane ? c.count : 0), 0);
  const all = map.dealt !== undefined || (map.run?.water === 'uncharted' && rules.uncharted !== 'all' && forecast.ships === 0);
  const busy = all ? map.lanes.map(({ name }, i) => ({ name: name.replace(/^The /, 'the '), ships: sailing(i) })).filter((l) => l.ships > 0) : [];
  if (busy.length < 2) return forecastText(forecast);
  return `All uncharted: ${list(busy.map(({ name, ships }, i) => `${i === 0 ? plural(ships, 'ship') : ships} in ${name}`))}.`;
}

/** What building the ghost would do to tonight. */
export function rehearsalText(after: Forecast, before: Forecast): string {
  if (after.ships === 0 && after.unknown > 0) return '';
  const n = inTrouble(after);
  const was = inTrouble(before);
  const here = after.unknown > 0 ? ' on charted water' : '';
  if (n === 0) return `Leaves no ship in trouble${here}`;
  if (after.trouble < 0.5) return FAINT + here;
  return n > was ? `Puts ${n} in trouble${here}, up from ${was}` : `Leaves ${n} in trouble${here}`;
}

/** Share of a lane's ships, in the same steps as the chart prints it. */
export const shareText = (share: number): string => `${Math.max(5, Math.round(share * 20) * 5)}%`;

/** Of a place for a mirror where nothing could ever strike it. */
export const unlitText = ({ chain }: Pick<Rules, 'chain'>): string => `No ${chain ? 'light' : 'lamp'} reaches this spot`;

/** `fed`: some light could strike it. */
export function mirrorText(rules: Pick<Rules, 'chain' | 'afterglow'>, fed: boolean): string {
  if (!fed) return `${unlitText(rules)}, so the mirror stays dark.`;
  const after = rules.afterglow > 0 ? `, and glows for ${plural(rules.afterglow, 'second')} after` : '';
  return `Throws light onward whenever ${rules.chain ? 'a lamp or another mirror' : 'a lamp'} strikes it${after}.`;
}
/** `lit`: some light can strike it. */
export const buoyText = ({ wakes }: Pick<Rules, 'wakes'>, lit: boolean): string => 'Moored in shallow water. Ships within earshot keep their course, even in fog.'
  + (wakes === 0 ? '' : lit ? ` When light strikes it, it is heard twice as far for ${plural(wakes, 'second')}.` : ' No light reaches this spot to wake it.');

/** Whether a lamp has its match, or how to give it one. Null where the rules know of no such pairs. `fails`: some lamp goes out tonight, and its match with it. */
export function pairText(b: Building, all: readonly Building[], rules: Rules, fails = false): string | null {
  if (rules.pairReach === 1 || b.kind !== 'lamp') return null;
  if (!b.fuelled) return 'There is no oil to light it tonight, so it matches no other.';
  const n = partnersOf(b, all, rules).length;
  const still = fails ? ' while both burn' : '';
  if (n === 1) return `Matched with another lighthouse. Both reach a third further${still}.`;
  if (n > 1) return `Matched with ${n} others. ${fails ? 'Each reaches a third further while one of its matches burns' : 'All reach a third further'}.`;
  return `No match yet. Point another lighthouse exactly the other way${rules.counterTurn ? ', turning the same way round,' : ''} and both reach a third further${still}.`;
}

export const lampText = (b: Building, all: readonly Building[], rules: Rules): string =>
  `Turns once every 8 seconds. Burns ${burnOf(all, b, rules) || 'no'} oil${feeders(all, b, rules).length > 0 ? '' : ' a night'}.`;
/** A lamp has no count at all until it has stood for a night, which is not the same as having been left dark for one. */
const burnedText = ({ nights }: Pick<Building, 'nights'>): string => (nights === undefined ? 'It has not burned for a night yet.' : nights === 0 ? 'It did not burn last night.' : `It has burned ${nights === 1 ? 'one night' : `${nights} nights running`}.`);
/** What flat water has to do with this lamp, and what the second patch of it on the chart means while its card is open. Nothing where there is none. */
export function flatText(s: Pick<Session, 'world' | 'buildings' | 'rules'>, b: Building): string {
  if (s.rules.flat === 'none' || b.kind !== 'lamp') return '';
  const by = companyOf(s.buildings, s.rules.flat);
  const other = elsewhere(s.world, s.buildings, b, s.rules.flat);
  const patch = other && {
    dark: 'Leave this one dark, and the water goes to the soft-edged patch on the chart.',
    lit: 'Lit, it draws the water to the soft-edged patch on the chart.',
    longest: 'By this one it would lie at the soft-edged patch on the chart.',
  }[other.when];
  const said = !b.dark ? burnedText(b) : b.nights ? 'Left dark tonight, so its count begins again.' : 'Left dark tonight.';
  const lies = !by ? '' : by.id === b.id ? 'Flat water lies by it tonight.' : by.nights ? `Flat water lies by the lamp that has burned longest, ${plural(by.nights, 'night')}.` : 'Flat water lies by the oldest lamp that burns.';
  return [said, lies, patch].filter(Boolean).join(' ');
}
/** The same in a line. */
export function flatBrief(all: readonly Building[], b: Building, rules: Pick<Rules, 'flat'>): string | null {
  if (rules.flat === 'none' || b.kind !== 'lamp') return null;
  if (b.dark) return 'Left dark tonight.';
  if (!b.fuelled) return null;
  return companyOf(all, rules.flat)?.id === b.id ? `Flat water lies by it. ${burnedText(b)}` : burnedText(b);
}
/** Why a lamp burns nothing, or how it might. Null where fields feed no lamps. */
export function fieldText(b: Building, all: readonly Building[], rules: Rules): string | null {
  if (!rules.fieldLights || b.kind !== 'lamp') return null;
  return feeders(all, b, rules).length > 0 ? 'It stands beside a field, so it burns no oil, not even while you hold it.' : 'Beside a field it would burn no oil.';
}
/** The lighthouses fed by a field. */
export const fedLamps = (all: readonly Building[], rules: Rules): Building[] => all.filter((b) => feeders(all, b, rules).length > 0);
/** What a field that stands spares the lighthouses beside it. */
export function sparesText(b: Building, all: readonly Building[], rules: Rules): string {
  const n = all.filter((x) => feeders([b], x, rules).length > 0).length;
  return n === 0 ? '' : n === 1 ? 'The lighthouse beside it burns none.' : `The ${n} lighthouses beside it burn none.`;
}
/** What the last of these, about to be built, does for the oil that lamps burn. Null where that is nothing. */
export function feedText(all: readonly Building[], rules: Rules): string | null {
  const b = all.at(-1)!;
  if (feeders(all, b, rules).length > 0) return 'Beside a field, so it burns no oil';
  if (b.kind !== 'field') return null;
  const more = fedLamps(all, rules).length - fedLamps(all.slice(0, -1), rules).length;
  return more === 0 ? null : more === 1 ? 'The lighthouse beside it will burn no oil' : `The ${more} lighthouses beside it will burn no oil`;
}

/** What the oil buys in seconds of holding a lamp, and what each hold gives for nothing. */
export function handText(s: Session): string {
  const { freeHold } = s.rules;
  const secs = Math.round(handSeconds(s));
  // By night some may have gone out.
  const lamps = s.buildings.filter((b) => b.kind === 'lamp' && (s.night ? s.night.emitters.some((e) => e.id === b.id && e.on) : b.fuelled));
  if (lamps.length === 0) return s.oil >= 1 || freeHold > 0 ? 'no lamp to hold' : `${secs} s of hand`;
  const held = s.night?.hold && s.night.emitters.find((e) => e.held);
  if (held && held.fed) return `${secs} s of hand, this lamp free`;
  if (held && held.free > 0) return `${secs} s of hand, ${Math.ceil(held.free)} free`;
  const fed = held ? [] : fedLamps(s.buildings, s.rules).filter((b) => lamps.includes(b));
  // A lamp beside a field has no use for them.
  const first = freeHold > 0 && lamps.some((b) => !fed.includes(b));
  const others = !first ? `${secs} s of hand` : secs > 0 ? `${secs} s of hand, first ${freeHold} free` : `first ${freeHold} s of hand free`;
  return fed.length === 0 ? others : `${others}, field lights ${first ? 'always' : 'free'}`;
}

/** `fed`: how many of the lamps stand beside a field, and so burn nothing. */
export function burnText(need: number, oil: number, lamps: number, fed = 0): string {
  if (lamps === 0) return 'No lamps to feed';
  if (fed === lamps) return `Beside ${lamps === 1 ? 'a field, the lamp burns' : 'fields, the lamps burn'} no oil`;
  if (need > oil) return `The lamps need ${need} oil, so some will stay dark`;
  return `The lamps will burn ${need} oil${fed > 0 ? ', field lights none' : ''}`;
}

export function quoteText(q: Quote): string {
  if (q.refusal === 'oil') return `${REFUSAL_TEXT.oil}, this costs ${q.cost}`;
  if (q.refusal) return REFUSAL_TEXT[q.refusal];
  if (q.cost === 0) return 'Free';
  return `${q.cost} oil${q.jetty ? ' with a jetty' : q.newTrack > 0 ? ' with track' : ''}`;
}

export const coastText = (leg: number): string => `Coast ${leg + 1} of ${RUN_LEGS.length}`;
/** Which coast of a run it is, and which night: on the last one the first can be spared, where there is no room for both. */
export function nightWords({ map, nightIndex }: Pick<Session, 'map' | 'nightIndex'>): readonly [string, string] {
  const last = map.nights[nightIndex]?.last;
  const night = `ight ${nightIndex + 1}${map.endless ? '' : ` of ${map.nights.length}`}`;
  if (map.run) return [`${coastText(map.run.leg)}, `, last ? lastName(last) : `n${night}`];
  return ['', map.dealt ? `Challenge, n${night}` : `N${night}`];
}

/** What stays with whoever let the Rich Ship go. */
export const DERELICT = 'The ship you let go sails again on the last night of the watch, with nobody at the wheel. She is slow, pays nothing, and once a light has left her keeps her course only half as long. If she founders, she puts out a lantern.';
/** How she fared, after the news of the others. */
const hers = ({ derelict, home, scraped, lost, liner }: NightReport): string => {
  if (derelict === undefined) return '';
  if (derelict === 'lost') {
    if (liner === 'lost') return lost === 2 ? ' The other ship was the one you let go.' : ' One of the others was the ship you let go.';
    return lost > 1 ? ' One of them was the ship you let go.' : liner ? ' It was the ship you let go that foundered.' : ' She was the ship you let go.';
  }
  const [how, many] = derelict === 'home' ? ['came in', home] : ['was pulled off the rocks', scraped];
  return ` The ship you let go ${how}${many > 1 ? ' too' : ''}, with nobody aboard.`;
};

/** And the Great Ship: before the news of any other. */
const greatShip = ({ liner }: Pick<NightReport, 'liner'>, paid: string): string => (liner === undefined ? ''
  : liner === 'home' ? 'The Great Ship came in without a scrape. '
  : liner === 'scraped' ? `The Great Ship ran aground, but she floated free${paid ? `, came in${paid}` : ' and came in'}. `
  : `The Great Ship foundered, and ${inWords(LAST.ship.lanterns).toLowerCase()} lanterns went out with her. `);

/** `lives` is how many lanterns are left after the night; `scraped`, how much of its pay a refloated ship brings, and `pay`, what that is a share of. */
export function dawnText(r: NightReport, relit: boolean, lives: number, { scraped: share, pay, bonus }: Pick<Rules, 'scraped' | 'pay' | 'bonus'> = RULES): string {
  // Under quarantine there is nothing to pay half of.
  const paid = pay + bonus === 0 ? '' : ` and paid ${share > 1 ? 'double' : 'half'}`;
  const great = greatShip(r, paid);
  const also = relit ? ' A lantern is lit again.' : '';
  if (r.lost > 0) {
    const left = lives === 1 ? 'Only one lantern still burns.' : `${lives} lanterns still burn.`;
    const others = r.lost - (r.liner === 'lost' ? 1 : 0);
    const other = r.liner === 'lost' ? 'other ' : '';
    const toll = others === 0 ? '' : others === 1 ? `One ${other}ship foundered and put out a lantern. ` : `${others} ${other}ships foundered, and each put out a lantern. `;
    return `${great}${toll}${left} ${r.lost === 1 ? 'The wreck is' : 'The wrecks are'} marked on the chart.${hers(r)}`;
  }
  // These two are told of by themselves.
  const scraped = r.scraped - (r.derelict === 'scraped' ? 1 : 0) - (r.liner === 'scraped' ? 1 : 0);
  if (scraped > 0) return `${great}Nobody was lost. ${scraped === 1 ? 'One ship was pulled' : `${scraped} ships were pulled`} off the rocks${paid}.${hers(r)}`;
  if (r.scraped > 0) return `${great}Every other ship came in clean.${hers(r)}`;
  if (r.held < 0.5) return `${great}The coast kept itself while you watched.${also}${hers(r)}`;
  return `${great}Every ${great ? 'other ship came in clean too' : 'ship came in clean'}, with ${plural(Math.max(1, Math.round(r.held)), 'second')} of your hand.${also}${hers(r)}`;
}

/** What a dawn brings in, in the order it is counted. */
export function takingsOf(s: Pick<Session, 'map'>, r: NightReport): (readonly [string, number])[] {
  if (!s.map.run) return [['Paid by ships', r.earned], ['From the fields', r.harvest], ['Harbour stipend', r.stipend]];
  // Two rows of nothing would look like a mistake.
  const unpaid = s.map.run.twist === 'quarantine';
  const ships = unpaid ? ['Ships and harbour, in quarantine', r.earned + r.stipend] as const : ['Paid by ships', r.earned] as const;
  return ([ships, ['Fields here', r.harvest], ['Fields elsewhere', r.sent], ...(unpaid ? [] : [['Harbour stipend', r.stipend]] as const), ['The man on the quay', r.quay]] as const)
    .filter(([k, n]) => n !== 0 || !/^(Fields|The man)/.test(k));
}

export const SHIP_ORDER: readonly ShipKind[] = ['sloop', 'packet', 'freighter', 'derelict', 'liner'];
/** So many of a kind; of the Great Ship there is only one. */
export const kindText = (kind: ShipKind, count: number): string => (kind === 'liner' ? lastName('ship') : plural(count, kind));
export function convoy(def: NightDef): readonly { kind: ShipKind; count: number }[] {
  return SHIP_ORDER
    .map((kind) => ({ kind, count: def.ships.reduce((n, c) => n + (c.kind === kind ? c.count : 0), 0) }))
    .filter((c) => c.count > 0);
}

// ── Challenges ──────────────────────────────────────────────────────────────
export const BADGES = [
  { id: 'kept', icon: 'byEye', name: 'By Eye', means: 'Kept as a challenge, with no danger marked on the chart' },
  { id: 'clean', icon: 'trueEye', name: 'True Eye', means: 'The same, with no ship lost and no night played twice' },
] as const satisfies readonly { id: keyof Badges; icon: string; name: string; means: string }[];

/** What a challenge is, before the first one. */
export const CHALLENGE_TERMS: readonly string[] = [
  'All the water is uncharted, on every night: the chart will not show where ships strike. A ship that loses the light drifts with the tide, so look for the rocks that lie that way.',
  'You see tonight\'s ships, tide and weather as always, and tomorrow\'s too. Where ships take more than one channel, you see how many take each.',
  'Every attempt is a new deal. The land and the rocks stay as you know them, but the tide and the weather change. Where there is more than one channel, they open in another order, and some are busier than others. On most coasts the tide runs harder too.',
];
export const UNSAVED_CHALLENGE = 'This browser is not saving. Closing the page ends the challenge.';

type Dared = Pick<Session, 'map' | 'phase' | 'night' | 'nightIndex' | 'reports' | 'twice'>;
export const hadBadges = ({ map }: Pick<Session, 'map'>, { challenges }: Pick<Progress, 'challenges'>): Badges | undefined => challenges[map.dealt?.from ?? ''];
/** Whether this deal can still earn the better badge, to someone who has not got it yet. */
export const cleanAtStake = (s: Dared, progress: Pick<Progress, 'challenges'>): boolean =>
  Boolean(s.map.dealt) && isClean(s) && !hadBadges(s, progress)?.clean;

/** Why the better badge is out of reach. */
function spoiltText({ reports, twice }: Dared): string {
  const lost = reports.reduce((n, r) => n + r.lost, 0);
  const ships = lost === 1 ? 'One ship was lost' : `${lost} ships were lost`;
  return !twice ? ships : lost === 0 ? 'A night was played twice' : `${ships}, and a night was played twice`;
}
const GONE = 'True Eye is out of reach now. Only a new deal can earn it.';
/** Said on the button that begins a day again once nothing is at stake any more: of a ship lost tonight no dawn may ever tell. */
export const goneText = (s: Dared, progress: Pick<Progress, 'challenges'>): string =>
  (s.map.dealt && !isClean(s) && !hadBadges(s, progress)?.clean ? GONE : '');
/** What a dawn has cost, the first time it does. */
export const spoiledText = (s: Dared, progress: Pick<Progress, 'challenges'>): string | null =>
  (s.phase === 'dawn' && !isClean(s) && cleanAtStake({ ...s, night: null, reports: s.reports.slice(0, -1) }, progress)
    ? GONE : null);

/** How the badges stand once a challenge is kept or lost. */
export function badgeLines(s: Dared, had: Badges | undefined): { icon: 'byEye' | 'trueEye'; name: string; owned: boolean; means: string; so: string }[] {
  const won = s.phase === 'won';
  return BADGES.map(({ id, icon, name, means }) => {
    const now = won && (id === 'kept' || isClean(s));
    const before = Boolean(had?.[id]);
    const why = id === 'clean' ? `${spoiltText(s)}.${won || before ? '' : ' Only a new deal can earn it.'}` : 'You can still keep the coast from here.';
    return { icon, name, owned: now || before, means: now ? means : why, so: now ? 'Earned' : before ? 'Earned before' : won || id === 'clean' ? 'Not this time' : 'Not yet' };
  });
}

// ── The Long Watch ───────────────────────────────────────────────────────────
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'] as const;
export const inWords = (n: number): string => NUMBERS[n] ?? String(n);
const list = (parts: readonly string[]): string =>
  (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

export const WATER_NAME: Readonly<Record<WaterId, string>> = { fair: 'Fair water', rough: 'Rough water', uncharted: 'Uncharted water' };
/** Of a coast, in a few words: the water it lies in, and the rule it changes. */
export const waterAndTwist = ({ water, twist }: Pick<Leg, 'water' | 'twist'>): string => WATER_NAME[water] + (twist ? ` and ${TWISTS[twist].name.toLowerCase()}` : '');
const WATER_MEANS: Readonly<Record<WaterId, string>> = {
  fair: 'The usual weather and the usual pay', rough: 'Worse weather', uncharted: 'No channel is charted until ships have sailed it',
};
/** What every ship brings on top of her pay for having crossed this water; empty where that is nothing. In quarantine no water is paid for. */
export function bonusText(water: WaterId, { payTimes }: Pick<Rules, 'payTimes'> = RULES, twist?: TwistId): string {
  const more = twist === 'quarantine' ? 0 : RUN.waters[water] * payTimes;
  return more === 0 ? '' : `every ship brings ${more} more`;
}
/** What a coast pays that another would not, for its water and for its twist. */
export const extraText = (leg: Pick<Leg, 'water' | 'twist' | 'leg'>, rules: Pick<Rules, 'payTimes'> = RULES): string =>
  [bonusText(leg.water, rules, leg.twist), bravePays(leg) > 0 ? `keeping it pays ${bravePays(leg)} oil more` : ''].filter(Boolean).join(', ');
/** What a kind of water means for whoever sails into it. */
export const waterText = (water: WaterId, rules: Pick<Rules, 'payTimes'> = RULES): string => [WATER_MEANS[water], bonusText(water, rules)].filter(Boolean).join(', ');

/** What a run is, before the first one. */
export const RUN_TERMS: readonly { readonly icon: IconName | 'lantern'; readonly name: string; readonly means: string }[] = [
  { icon: 'sloop', name: `${inWords(RUN_LEGS.length)} coasts`, means: `${inWords(RUN_LEGS[0]![0]!.nights.length)} nights on each. You choose the way as you go. You see only what comes next, and the night it all ends with. About 35 minutes.` },
  { icon: 'lamp', name: 'Moving on', means: `What you build stays behind, but your crew learn from it. You take everything you earn on the last night, plus up to ${RUN.carry} unspent oil. The rest is lost.` },
  { icon: 'glass', name: 'Gifts', means: 'You take one before the first day, and one more after the first night on each coast.' },
  { icon: 'lantern', name: `${inWords(RUN.lanterns)} lanterns a coast`, means: 'Lose them all and the watch is over. A night can be kept again only if the crew has slept at Slack Water.' },
];

export const UNSAVED = 'This browser is not saving. Closing the page ends the watch.';

/** Where a run stands, in a few words. */
export function standing({ stage, leg, session }: Readonly<Run>): string {
  if (stage === 'over') return 'The Long Watch has ended';
  if (stage === 'setting-out') return 'The Long Watch, not yet begun';
  return `The Long Watch, coast ${leg + 1}${stage === 'coast' ? `, night ${session.nightIndex + 1}` : ' is kept'}`;
}

export const watchText = (w: Watch): string =>
  `${w.coasts === RUN_LEGS.length ? `all ${w.coasts} coasts` : plural(w.coasts, 'coast')} kept, ${plural(w.home, 'ship')} home`;

/** Said on leaving a coast. */
export function farewellText(a: Account): string {
  if (a.home === 0) return `No ship came home. ${a.lost === 1 ? 'One was' : `${a.lost} were`} lost.`;
  const ships = `${plural(a.home, 'ship')} came home by your light`;
  return a.lost === 0 ? `${ships}, and not one was lost.` : `${ships}. ${a.lost} did not.`;
}

const PLURAL: Readonly<Record<BuildKind, readonly [string, string]>> = {
  lamp: ['lighthouse', 'lighthouses'], mirror: ['mirror', 'mirrors'], buoy: ['bell buoy', 'bell buoys'], field: ['field', 'fields'],
};
/** What is left on a coast, and what becomes of it. */
export function behindText(a: Account, built: readonly { readonly kind: BuildKind }[], crew: readonly TradeId[] = a.crew): string[] {
  const count = (k: BuildKind): number => built.filter((b) => b.kind === k).length;
  const kinds = BUILD_ORDER.filter((k) => k !== 'field' && count(k) > 0).map((k) => plural(count(k), ...PLURAL[k]));
  const only = built.filter((b) => b.kind !== 'field').length === 1;
  return [
    ...(kinds.length > 0 ? [`Your ${list(kinds).replace(/^1 /, '')} ${only ? 'stays' : 'stay'} to keep this coast.`] : []),
    ...(a.fields > 0 ? [`${a.fields === 1 ? 'The field goes' : `The ${a.fields} fields go`} on sending you ${sentBy(a.fields, crew)} oil every dawn.`] : []),
    ...(a.unspent > a.carried ? [`${a.unspent - a.carried} oil is left behind. You can take only ${RUN.carry} unspent oil to the next coast.`] : []),
  ];
}

/** The trades that still count for something: the great light takes no other lens. */
export const tradesOf = (crew: readonly TradeId[], gifts: readonly GiftId[]): TradeId[] => crew.filter((id) => id !== 'lampwrights' || !gifts.includes('great'));
/** Trades the crew has learnt, and what each is good for. */
export const crewText = (crew: readonly TradeId[], gifts: readonly GiftId[]): string => tradesOf(crew, gifts).map((id) => `${TRADES[id].name}: ${TRADES[id].text.charAt(0).toLowerCase()}${TRADES[id].text.slice(1)}`).join(' ');

/** How many ships a leg has, and what they would bring. */
export function tradeText(leg: Leg, rules: Rules = RULES): readonly [string, string] {
  const { ships, oil } = tradeOf(leg, rules);
  return [plural(ships, 'ship'), oil > 0 ? `up to ${oil} oil` : `${keptPays(leg)} oil for keeping it`];
}
/** Tide and weather of a coast's nights. */
export const nightsText = (nights: readonly NightDef[], rules: Rules = RULES): string => nights.map((n, i) =>
  `Night ${i + 1}: ${shipsText(n)}, ${tideText(n, rules).toLowerCase()}, ${n.weather === 'clear' ? 'clear air' : n.weather}.`).join(' ');

type Watched = Pick<Session, 'map' | 'reports' | 'nightIndex'>;
/** What stands between the keeper and the man on the quay, as long as it does. */
export function oathText({ map, reports }: Watched): string | null {
  const { back, advance, nights } = STOP;
  if (reports.length >= nights) return null;
  if (map.run?.pledge === 'back') {
    return forfeit(reports) ? null : `He pays you ${back.wins} oil if no ship touches bottom on this coast's first ${inWords(nights).toLowerCase()} nights.`;
  }
  if (map.run?.pledge !== 'advance') return null;
  const left = askable(reports);
  return left <= 0 ? null : `At this coast's first ${inWords(nights).toLowerCase()} dawns he takes ${advance.takes} oil for each ship that touched bottom, ${left < advance.most ? `and ${left} more` : left} at most.`;
}
/** What a dawn has settled with him, or left open. */
export function pledgeText(s: Watched): string | null {
  if (s.map.run?.pledge !== 'back' || s.nightIndex >= STOP.nights) return null;
  const { back, nights } = STOP;
  const before = s.reports.slice(0, -1);
  if (forfeit(s.reports)) return forfeit(before) ? null : `A ship touched bottom, so the man on the quay keeps your ${back.stake} oil.`;
  return s.nightIndex === nights - 1 ? `The man on the quay pays you ${back.wins} oil.` : `One more night without a scrape, and the man on the quay pays you ${back.wins} oil.`;
}

/** What became of the Great Ship, on the page that closes the run. */
const GREAT_SHIP: Readonly<Record<'home' | 'scraped' | 'lost' | 'out', string>> = {
  home: 'The Great Ship came in without a scrape, with all aboard.', scraped: 'The Great Ship ran aground on the way in, but you brought her home.',
  lost: `The Great Ship foundered, and ${inWords(LAST.ship.lanterns).toLowerCase()} lanterns went out with her.`, out: 'The Great Ship was still out there.',
};
/** Which of the ships lost on the last night she was. She may have found fewer lanterns burning than she can put out. */
const sunk = (lost: number): string =>
  `${lost === 1 ? 'It' : 'One of them'} was the Great Ship, and her loss alone puts out ${inWords(LAST.ship.lanterns).toLowerCase()} lanterns.`;
/** The end of a run, in a few sentences: how far it came, and how its last night went or which it would have been. */
export function endText(run: Readonly<Run>): string {
  const { won, home, nights, lost } = summaryOf(run);
  const { session: s, leg } = run;
  const last = lastOf(run);
  const { lost: took, liner } = s.reports.at(-1) ?? { lost: 0 };
  const her = GREAT_SHIP[liner ?? 'out'];
  if (won) {
    return `${inWords(run.ways.length)} coasts, ${nights} nights, and ${plural(home, 'ship')} home by your light${lost === 0 ? '. Not one was lost.' : '.'} ${last === 'ship' ? her : `You kept the last coast through ${lastName(last)}.`}`;
  }
  const kept = leg === 0 ? '' : `You kept ${plural(leg, 'coast')} before it. `;
  const toll = plural(took, 'ship');
  // Of the Great Ship's night one would think that it was she who took them.
  const when = s.def.last === 'ship' ? `on the last night, when ${toll} ${took === 1 ? 'was' : 'were'} lost` : `${s.def.last ? `in ${lastName(last)}` : `on night ${s.nightIndex + 1}`}, which took ${toll}`;
  const end = !s.def.last ? `${LASTS[last].name} was still to come. ` : last === 'ship' ? `${liner === 'lost' ? sunk(took) : her} ` : '';
  return `The last lantern went out at ${s.map.name} ${when}. ${end}${kept}The next watch will have other tides.`;
}
