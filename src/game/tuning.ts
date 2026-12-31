import type { BuildKind, LensKind, ShipKind } from './types';

export const WORLD_W = 1600;
export const WORLD_H = 1000;
export const CELL = 40;
export const COLS = WORLD_W / CELL;
export const ROWS = WORLD_H / CELL;

export const TAU = Math.PI * 2;
const deg = (d: number): number => (d * Math.PI) / 180;

/** Fixed simulation step. */
export const DT = 1 / 60;
/** Every lamp turns once per bar. One turn = 8 beats of the music. */
export const PERIOD = 8;
export const OMEGA = TAU / PERIOD;

/** Seconds a ship keeps its course after the light leaves it. */
export const FIX_TIME = 4.2;
/** Fix a ship carries in from the open sea. */
export const ENTRY_FIX = 6.5;
/** Seconds for the current to take full hold of a lost ship. */
export const DRIFT_RAMP = 1;
/** Fraction of cruising speed a fully lost ship keeps. */
export const LOST_SPEED = 0.6;
/** Speed at which a ship with a fix works back to its lane, u/s. */
export const RECOVER = 26;
/** Hull radius for touching rock. */
export const HULL = 6;
/** Final stretch of every lane where the harbour pilot takes over. */
export const PILOT = 90;
/** Seconds a grounded ship holds together. */
export const FOUNDER = 12;
/** Refloating progress lost per second in the dark, so passing beams never add up to a rescue. */
export const REFLOAT_FADE = 0.25;

/** How fast a hand-held or rejoining lamp can swing, rad/s. */
export const SLEW = deg(130);
/** Oil per second while holding a lamp. */
export const HAND_OIL = 0.5;

/** Ships come in one after another: the first about when, how far apart, how much closer for each ship of the night, and the closest; seconds. */
export const ARRIVE = { first: 1.5, gap: 9.4, closer: 0.28, least: 5.2 };
/** Seconds a ship takes to come in, roughly. */
export const CROSSING = 20;

export const FOG_RANGE = 0.66;
export const GALE_CURRENT = 1.45;
export const BUOY_RADIUS = 64;
export const MIRROR = { halfArc: deg(20), range: 405 };

export interface LensSpec {
  readonly beams: number;
  readonly halfArc: number;
  readonly range: number;
  readonly cost: number;
  readonly upkeep: number;
}
export const LENS: Readonly<Record<LensKind, LensSpec>> = {
  standard: { beams: 1, halfArc: deg(16), range: 440, cost: 0, upkeep: 2 },
  twin: { beams: 2, halfArc: deg(16), range: 330, cost: 14, upkeep: 4 },
  long: { beams: 1, halfArc: deg(11), range: 640, cost: 14, upkeep: 3 },
};

export interface ShipSpec {
  readonly speed: number;
  readonly pay: number;
  /** Seconds of light to refloat. */
  readonly refloat: number;
  /** How long it keeps a course with nothing to guide it, as a share of what is usual. */
  readonly keeps: number;
}
export const SHIP: Readonly<Record<ShipKind, ShipSpec>> = {
  sloop: { speed: 46, pay: 5, refloat: 2, keeps: 1 },
  packet: { speed: 68, pay: 6, refloat: 2, keeps: 1 },
  freighter: { speed: 34, pay: 10, refloat: 3, keeps: 1 },
  derelict: { speed: 34, pay: 0, refloat: 3, keeps: 0.5 },
  liner: { speed: 22, pay: 50, refloat: 6, keeps: 1 / 4 },
};

export const COST: Readonly<Record<BuildKind, number>> = {
  lamp: 20,
  mirror: 8,
  buoy: 20,
  field: 6,
};
/** What a field costs where it goes on paying: on Watch Island, whose nights have no end, and on a run, which it outlasts. */
export const LASTING_FIELD = 12;
/** Oil a square. A stretch is priced whole and rounded: see `trackPrice`. */
export const TRACK_COST = 0.75;
export const JETTY_COST = 8;
export const FIELD_YIELD = 3;
/** Extra yield per neighbouring field, up to two neighbours. */
export const FIELD_NEIGHBOUR = 1;
export const MAX_LAMPS = 10;
/** A tower's lantern shines from this many cells above the one its foot stands in. */
export const LANTERN_UP = 1;
export const MAX_BUOYS = 6;
/** Buoys are moored in shallow water: this near to a shore, or on a bank. */
export const SHELF = 60;
/** Watch Island: from this night index crews tire, losing this much fix a day. */
export const TIRING_FROM = 5;
export const TIRING = 0.3;
/** Watch Island: first night index with a new shoal, and with two a night. */
export const SHOALS = { from: 3, twice: 9 };
export const MAX_SHOALS = 28;

/** The Long Watch, a run up four coasts. The coasts themselves are tuned in maps/run.ts. */
export const RUN = {
  startOil: 70,
  lanterns: 5,
  stipend: 5,
  /** Share of campaign pay. Pay rounds up, so a sloop brings 2, a packet 3 and a freighter 4. */
  pay: 0.4,
  /** Extra oil for each ship home and each dawn, to make a run kinder. Before there were gifts it was 1 and 3; the gifts are worth about that. */
  ease: { ship: 0, dawn: 0 },
  /** Oil per second while holding a lamp: twice the campaign's, or a quick hand would do the work of a whole coast for nothing. */
  handOil: 1,
  /** Where prices differ from the campaign's. At 20 a row of bells would be the answer to every coast; at 28, shallows and all, bots that build lay about 1.5 on each. */
  cost: { buoy: 28, field: LASTING_FIELD },
  /** What the last dawn brings all sails on. This is the most that does of the oil kept back before it. */
  carry: 20,
  /** Paid on leaving: for keeping the coast at all, less from one leg to the next, or a run would grow rich faster than its nights grow hard; for each ship home without a scrape; for each lantern lit. */
  commission: { kept: [30, 20, 15], clean: 1, lantern: 5 },
  /** Oil a dawn from the first `full` fields on a coast and from the rest: while there, and once left behind. `growers` is for the first of those left behind, once the crew know how. */
  field: { full: 3, here: { first: 4, rest: 3 }, left: { first: 2, rest: 1 }, growers: 3 },
  /** Oil that every ship brings on top of her pay, by the water she had to cross. */
  waters: { fair: 0, rough: 1, uncharted: 2 },
  /** How far each night's tide may swing either side of what the coast asks for, degrees. */
  swing: 12,
} as const;

/** What the stops between the coasts of a run deal in: oil, unless it says otherwise. Their words are in stops.ts. */
export const STOP = {
  /** Slack Water: for keeping watch instead of sleeping. */
  watch: 12,
  /** The Man on the Quay: how many nights of the next coast he watches, a bet on them, and his money in advance. */
  nights: 2,
  back: { stake: 15, wins: 30 },
  advance: { pays: 10, takes: 8, most: 24 },
  /** The Seed Ship: shares of what the fields left behind will still send, and a row of hers that sends for two dawns. */
  sell: 2 / 3,
  dress: { costs: 1 / 3, adds: 1 / 2 },
  row: { costs: 15, sends: 9, dawns: 2 },
  /** The Rich Ship: what she pays to be lit in, and what is found where she was not. */
  rich: { guide: 10, still: 24 },
  /** The Old Pilot: what his soundings of the next coast cost, and what he gives for a log. */
  pilot: { chart: 12, log: 10 },
  /** The Hull on the Bar: what is in her casks, and what it takes to raise her bell. */
  hull: { casks: 8, bell: 11 },
  /** The Chandler: a lantern more, and one less. */
  chandler: { sells: 7, buys: 7 },
  /** The Yard: what is asked for each trade. */
  yard: { bellfounders: 16, lampwrights: 14, glaziers: 10, growers: 10 },
  /** The Waiting Ground: a berth until the neap and how hard the water then runs, and the same for the spring tide. */
  tide: { berth: 16, neap: 5 / 6, first: 18, spring: 7 / 6 },
  /** The Anchorage: ships that follow, on which night of the next coast, and what they pay before they sail. */
  convoy: { sloops: { count: 4, night: 1, pays: 6 }, freighters: { count: 2, night: 2, pays: 10 } },
} as const;

/** What a crew learns its trades from: how many must stand when a coast is left. */
export const CREW = { lamp: 3, mirror: 2, buoy: 2, field: 3 } as const;

/** What the gifts of The Long Watch do. Their words are in gifts.ts. */
export const GIFT = {
  /** Cross bearings: two lamps within this many seconds, and how much longer a ship then keeps its course. */
  crossWithin: 2,
  crossFix: 3,
  /** Matched pair: how much further, and how far from opposite two lamps may be. */
  pairReach: 4 / 3,
  pairSlack: deg(1),
  /** Burning glass. */
  heldReach: 2,
  /** First hand free, seconds. */
  freeHold: 3,
  /** Field lights: how much further round a lamp that burns nothing may have to swing, and still be the better one to take. */
  thrifty: 0.7,
  /** What both gifts of mirrors do for every mirror. */
  mirrorReach: 4 / 3,
  mirrorCost: 6,
  /** Seconds a mirror goes on shining. */
  afterglow: 4,
  /** Woken bells: what one costs, for how long it is woken, and how much further it is then heard. At the usual price the gift was worth nothing to bots, and at 20 they laid bells and little else. */
  bellCost: 24,
  wakes: 5,
  wokenReach: 2,
  blindReach: 4 / 3,
  /** Share of its pay a refloated ship brings. */
  scraped: 2,
  /** One great light: further than the chart is wide from corner to corner, in any weather. */
  greatReach: 1900,
  /** And how many bells may lie beside it. With six, bots laid nearly six on every later coast and looked no further. */
  greatBuoys: 3,
  /** Two hands: seconds a lamp stays on its ship once let go. */
  linger: 5,
  /** Harbour horn: how far from the harbour it is heard. */
  horn: 250,
  /** Siren coast: how many times over ships pay, and how much harder the water runs. */
  siren: { pay: 2, current: 4 / 3 },
} as const;

/** What a twist does to a coast of a run. Their words are in twists.ts. */
export const TWIST = {
  /** Oil on top for keeping a coast that has one, leg by leg: on the second there is always a way without, and nobody would take the other for nothing. */
  pays: [0, 15, 0],
  /** Bad oil: when the lamp goes out and comes back, as shares of the night; and how far the only lamp of a coast still reaches, as a share. */
  badOil: { from: 1 / 3, to: 2 / 3, low: 0.5 },
  /** Sea smoke: how far a lamp left to turn reaches. */
  smoke: { reach: 0.7 },
  /** Green crews: how long ships keep a course. */
  green: { keeps: 0.6 },
  /** Quarantine: what the harbour pays on arrival, or three nights without pay would be over before they began; and for keeping the coast. */
  quarantine: { advance: 20, kept: 70 },
} as const;

/** What the last night of a run may be: its weather, how hard the water runs beside what was planned for that night, and its own rules. */
export const LAST = {
  /** The Great Storm: when it breaks, as a share of the night; and from then on, how many times as hard the water runs, how far lamps reach and how long ships keep a course. */
  storm: { weather: 'gale', tide: 1.1, at: 0.5, turned: 1.6, reach: 0.55, fix: 0.55 },
  /** The Long Dark: when the first lamp goes out, as a share of the night. The rest follow evenly. */
  dark: { weather: 'clear', tide: 1, first: 0.25 },
  /** The Great Ship: lanterns she puts out if she founders. */
  ship: { weather: 'fog', tide: 1.7, lanterns: 3 },
} as const;

/** Challenge mode: how a coast of the campaign is dealt afresh. See deal.ts. */
export const DEAL = {
  /** Ships sure to sail down each open lane, where there are enough; and how much busier one lane may be than another. */
  least: 2,
  busier: 3,
  /** Share of the nights that may be rough, rounded up, the first night never; how likely each of those is, and how likely to be fog rather than a gale. */
  rough: 1 / 3,
  chance: 0.6,
  fog: 0.4,
  /** The first night that may be foggy on a coast not known for it. */
  fogFrom: 2,
  /** How often the tide turns in all the nights of a coast, and by how much: least and most. */
  turns: 1.2,
  turn: [deg(90), deg(180)],
  /** How far the strength of a tide may stray from the campaign's on that night, as a share; and how much of it runs in a gale, which drives it harder. */
  stray: 0.1,
  gale: 0.8,
  /** The least share of a night's ships that would strike with nothing built; how near the edge of the chart one may strike, or how far outside it drift; and how many tides are tried for such a night. */
  danger: 0.3,
  edge: 20,
  tries: 12,
  /** By coast: how many times harder than in the campaign the water runs after the first night, and how much more oil each dawn brings, or less. */
  coasts: {
    'first-light': { tide: 1.6 }, 'two-clocks': { tide: 1.35 }, 'blind-side': { tide: 1.4 },
    'yellow-fields': { tide: 1.8, stipend: -3 }, 'stepping-stones': { tide: 1.1 }, 'haar': { tide: 1.8, stipend: -8 },
    'old-station': { tide: 1.1, stipend: 6 }, 'shifting-bar': { tide: 1.45 }, 'equinox': { stipend: 7 }, 'long-gallery': { tide: 0.85, stipend: 6 }, 'oxbow': {},
  } as Readonly<Record<string, { readonly tide?: number; readonly stipend?: number }>>,
} as const;

/** Flat water, where a coast has any: see flat.ts. Speeds are world units a second. */
export const FLAT = {
  /** Half as wide again and it would cover the way past whatever lies beyond it, and be no trouble to anybody. */
  radius: 120,
  /** A bell is silent within this many radii of its middle. */
  hush: 2,
  /** The least distance from its middle to rock or shore where it lies by a lamp. */
  room: 55,
  /** Toward a light in the hand: as fast as a sloop that is lost. */
  follow: 28,
  /** For how many seconds it goes after a ship that the hand has shown her course, how fast, and how fast it goes back to its lamp. */
  lure: 8,
  after: 55,
  home: 12,
  /** How near its middle is led to land or rock. */
  shore: 4,
  /** Seconds until the boats have fetched a ship that it has all round her aground. */
  boats: 8,
} as const;

/** Transition lengths, seconds. */
export const DUSK_TIME = 3.4;
export const DAWN_TIME = 2.6;
