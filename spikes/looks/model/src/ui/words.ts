// Everything the UI says that depends on the state of play. No DOM: testable headless.
import type { BuildKind, LensKind, NightDef, ShipKind, Weather } from '../game/types';
import type { Forecast } from '../game/forecast';
import type { Quote } from '../game/build';
import type { NightReport, Session } from '../game/session';
import { REFUSAL_TEXT } from '../game/build';
import { seaOf } from '../game/night';
import { TAU } from '../game/tuning';

export const BUILD_ORDER: readonly BuildKind[] = ['lamp', 'mirror', 'buoy', 'field'];
export const BUILD_NAME: Readonly<Record<BuildKind, string>> = {
  lamp: 'Lighthouse', mirror: 'Mirror', buoy: 'Bell buoy', field: 'Colza field',
};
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

export function tideText(def: NightDef): string {
  const sea = seaOf(def);
  const v = Math.hypot(sea.currentX, sea.currentY);
  if (v < 1) return 'Slack tide';
  const strength = v < 11 ? 'gentle' : v < 17 ? 'steady' : v < 23 ? 'strong' : 'fierce';
  return `Tide runs ${compass(def.currentDir)}, ${strength}`;
}

export const WEATHER_TEXT: Readonly<Record<Weather, string>> = {
  clear: 'Clear air',
  fog: 'Fog, beams fall short',
  gale: 'Gale, driving the tide',
};

/** Ships in trouble as a whole number: a faint risk still counts as one ship. */
export const inTrouble = (f: Forecast): number => (f.trouble < 0.02 ? 0 : Math.max(1, Math.round(f.trouble)));

const FAINT = 'One ship may need your hand';
export function forecastText(f: Forecast): string {
  const n = inTrouble(f);
  if (n === 0) return 'The coast can hold tonight';
  if (f.trouble < 0.5) return FAINT;
  return `${n} of ${plural(f.ships, 'ship')} in trouble without you`;
}

/** What building the ghost would do to tonight. */
export function rehearsalText(after: Forecast, before: Forecast): string {
  const n = inTrouble(after);
  const was = inTrouble(before);
  if (n === 0) return 'Leaves no ship in trouble';
  if (after.trouble < 0.5) return FAINT;
  return n > was ? `Puts ${n} in trouble, up from ${was}` : `Leaves ${n} in trouble`;
}

/** Share of a lane's ships, in the same steps as the chart prints it. */
export const shareText = (share: number): string => `${Math.max(5, Math.round(share * 20) * 5)}%`;

export const UNLIT_SPOT = 'No lamp reaches this spot';

export function burnText(need: number, oil: number, lamps: number): string {
  if (lamps === 0) return 'No lamps to feed';
  if (need > oil) return `The lamps need ${need} oil, so some will stay dark`;
  return `The lamps will burn ${need} oil`;
}

export function quoteText(q: Quote): string {
  if (q.refusal === 'oil') return `${REFUSAL_TEXT.oil}, this costs ${q.cost}`;
  if (q.refusal) return REFUSAL_TEXT[q.refusal];
  return `${q.cost} oil${q.jetty ? ' with a jetty' : q.newTrack > 0 ? ' with track' : ''}`;
}

export const nightText = (s: Readonly<Session>): string =>
  s.map.endless ? `Night ${s.nightIndex + 1}` : `Night ${s.nightIndex + 1} of ${s.map.nights.length}`;

/** `lives` is how many lanterns are left after the night. */
export function dawnText(r: NightReport, relit: boolean, lives: number): string {
  if (r.lost > 0) {
    const left = lives === 1 ? 'Only one lantern still burns.' : `${lives} lanterns still burn.`;
    return r.lost === 1 ? `One ship foundered and put out a lantern. ${left} The wreck is marked on the chart.`
      : `${r.lost} ships foundered, and each put out a lantern. ${left} The wrecks are marked on the chart.`;
  }
  const also = relit ? ' A lantern is lit again.' : '';
  if (r.scraped > 0) {
    return `Nobody was lost. ${r.scraped === 1 ? 'One ship was pulled' : `${r.scraped} ships were pulled`} off the rocks and paid half.`;
  }
  if (r.held < 0.5) return `The coast kept itself while you watched.${also}`;
  return `Every ship came in clean, with ${plural(Math.max(1, Math.round(r.held)), 'second')} of your hand.${also}`;
}

export const SHIP_ORDER: readonly ShipKind[] = ['sloop', 'packet', 'freighter'];
export function convoy(def: NightDef): readonly { kind: ShipKind; count: number }[] {
  return SHIP_ORDER
    .map((kind) => ({ kind, count: def.ships.reduce((n, c) => n + (c.kind === kind ? c.count : 0), 0) }))
    .filter((c) => c.count > 0);
}
