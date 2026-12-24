# CLAUDE.md: Lighthouse Coast (build doc)

> Build and architecture rules. For *what the game is and why*, read `DESIGN.md`.
> Every balance number lives in `src/game/tuning.ts`.

## Stack
TypeScript (strict) + Vite, PixiJS v8 (WebGL only), DOM + CSS for the interface, WebAudio for
sound, Vitest, ESLint. No game framework. The only asset is one font (Alegreya Sans, via npm).

## The architecture boundary (inviolable, enforced by ESLint)
- `src/game/**` is the simulation. It never imports Pixi, touches the DOM or audio, or imports
  anything outside `src/game/`. It must run headless.
- `src/render/**` is the only place that imports `pixi.js`.
- Renderer, UI and audio **read** `Session` and `View` and never change them. The UI asks for
  things through `Actions`. Only `src/app/controller.ts` writes to the session.
- `src/game/light.ts` decides what is lit. The renderer draws the same emitters against the same
  occluders; if the picture disagrees, the rule wins. Never read pixels back to decide anything.
- The simulation steps at a fixed 1/60 s (`DT`), driven by the controller, never by Pixi.

## Layout
```
src/
  main.ts             composition root
  app/                controller (input, clock, commands), save, attract, view (module contracts)
  game/               the simulation
    tuning.ts         every number            types.ts     shared types
    world.ts          map -> geometry         geometry.ts  polygons, line of sight
    light.ts          what is lit             ships.ts     how a ship sails, drifts, grounds
    night.ts          one night               forecast.ts  the chart's verdict on tonight
    build.ts          placement and prices    session.ts   day, dusk, night, dawn; economy
    endless.ts        The Long Watch          maps/        one file per coast
  render/             the chart: shaders, beams, symbols, day and night marks
  ui/                 chart furniture: HUD, cards, reports, menus
  audio/              the coast plays itself
tools/                solver, planner, map previews
dev/                  render.html and ui.html harnesses (dev server only)
spikes/               the original prototypes, kept for history; not built
```

## Commands
| Command | |
|---|---|
| `npm run dev` | Dev server on :5173. `window.coast` is the controller; `coast.advance(10)` skips 10 s |
| `npm run build` | Typecheck, then build to `dist` |
| `npm run typecheck` / `lint` / `test` | Run all three before committing |
| `npm run solve <coast> [runs]` | Bots play a coast start to finish and check the shipping gates |
| `npx vite-node tools/preview.ts <dir> [coast]` | PNG previews of the maps |

## Rules of thumb
- **Changed a number, a rule or a map? Run the solver** on every coast it touches (they can run
  side by side). A strong build and a light build flown by hand must both be able to win.
- The forecast must run the real ship rule. Never give it a shortcut the night does not take.
- World space is 1600 x 1000, y down. Buildings snap to 40u cells; everything else is continuous.
- Coastlines are authored coarse and roughened at load, so collision, shadow and picture share
  one shape.
- Keep to about 10 lamps and 18 ships.
- Comments explain a non-obvious *why*, briefly.
