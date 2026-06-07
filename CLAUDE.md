# CLAUDE.md — Lighthouse Coast (build doc)

> This doc is **build/architecture rules**. For *what the game is and why*, read
> `DESIGN.md` (the canonical design record). Where this doc states a rule as
> "inviolable", treat it as such — do not relax it without a deliberate decision.

## Project overview

Lighthouse Coast is a calm, minimalist, code-driven browser game: you are a
lighthouse keeper building and running a coast of sweeping lights to guide
self-pathing ships to port through darkness, fog, and terrain shadow. Everything
renders as primitives (lines, arcs, triangles, gradients); maps are coordinate
data, not images. The signature mechanic is time-domain lighting — cones
**sweep**, and terrain physically **occludes** light as a gameplay mechanic.
See `DESIGN.md` for the full design.

## Tech stack (locked)

- **Language/build:** TypeScript + Vite. Real app entry is `index.html` at root.
- **Renderer:** PixiJS v8 (2D WebGL). Pinned `pixi.js@^8` in `package.json`.
- **No game framework, no ECS library.** Hand-rolled simulation.
- **Tests:** Vitest. The simulation must be testable **headless** (Node env, no
  canvas, no `pixi.js`).
- **Lint:** ESLint (flat config), used to **enforce the architecture boundary**.

## The architecture boundary (INVIOLABLE)

Strict separation between the renderer-agnostic **simulation** and the **Pixi
draw layer**:

- `src/game/**` is the renderer-agnostic simulation. It must **NEVER** import
  `pixi.js`, and must never import anything under `src/render/`. This is
  enforced by an ESLint `no-restricted-imports` rule scoped to `src/game/**`
  (see `eslint.config.js`). If it imports Pixi, lint fails. This has been
  verified to fire.
- `src/render/**` is the **only** place that imports `pixi.js`.
- The **simulation owns its own clock**: a fixed-timestep accumulator in
  `src/game/loop.ts` steps `update(state, dt)`. The Pixi `ticker` must **NOT**
  advance the simulation.
- The renderer exposes a single entry point: `PixiRenderer.draw(state, dt)`. It
  **only reads** `Readonly<GameState>` and draws it; it **never mutates** state.
  (Later phases add input callbacks that emit *intents* back to the game layer —
  the renderer still never mutates state directly.)
- The **lit-test is authoritative CPU logic** in `src/game/`. The renderer draws
  the pretty shadow; if the visual ever disagrees with the test, the test wins.
  Never read GPU pixels to decide lit-state.

## Directory layout

```
src/
  game/                 renderer-agnostic simulation (NO pixi.js, ever)
    types.ts            Vec2, OccluderEdge, Polygon
    GameState.ts        authoritative state + createGameState() + update()
    Occluder.ts         pure geometry: polygon -> edge list; segment math
    loop.ts             fixed-timestep accumulator (owns sim stepping)
    grid.ts             grid model + world<->cell helpers
    maps/
      demo.ts           hardcoded demo map (grid + coastline polygon)
    *.test.ts           Vitest headless tests
  render/               the ONLY place that imports pixi.js
    PixiRenderer.ts     owns the Pixi Application, stage, layer containers; draws
    transform.ts        world->screen transform (Pixi-free, testable)
    layers/
      GridLayer.ts      draws the grid
      TerrainLayer.ts   draws the coastline polygons
      ShipLayer.ts      (empty in P0)
      LightLayer.ts     additive-blend container (blendMode 'add'); empty in P0
      ShadowLayer.ts    (empty in P0)
      UiLayer.ts        (empty in P0)
  main.ts               composition root: wires loop -> renderer.draw(state)
index.html              real app entry
spikes/                 throwaway Canvas-2D prototypes — EXCLUDED from build
DESIGN.md               canonical design doc
```

## Commands

| Command             | What it does                                              |
| ------------------- | -------------------------------------------------------- |
| `npm run dev`       | Vite dev server (default http://localhost:5173).         |
| `npm run build`     | `tsc --noEmit` typecheck **then** `vite build` to `dist`.|
| `npm run typecheck` | `tsc --noEmit` only.                                      |
| `npm run test`      | Vitest (headless, `vitest run`).                         |
| `npm run test:watch`| Vitest watch mode.                                        |
| `npm run lint`      | ESLint over the repo (enforces the boundary rule).       |

Run all of typecheck/test/lint/build green before committing.

## Conventions

- **Coordinates:** continuous world space, **y-down**, origin top-left (matches
  the validated spikes). Terrain, occluders, ships and lights are all world-space.
  Only **buildings** snap to the grid (later phases); the grid otherwise just
  draws and supplies world<->cell helpers.
- **Occluders:** terrain polygons are flattened to a flat `OccluderEdge[]`
  (`{ax,ay,bx,by}`) at load via `Occluder.expandPolygons`. The lit-test's
  clear-line-of-sight clause tests light->ship rays against this flat list.
  (Buildings do NOT occlude to start — revisit later by appending their edges.)
- **Comments:** minimal; explain non-obvious *why*, not *what*.

## Entity-count caps (perf + readability — keep within these)

- **Lighthouses:** ~8–12 on a map.
- **Ships:** ~15–20 on screen at once.
- All lighthouses sweep at the **identical** speed; phase is an emergent
  *placement* choice (initial facing), not a per-light stat.

## Spikes

`spikes/` holds two throwaway Canvas-2D prototypes that validated the night core.
They are intentionally **not** in the Vite build graph (`vite.config.ts` inputs
only `index.html`) and are excluded from `tsconfig` and ESLint. Reference only;
never import from them, never ship them.
