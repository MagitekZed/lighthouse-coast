import { Container } from 'pixi.js';
import type { GameState } from '../../game/GameState';
import type { Transform } from '../transform';

/**
 * The light layer. Lights composite ADDITIVELY (overlapping beams brighten),
 * so this container is created with blendMode 'add'. Empty in Phase 0 — the
 * abstraction exists now because the additive-compositing requirement is
 * load-bearing for the lighting identity (DESIGN.md) and must not be retrofitted.
 */
export class LightLayer {
  readonly container = new Container({ blendMode: 'add', label: 'LightLayer' });

  draw(_state: Readonly<GameState>, _t: Transform): void {
    // Phase 1: draw sweeping cones (double-ended beams) here.
  }
}
