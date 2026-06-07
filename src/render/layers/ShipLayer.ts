import { Container } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import type { Transform } from '../transform';

/**
 * Draws ships (world-space). Empty in Phase 0 — ships and steering arrive in
 * a later phase.
 */
export class ShipLayer {
  readonly container = new Container({ label: 'ShipLayer' });

  draw(_state: Readonly<GameState>, _t: Transform): void {
    // Phase 1+: draw ships.
  }
}
