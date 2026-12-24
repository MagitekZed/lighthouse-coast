// What a run asks of the keeper that the campaign never did, or has not taught them yet: each said
// once, when it first matters.
import type { Progress, View } from '../app/view';
import type { Session } from '../game/session';
import type { HintDef } from '../game/types';
import { RUN_COASTS } from '../game/maps/run';
import { RUN } from '../game/tuning';
import { inWords, UNSAVED } from './words';

export interface RunNote extends HintDef {
  readonly id: string;
  due(s: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): boolean;
}
/** Seconds a note must have been in sight to count as read. */
export const READING = 4;

/** Seconds for which a new coast says its name. */
const LANDFALL = 2.6;
/** And then for its card to be gone: see `.landfall` in ui.css. */
const FADE = 0.4;
export const landing = (s: Readonly<Session>, view: Readonly<View>, until = LANDFALL): boolean => Boolean(s.map.run) && s.phase === 'day'
  && s.nightIndex === 0 && s.buildings.length === 0 && s.clock < until && !view.tool && !view.paused;

const last = (s: Readonly<Session>): boolean => s.nightIndex === s.map.nights.length - 1;
/** There is nowhere to sail to from the last coast. */
const moving = (s: Readonly<Session>, view: Readonly<View>): boolean => s.map.run!.leg < (view.run?.route.length ?? 0) - 1;
const { here, left } = RUN.field;
const kept = (progress: Readonly<Progress>, ...coasts: string[]): boolean => coasts.some((id) => progress.marks[id]?.kept);

/** The first that is due is the one shown. */
export const RUN_NOTES: readonly RunNote[] = [
  { id: 'unsaved', night: 0, when: 'day', text: UNSAVED, due: (_s, view) => view.unsaved },
  {
    id: 'mirror', night: 0, when: 'day',
    text: 'A mirror throws on any light that strikes it, the way you point it. Use it to reach water that high ground hides.',
    due: (_s, view, progress) => view.tool === 'mirror' && !kept(progress, 'blind-side'),
  },
  {
    id: 'buoy', night: 0, when: 'day',
    text: 'Ships near a bell buoy keep their course by ear, even in fog. It burns no oil and needs no track.',
    due: (_s, view, progress) => view.tool === 'buoy' && !kept(progress, 'haar'),
  },
  {
    id: 'fields', night: 0, when: 'day',
    text: `A field gives ${here.first} oil every dawn while you are here, and ${left.first} after you sail on, until the watch ends. The sooner it is planted, the more it brings.`,
    due: (s, view) => view.tool === 'field' && moving(s, view) && s.buildings.filter((b) => b.kind === 'field').length < RUN.field.full,
  },
  {
    id: 'late', night: 0, when: 'day', text: 'The watch ends on this coast. A field planted here will not earn back its price.',
    due: (s, view) => view.tool === 'field' && !moving(s, view),
  },
  {
    id: 'carry', night: 0, when: 'day',
    text: `Tonight is the last night here. All that the dawn brings sails on with you, but only ${RUN.carry} of the oil you keep back.`,
    due: (s, view) => last(s) && moving(s, view) && s.oil > RUN.carry,
  },
  {
    id: 'end', night: 0, when: 'day', text: 'Tonight ends the watch. Oil left over is worth nothing after it.',
    due: (s, view) => last(s) && !moving(s, view),
  },
  {
    id: 'behind', night: 0, when: 'day',
    text: `You keep this coast for ${inWords(RUN_COASTS[0]!.nights.length).toLowerCase()} nights. Whatever you build stays here when you sail on.`,
    due: (s) => s.nightIndex === 0 && s.buildings.length === 0,
  },
];

export function runNote(s: Readonly<Session>, view: Readonly<View>, progress: Readonly<Progress>): RunNote | null {
  if (!s.map.run || landing(s, view, LANDFALL + FADE) || !['day', 'dusk', 'night'].includes(s.phase)) return null;
  // By night there is only one thing that cannot wait.
  return RUN_NOTES.find((n) => (s.phase === 'day' || n.id === 'unsaved') && !progress.told.includes(n.id) && n.due(s, view, progress)) ?? null;
}
