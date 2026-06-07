# Spikes (throwaway references — NOT shipped)

Two Canvas-2D prototypes that validated the novel night core before the real
build. They are **not** part of the Vite build graph (`vite.config.ts` inputs
only the root `index.html`) and are excluded from `tsconfig` and ESLint. Keep
them as references; do not import from them.

- `spike.html` — the original sweeping-light + swept-shadow proof.
- `gameplay-spike.html` — the placement/phase puzzle with scenarios, lanes,
  occlusion and lit-test diagnostics. The demo map's headland coastline and the
  occluder/lit-test math in `src/game/` are lifted from here.

See `DESIGN.md` -> "Findings from prototype spikes" for what they validated.
