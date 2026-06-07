import { Container } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import type { Transform } from '../transform';

/**
 * Draws the swept shadows terrain casts from each light (the pretty shadow only;
 * the authoritative lit-test lives in src/game/). Empty in Phase 0.
 */
export class ShadowLayer {
  readonly container = new Container({ label: 'ShadowLayer' });

  draw(_state: Readonly<GameState>, _t: Transform): void {
    // Phase 1+: project occluder silhouettes away from each light.
  }
}
