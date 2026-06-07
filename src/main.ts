// Composition root: wires the game loop -> renderer.draw(state).
// This is the ONLY place where the simulation (src/game) and the renderer
// (src/render) meet. The loop owns simulation stepping; the renderer only draws.

import { createGameState, update } from './game/GameState';
import { createGameLoop } from './game/loop';
import { PixiRenderer } from './render/PixiRenderer';

async function bootstrap(): Promise<void> {
  const mount = document.getElementById('app');
  if (!mount) throw new Error('#app mount element not found');

  const state = createGameState();

  // Inspectable proof of the authoring -> occluder-edge-list pipeline.
  console.info(
    `[Lighthouse Coast] booted "${state.grid.cols}x${state.grid.rows}" grid; ` +
      `terrain polygons: ${state.terrain.length}; ` +
      `occluder edges: ${state.occluders.length}`,
  );

  const renderer = new PixiRenderer();
  await renderer.init(mount, state);

  const loop = createGameLoop(state, {
    update,
    draw: (s, dt) => renderer.draw(s, dt),
  });
  loop.start();
}

bootstrap().catch((err) => {
  console.error('[Lighthouse Coast] failed to start', err);
});
