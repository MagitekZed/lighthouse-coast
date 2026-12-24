// Composition root: the only place simulation, renderer, interface and sound meet.
import { Controller } from './app/controller';
import { CoastAudio } from './audio/CoastAudio';
import { PixiRenderer } from './render/PixiRenderer';
import { createUi } from './ui/ui';

async function boot(): Promise<void> {
  const chart = document.getElementById('chart')!;
  const furniture = document.getElementById('furniture')!;
  const controller = new Controller();
  const renderer = new PixiRenderer();
  await renderer.init(chart);
  const ui = createUi(furniture, controller.actions, (p) => renderer.toScreen(p));
  controller.start(chart, renderer, ui, new CoastAudio());
  if (import.meta.env.DEV) Object.assign(window, { coast: controller });
}

boot().catch((err: unknown) => {
  console.error(err);
  const note = document.createElement('p');
  note.className = 'boot-error';
  note.textContent =
    'The chart could not be drawn. Lighthouse Coast needs WebGL: turn on hardware acceleration in your browser settings, then reload.';
  document.body.append(note);
});
