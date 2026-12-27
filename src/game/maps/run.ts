// The coasts of a Long Watch: charts of the campaign and of Watch Island, sailed under a run's own
// rules, and three in four of them turned over. Everything that decides how hard a leg is stands in
// RUN_LEGS; oil and commission are in tuning.ts (RUN).
import type { Convoy, Flip, MapDef, NightDef, Polygon, Reef, RunTerms, ShipKind, Unlock, Weather } from '../types';
import { STOP_IDS, type StopId } from '../stops';
import { RUN } from '../tuning';
import { RULES } from '../rules';
import { rng } from '../rng';
import { flipBearing, flipChart, FLIPS } from '../flip';
import { night, pts, sail } from './draw';
import { blindSide } from './blindSide';
import { equinox } from './equinox';
import { firstLight } from './firstLight';
import { haar } from './haar';
import { longWatch } from './longWatch';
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
   * nights running, so there are at least two. Not every bearing will do: some hold ships clear of all rock, and some carry a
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
  readonly nights: readonly RunNight[];
}

const n = (ships: readonly number[], currentSpeed: number, weather: Weather, packets = 0, freighters = 0): RunNight =>
  ({ ships, currentSpeed, weather, packets, freighters });

const ways = (tides: readonly number[], ...lanes: readonly (readonly number[])[]): Way[] => lanes.map((l) => ({ lanes: l, tides }));

type Ground = Pick<RunCoast, 'chart' | 'meadows'>;
/** A coast as one leg finds it. */
const on = (ground: Ground, opens: readonly number[], way: readonly Way[], ...nights: readonly RunNight[]): RunCoast => ({ ...ground, opens, ways: way, nights });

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
    ],
  },
  meadows: [pts(850, 405, 960, 390, 985, 470, 935, 520, 900, 480, 850, 445)],
};
const BLIND_SIDE: Ground = {
  chart: blindSide,
  meadows: [pts(45, 685, 170, 680, 178, 760, 190, 842, 60, 846, 40, 760)],
};
const HAAR: Ground = {
  chart: {
    ...haar,
    // Rock north of West Sound too, or that lane would be safe whenever the other two were not.
    reefs: [...haar.reefs, { x: 344, y: 574, r: 16 }, { x: 318, y: 566, r: 10 }, { x: 610, y: 592, r: 16 }],
  },
  meadows: [pts(850, 415, 890, 402, 1000, 352, 1050, 362, 1062, 395, 1030, 425, 960, 432, 880, 445)],
};
/**
 * More rock for a later leg: some of it along the lanes, and some near the edges of the chart, where
 * stronger water would otherwise carry a lost ship out of sight.
 */
const withRock = ({ chart, meadows }: Ground, ...reefs: readonly Reef[]): Ground => ({ chart: { ...chart, reefs: [...chart.reefs, ...reefs] }, meadows });
const HAAR_LATER = withRock(HAAR, { x: 1292, y: 316, r: 18 }, { x: 452, y: 586, r: 14 }, { x: 1080, y: 236, r: 16 }, { x: 1190, y: 290, r: 14 });
const HAAR_LAST = withRock(HAAR_LATER,
  { x: 596, y: 950, r: 22 }, { x: 626, y: 954, r: 12 }, { x: 985, y: 940, r: 22 }, { x: 1556, y: 752, r: 24 }, { x: 48, y: 452, r: 22 }, { x: 655, y: 40, r: 18 });
const WATCH_LATER = withRock(WATCH_ISLAND, { x: 548, y: 604, r: 14 }, { x: 1176, y: 594, r: 14 }, { x: 1352, y: 468, r: 16 }, { x: 1036, y: 838, r: 16 });
const WATCH_LAST = withRock(WATCH_LATER,
  { x: 1552, y: 372, r: 22 }, { x: 1572, y: 400, r: 12 }, { x: 398, y: 40, r: 18 }, { x: 46, y: 352, r: 16 });
const EQUINOX: Ground = {
  chart: equinox,
  meadows: [pts(110, 380, 262, 385, 255, 470, 262, 505, 120, 505)],
};

/** Three lanes in every order they may open. */
const ANY_ORDER = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;
const HAAR_LANES = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1]] as const;

/**
 * Leg by leg, the coasts that may stand there. All those of one leg see as many ships, of the same
 * kinds, and are about as hard as each other.
 */
export const RUN_LEGS: readonly (readonly RunCoast[])[] = [
  [
    on(TWO_CLOCKS, [0, 2], ways([155, 185, 215, 245, 305], [0, 1], [1, 0]), n([4, 0], 14, 'clear'), n([5, 0], 17, 'clear'), n([5, 1], 21, 'clear')),
    on(FIRST_LIGHT, [0], ways([25, 115, 165, 205, 325, 355], [0]), n([4], 13, 'clear'), n([5], 15, 'clear'), n([6], 22, 'clear')),
    on(YELLOW_FIELDS, [0, 1], ways([132, 162, 284], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]),
      n([4, 0], 14, 'clear'), n([4, 1], 16, 'clear'), n([4, 2], 21, 'clear')),
  ],
  [
    // Three lanes, and only near these two bearings does the water threaten all of them.
    on(YELLOW_FIELDS, [0, 1, 2], ways([140, 280], ...ANY_ORDER),
      n([6, 0, 0], 21, 'clear'), n([4, 4, 0], 26, 'clear', 0.25), n([4, 3, 4], 31, 'clear', 0.3)),
    // Southward, the water carries ships out between the islands and off the chart.
    on(WATCH_ISLAND, [0, 1, 2], [
      ...ways([17, 35, 60], [0, 1, 2]), ...ways([17, 42], [0, 2, 1]), ...ways([318, 17, 42], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]),
    ], n([6, 0, 0], 20, 'clear'), n([4, 4, 0], 28, 'clear', 0.25), n([3, 3, 5], 37, 'clear', 0.3)),
    on(TWO_CLOCKS, [0, 1], ways([155, 185, 215, 245, 280], [0, 1], [1, 0]), n([6, 0], 18, 'clear'), n([5, 3], 22, 'clear', 0.25), n([6, 5], 27, 'clear', 0.3)),
    on(FIRST_LIGHT, [0], ways([20, 55, 88, 186, 325], [0]), n([6], 19, 'clear'), n([8], 25, 'clear', 0.25), n([11], 27, 'clear', 0.3)),
    on(BLIND_SIDE, [0], ways([75, 110, 150, 240, 265, 300, 340], [0]), n([6], 20, 'clear'), n([8], 25, 'clear', 0.25), n([11], 30, 'clear', 0.3)),
    on(HAAR, [0, 1, 2], [...ways([101, 131], [0, 1, 2], [0, 2, 1]), ...ways([101, 131, 321], [1, 0, 2], [2, 0, 1])],
      n([6, 0, 0], 17, 'clear'), n([4, 4, 0], 23, 'clear', 0.25), n([4, 3, 4], 30, 'fog', 0.3)),
  ],
  [
    on(BLIND_SIDE, [0], ways([75, 110, 150, 218, 265, 300, 330], [0]), n([7], 26, 'clear'), n([9], 27, 'gale', 0.25, 0.15), n([12], 46, 'fog', 0.25)),
    // The lane that opens last is the busiest.
    on(HAAR_LATER, [0, 1, 2], ways([110, 134, 311], ...HAAR_LANES), n([7, 0, 0], 26, 'clear'), n([4, 5, 0], 28, 'fog', 0.25, 0.15), n([4, 3, 5], 46, 'fog', 0.25)),
    on(TWO_CLOCKS, [0, 1], ways([165, 195, 220, 250, 275], [0, 1], [1, 0]), n([7, 0], 27, 'clear'), n([5, 4], 28, 'gale', 0.25, 0.15), n([6, 6], 43, 'fog', 0.25)),
    on(withRock(YELLOW_FIELDS, { x: 34, y: 622, r: 20 }), [0, 1, 2], ways([146, 274], ...ANY_ORDER), n([7, 0, 0], 22, 'clear'), n([5, 4, 0], 25, 'fog', 0.25, 0.15), n([4, 3, 5], 29, 'fog', 0.25)),
    on(WATCH_LATER, [0, 1, 2], ways([40, 310], ...ANY_ORDER), n([7, 0, 0], 22, 'clear'), n([5, 4, 0], 29, 'fog', 0.25, 0.15), n([4, 3, 5], 39, 'fog', 0.25)),
    on(EQUINOX, [0, 1], ways([146, 170, 205, 240, 275], [0, 1], [1, 0]), n([7, 0], 24, 'clear'), n([5, 4], 25, 'gale', 0.25, 0.15), n([6, 6], 33, 'fog', 0.25)),
  ],
  [
    on(EQUINOX, [0, 0], ways([146, 170, 205, 240, 275], [0, 1]), n([5, 4], 22, 'gale'), n([6, 5], 26, 'fog', 0.2), n([8, 7], 51, 'fog', 0.3, 0.1)),
    on(HAAR_LAST, [0, 1, 2], ways([140, 304], ...HAAR_LANES), n([9, 0, 0], 24, 'gale'), n([5, 6, 0], 40, 'fog', 0.2), n([4, 4, 7], 46, 'fog', 0.3, 0.1)),
    on(WATCH_LAST, [0, 1, 2], ways([46, 315], ...ANY_ORDER), n([9, 0, 0], 25, 'gale'), n([5, 6, 0], 40, 'fog', 0.2), n([4, 4, 7], 42, 'fog', 0.3, 0.1)),
  ],
];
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
  /** Where the run calls on the way there; nowhere before the first coast. */
  readonly stop: StopId | null;
  /** Decides when each ship arrives. */
  readonly seed: number;
  /** Lanes of that coast's chart, in the order they open. */
  readonly lanes: readonly number[];
  readonly nights: readonly NightDef[];
}

function traffic(plan: RunNight, r: () => number): Convoy[] {
  return plan.ships.flatMap((count, lane) => {
    const tally: Record<Exclude<ShipKind, 'derelict'>, number> = { sloop: 0, packet: 0, freighter: 0 };
    for (let i = 0; i < count; i++) {
      const roll = r();
      tally[roll < plan.freighters ? 'freighter' : roll < plan.freighters + plan.packets ? 'packet' : 'sloop']++;
    }
    return (['sloop', 'packet', 'freighter'] as const).filter((k) => tally[k] > 0).map((k) => sail(lane, k, tally[k]));
  });
}

/** Coasts to choose from on each leg. */
const ABREAST = [2, 2, 2, 1] as const;
/** Every way to stand the coasts along a run, each of them somewhere and none of them twice. */
export const ORDERS: readonly (readonly (readonly RunCoast[])[])[] = (function along(leg: number, met: readonly RunCoast[]): RunCoast[][][] {
  const coasts = RUN_LEGS[leg];
  if (!coasts) return [[]];
  const free = coasts.filter((c) => !met.some((m) => m.chart.id === c.chart.id));
  const here = ABREAST[leg] === 1 ? free.map((c) => [c]) : free.flatMap((c, i) => free.slice(i + 1).map((d) => [c, d]));
  return here.flatMap((cs) => along(leg + 1, [...met, ...cs]).map((rest) => [cs, ...rest]));
}(0, []));

/**
 * Where each road calls. Two roads that part never lead to the same stop, and every stop is somewhere
 * on the way. There is one place more than there are stops, so one of them, any of them, lies there twice.
 */
function drawStops(r: () => number): (StopId | null)[][] {
  const bag = [...STOP_IDS];
  const [last, a, b, c] = Array.from({ length: 4 }, () => bag.splice(Math.floor(r() * bag.length), 1)[0]!) as [StopId, StopId, StopId, StopId];
  const either = <T>(x: T, y: T): T[] => (r() < 0.5 ? [x, y] : [y, x]);
  const twice = r() < 1 / 4 ? last : a;
  return [[null, null], ...either(either(a, b), either(twice, c)), [last]];
}

const pick = <T>(xs: readonly T[], r: () => number): T => xs[Math.floor(r() * xs.length)]!;

/** What a year makes of one coast. */
export function drawLeg(c: RunCoast, leg: number, stop: StopId | null, r: () => number, flip = pick(FLIPS, r)): Leg {
  const way = pick(c.ways, r);
  let tide = NaN;
  return {
    coast: c.chart.id, leg, flip, stop, seed: Math.floor(r() * 2 ** 31), lanes: way.lanes,
    nights: c.nights.map((plan) => {
      tide = pick(way.tides.filter((t) => t !== tide), r);
      const drawn = night(tide + (r() * 2 - 1) * RUN.swing, plan.currentSpeed, plan.weather, ...traffic(plan, r));
      return { ...drawn, currentDir: flipBearing(flip, drawn.currentDir) };
    }),
  };
}

/** Settle everything chance decides about a run, before it sets out: leg by leg, every coast it might sail to. */
export function drawWays(r: () => number): Leg[][] {
  const stops = drawStops(r);
  return pick(ORDERS, r).map((coasts, leg) => {
    const abreast = r() < 0.5 ? coasts : [...coasts].reverse();
    return abreast.map((c, i) => drawLeg(c, leg, stops[leg]![i]!, r));
  });
}

/** A coast on whose last night a derelict sails too, down one of the lanes in use. */
export function withDerelict(leg: Leg): Leg {
  const last = leg.nights.at(-1)!;
  const lanes = [...new Set(last.ships.map((c) => c.lane))];
  const lane = lanes[Math.floor(rng(leg.seed)() * lanes.length)] ?? 0;
  return { ...leg, nights: [...leg.nights.slice(0, -1), { ...last, ships: [...last.ships, sail(lane, 'derelict', 1)] }] };
}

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
export function runCoast(leg: Leg, startOil: number, sent: readonly number[], brought: Omit<RunTerms, 'leg' | 'from'>): MapDef {
  const { name, steadyLamps } = planOf(leg).chart;
  return {
    id: ['run', leg.coast, leg.leg + 1, ...(leg.flip === 'plain' ? [] : [leg.flip])].join('-'), name, steadyLamps,
    ...chartFor(leg), nights: leg.nights,
    startOil, sent, stipend: RUN.stipend + RUN.ease.dawn, lives: RUN.lanterns, unlocks: TOOLS, hints: [],
    rules: {
      pay: RUN.pay, bonus: RUN.ease.ship, handOil: RUN.handOil, cost: { ...RULES.cost, ...RUN.cost },
      field: { ...RULES.field, yields: RUN.field.here.first, neighbour: 0, full: RUN.field.full, beyond: RUN.field.here.rest, sells: false },
    },
    run: { leg: leg.leg, from: leg.coast, ...brought },
  };
}
