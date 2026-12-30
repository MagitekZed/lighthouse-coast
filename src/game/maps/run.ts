// The coasts of a Long Watch, and the roads between them: charts of the campaign and of Watch Island,
// sailed under a run's own rules, and three in four of them turned over. Everything that decides how
// hard a leg is stands in RUN_LEGS and WEATHERS; oil and commission are in tuning.ts (RUN).
import type { Convoy, Flip, LastId, MapDef, NightDef, Polygon, Reef, RunTerms, ShipKind, TwistId, Unlock, WaterId, Weather } from '../types';
import { STOP_IDS, type StopId } from '../stops';
import { LAST_IDS, TWIST_IDS, TWISTS } from '../twists';
import { LAST, RUN } from '../tuning';
import { RULES, type Rules } from '../rules';
import { rng } from '../rng';
import { flipBearing, flipChart, FLIPS } from '../flip';
import { night, pts, sail } from './draw';
import { blindSide } from './blindSide';
import { equinox } from './equinox';
import { firstLight } from './firstLight';
import { haar } from './haar';
import { longWatch } from './longWatch';
import { oldStation } from './oldStation';
import { shiftingBar } from './shiftingBar';
import { steppingStones } from './steppingStones';
import { twoClocks } from './twoClocks';
import { yellowFields } from './yellowFields';

interface RunNight {
  /** Ships down each lane of the way, in the order they open. */
  readonly ships: readonly number[];
  readonly currentSpeed: number;
  readonly weather: Weather;
  /** The chance that a ship is one of these rather than a sloop. */
  readonly packets: number;
  readonly freighters: number;
}
/** One way a year may find the coast. */
interface Way {
  /** Lanes of the chart in the order they open. The rest are left off it. */
  readonly lanes: readonly number[];
  /**
   * Bearings the water may move to, 0 north and 90 east. Each night draws one, never the same two
   * nights running, so there are at least two, and no two nearer than 25 degrees, or their swings would meet. Not every bearing will do: some hold ships clear of all rock, and some carry a
   * lost one off the chart (run.test.ts looks).
   */
  readonly tides: readonly number[];
}
export interface RunCoast {
  readonly chart: MapDef;
  readonly ways: readonly Way[];
  /** The night index each lane of a way opens on. */
  readonly opens: readonly number[];
  /** Meadow close enough to the harbour that a field costs 13 or 14, where the campaign has none. */
  readonly meadows: readonly Polygon[];
  /** As it lies in fair water. */
  readonly nights: readonly RunNight[];
  /** How hard the water runs where it is not fair, beside those nights, or this coast would be harder than others of its kind. */
  readonly pull: Readonly<Record<Exclude<WaterId, 'fair'>, number>>;
}

const n = (ships: readonly number[], currentSpeed: number, weather: Weather, packets = 0, freighters = 0): RunNight =>
  ({ ships, currentSpeed, weather, packets, freighters });

const ways = (tides: readonly number[], ...lanes: readonly (readonly number[])[]): Way[] => lanes.map((l) => ({ lanes: l, tides }));

type Ground = Pick<RunCoast, 'chart' | 'meadows'>;
/** A coast as one leg finds it. */
const on = (ground: Ground, opens: readonly number[], way: readonly Way[], ...nights: readonly RunNight[]): RunCoast =>
  ({ ...ground, opens, ways: way, nights, pull: { rough: 1, uncharted: 1 } });
/**
 * The same, with its water run so many times as hard where it is rough, and where it is uncharted. The ships pay more there, and
 * that oil pays for more lamps, so the tide has to do more than keep pace. No night runs harder than about 60.
 */
const pulled = (rough: number, uncharted: number, coast: RunCoast): RunCoast => ({ ...coast, pull: { rough, uncharted } });

const TWO_CLOCKS: Ground = {
  chart: twoClocks,
  meadows: [pts(50, 325, 175, 325, 190, 400, 218, 425, 222, 500, 170, 535, 60, 525, 40, 430)],
};
const FIRST_LIGHT: Ground = {
  // The one lane has a gate of rock at each end, too far apart for one light to keep both.
  chart: {
    ...firstLight, blurb: 'One lane, and rock on both sides of it.',
    reefs: [
      { x: 434, y: 651, r: 19 }, { x: 453, y: 689, r: 33 }, { x: 513, y: 632, r: 27 }, { x: 532, y: 672, r: 23 },
      { x: 417, y: 489, r: 14 }, { x: 428, y: 462, r: 22 }, { x: 690, y: 503, r: 19 }, { x: 1055, y: 467, r: 19 },
      { x: 1075, y: 581, r: 17 }, { x: 1094, y: 605, r: 13 },
      // Only water run harder by a gift ever carries a ship this far: round the back of the island, and safe home.
      { x: 700, y: 980, r: 22 }, { x: 560, y: 984, r: 18 },
    ],
  },
  meadows: [pts(1290, 470, 1420, 470, 1470, 520, 1500, 640, 1400, 640, 1310, 570)],
};
const YELLOW_FIELDS: Ground = {
  chart: { ...yellowFields, blurb: 'Plant for the coasts ahead, or be safe tonight.' },
  meadows: [],
};
const WATCH_ISLAND: Ground = {
  // The endless watch has shoals still to come. Three nights must begin with theirs, and near the lanes.
  chart: {
    ...longWatch, blurb: 'One island, and ships from every side.',
    reefs: [
      { x: 412, y: 676, r: 24 }, { x: 446, y: 699, r: 14 }, { x: 622, y: 713, r: 18 }, { x: 321, y: 512, r: 20 },
      { x: 289, y: 496, r: 12 }, { x: 386, y: 498, r: 18 }, { x: 598, y: 633, r: 13 }, { x: 712, y: 690, r: 14 },
      { x: 1278, y: 626, r: 20 }, { x: 1281, y: 529, r: 24 }, { x: 1227, y: 557, r: 20 }, { x: 1193, y: 536, r: 12 },
      { x: 1114, y: 702, r: 20 }, { x: 1145, y: 725, r: 14 }, { x: 1059, y: 631, r: 16 }, { x: 940, y: 721, r: 18 },
      { x: 801, y: 736, r: 16 }, { x: 849, y: 796, r: 15 }, { x: 502, y: 322, r: 20 }, { x: 530, y: 340, r: 12 },
      { x: 522, y: 514, r: 14 },
      // Whatever the water, the first ships must be in danger, and none carried off the chart.
      { x: 72, y: 426, r: 20 }, { x: 232, y: 482, r: 17 }, { x: 262, y: 476, r: 18 }, { x: 1320, y: 504, r: 18 }, { x: 342, y: 540, r: 16 }, { x: 366, y: 552, r: 15 }, { x: 1150, y: 599, r: 17 }, { x: 1098, y: 606, r: 16 }, { x: 1440, y: 472, r: 15 },
    ],
  },
  meadows: [pts(850, 405, 960, 390, 985, 470, 935, 520, 900, 480, 850, 445)],
};
const BLIND_SIDE: Ground = {
  chart: { ...blindSide, reefs: [...blindSide.reefs, { x: 600, y: 784, r: 20 }] },
  meadows: [pts(45, 685, 170, 680, 178, 760, 190, 842, 60, 846, 40, 760)],
};
const HAAR: Ground = {
  chart: {
    ...haar,
    // Rock north of West Sound too, or that lane would be safe whenever the other two were not.
    reefs: [...haar.reefs, { x: 266, y: 576, r: 15 }, { x: 306, y: 576, r: 16 }, { x: 505, y: 600, r: 16 }, { x: 344, y: 574, r: 16 }, { x: 318, y: 566, r: 10 }, { x: 610, y: 592, r: 16 },
      // And for harder water: rock that stops the ships it carries away, and some for the fast ones too.
      { x: 1438, y: 476, r: 20 }, { x: 1428, y: 408, r: 18 }, { x: 156, y: 546, r: 18 },
      { x: 392, y: 592, r: 14 }, { x: 1352, y: 408, r: 16 }, { x: 1064, y: 176, r: 15 }, { x: 1080, y: 210, r: 16 }, { x: 1104, y: 274, r: 14 }, { x: 624, y: 698, r: 14 }],
    // Less sand off Lamb Holm: where the tide changes about, a bell on the whole of it would serve nearly every year.
    banks: [...haar.banks!.filter((b) => b.x > 400), { x: 366, y: 675, r: 22 }, { x: 378, y: 662, r: 25 }, { x: 393, y: 654, r: 24 }, { x: 410, y: 650, r: 20 }],
  },
  meadows: [],
};
/**
 * More rock for a later leg: some of it along the lanes, and some near the edges of the chart, where
 * stronger water would otherwise carry a lost ship out of sight.
 */
const withRock = ({ chart, meadows }: Ground, ...reefs: readonly Reef[]): Ground => ({ chart: { ...chart, reefs: [...chart.reefs, ...reefs] }, meadows });
const YELLOW_LATER = withRock(YELLOW_FIELDS, { x: 1120, y: 56, r: 16 }, { x: 104, y: 664, r: 16 }, { x: 40, y: 662, r: 14 });
const HAAR_LATER = withRock(HAAR, { x: 1292, y: 316, r: 18 }, { x: 452, y: 586, r: 14 }, { x: 1080, y: 236, r: 16 }, { x: 1190, y: 290, r: 14 });
const HAAR_LAST = withRock(HAAR_LATER,
  { x: 596, y: 950, r: 22 }, { x: 626, y: 954, r: 12 }, { x: 985, y: 940, r: 22 }, { x: 1556, y: 752, r: 24 }, { x: 48, y: 452, r: 22 }, { x: 655, y: 40, r: 18 },
  { x: 206, y: 648, r: 16 }, { x: 1474, y: 346, r: 14 }, { x: 1106, y: 92, r: 13 }, { x: 798, y: 596, r: 12 });
const WATCH_LATER = withRock(WATCH_ISLAND, { x: 548, y: 604, r: 14 }, { x: 1176, y: 594, r: 14 }, { x: 1352, y: 468, r: 16 }, { x: 1036, y: 838, r: 16 });
const WATCH_LAST = withRock(WATCH_LATER,
  { x: 1552, y: 372, r: 22 }, { x: 1572, y: 400, r: 12 }, { x: 398, y: 40, r: 18 }, { x: 46, y: 352, r: 16 });
const EQUINOX: Ground = {
  chart: equinox,
  meadows: [pts(110, 380, 262, 385, 255, 470, 262, 505, 120, 505)],
};
const STEPPING_STONES: Ground = { chart: steppingStones, meadows: [] };
const OLD_STATION: Ground = { chart: { ...oldStation, blurb: 'A deep channel on either side of the spit.' }, meadows: [] };
const SHIFTING_BAR: Ground = { chart: shiftingBar, meadows: [] };

// Close to the harbour the sands are danger enough. This is for the long way in.
const BAR_LATER = withRock(SHIFTING_BAR,
  { x: 146, y: 490, r: 15 }, { x: 302, y: 494, r: 14 }, { x: 470, y: 474, r: 16 }, { x: 618, y: 438, r: 14 }, { x: 1482, y: 584, r: 16 }, { x: 1352, y: 568, r: 14 }, { x: 1214, y: 472, r: 14 }, { x: 690, y: 858, r: 15 });

/** Three lanes in every order they may open. */
const ANY_ORDER = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;
/** Bearings on which these charts threaten every lane they have, and carry nobody off. */
const STONES = [60, 90, 120];
const SPIT = [145, 170, 195, 220, 245, 270, 295, 320];
const BAR = [306, 331, 357, 23, 50];
const HAAR_LANES = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1]] as const;

/**
 * Leg by leg, the coasts that may stand there. All those of one leg see as many ships, of the same
 * kinds, and are about as hard as each other.
 */
export const RUN_LEGS: readonly (readonly RunCoast[])[] = [
  [
    pulled(1.08, 1.15, on(TWO_CLOCKS, [0, 2], ways([168, 194, 220, 248, 275], [0, 1], [1, 0]), n([4, 0], 14, 'clear'), n([5, 0], 17, 'clear'), n([5, 1], 21, 'clear'))),
    pulled(1.1, 1.15, on(FIRST_LIGHT, [0], ways([25, 55, 85, 325, 355], [0]), n([4], 13, 'clear'), n([5], 15, 'clear'), n([6], 22, 'clear'))),
    pulled(1.2, 1.5, on(YELLOW_FIELDS, [0, 1], ways([141, 167, 280], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]),
      n([4, 0], 14, 'clear'), n([4, 1], 16, 'clear'), n([4, 2], 21, 'clear'))),
    pulled(1.5, 1.5, on(STEPPING_STONES, [0], ways(STONES, [0], [2]), n([4], 11, 'clear'), n([5], 13, 'clear'), n([6], 17, 'clear'))),
    pulled(1.3, 1.55, on(OLD_STATION, [0, 2], ways(SPIT, [1, 0]), n([4, 0], 12, 'clear'), n([5, 0], 14, 'clear'), n([5, 1], 18, 'clear'))),
  ],
  [
    // Three lanes, and only near these two bearings does the water threaten all of them.
    pulled(1.1, 1.3, on(YELLOW_LATER, [0, 1, 2], ways([141, 284], ...ANY_ORDER),
      n([6, 0, 0], 21, 'clear'), n([4, 4, 0], 26, 'clear', 0.25), n([4, 3, 4], 31, 'clear', 0.3))),
    // Southward, the water carries ships out between the islands and off the chart.
    pulled(1.15, 1.2, on(WATCH_ISLAND, [0, 1, 2], ways([42, 310], ...ANY_ORDER), n([6, 0, 0], 26, 'clear'), n([4, 4, 0], 28, 'clear', 0.25), n([3, 3, 5], 37, 'clear', 0.3))),
    pulled(1.15, 1.5, on(TWO_CLOCKS, [0, 1], ways([168, 194, 220, 248, 280], [0, 1], [1, 0]), n([6, 0], 18, 'clear'), n([5, 3], 22, 'clear', 0.25), n([6, 5], 27, 'clear', 0.3))),
    pulled(1.45, 1.55, on(FIRST_LIGHT, [0], ways([20, 55, 88, 325, 350], [0]), n([6], 19, 'clear'), n([8], 25, 'clear', 0.25), n([11], 27, 'clear', 0.3))),
    pulled(1.4, 1.5, on(BLIND_SIDE, [0], ways([75, 110, 150, 245, 271, 297, 322], [0]), n([6], 20, 'clear'), n([8], 25, 'clear', 0.25), n([11], 30, 'clear', 0.3))),
    pulled(1.35, 1.45, on(HAAR, [0, 1, 2], ways([304, 124], ...HAAR_LANES),
      n([6, 0, 0], 17, 'clear'), n([4, 4, 0], 23, 'clear', 0.25), n([4, 3, 4], 30, 'fog', 0.3))),
    pulled(1.05, 1.6, on(STEPPING_STONES, [0, 1, 2], ways(STONES, ...ANY_ORDER), n([6, 0, 0], 11, 'clear'), n([4, 4, 0], 13, 'clear', 0.25), n([4, 3, 4], 16, 'clear', 0.3))),
    pulled(1.3, 1.7, on(OLD_STATION, [0, 1], ways(SPIT, [0, 1], [1, 0]), n([6, 0], 13, 'clear'), n([5, 3], 13, 'clear', 0.25), n([6, 5], 16, 'clear', 0.3))),
    pulled(1.25, 1.3, on(SHIFTING_BAR, [0, 1, 2], ways(BAR, ...ANY_ORDER), n([6, 0, 0], 21, 'clear'), n([4, 4, 0], 28, 'clear', 0.25), n([4, 3, 4], 35, 'clear', 0.3))),
  ],
  [
    pulled(1.15, 1.15, on(BLIND_SIDE, [0], ways([75, 110, 150, 242, 268, 295, 321], [0]), n([7], 26, 'clear'), n([9], 27, 'gale', 0.25, 0.15), n([12], 46, 'fog', 0.25))),
    // The lane that opens last is the busiest.
    pulled(1.12, 1.15, on(HAAR_LATER, [0, 1, 2], ways([124, 304], ...HAAR_LANES), n([7, 0, 0], 26, 'clear'), n([4, 5, 0], 28, 'fog', 0.25, 0.15), n([4, 3, 5], 46, 'fog', 0.25))),
    pulled(1.15, 1.2, on(TWO_CLOCKS, [0, 1], ways([168, 194, 220, 248, 278], [0, 1], [1, 0]), n([7, 0], 27, 'clear'), n([5, 4], 28, 'gale', 0.25, 0.15), n([6, 6], 43, 'fog', 0.25))),
    pulled(1.3, 1.3, on(YELLOW_LATER, [0, 1, 2], ways([142, 284], ...ANY_ORDER), n([7, 0, 0], 22, 'clear'), n([5, 4, 0], 25, 'fog', 0.25, 0.15), n([4, 3, 5], 29, 'fog', 0.25))),
    pulled(1.3, 1.3, on(WATCH_LATER, [0, 1, 2], ways([42, 311], ...ANY_ORDER), n([7, 0, 0], 25, 'clear'), n([5, 4, 0], 29, 'fog', 0.25, 0.15), n([4, 3, 5], 39, 'fog', 0.25))),
    pulled(1.5, 1.5, on(EQUINOX, [0, 1], ways([146, 171, 205, 240, 275], [0, 1], [1, 0]), n([7, 0], 24, 'clear'), n([5, 4], 25, 'gale', 0.25, 0.15), n([6, 6], 33, 'fog', 0.25))),
    pulled(1.45, 1.4, on(STEPPING_STONES, [0, 1, 2], ways(STONES, ...ANY_ORDER), n([7, 0, 0], 15, 'clear'), n([5, 4, 0], 18, 'fog', 0.25, 0.15), n([4, 3, 5], 20, 'fog', 0.25))),
    pulled(1.75, 1.75, on(OLD_STATION, [0, 1], ways(SPIT, [0, 1], [1, 0]), n([7, 0], 17, 'clear'), n([5, 4], 17, 'fog', 0.25, 0.15), n([6, 6], 19, 'fog', 0.25))),
    pulled(1.3, 1.3, on(BAR_LATER, [0, 1, 2], ways(BAR, ...ANY_ORDER), n([7, 0, 0], 26, 'clear'), n([5, 4, 0], 31, 'fog', 0.25, 0.15), n([4, 3, 5], 40, 'fog', 0.25))),
  ],
  [
    pulled(1.15, 1.15, on(EQUINOX, [0, 0], ways([146, 171, 205, 240, 275], [0, 1]), n([5, 4], 22, 'gale'), n([6, 5], 26, 'fog', 0.2), n([8, 7], 51, 'fog', 0.3, 0.1))),
    pulled(1.2, 1.25, on(HAAR_LAST, [0, 0, 1], ways([136, 304], ...HAAR_LANES), n([5, 4, 0], 30, 'gale'), n([4, 3, 4], 44, 'fog', 0.2), n([4, 4, 7], 47, 'fog', 0.3, 0.1))),
    pulled(1.35, 1.4, on(WATCH_LAST, [0, 0, 1], ways([44, 312], ...ANY_ORDER), n([5, 4, 0], 25, 'gale'), n([4, 3, 4], 40, 'fog', 0.2), n([4, 4, 7], 42, 'fog', 0.3, 0.1))),
    pulled(1.2, 1.25, on(BAR_LATER, [0, 0, 1], ways(BAR, ...ANY_ORDER), n([5, 4, 0], 26, 'gale'), n([4, 3, 4], 40, 'fog', 0.2), n([4, 4, 7], 48, 'fog', 0.3, 0.1))),
  ],
];
/** The weather that each kind of water may bring to a leg, night by night. Where there is none, it is what the coast itself has. */
const WEATHERS: Readonly<Record<WaterId, readonly (readonly (readonly Weather[])[])[]>> = {
  fair: [[], [], [], []],
  uncharted: [[], [], [], [['gale', 'gale', 'fog']]],
  rough: [
    [['clear', 'gale', 'gale'], ['clear', 'gale', 'fog']],
    [['gale', 'fog', 'gale'], ['gale', 'gale', 'fog']],
    [['gale', 'fog', 'fog'], ['fog', 'gale', 'fog']],
    [],
  ],
};
/** A gale drives the tide harder by itself, so water that was planned for another weather runs only so much of its strength in one. */
const IN_GALE = 0.8;
/** The nights of a coast in this kind of water. */
export function nightsOf({ nights, pull }: RunCoast, leg: number, water: WaterId, r: () => number): RunNight[] {
  const all = WEATHERS[water][leg]!;
  const weathers = all.length > 0 ? pick(all, r) : nights.map((x) => x.weather);
  return nights.map((plan, i) => {
    const weather = weathers[i]!;
    const eased = (weather === 'gale' ? IN_GALE : 1) / (plan.weather === 'gale' ? IN_GALE : 1);
    return { ...plan, weather, currentSpeed: plan.currentSpeed * eased * (water === 'fair' ? 1 : pull[water]) };
  });
}

/** The chart and plan a leg was drawn from. */
export function planOf({ coast, leg }: Pick<Leg, 'coast' | 'leg'>): RunCoast {
  const c = RUN_LEGS[leg]?.find((x) => x.chart.id === coast);
  if (!c) throw new Error(`No run calls at ${coast} on leg ${leg + 1}`);
  return c;
}

/** One leg as chance has settled it. Plain data, kept with the run, so nothing is ever drawn twice. */
export interface Leg {
  /** The coast it is sailed on, and which leg of the run it is, from 0. */
  readonly coast: string;
  readonly leg: number;
  /** How the chart lies. The tides of its nights already run as they do on it. */
  readonly flip: Flip;
  readonly water: WaterId;
  /** The rule that this coast changes, if it does. */
  readonly twist?: TwistId;
  /** Decides when each ship arrives. */
  readonly seed: number;
  /** Lanes of that coast's chart, in the order they open. */
  readonly lanes: readonly number[];
  readonly nights: readonly NightDef[];
}
/** A way on: to which place on the next leg, and where it calls before it gets there. */
export interface Road {
  readonly to: number;
  readonly stop: StopId;
}
/** One coast on the map of a run, and the roads that lead on from it. */
export interface Place extends Leg {
  readonly roads: readonly Road[];
}

function traffic(plan: RunNight, r: () => number): Convoy[] {
  return plan.ships.flatMap((count, lane) => {
    const tally: Record<Exclude<ShipKind, 'derelict' | 'liner'>, number> = { sloop: 0, packet: 0, freighter: 0 };
    for (let i = 0; i < count; i++) {
      const roll = r();
      tally[roll < plan.freighters ? 'freighter' : roll < plan.freighters + plan.packets ? 'packet' : 'sloop']++;
    }
    return (['sloop', 'packet', 'freighter'] as const).filter((k) => tally[k] > 0).map((k) => sail(lane, k, tally[k]));
  });
}

const pick = <T>(xs: readonly T[], r: () => number): T => xs[Math.floor(r() * xs.length)]!;
const shuffled = <T>(xs: readonly T[], r: () => number): T[] => {
  const left = [...xs];
  return xs.map(() => left.splice(Math.floor(r() * left.length), 1)[0]!);
};

/** Places abreast on each leg. */
export const ABREAST = [3, 4, 3, 1] as const;

/** From each place of each leg, the two on the next that it leads to. The last coast is one place with two roads to it. */
function drawRoads(r: () => number): number[][][] {
  const either = (): number[] => pick([[0, 1], [1, 2]], r);
  return [[[0, 1], [1, 2], [2, 3]], [[0, 1], either(), either(), [1, 2]], [[0, 0], [0, 0], [0, 0]], [[]]];
}

/** What water lies where. The two ways on from a place are never alike, or there would be nothing to tell them apart from afar. */
function drawWaters(r: () => number): WaterId[][] {
  const [x, y] = shuffled(['rough', 'uncharted'] as const, r) as [WaterId, WaterId];
  return [
    shuffled(['fair', 'fair', pick([x, y], r)], r),
    pick([['fair', x, 'fair', y], [x, 'fair', y, 'fair'], ['fair', x, y, 'fair']], r),
    shuffled(['fair', x, y], r),
    [x],
  ];
}

/**
 * Where each road calls. Every stop lies between two legs only, so that no run comes to one twice, and two
 * roads that part never call at the same.
 */
function drawStops(roads: readonly (readonly (readonly number[])[])[], r: () => number): StopId[][][] {
  const all = shuffled(STOP_IDS, r);
  // Before the last coast there is nothing left for him to tell.
  const his = all.indexOf('pilot');
  const share = Math.ceil(all.length / 3);
  if (his >= 2 * share) {
    const other = Math.floor(r() * 2 * share);
    [all[his], all[other]] = [all[other]!, all[his]!];
  }
  return roads.map((places, leg) => {
    const here = all.slice(leg * share, (leg + 1) * share);
    let bag: StopId[] = [];
    return places.map((ways) => {
      const met: StopId[] = [];
      for (let i = 0; i < ways.length; i++) {
        // Every stop is dealt once before any is dealt again.
        if (!bag.some((s) => !met.includes(s))) bag = [...bag, ...shuffled(here, r)];
        met.push(...bag.splice(bag.findIndex((s) => !met.includes(s)), 1));
      }
      return met;
    });
  });
}

/** Which coast lies where: never one twice abreast, nor on any way that can be sailed, and the last nowhere else at all. */
function drawCoasts(roads: readonly (readonly (readonly number[])[])[], r: () => number): RunCoast[][] {
  const id = (c: RunCoast): string => c.chart.id;
  for (;;) {
    const last = pick(RUN_LEGS.at(-1)!, r);
    const out: RunCoast[][] = [];
    /** For each place of the leg before, every coast that may have been met by then. */
    let behind: Set<string>[] = [];
    for (let leg = 0; leg < ABREAST.length - 1; leg++) {
      const met = Array.from({ length: ABREAST[leg]! }, (_, i) =>
        new Set(leg === 0 ? [id(last)] : behind.flatMap((b, from) => (roads[leg - 1]![from]!.includes(i) ? [...b] : []))));
      const row: RunCoast[] = [];
      for (const known of met) {
        const free = RUN_LEGS[leg]!.filter((c) => !known.has(id(c)) && !row.includes(c));
        if (free.length > 0) row.push(pick(free, r));
      }
      if (row.length < met.length) break;
      behind = met.map((known, i) => new Set([...known, id(row[i]!)]));
      out.push(row);
    }
    if (out.length === ABREAST.length - 1) return [...out, [last]];
  }
}

/** What a year makes of one coast. */
export function drawLeg(c: RunCoast, leg: number, water: WaterId, r: () => number, flip = pick(FLIPS, r)): Leg {
  const way = pick(c.ways, r);
  let tide = NaN;
  return {
    coast: c.chart.id, leg, flip, water, seed: Math.floor(r() * 2 ** 31), lanes: way.lanes,
    nights: nightsOf(c, leg, water, r).map((plan) => {
      tide = pick(way.tides.filter((t) => t !== tide), r);
      const drawn = night(tide + (r() * 2 - 1) * RUN.swing, plan.currentSpeed, plan.weather, ...traffic(plan, r));
      return { ...drawn, currentDir: flipBearing(flip, drawn.currentDir) };
    }),
  };
}

/**
 * Which coasts have a twist: none on the first leg and none on the last, which has its last night. On the second those in fair
 * water, so that no way on is simply the easy one, and there is always one without; on the third all of them, no two alike.
 */
function drawTwists(waters: readonly (readonly WaterId[])[], r: () => number): (TwistId | undefined)[][] {
  const [a, b] = shuffled(TWIST_IDS, r);
  // Three of the four stand on the third leg, so it cannot leave out both of these; but whichever was met, one road at least leads on without it.
  const again = pick([a, b], r);
  const third = shuffled(TWIST_IDS.filter((t) => t === again || (t !== a && t !== b)), r);
  const second = [a, b];
  return waters.map((places, leg) => places.map((water, i) => (leg === 1 && water === 'fair' ? second.shift() : leg === 2 ? third[i] : undefined)));
}

/** The last coast, with the night that ends the watch. */
export function asLast<T extends Leg>(leg: T, last: LastId): T {
  const i = leg.nights.length - 1;
  const was = leg.nights[i]!;
  const weather = LAST[last].weather;
  const eased = (weather === 'gale' ? IN_GALE : 1) / (was.weather === 'gale' ? IN_GALE : 1);
  const lanes = [...new Set(was.ships.map((c) => c.lane))];
  const r = rng(leg.seed + 1);
  const night: NightDef = {
    ...was, last, weather, currentSpeed: was.currentSpeed * eased * LAST[last].tide, ships: [...was.ships, ...(last === 'ship' ? [sail(pick(lanes, r), 'liner', 1)] : [])],
  };
  return { ...leg, nights: leg.nights.map((n, k) => (k === i ? night : n)) };
}

/** Settle everything chance decides about a run, before it sets out: leg by leg, every coast it might sail to and every road between them. */
export function drawWays(r: () => number): Place[][] {
  const roads = drawRoads(r);
  const waters = drawWaters(r);
  const stops = drawStops(roads.slice(0, -1), r);
  const coasts = drawCoasts(roads, r).map((coasts, leg) => coasts.map((c, i) => ({
    ...drawLeg(c, leg, waters[leg]![i]!, r), roads: roads[leg]![i]!.map((to, k) => ({ to, stop: stops[leg]![i]![k]! })),
  })));
  const twists = drawTwists(waters, r);
  const last = pick(LAST_IDS, r);
  return coasts.map((places, leg) => places.map((p, i) => {
    const twist = twists[leg]![i];
    return leg === coasts.length - 1 ? asLast(p, last) : { ...p, ...(twist && { twist }) };
  }));
}

/** One more convoy on this night of a coast, down one of the lanes in use. */
export function withConvoy<T extends Leg>(leg: T, night: number, kind: ShipKind, count: number): T {
  const def = leg.nights[night]!;
  const lanes = [...new Set(def.ships.map((c) => c.lane))];
  const lane = lanes[Math.floor(rng(leg.seed)() * lanes.length)] ?? 0;
  return { ...leg, nights: leg.nights.map((n, i) => (i === night ? { ...def, ships: [...def.ships, sail(lane, kind, count)] } : n)) };
}
/** A coast on whose last night a derelict sails too. */
export const withDerelict = <T extends Leg>(leg: T): T => withConvoy(leg, leg.nights.length - 1, 'derelict', 1);
/** A coast where the water runs only so hard. */
export const withTide = <T extends Leg>(leg: T, times: number): T => ({ ...leg, nights: leg.nights.map((n) => ({ ...n, currentSpeed: n.currentSpeed * times })) });

const TOOLS: readonly Unlock[] = ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'];

/** The chart of a leg as it lies this year, and no more of it than ships will use. */
export function chartFor({ lanes, flip, ...leg }: Pick<Leg, 'coast' | 'leg' | 'lanes' | 'flip'>): ReturnType<typeof flipChart> {
  const { chart, meadows, opens } = planOf(leg);
  // The name of a lane left off it would only promise ships that never come.
  const idle = chart.lanes.filter((_, i) => !lanes.includes(i)).map((l) => l.name);
  return flipChart(flip, {
    ...chart, meadows: [...chart.meadows, ...meadows], lanes: lanes.map((lane, i) => ({ ...chart.lanes[lane]!, opens: opens[i]! })),
    labels: chart.labels.filter((l) => !idle.includes(l.text)),
  });
}

/**
 * The map for one leg of a run. Its id is its own, and tells apart every leg the coast may stand on and every
 * way it may lie, so nothing kept for another chart, a save or a picture, is ever taken for it.
 */
export function runCoast(
  leg: Leg, startOil: number, sent: readonly number[], brought: Omit<RunTerms, 'leg' | 'from' | 'water' | 'twist'>,
  { lives = RUN.lanterns, rules = {} }: { readonly lives?: number; readonly rules?: Partial<Omit<Rules, 'stipend'>> } = {},
): MapDef {
  const { name, steadyLamps, shoals } = planOf(leg).chart;
  const twist = leg.twist && TWISTS[leg.twist];
  return {
    id: ['run', leg.coast, leg.leg + 1, ...(leg.flip === 'plain' ? [] : [leg.flip])].join('-'), name, steadyLamps,
    ...chartFor(leg), nights: leg.nights, ...(shoals && { shoals }),
    startOil, sent, stipend: twist?.stipend ?? RUN.stipend + RUN.ease.dawn, lives, unlocks: TOOLS, hints: [],
    rules: {
      pay: RUN.pay, bonus: RUN.ease.ship + RUN.waters[leg.water], handOil: RUN.handOil, cost: { ...RULES.cost, ...RUN.cost },
      field: { ...RULES.field, yields: RUN.field.here.first, neighbour: 0, full: RUN.field.full, beyond: RUN.field.here.rest, sells: false },
      ...(leg.water === 'uncharted' && { uncharted: 'unsailed' as const }), ...twist?.rules, ...rules,
    },
    run: { leg: leg.leg, from: leg.coast, water: leg.water, ...(leg.twist && { twist: leg.twist }), ...brought },
  };
}
