// The coasts of a Long Watch: campaign charts, sailed under a run's own rules. Everything that
// decides how hard a leg is stands in RUN_COASTS; oil and commission are in tuning.ts (RUN).
import type { Convoy, MapDef, NightDef, Polygon, ShipKind, Unlock, Weather } from '../types';
import { RUN } from '../tuning';
import { RULES } from '../rules';
import { night, pts, sail } from './draw';
import { blindSide } from './blindSide';
import { equinox } from './equinox';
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
   * nights running. Not every bearing will do: some hold ships clear of all rock, and some carry a
   * lost one off the chart (run.test.ts looks).
   */
  readonly tides: readonly number[];
}
interface RunCoast {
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

/** In sailing order: leg 1 first. */
export const RUN_COASTS: readonly RunCoast[] = [
  {
    chart: twoClocks, opens: [0, 2],
    ways: ways([155, 185, 215, 245, 305], [0, 1], [1, 0]),
    meadows: [pts(50, 325, 175, 325, 190, 400, 218, 425, 222, 500, 170, 535, 60, 525, 40, 430)],
    nights: [n([4, 0], 14, 'clear'), n([5, 0], 17, 'clear'), n([5, 1], 21, 'clear')],
  },
  {
    // Three lanes, and only near these two bearings does the water threaten all of them.
    chart: { ...yellowFields, blurb: 'Plant for the coasts ahead, or be safe tonight.' }, opens: [0, 1, 2],
    ways: ways([140, 280], [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]),
    meadows: [],
    nights: [n([6, 0, 0], 19, 'clear'), n([4, 4, 0], 24, 'clear', 0.25), n([4, 3, 4], 29, 'clear', 0.3)],
  },
  {
    chart: blindSide, opens: [0],
    ways: ways([75, 110, 150, 225, 265, 300, 330], [0]),
    meadows: [pts(45, 685, 170, 680, 178, 760, 190, 842, 60, 846, 40, 760)],
    nights: [n([7], 22, 'clear'), n([9], 25, 'gale', 0.25, 0.15), n([12], 35, 'fog', 0.25)],
  },
  {
    chart: equinox, opens: [0, 0],
    ways: ways([140, 170, 205, 240, 275], [0, 1]),
    meadows: [pts(110, 380, 262, 385, 255, 470, 262, 505, 120, 505)],
    nights: [n([5, 4], 16, 'gale'), n([6, 5], 20, 'fog', 0.2), n([8, 7], 44, 'fog', 0.3, 0.1)],
  },
];

/** One leg as chance has settled it. Plain data, kept with the run, so nothing is ever drawn twice. */
export interface Leg {
  /** The campaign coast it is sailed on. */
  readonly coast: string;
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

/** Settle everything chance decides about a run, before it sets out. */
export function drawRoute(r: () => number): Leg[] {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  return RUN_COASTS.map((c) => {
    const way = pick(c.ways);
    let tide = NaN;
    return {
      coast: c.chart.id,
      seed: Math.floor(r() * 2 ** 31),
      lanes: way.lanes,
      nights: c.nights.map((plan) => {
        tide = pick(way.tides.filter((t) => t !== tide));
        return night(tide + (r() * 2 - 1) * RUN.swing, plan.currentSpeed, plan.weather, ...traffic(plan, r));
      }),
    };
  });
}

const TOOLS: readonly Unlock[] = ['lamp', 'twin', 'long', 'mirror', 'buoy', 'field'];

/**
 * The chart for one leg of a run. Its id is its own, so nothing kept for the campaign coast,
 * a save or a picture, is ever taken for it.
 */
export function runCoast(
  leg: Leg, index: number, startOil: number, sent: number, brought: Pick<NonNullable<MapDef['run']>, 'seed' | 'gifts'>,
): MapDef {
  const c = RUN_COASTS.find((x) => x.chart.id === leg.coast);
  if (!c) throw new Error(`No run calls at ${leg.coast}`);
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
