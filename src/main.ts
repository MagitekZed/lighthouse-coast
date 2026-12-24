// Composition root: the only place simulation, renderer, interface and sound meet.
import { Controller } from './app/controller';
import { Dresser } from './app/dresser';
import { CoastAudio } from './audio/CoastAudio';
import { PixiRenderer } from './render/PixiRenderer';
import { FIRST_PRINT } from './themes/prints';
import { createUi } from './ui/ui';

const NO_WEBGL = 'The chart could not be drawn. Lighthouse Coast needs WebGL: turn on hardware acceleration in your browser settings, then reload.';
const NO_PRINT = 'Part of the game did not download. Check your connection, then reload.';
let trouble = NO_WEBGL;

async function boot(): Promise<void> {
  const chart = document.getElementById('chart')!;
  const furniture = document.getElementById('furniture')!;
  const controller = new Controller();
  const renderer = new PixiRenderer();
  await renderer.init(chart);
  const ui = createUi(furniture, controller.actions, (p) => renderer.toScreen(p));
  const dresser = new Dresser(renderer, ui);
  trouble = NO_PRINT;
  await dresser.wear(controller.view.print).catch((err: unknown) => {
    if (controller.view.print === FIRST_PRINT) throw err;
    // Its choice stays in the save, so the next visit tries it again.
    console.error(err);
    return dresser.wear(FIRST_PRINT);
  });
  controller.start(chart, renderer, ui, new CoastAudio(), dresser);
  // After the first frame, which hides every panel that is not wanted yet.
  requestAnimationFrame(() => {
    furniture.removeAttribute('inert');
    document.getElementById('loading')?.remove();
  });
  if (import.meta.env.DEV) Object.assign(window, { coast: controller });
}

boot().catch((err: unknown) => {
  console.error(err);
  document.getElementById('loading')?.remove();
  const note = document.createElement('p');
  note.className = 'boot-error';
  note.textContent = trouble;
  document.body.append(note);
});
