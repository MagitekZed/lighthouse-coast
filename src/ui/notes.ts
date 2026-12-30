// What a run asks of the keeper that the campaign never did, or has not taught them yet, and what the
// campaign has to say of uncharted water: each said once, when it first matters.
import { LANDFALL, type Progress, type View } from '../app/view';
import type { Session } from '../game/session';
import type { Building, HintDef, Vec2 } from '../game/types';
import { laneAt } from '../game/world';
import { RUN_LEGS } from '../game/maps/run';
import { CREW, GIFT, RUN } from '../game/tuning';
import { TWIST_IDS, TWISTS } from '../game/twists';
import { inWords, UNSAVED, UNSAVED_CHALLENGE } from './words';

export interface Note extends HintDef {
  readonly id: string;
  /** Goes before what the coast itself has to say, and points there. */
  readonly first?: (s: Readonly<Session>) => Vec2;
  /** False where it speaks of the lamp in hand or of its card, and so not from the harbour. */
  readonly pin?: false;
  due(s: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): boolean;
}
/** Seconds a note must have been in sight to count as read. */
export const READING = 4;

export const landing = (s: Readonly<Session>, view: Readonly<View>, until = LANDFALL.said): boolean => Boolean(s.map.run) && s.phase === 'day'
  && s.nightIndex === 0 && s.buildings.length === 0 && s.clock < until && !view.tool && !view.paused;

const last = (s: Readonly<Session>): boolean => s.nightIndex === s.map.nights.length - 1;
/** There is nowhere to sail to from the last coast. */
const moving = (s: Readonly<Session>): boolean => s.map.run!.leg < RUN_LEGS.length - 1;
const { here, left } = RUN.field;
const kept = (progress: Readonly<Progress>, ...coasts: string[]): boolean => coasts.some((id) => progress.marks[id]?.kept);

const lamps = (s: Readonly<Session>): number => s.buildings.filter((b) => b.kind === 'lamp').length;
const chosen = (s: Readonly<Session>, view: Readonly<View>): Building | undefined => s.buildings.find((b) => b.id === view.selected);

/** Two channels closer than this are the same water. */
const SHARED = 60;
/** In the middle of the first channel that is uncharted tonight, leaving out what it shares with one that is charted. */
const channel = (s: Readonly<Session>): Vec2 => {
  const { uncharted } = s.forecast;
  const lane = s.world.lanes[uncharted[0]!]!;
  const charted = s.world.lanes.filter((l, i) => !uncharted.includes(i) && l.opens <= s.nightIndex).flatMap((l) => l.points.filter((_, i) => i % 6 === 0));
  const own = charted.length > 0 ? lane.points.filter((p, i) => i % 6 === 0 && charted.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > SHARED)) : [];
  return own[own.length >> 1] ?? laneAt(lane, lane.length / 2);
};

/** The first that is due is the one shown: what is in hand comes before what can wait, and what is true all day comes last. */
export const RUN_NOTES: readonly Note[] = [
  { id: 'unsaved', night: 0, when: 'day', text: UNSAVED, due: (_s, view) => view.unsaved },
  {
    id: 'lash', night: 0, when: 'night', pin: false,
    text: 'To tie this lamp where it points, press the right button, L, or a second finger while you hold it. It stays tied until dawn, or until you take it again.',
    // It stays due once the first hold is over, or a quick hand would never have time to read it.
    due: (s) => s.rules.lash && (s.night?.held ?? 0) > 0,
  },
  {
    id: 'two', night: 0, when: 'night', pin: false,
    text: `Let go while your light is on a ship, and the lamp stays on it for ${GIFT.linger} seconds, as far as it reaches by itself. The ring round the ship runs down as they pass. Your hand is free for another.`,
    due: (s) => s.rules.linger > 0 && (s.night?.held ?? 0) > 0,
  },
  {
    id: 'counter', night: 0, when: 'day', pin: false,
    text: 'Choose on this card which way round the lighthouse turns. A beam that sweeps to meet a ship comes round to it sooner.',
    due: (s, view) => s.rules.counterTurn && chosen(s, view)?.kind === 'lamp',
  },
  {
    id: 'pair', night: 0, when: 'day',
    text: 'Two lighthouses that face exactly opposite ways at nightfall are a matched pair, and each reaches a third further for as long as both burn.',
    due: (s, view) => s.rules.pairReach > 1 && view.tool === 'lamp',
  },
  {
    id: 'beside', night: 0, when: 'day',
    text: 'A lighthouse that touches a field, even at a corner, burns no oil, by itself or in your hand.',
    due: (s, view) => s.rules.fieldLights && (view.tool === 'lamp' || view.tool === 'field'),
  },
  {
    id: 'mirror', night: 0, when: 'day',
    text: 'A mirror throws on any light that strikes it, the way you point it. Use it to reach water that high ground hides.',
    due: (_s, view, progress) => view.tool === 'mirror' && !kept(progress, 'blind-side'),
  },
  {
    id: 'buoy', night: 0, when: 'day',
    text: 'Ships near a bell buoy keep their course by ear, even in fog. It needs no oil and no track, but it can only lie in shallow water: near a shore, or on a sandbank.',
    due: (_s, view, progress) => view.tool === 'buoy' && !kept(progress, 'haar'),
  },
  {
    id: 'fields', night: 0, when: 'day',
    text: `A field gives ${here.first} oil every dawn while you are here, and ${left.first} after you sail on, until the watch ends. The sooner it is planted, the more it brings.`,
    // Whoever has growers has left three already.
    due: (s, view) => view.tool === 'field' && moving(s) && !s.map.run!.crew.includes('growers') && s.buildings.filter((b) => b.kind === 'field').length < RUN.field.full,
  },
  {
    id: 'late', night: 0, when: 'day', text: 'The watch ends on this coast. A field planted here will not earn back its price.',
    due: (s, view) => view.tool === 'field' && !moving(s),
  },
  {
    id: 'great', night: 0, when: 'day',
    text: 'Now you may keep one lighthouse, and its beam crosses the whole chart. High ground still stops it, so stand it where it sees the most water.',
    due: (s) => s.rules.greatLight && lamps(s) === 0,
  },
  {
    id: 'unsailed', night: 0, when: 'day', first: channel,
    text: 'No channel here is charted until ships have sailed it once, so no marks show where they will strike. A ship that loses the light drifts with the tide: look for the rocks that lie that way.',
    due: (s) => s.rules.uncharted === 'unsailed' && s.forecast.uncharted.length > 0,
  },
  // Each rule is new the first time, so each is told once.
  ...TWIST_IDS.map((id): Note => ({
    id: `twist-${id}`, night: 0, when: 'day', text: `${TWISTS[id].name} on this coast. ${TWISTS[id].text}`,
    due: (s) => s.map.run!.twist === id,
  })),
  {
    id: 'parts', night: 0, when: 'day', pin: false,
    text: 'Tonight changes part-way through. Under the forecast the night lies in parts: press one, and the chart shows how ships fare in that part alone.',
    // Where nothing is charted yet it can wait for a night on which it is true.
    due: (s) => s.forecast.parts.length > 0 && s.forecast.ships > 0,
  },
  {
    id: 'parts-blind', night: 0, when: 'day', pin: false,
    text: 'Tonight changes part-way through. The panel shows the night in parts: press one to read what holds in it.',
    due: (s) => s.forecast.parts.length > 0 && s.rules.uncharted === 'all',
  },
  {
    id: 'carry', night: 0, when: 'day',
    text: `This is your last night on this coast. You take everything you earn tonight to the next one, but only ${RUN.carry} of your unspent oil. Anything over that is lost.`,
    due: (s) => last(s) && moving(s) && s.oil > RUN.carry,
  },
  {
    id: 'end', night: 0, when: 'day', text: 'Tonight ends the watch. Oil left over is worth nothing after it.',
    due: (s) => last(s) && !moving(s),
  },
  {
    id: 'behind', night: 0, when: 'day',
    text: `You keep this coast for ${inWords(RUN_LEGS[0]![0]!.nights.length).toLowerCase()} nights. Whatever you build stays here when you sail on.`,
    due: (s) => s.nightIndex === 0 && (s.buildings.length === 0 || s.rules.greatLight),
  },
  {
    id: 'crew', night: 0, when: 'day',
    text: `The crew learn from what stands when you leave: ${CREW.lamp} lighthouses, ${CREW.mirror} mirrors, ${CREW.buoy} bell buoys or ${CREW.field} fields each teach them a trade for the rest of the watch.`,
    // With the great light there will never be three lighthouses.
    due: (s) => s.nightIndex === 1 && moving(s) && s.map.run!.crew.length === 0 && !s.rules.greatLight,
  },
  {
    id: 'blind', night: 0, when: 'day',
    text: 'No marks will show where ships strike. A ship that loses the light drifts with the tide, so look for the rocks that lie that way.',
    due: (s) => s.rules.uncharted === 'all',
  },
  {
    id: 'horn', night: 0, when: 'day',
    text: 'Once every turn the harbour sounds its horn, and the ships inside the ring round it know their course again.',
    due: (s) => s.rules.horn > 0,
  },
];

export const builtToday = (s: Readonly<Session>): boolean => s.buildings.some((b) => b.builtOn === s.nightIndex);

const NEW_WATER = {
  night: 0, when: 'day',
  first: channel,
  // They give way to the hints of the coast once something has been built.
  due: (s) => s.phase === 'day' && s.rules.uncharted === 'new' && s.forecast.uncharted.length > 0 && !builtToday(s),
} satisfies Omit<Note, 'id' | 'text'>;
/** One after the other: both at once would be more than a phone has room for. */
export const WATER_NOTES: readonly Note[] = [
  { ...NEW_WATER, id: 'uncharted', text: 'This channel is uncharted: the chart cannot show where ships will strike until they have sailed it once.' },
  { ...NEW_WATER, id: 'drift', text: 'Ships that lose the light drift with the tide. Look for the rocks that lie that way.' },
];

/** The one thing a challenge has to say here: what it is was said before it began. */
const CHALLENGE_NOTE: Note = { id: 'unsaved-challenge', night: 0, when: 'day', text: UNSAVED_CHALLENGE, due: (_s, view) => view.unsaved };

export function noteOf(s: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): Note | null {
  if (s.map.dealt) return ['day', 'dusk', 'night'].includes(s.phase) && CHALLENGE_NOTE.due(s, view, progress) && !progress.told.includes(CHALLENGE_NOTE.id) ? CHALLENGE_NOTE : null;
  if (!s.map.run) return WATER_NOTES.find((n) => !progress.told.includes(n.id) && n.due(s, view, progress)) ?? null;
  // While a gift waits there is nothing else to be done.
  if (s.boons.length > 0 || landing(s, view, LANDFALL.gone) || !['day', 'dusk', 'night'].includes(s.phase)) return null;
  // What is said by day waits for the next one, but for the one thing that cannot.
  return RUN_NOTES.find((n) => ((s.phase === 'day') === (n.when === 'day') || n.id === 'unsaved') && !progress.told.includes(n.id) && n.due(s, view, progress)) ?? null;
}
