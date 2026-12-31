# CLAUDE.md: Lighthouse Coast (build doc)

> Build and architecture rules. For *what the game is and why*, read `DESIGN.md`.
> Every balance number lives in `src/game/tuning.ts`.

## Stack
TypeScript (strict) + Vite, PixiJS v8 (WebGL only), DOM + CSS for the interface, WebAudio for
sound, Vitest, ESLint. No game framework. The only asset is one font (Alegreya Sans, via npm);
Linocut's poster face is cut in code at start-up (`src/themes/linocut/gouge.ts`).

## The architecture boundary (inviolable, enforced by ESLint)
- `src/game/**` is the simulation. It never imports Pixi, touches the DOM or audio, or imports
  anything outside `src/game/`. It must run headless.
- Only `src/render/**` and `src/themes/**` import `pixi.js`.
- **Themes are a swap, not a fork.** `src/render` and `src/ui` decide what is on screen, where it
  sits, when it shows and what it says. `src/themes/<id>/` decides only how it is drawn. A new mark
  goes in `Marks` (`src/render/print.ts`), a new picture in `Dress` (`src/ui/dress.ts`), and every
  theme then has to supply it. Nothing outside a theme imports it; only `themes/prints.ts` loads one.
- The simulation never imports from `src/themes`. Themes only read the session and view.
- Renderer, UI and audio **read** `Session` and `View` and never change them. The UI asks for
  things through `Actions`. Only `src/app/controller.ts` writes to the session.
- `src/game/light.ts` decides what is lit. The renderer draws the same emitters against the same
  occluders; if the picture disagrees, the rule wins. Never read pixels back to decide anything.
- The simulation steps at a fixed 1/60 s (`DT`), driven by the controller, never by Pixi.

## Layout
```
src/
  main.ts             composition root
  app/                controller (input, clock, commands), save, attract, view (module contracts),
                      dresser (changes the print), leaving (the count on the way out), watches (best runs),
                      story (the campaign's letters and pages of the log)
  game/               the simulation
    tuning.ts         every number            types.ts     shared types
    rules.ts          what a coast plays by: read by night, forecast, prices, fields, pay and bots
    world.ts          map -> land and depths  geometry.ts  polygons, line of sight
    light.ts          what is lit             ships.ts     how a ship sails, drifts, grounds
    flat.ts           flat water: which lamp it lies by, how it moves, which bells it silences
    signals.ts        what a ship sees and hears now: one step for night, forecast and bots
    night.ts          one night               forecast.ts  the chart's verdict on tonight
    hours.ts          what changes part-way through a night, and when: the tide, lamps that go out
    build.ts          placement and prices    session.ts   day, dusk, night, dawn; economy
    endless.ts        Watch Island            maps/        one file per coast; run.ts, the run's coasts; deals.ts, the fair deals
    deal.ts           challenge mode: a campaign coast dealt afresh from a seed
    run.ts            The Long Watch: a run up four coasts, a layer above the session
    gifts.ts          the run's sixteen gifts: words, the rules each changes, which are held out
    twists.ts         what is odd about a coast of a run, and the three nights it may end with
    stops.ts          the stops between a run's coasts: what is asked, and what each answer does
    crew.ts           the trades a run's crew learns from what is left standing
    flip.ts           a chart turned over: points, cells, bearings and names
  render/             the chart, whatever the print: canvas, passes, order of marks
    print.ts          what a print must supply       PixiRenderer.ts  what is drawn, and when
    plan.ts           day: lanes, reach, spots       sailing.ts       night: wakes, courses, the hand
    beams.ts          what a lamp can see            field.ts         distance to shore, reef, ridge
    names.ts         where names are printed          shares.ts        where the forecast's percentages are
    calm.ts          flat water as it is shown: by day where it lies tonight, and where it would by the lamp in hand; by night where the rule has it
    landing.ts       tracks to the shore, and where jetties start
    failing.ts       which lamps go out tonight, and where the clock that says so hangs beside each
    due.ts           where the Great Ship is printed by day      water.ts    the tide, the storm and the fog as they are drawn
    quality.ts       coarser printing when frames stay slow
    Pen.ts, Triangles.ts, Layer.ts, Notes.ts         tools for drawing
  ui/                 chart furniture: HUD, cards, reports, menus; ui.css is the shared layout
    dress.ts          pictures in the panels that change with the theme
    prints.ts         the chooser; it hangs whatever `themes/prints.ts` lists
    watch.ts, leaving.ts, route.ts, sketch.ts       a run's opening page, farewell, map of the way, small pictures
    stop.ts           choosing the way on, and what is asked at a stop
    tonight.ts        what is said of a twist, of the parts of a night that changes, and of a run's last night
    strip.ts          the strip of such a night, its parts to be pressed
    story.ts          a letter in its envelope, a leaf of the log, and the album both are kept in
    challenge.ts      what a challenge is, before the first one, and how one ended
    testkit.ts        a stand-in page, for tests of what reaches the DOM
    notes.ts          the first-time notes, of a run and of uncharted water, and when each counts as read
    gifts.ts          the gifts held out, and the shelf of those taken
  themes/             prints.ts (which exist, how each is earned, loading), theme.ts (the interface)
    linocut/          the look of the game; stamps, leaves and scenes are its pictures for letters, log pages and stops
    compact.css       where the furniture goes on small windows, for every theme
    chart/            the Sea Chart, earned by keeping every campaign coast
  audio/              the coast plays itself
tools/                solver (solve.ts, runs.ts, lab.ts), its keepers, bots and planner, spread.ts (shares its work between processes), bells.ts (where bots moor their bells), map previews
dev/                  render.html and ui.html harnesses (dev server only); ?print=chart picks a print
spikes/               the original prototypes, kept for history; not built
```

## Commands
| Command | |
|---|---|
| `npm run dev` | Dev server on :5173. `window.coast` is the controller; `coast.advance(10)` skips 10 s |
| `npm run build` | Typecheck, then build to `dist` |
| `npm run typecheck` / `lint` / `test` | Run all three before committing |
| `npm run solve <coast> [runs] [seedSet]` | Bots play a coast start to finish and check the shipping gates |
| `npm run solve run [runs] [seedSet] [keeper] [road]` | Bots sail whole runs of The Long Watch. A run takes about 8 s, and the gates need all keepers and 50 runs or more; name one keeper (`builder`, `hands`, `grower`) for a quick look, and a road (`first`, `second`, `chance`, or a water to sail for: `fair`, `rough`, `uncharted`) to force the forks. `-j4` anywhere on the line shares this, and the next three, between four processes |
| `npm run solve gifts [runs] [seedSet] [keeper] [gift]` | What each gift is worth: the same runs with it alone and with none. All of it takes the better part of an hour on one core, so name a keeper and a gift, or use `-j4` |
| `npm run solve stops [runs] [seedSet] [keeper] [answer]` | The same for each answer at a stop. Every year is steered to that stop. The pilot's `ask` is left out: it only helps to choose the way |
| `npm run solve deals <coast> [from] [count] [seedSet]` | Bots play the deals of a challenge from the seed `from` on, each 18 times, and say which are fair. 30 to 60 s a deal, 2 to 5 min on The Long Gallery: run ranges and coasts side by side. For `from`, `3,5,8` tries those and `listed` all that are played now |
| `npm run solve alike <coast> [deals] [seedSet]` | How often what kept one listed deal clean would keep another, and the same for the campaign's own nights. 1 to 5 min a coast; on The Long Gallery ask for 12 deals |
| `npm run solve coast-of-run <coast> <leg> [years] [seedSet] [flip] [water] [odd]` | One coast of a run by itself on one leg, or `every` coast that may stand there: the quick way to tune one. A flip is `plain`, `across`, `down` or `round`; a water is `fair`, `rough`, `uncharted` or `all`; `odd` is a twist (`badOil`, `smoke`, `green`, `quarantine`), a last night on leg 4 (`storm`, `dark`, `ship`), or `twists` for each of them beside none. The years take the keepers in turn, so give it 3 or more |
| `npx vite-node tools/preview.ts <dir> [coast]` | PNG previews of the maps |

## Rules of thumb
- **Changed a number, a rule or a map? Run the solver** on every coast it touches (they can run
  side by side). A strong build and a light build flown by hand must both be able to win.
  Tune on one seed set, then confirm with 27 runs on another (`1`, `2`...): starting oil has cliffs.
- The forecast must run the real ship rule. Never give it a shortcut the night does not take.
- Which lanes are uncharted tonight is asked of `unchartedLanes` (`forecast.ts`) and nowhere else, by `Rules.uncharted`: `new` on the
  campaign's coasts (`maps/index.ts`), `all` in a challenge (`deal.ts`) and under Blind chart, else `none`. `Session.forecast` never judges
  those lanes, only names them and counts their ships. Whatever reads it must promise nothing about them: ask `isSettled` or `isSafe`.
- A bot goes by the forecast on charted lanes and by its own table (`planner.ts`) on the rest, where it misreads the tide and the crews
  (`MISREAD`), and worst where no lane is charted. Only the books (`outlook`) see it all.
- A hint that a channel opens comes the day before, as the first `day` hint of that night, or it may never be seen.
- A `day` hint is gone once anything is built that day, and a `placed` one never comes to a keeper who builds nothing. What must be read is `today`. A hint with
  `until` asks for a building and makes way for the next when one stands, so several may follow each other.
- A rule that can differ from coast to coast is a field of `Rules`, read from `session.rules`. Saves keep
  what led to it (the gifts), never the numbers.
- A coast of the campaign may have rules of its own, in `rules` on its map: on The Long Gallery `chain` lets mirrors light mirrors, as a gift does on a run,
  and on The Oxbow `flat` puts flat water on the chart. Their challenges keep them. Ask `session.rules`, never which coast it is.
- A gift only sets fields of `Rules` (and prices): the night, forecast, chart and bots then follow by
  themselves. It must change where one builds or what one does, whatever it does by itself must show in
  the forecast, and it may leave no ship that nothing could have saved. Those that would spoil each other
  are kept apart in `gifts.ts`.
- `saveSession` and `saveRun` write a sitting or a run at any step, mid-night too, and it must then play
  on step for step the same (`resume.test.ts`). New state on `Session` or `Night` has to be saved there.
- A run's coasts are in `RUN_LEGS` (`maps/run.ts`), with nights, tides and lanes of their own for each leg they may stand
  on. All those of one leg must stay about as hard and as rich as each other, on ordinary water and on a siren
  coast's. An answer at a stop is kept as what it does, in oil; everything else a run brings to a coast is worked out
  again from its books (`chartOf`).
- What the map of a run may tell is asked of `isSeen` (`run.ts`) and nowhere else. A place still hidden must never reach the DOM with more
  than its water, not even in a label or an id (`route.test.ts` looks for it).
- Every coast of a run must play in each water its leg may bring, with the stops' tides and ships on top. The bearings of one way stand
  about 25 degrees apart, or two nights may draw the same tide.
- A stop that changes what gifts are held out does it by a `Turn` (`gifts.ts`): offers are worked out from the gifts taken, not those held.
- Read a run's legs through `waysOf` or `legOf` (`run.ts`), never `run.ways`: a ship that was let go is only on the former.
- A run's charts may be turned over (`flip.ts`). Outlines are roughened first and turned after, so a turned coast is
  the exact mirror. Anything new on a chart, or with a bearing or a compass point in its name, must turn with it.
- **A night may change part-way.** What changes, and when, is worked out by `hoursOf` (`hours.ts`) and nowhere else, as shares of `lastLight(def)`. The night plays by it, the
  forecast sails its ships through it from end to end, and gives `parts` where there is more than one. So the water now is `night.sea`, never `def.currentDir`, and a lamp's reach
  now is on its emitter. By day ask `shownPart(forecast, view)` which part the chart shows. `night.hours` is not saved: it follows from the buildings.
- Which lamps fail may count channels, never ships, or it would tell something of uncharted water. The only lamp on a coast burns low and never goes out: the hand must have something to hold.
- A twist is a set of fields of `Rules` in `twists.ts`, beside what the harbour pays there. Drawn with the run, it belongs to a place (`Leg.twist`) and is hidden with it. The last night
  belongs to the `NightDef` (`last`) and is the one thing about the last coast that is known from the start: `lastOf(run)`.
- Lanterns put out are `tollOf(night or report)`, not `lost`: the Great Ship puts out three.
- On a run's last night, and on a siren coast, the water slackens at the edge of the chart (`Sea.edged`), or it would carry the lost out of sight.
- Step a run with `stepRun`, never `step`. Its coasts have ids of their own (`run-two-clocks-1-across`), so they
  never share a save or a cached picture with the campaign.
- A challenge (`challengeOf`) follows from the campaign coast and a seed alone, and shoals and arrivals from that same seed. Only seeds in
  `maps/deals.ts` are played, and a seed is only fair for the rules it was tried under. **Make the list again** when any of these change: `deal.ts` or
  `DEAL`, a campaign map (its banks too, where it has bells), a price, pay, a lens or mirror, how ships sail, or (for The Oxbow) `flat.ts`, `FLAT` or the old lamps' `nights`. For each coast run `npm run solve deals <coast> 1 56 1`, run the fair
  ones again on another seed set, and list at least 24 that were fair both times, with the channels opening in every order
  (on The Old Station that takes some 500 seeds, on The Long Gallery 100, on The Oxbow 92, at 2 to 5 minutes each): about an hour and a half with 12 processes. `tools/deals.test.ts`
  only catches deals that are unsound, not unfair.
- A challenge has an id of its own (`two-clocks-challenge`), which is in neither `CAMPAIGN` nor `mapById`. Ask `coastOf(map)` which coast a
  chart is of. Like a run it is saved step for step in a slot of its own, and it never touches the campaign's marks, unlocks or letters.
- `long-watch` is the id of Watch Island, the endless coast. The Long Watch is the run.
- **Flat water** (`Rules.flat`, `flat.ts`) is on The Oxbow and nowhere else, neither on a run nor on Watch Island. There is one piece of it, and tonight it lies on the open
  water nearest to the lamp that has burned the most nights running (`companyOf`, `berthOf`; `Building.nights`, counted at dawn). By night a light in the hand draws it, and it goes
  after a ship the hand has shown her course. A lamp left dark for a night (`setDark`) starts its count again. Where it is now is `night.flat`, which is saved; `night.berth`, where it
  belongs, follows from the lamps and is not.
- What it does to a ship is said only in `tell` (nothing reaches her) and `sail` (no tide, and one aground stays as she is). With `flat: 'none'` nothing may differ, to the last bit:
  after a change here, `npm run solve run` and `npm run solve long-watch` must print just what they did before. Its forecast needs four times the usual arrivals.
- It takes the light off the mask itself (`LID_FRAG`), so a print has only to draw calm water where `calmAt` says: hard-edged for `uFlat`, soft-edged for `uBerth`, where it might lie
  instead (the lamp card calls that the soft-edged patch). By day it must not look like the shallows, and a bank under it must still show. By night it has an ink of its own, or on a dark chart it would pass for land. Both go into the water itself, under the
  names. `Marks.boats` is what fetches a ship it keeps aground.
- The tests of the rule are written on `maps/calder.ts`, a small chart that is no coast of the game: only tests and `dev/` may import it. The bots weigh flat water's company once the day's
  building is done (`keepCompany`, `planner.ts`), for tonight and for the nights to come.
- **The Oxbow is tuned to flat water.** Move a rock or a shore there, and it may do harm where it did none, or none at all. The `nights` of the three old lamps are the order it goes to them:
  above the pool, on the far side, on the hill. No place may be good all week, and each night's best goes by what was built; over rocks it can do more good than none. In fog the lamps above
  the pool and on the far side hardly reach a ship, so leaving them dark is nearly free. With the rule or without, any two new lamps should leave about 2 ships in trouble on the third night
  and on the fourth. The gale must still press a keeper with three new lamps and a hundred oil: what was left dark the night before settles where flat water lies in it, and that is worth
  2 ships, while putting a lamp out on the last night itself helps only where it still lies in the pool. `maps.test.ts` holds a few of each.
- World space is 1600 x 1000, y down. Buildings snap to 40u cells; everything else is continuous.
- `Building.cell` is where the foot stands; `x, y` is where it works from. A lamp's lantern is one cell
  up: use `cellsOf` and `worksAt` (`world.ts`), and never write the offset again.
- Coastlines are authored coarse and roughened at load, so collision, shadow and picture share
  one shape.
- Bells lie only in shallow water: `World.shallows`, worked out by `shoalness` (`world.ts`), which the picture asks too (`Field.shoal`). It is
  shallow within `SHELF` of a shore, or a map's own `shelf`, and on its `banks` (circles; those that overlap are one bank). Rock makes nothing shallow.
  With `shelf: 0` (The Long Gallery, The Oxbow) only the banks are shallow. The shaders get a map's shelf as `uShelf`: never write `SHELF` into one.
  A pointer near the edge of a bank is helped to the shallow square beside its own by `mooringAt`, and one just off dry land to the square that will do by
  `footingAt` (`build.ts`). Only the controller asks them.
- **Placing a bank.** A cell counts by its centre, so a bank needs one inside it, in open water. Keep it off the land. Draw it with circles some
  18 apart whose sizes change little by little, or in the Sea Chart it looks like a cloud. Redrawn round the same cells, it changes nothing in play. Some must be useful most
  years, some now and then and some hardly ever, or shallow water comes to mean "lay a bell". A bank lies on every leg and flip its coast is used on, so
  measure all of them: `npm run solve coast-of-run every <leg>` ends with a line for each coast, with bells a stay and how often each bank had one
  (`tools/bells.ts`), and `npm run solve <coast>` says the same of the campaign's nights. The builders should lay about 1.5 on average
  (`npm run solve run` says how many with and without the two gifts that lean on bells),
  and the coasts of a leg must stay as hard as each other.
- A bank or shelf that changes on Haar, The Old Station, The Shifting Bar, The Equinox, The Long Gallery or The Oxbow changes what their challenges can be kept with: make
  those deals again. The other campaign coasts have no bells, so there it touches only the run.
- A test that needs a bell in a certain place sets `shelf: 2000`, as `coast()` in `testkit.ts` does, and does not count on a bank.
- Keep to about 10 lamps and 18 ships.
- Changed something shared in `render/` or `ui/`? Look at it in both prints.
- Hints, cards and labels must be true in every print: name what a thing is, not its colour or hatching.
- A theme owns its GPU resources and gives them all back in `destroy()`: use `discardMesh`, and
  never render a container of its own as a root if it holds text or sprites.
- Labels in a map say roughly where a name belongs; `render/names.ts` finds it a clear place. A name
  moves only when something is built, or rises, on it. A name for water whose place on the map is within 28 units of a
  shore (`CLOSE`) is printed ashore beside it where there is room: ships strike on rocks close in, and their marks would cover it. The town's (`townOf`) stays within reach of the harbour, smaller if need be.
- A symbol that must be seen on a phone is placed with `pen.stand`, not `pen.at`.
- Slow machines: `src/render/quality.ts`. Try it with `lc.renderer.quality.hold(0..4)` in the harness.
- In a theme's `panel.css`, `.lc-ui` already means "while this theme is worn". Avoid shorthands
  such as `font:` on the root: they undo what `ui.css` sets.
- A coast with a letter and a page needs a stamp and a drawing for them in every theme (`stamps.ts`, `leaves.ts`), and a stop needs a scene (`scenes.ts`).
  Pictures have no words in them, and show only what the paper itself tells.
- The story's words are in `app/story.ts`. They must name places that are on the chart, be true however the coast before went,
  and read like somebody's letter or logbook. Nothing in the game may depend on having read them.
- Comments explain a non-obvious *why*, briefly.
