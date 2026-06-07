# Lighthouse Coast — Design Doc

> Canonical design record. This is the source of truth for *what the game is* and *why*.
> Architecture/coding rules live in `CLAUDE.md`. This doc is design; that doc is build.

## One-line pitch
A calm, minimalist, code-driven browser game where you are a lighthouse keeper:
build and run a coast of sweeping lights to guide self-pathing ships safely to port
through darkness, fog, and the shadows cast by the land itself.

## Core pillars (do not violate without a deliberate decision)
1. **The builder is the spine.** Depth lives in the day construction/economy and the
   build-vs-manage strategy. The real-time night is the *climax / proving ground*, not the substance.
2. **Calm, not frantic.** Tone is Mini Metro, not a clickfest. Few ships on screen, generous
   timing, drama from *anticipation* not reflex. A hard Keeper-Focus cap enforces this by design.
3. **Time-domain lighting is the signature.** Light *sweeps*; coverage is a timing problem you
   can see. This must always read on screen — a bystander watching a ship hit a dark gap should
   instantly understand why it died.
4. **Code-driven, near-zero art assets.** Everything renders as primitives (lines, arcs,
   triangles, gradients). Maps are coordinate data, not images.

## Signature mechanic — the lit-test (gameplay-critical, renderer-independent)
A ship is **lit** this frame iff ALL three clauses hold:
```
isLit(ship, cone, occluders) =
      inArc(ship, cone)          // angular: within the cone's swept wedge (wrap-aware at 0/2π)
  AND inRange(ship, cone)        // distance: within the cone's range (with falloff visually)
  AND clearLineOfSight(...)      // no terrain occluder edge between the light and the ship
```
- Cones **sweep** at a fixed rate, so a fixed point on a lane is dark for part of every rotation.
  A fast ship can outrun a slow cone; a ship arriving at the wrong phase passes through darkness.
- **Light is physically blocked by terrain** (occlusion is a *mechanic*, not just an effect).
  The shadow edge rakes across the water as the cone sweeps. A ship inside arc+range can still
  die in a headland's shadow. Coves behind land are death zones unless lit from a second angle.
- A ship unlit continuously beyond a crash threshold **wrecks** (costs lives/score, not instant fail).
- This test is CPU game logic and is **authoritative**. The renderer only draws the pretty shadow;
  if the visual ever disagrees with the test, the test wins. Never read GPU pixels to decide lit-state.

## The two loops
- **DAY = construction / resource development.** Player-paced (you click "End Day"). Place buildings,
  route supply, develop resources, and build out *management reach* (structures that enable night abilities).
  Ships self-path; the player shapes geometry (Dredged Channels) but never draws ship routes
  (you are the keeper, not the harbor master).
- **NIGHT = management.** Real-time, **no pause**. Ships run their lanes; the player actively intervenes
  with abilities under a hard Focus cap. Calm and legible, not twitchy.

## Economy — two resources, one shared budget
- **Stone** — build resource. Day only. Builds all structures. From **Stone Quarries**. Stockpiles.
- **Oil** — operational resource. Powers night abilities + passive lighthouse draw. From **Oil Wells**
  (geography-limited slots), capped by **Oil Reserve Tanks**. Stockpiles.
- **Shared budget = DAYS** — a finite weather window before traffic intensifies. Every day spent
  building X is a day not building Y. This is the conversion point that makes strategy diverge.
- **Nightly ops budget (DEFERRED, behind `useOpsBudget` flag):** at dusk the player commits an oil
  amount that becomes the night's pool. Ship free-flowing stockpile first (flag OFF); flip ON once
  Focus + abilities exist (Phase 4) so the budgeting decision is meaningful. Keep the flag to A/B it.

## Build-vs-manage spectrum (two viable poles + middle)
The axis is **upfront investment vs. operational skill** — both poles have a demanding night.
- **Pole A — heavy build / light management.** Dense, well-phased network that mostly runs itself.
  Smooth under normal conditions but **brittle** under disruption; little recovery margin. Pays in fragility.
- **Pole B — light build / heavy ops.** Sparse skeleton + heavy oil/towers/abilities; hand-fly the night.
  Resilient and flexible but hits a **cognitive ceiling** as coasts grow. Pays in attention.
Neither is strictly dominant; each has a failure mode the other avoids.

## Keeper Focus (gates the management loop)
**Hard cap** on simultaneous active lighthouse management, with soft recovery. Each **Control Tower**
adds +2 Focus (map max ~3–6). Each active ability occupies 1 Focus for its duration; releases when it
ends. No overflow. Control Towers have a **placement radius** — they only empower lighthouses in their
stretch. Skill = reading the flow and pre-committing/releasing Focus (anticipation), not click-spam.

## Building & ability catalog (tri-split)
**Passive infrastructure** (built day, runs at night unattended):
Lighthouse, Supply Road, Oil Well, Stone Quarry, Harbor Beacon, Dredged Channel (biases ship
self-pathing), Storm Barrier, Fog Buoy (sensor; telegraphs sandbox pressure events).

**Active-enabling structures** (built day, expand night capability):
Control Tower (+2 Focus, radial), Flare Battery (enables Surge in its zone),
Telegraph Line (extends Control Tower radius to distant lighthouses), Oil Reserve Tank (raises oil cap).

**Night abilities** (cost Focus + oil; require prerequisite structure):
Overclock (spin a cone faster, catch fast ships), Lock/Aim (freeze a cone at a bearing, hold a corridor),
Surge (one-shot omni pulse from a Flare Battery zone; 0 Focus, high oil), Tug Signal (slow a ship to
sync it to a cone phase), Power Borrow (redirect a quiet lighthouse's oil to an active one),
Relay Boost (temporarily extend a cone's range, for pure spatial gaps timing can't fix).

## Campaign (hybrid) + sandbox
**Campaign** = front half is progressive unlock (each mission introduces ~one building/ability via a
scenario you can't beat without grasping it — the unlock arc IS the tutorial + difficulty ramp); back
half + sandbox are full-toolbox puzzle-box scenarios. The six authored missions:
1. **First Light** — Lighthouse, Supply Road, Harbor Beacon. Cones sweep; ships need lit water.
2. **The Oil Trade** — Oil Well + consumption. Starved lighthouses go dark; supply chains matter.
3. **Fast Runners** — Control Tower + Overclock. Map built so you CAN'T build your way out → must manage.
4. **The Long Coast** — Telegraph Line + Dredged Channel. Smart routing beats brute coverage.
5. **The Tanker Run** — Lock/Aim + Tug Signal. Slow tankers need held corridors; right tool per problem.
6. **Storm Season** — Storm Barrier + Flare Battery + Surge. Rewards BOTH poles.

**Sandbox** = ceiling target is **Harbor Throughput Rating** (rolling % safe passage over last ~10 nights,
target ~95%) on a procedurally-EXTENDING coast (procedural gen is POST-1.0; handcraft maps first).
Tension from **Pressure Events** every ~5 nights (fog bank / oil-well outage / traffic surge / lighthouse
failure), telegraphed one night early via the Fog Buoy network.

## Locked decisions
- Ships **self-path**; player shapes geometry (Dredged Channels), never draws routes.
- Failure model = **score / lives** (a wreck costs lives, not instant fail).
- Nightly ops-budget = **deferred behind `useOpsBudget`** (OFF in P3, ON in P4).
- All lighthouses sweep at **identical speed** — phase-staggering is an emergent *placement* skill
  (each light's initial facing, chosen at placement, is a stable phase offset, NOT a per-light stat).
- Ships use a lightweight **steering model from day one** (so Dredged Channels / Tug Signal slot in later).
- Renderer = **PixiJS (2D WebGL)**; lighting/glow/fog/shadows are the visual identity. Strict boundary
  between renderer-agnostic `src/game/` and the `src/render/` Pixi layer (see CLAUDE.md).
- **Light occlusion = a gameplay mechanic**, terrain only (buildings do NOT occlude, to start — revisit
  "tall structures occlude" later by appending their edges to the same occluder list).
- Entity caps for perf/readability: ~8–12 lighthouses, ~15–20 ships on screen.

## Findings from prototype spikes (validated, fold into the build)
Two throwaway Canvas-2D spikes (`spike.html`, `gameplay-spike.html`) validated the novel core: the
sweeping-light + swept-shadow mechanic reads clearly, and the *placement puzzle* has real, satisfying
sweet spots (naive placements fail hard; good placements win with a comfortable margin). Key findings:
1. **Double-ended beam is the default lamp.** A single thin sweeping wedge leaves any fixed point dark
   too long to keep ships alive — the placement puzzle is literally unsolvable. A double-ended beam
   (forward + opposed wedge, as real rotating lighthouse lamps work) makes it solvable. This is the baseline.
2. **Beam geometry (count + sweep period) is a first-class lever — and a candidate progression mechanic.**
   It's the difference between solvable and impossible. Real lighthouses are identified by flash pattern;
   "lamp tiers" (1/2/3/4-beam configs, varying periods) are a strong campaign upgrade axis to explore.
3. **Missions must be verified-solvable at their SHIPPED settings, with a comfortable (non-knife-edge)
   solution band.** The spike shipped "impossible at defaults." Bake an automated solvability check
   (a headless solver sampling placements) into the mission-authoring pipeline so this can't recur.

## Status
- ✅ Design concept-complete. ✅ Novel night core validated by spikes.
- ▶ Building the real game per the phased plan, starting Phase 0 (PixiJS foundation + architecture boundary).
- Spikes are throwaway references; they are not shipped.
