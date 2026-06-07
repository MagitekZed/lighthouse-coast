/**
 * Fixed-timestep accumulator. This OWNS simulation stepping (DESIGN.md / the
 * architecture boundary): the Pixi ticker must never advance the simulation.
 *
 * Each animation frame we accumulate real elapsed time and step update() in
 * fixed-size chunks, then draw the latest state once. A fixed step keeps the
 * simulation deterministic and headless-testable, independent of frame rate.
 */

/** Fixed simulation step: 60 Hz. */
export const FIXED_DT = 1 / 60;

/** Max accumulated time consumed per frame, to avoid spiral-of-death after a stall. */
const MAX_FRAME_TIME = 0.25;

export interface LoopCallbacks<TState> {
  /** Advance the simulation by exactly `dt` seconds (the fixed step). */
  update: (state: TState, dt: number) => void;
  /**
   * Draw the latest state. `alpha` in [0,1) is the fractional progress through the
   * next fixed step (leftover accumulator / FIXED_DT); the renderer lerps each
   * entity's prev->current sim state by it for smoothness between fixed steps.
   */
  draw: (state: TState, alpha: number) => void;
}

export interface GameLoop {
  start: () => void;
  stop: () => void;
}

/**
 * Create a requestAnimationFrame-driven loop with a fixed-step accumulator.
 * The simulation steps in FIXED_DT chunks; the renderer draws once per frame.
 */
export function createGameLoop<TState>(
  state: TState,
  cb: LoopCallbacks<TState>,
): GameLoop {
  let rafId: number | null = null;
  let lastTime = 0;
  let accumulator = 0;

  function frame(now: number): void {
    let frameTime = (now - lastTime) / 1000;
    lastTime = now;
    if (frameTime > MAX_FRAME_TIME) frameTime = MAX_FRAME_TIME;

    accumulator += frameTime;
    while (accumulator >= FIXED_DT) {
      cb.update(state, FIXED_DT);
      accumulator -= FIXED_DT;
    }

    // Fractional progress toward the next fixed step, for render interpolation.
    const alpha = accumulator / FIXED_DT;
    cb.draw(state, alpha);
    rafId = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (rafId !== null) return;
      lastTime = performance.now();
      accumulator = 0;
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
  };
}
