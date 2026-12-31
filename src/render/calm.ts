// Flat water as it is shown: by night exactly where the rule has it, by day where it lies tonight, with whatever is in
// hand. After the last ship is home it goes by itself to where it will lie tomorrow.
import type { View } from '../app/view';
import { elsewhere, liesAt, tomorrow } from '../game/flat';
import type { Session } from '../game/session';
import { FLAT } from '../game/tuning';
import type { Vec2 } from '../game/types';
import type { World } from '../game/world';
import { standing } from './plan';

/** Where it is, or is bound for. */
function goal(s: Readonly<Session>, view: Readonly<View>): Vec2 | null {
  const { flat } = s.rules;
  if (flat === 'none') return null;
  if (s.phase === 'day') return liesAt(s.world, standing(s, view), flat);
  if (s.phase === 'dawn' || s.phase === 'won') return liesAt(s.world, tomorrow(s.buildings), flat);
  return s.night?.flat ?? null;
}

export class Calm {
  /** Its middle, how wide it is, and how much of it there is, 0..1. */
  readonly now = new Float32Array(4);
  /** The same of the place worth marking by day: see `wouldLie`. */
  readonly other = new Float32Array(4);
  private world: World | null = null;

  update(s: Readonly<Session>, view: Readonly<View>, run: number, still: boolean): void {
    const to = goal(s, view);
    const { now, other } = this;
    const fresh = s.world.map !== this.world?.map;
    this.world = s.world;
    const there = s.phase === 'day' ? wouldLie(s, view) : null;
    if (there) other.set([there.x, there.y, FLAT.radius]);
    const more = there ? 1 : 0;
    other[3] = fresh || still ? more : other[3]! + (more - other[3]!) * (1 - Math.exp(-run * 9));
    if (other[3] < 0.01) other[3] = 0;
    if (!to) {
      now[3] = fresh || still ? 0 : Math.max(0, now[3]! - run * 2);
      return;
    }
    // By night the rule says where it is, to the inch.
    const k = fresh || still || now[3] === 0 || s.phase === 'night' ? 1 : 1 - Math.exp(-run * (s.phase === 'dusk' ? 5 : 2.4));
    now[0]! += (to.x - now[0]!) * k;
    now[1]! += (to.y - now[1]!) * k;
    now[2] = FLAT.radius;
    now[3] = fresh || still ? 1 : Math.min(1, now[3]! + run * 2);
  }
}

/** The place worth marking by day: where it would lie by the lamp in hand, or with the one selected put out or lit. Null where it lies there tonight. */
export function wouldLie(s: Readonly<Session>, view: Readonly<View>): Vec2 | null {
  if (s.rules.flat === 'none') return null;
  const all = standing(s, view);
  const it = all.find((b) => b.id === (view.ghost ? s.nextId : view.selected));
  return (it && elsewhere(s.world, all, it, s.rules.flat)?.at) ?? null;
}
