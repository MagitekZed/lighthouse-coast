// The coasts of a Long Watch: charts of the campaign and of Watch Island, sailed under a run's own
// rules. Everything that decides how hard a leg is stands in RUN_LEGS; oil and commission are in
// tuning.ts (RUN).
import type { Convoy, MapDef, NightDef, Polygon, RunTerms, ShipKind, Unlock, Weather } from '../types';
import { STOP_IDS, type StopId } from '../stops';
import { RUN } from '../tuning';
import { RULES } from '../rules';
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

const TWO_CLOCKS: RunCoast = {
  chart: twoClocks, opens: [0, 2],
  ways: ways([155, 185, 215, 245, 305], [0, 1], [1, 0]),
  meadows: [pts(50, 325, 175, 325, 190, 400, 218, 425, 222, 500, 170, 535, 60, 525, 40, 430)],
  nights: [n([4, 0], 14, 'clear'), n([5, 0], 17, 'clear'), n([5, 1], 21, 'clear')],
};
const FIRST_LIGHT: RunCoast = {
  // The one lane has a gate of rock at each end, too far apart for one light to keep both.
  chart: {
    ...firstLight, blurb: 'One lane, and rock on both sides of it.',
    reefs: [
      { x: 434, y: 651, r: 19 }, { x: 453, y: 689, r: 33 }, { x: 513, y: 632, r: 27 }, { x: 532, y: 672, r: 23 },
      { x: 417, y: 489, r: 14 }, { x: 428, y: 462, r: 22 }, { x: 690, y: 503, r: 19 }, { x: 1055, y: 467, r: 19 },
      { x: 1075, y: 581, r: 17 }, { x: 1094, y: 605, r: 13 },
    ],
  },
  opens: [0],
  ways: ways([25, 115, 165, 205, 325, 355], [0]),
  meadows: [pts(1290, 470, 1420, 470, 1470, 520, 1500, 640, 1400, 640, 1310, 570)],
  nights: [n([4], 13, 'clear'), n([5], 15, 'clear'), n([6], 22, 'clear')],
};
const YELLOW_FIELDS: RunCoast = {
  // Three lanes, and only near these two bearings does the water threaten all of them.
  chart: { ...yellowFields, blurb: 'Plant for the coasts ahead, or be safe tonight.' }, opens: [0, 1, 2],
  ways: ways([140, 280], [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]),
  meadows: [],
  nights: [n([6, 0, 0], 19, 'clear'), n([4, 4, 0], 24, 'clear', 0.25), n([4, 3, 4], 29, 'clear', 0.3)],
};
const WATCH_ISLAND: RunCoast = {
  // The endless watch has shoals still to come. Three nights must begin with theirs, and near the lanes.
  chart: {
    ...longWatch, blurb: 'One island, and ships from every side.',
    // No run sails the fourth lane, so its name would only promise ships that never come.
    labels: longWatch.labels.filter((l) => l.text !== 'Northerly'),
    reefs: [
      { x: 412, y: 676, r: 24 }, { x: 446, y: 699, r: 14 }, { x: 622, y: 713, r: 18 }, { x: 321, y: 512, r: 20 },
      { x: 289, y: 496, r: 12 }, { x: 386, y: 498, r: 18 }, { x: 598, y: 633, r: 13 }, { x: 712, y: 690, r: 14 },
      { x: 1278, y: 626, r: 20 }, { x: 1281, y: 529, r: 24 }, { x: 1227, y: 557, r: 20 }, { x: 1193, y: 536, r: 12 },
      { x: 1114, y: 702, r: 20 }, { x: 1145, y: 725, r: 14 }, { x: 1059, y: 631, r: 16 }, { x: 940, y: 721, r: 18 },
      { x: 801, y: 736, r: 16 }, { x: 849, y: 796, r: 15 }, { x: 502, y: 322, r: 20 }, { x: 530, y: 340, r: 12 },
      { x: 522, y: 514, r: 14 },
    ],
  },
  opens: [0, 1, 2],
  // Southward, the water carries ships out between the islands and off the chart.
  ways: [
    ...ways([17, 35, 60], [0, 1, 2]), ...ways([17, 42], [0, 2, 1]),
    ...ways([318, 17, 42], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]),
  ],
  meadows: [pts(850, 405, 960, 390, 985, 470, 935, 520, 900, 480, 850, 445)],
  nights: [n([6, 0, 0], 19, 'clear'), n([4, 4, 0], 28, 'clear', 0.25), n([3, 3, 5], 36, 'clear', 0.3)],
};
const BLIND_SIDE: RunCoast = {
  chart: blindSide, opens: [0],
  ways: ways([75, 110, 150, 218, 265, 300, 330], [0]),
  meadows: [pts(45, 685, 170, 680, 178, 760, 190, 842, 60, 846, 40, 760)],
  nights: [n([7], 22, 'clear'), n([9], 25, 'gale', 0.25, 0.15), n([12], 38, 'fog', 0.25)],
};
const HAAR: RunCoast = {
  chart: {
    ...haar,
    // Rock north of West Sound too, or that lane would be safe whenever the other two were not.
    reefs: [...haar.reefs, { x: 344, y: 574, r: 16 }, { x: 318, y: 566, r: 10 }, { x: 610, y: 592, r: 16 }],
  },
  opens: [0, 1, 2],
  ways: ways([107, 134, 311], [0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1]),
  meadows: [pts(850, 415, 890, 402, 1000, 352, 1050, 362, 1062, 395, 1030, 425, 960, 432, 880, 445)],
  // The lane that opens last is the busiest.
  nights: [n([7, 0, 0], 22, 'clear'), n([4, 5, 0], 26, 'fog', 0.25, 0.15), n([4, 3, 5], 43, 'fog', 0.25)],
};
const EQUINOX: RunCoast = {
  chart: equinox, opens: [0, 0],
  ways: ways([146, 170, 205, 240, 275], [0, 1]),
  meadows: [pts(110, 380, 262, 385, 255, 470, 262, 505, 120, 505)],
  nights: [n([5, 4], 22, 'gale'), n([6, 5], 26, 'fog', 0.2), n([8, 7], 51, 'fog', 0.3, 0.1)],
};
/** Leg by leg, the coasts the way may lead to. Each is made for its own leg. */
export const RUN_LEGS: readonly (readonly RunCoast[])[] = [
  [TWO_CLOCKS, FIRST_LIGHT], [YELLOW_FIELDS, WATCH_ISLAND], [BLIND_SIDE, HAAR], [EQUINOX],
];
/** The chart and plan a leg was drawn from. */
export function planOf(coast: string): RunCoast {
  const c = RUN_LEGS.flat().find((x) => x.chart.id === coast);
  if (!c) throw new Error(`No run calls at ${coast}`);
  return c;
}

/** One leg as chance has settled it. Plain data, kept with the run, so nothing is ever drawn twice. */
export interface Leg {
  /** The coast it is sailed on. */
  readonly coast: string;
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
    const tally: Record<ShipKind, number> = { sloop: 0, packet: 0, freighter: 0 };
    for (let i = 0; i < count; i++) {
      const roll = r();
      tally[roll < plan.freighters ? 'freighter' : roll < plan.freighters + plan.packets ? 'packet' : 'sloop']++;
    }
    return (['sloop', 'packet', 'freighter'] as const).filter((k) => tally[k] > 0).map((k) => sail(lane, k, tally[k]));
  });
}

/**
 * Where each road calls. Two roads that part never lead to the same stop, every stop is somewhere on
 * the way, and the last is one that only one road has passed.
 */
function drawStops(r: () => number): (StopId | null)[][] {
  const bag = [...STOP_IDS];
  const [twice, a, b] = Array.from({ length: 3 }, () => bag.splice(Math.floor(r() * bag.length), 1)[0]!) as [StopId, StopId, StopId];
  const either = (x: StopId, y: StopId): StopId[] => (r() < 0.5 ? [x, y] : [y, x]);
  return [[null, null], either(twice, a), either(twice, b), either(a, b).slice(1)];
}

/** Settle everything chance decides about a run, before it sets out: leg by leg, every coast it might sail to. */
export function drawWays(r: () => number): Leg[][] {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const stops = drawStops(r);
  return RUN_LEGS.map((coasts, leg) => coasts.map((c, i) => {
    const way = pick(c.ways);
    let tide = NaN;
    return {
      coast: c.chart.id,
      stop: stops[leg]![i]!,
      seed: Math.floor(r() * 2 ** 31),
      lanes: way.lanes,
      nights: c.nights.map((plan) => {
        tide = pick(way.tides.filter((t) => t !== tide));
        return night(tide + (r() * 2 - 1) * RUN.swing, plan.currentSpeed, plan.weather, ...traffic(plan, r));
      }),
    };
  }));
}

const TOOLS: readonly Unlock[] = ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'];

/**
 * The chart for one leg of a run. Its id is its own, so nothing kept for the campaign coast,
 * a save or a picture, is ever taken for it.
 */
export function runCoast(
  leg: Leg, index: number, startOil: number, sent: readonly number[], brought: Omit<RunTerms, 'leg' | 'from'>,
): MapDef {
  const c = planOf(leg.coast);
  const { name, blurb, land, ridges, meadows, reefs, harbour, lanes, labels, steadyLamps } = c.chart;
  return {
    id: `run-${leg.coast}`, name, blurb, land, ridges, reefs, harbour, labels, steadyLamps,
    meadows: [...meadows, ...c.meadows],
    lanes: leg.lanes.map((lane, i) => ({ ...lanes[lane]!, opens: c.opens[i]! })),
    nights: leg.nights,
    startOil, sent, stipend: RUN.stipend + RUN.ease.dawn, lives: RUN.lanterns, unlocks: TOOLS, hints: [],
    rules: {
      pay: RUN.pay, bonus: RUN.ease.ship, handOil: RUN.handOil, cost: { ...RULES.cost, ...RUN.cost },
      field: { ...RULES.field, yields: RUN.field.here.first, neighbour: 0, full: RUN.field.full, beyond: RUN.field.here.rest, sells: false },
    },
    run: { leg: index, from: leg.coast, ...brought },
  };
}
