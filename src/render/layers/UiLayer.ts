import { Container } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import type { Transform } from '../transform';

/**
 * Top-most UI overlay (HUD, build cursor, focus indicators). Not affected by the
 * world transform in general. Empty in Phase 0.
 */
export class UiLayer {
  readonly container = new Container({ label: 'UiLayer' });

  draw(_state: Readonly<GameState>, _t: Transform): void {
    // Later phases: HUD / build cursor / focus readout.
  }
}
