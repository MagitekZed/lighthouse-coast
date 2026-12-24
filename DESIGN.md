# Lighthouse Coast: design

> What the game is and why. Build and architecture rules live in `CLAUDE.md`.
> Exact numbers live in `src/game/tuning.ts`; this document explains the intent.

## Pitch
You keep the lights on a dangerous coast. By day you build on a sea chart; by night your
lamps turn, ships sail past on their own courses, and you have one pair of hands to help.

## Pillars
1. **Every danger is a place you can point at.** Darkness never kills. Rocks do.
2. **The coast is a clock.** Every lamp turns once every 8 seconds, one bar of music. When a
   light lands matters as much as where.
3. **What you don't build with, you can burn by hand.** One resource joins both halves.
4. **Calm, never idle.** Tension comes from seeing trouble early, not from reflexes.
5. **Drawn in code.** One font file is the only asset.

## The core rule
- A ship touched by light **knows its course** for a few seconds. The line drawn ahead of its
  bow is exactly how far that knowledge will carry it.
- When the line runs out the ship is **lost**: it slows, and the current carries it off its lane.
- Open water forgives. If it drifts onto a **reef or the shore**, it goes **aground**.
- A grounded ship holds together for 12 seconds. A couple of seconds of light refloats it, at
  half pay. A passing beam is too brief to do that alone, so rescue is a job for your hand.
- After 12 seconds it founders. That costs one of the coast's five lanterns.

One lamp leaves a point dark for about 7 seconds a turn: fine near a wide reef, not near a
tight one. Two lamps **out of step** halve the gap; two in step do nothing for each other.

**Shadow.** Low land lets light over. High ground (hachured ridges) blocks it and can't be
built on. The rule and the picture use the same shapes.

## Day, dusk, night, dawn
- **Day (untimed).** Build, aim, change your mind (same-day removal refunds in full). The
  chart runs the real ship rule over many arrival moments and paints each lane: **solid** where
  ships know their course, **dashed** where they get lost but clear, **barred red** where they
  ground. Tomorrow's ships, tide and weather are always shown and already in the forecast.
- **Dusk.** Each lamp draws its oil. The rest is tonight's hand. The red you leave on the
  chart is what you are promising to cover yourself.
- **Night.** Press and hold on the water: the best-placed lamp swings to your pointer and
  follows it, burning oil. It abandons its rhythm while you hold it, then hurries back into
  step. One pointer, one lamp: attention is the limit, and there is no meter for it.
- **Dawn.** Ships pay, fields yield, the harbour sends a stipend. Wrecks stay on the chart.

## Economy: oil
Ships bring it, building costs it, lamps burn it, and your hand burns it.

| Build | Cost | What it is for |
|---|---|---|
| Lighthouse | 20 + track | One beam. You choose where it points at nightfall |
| Twin lens | 14 | Two opposite beams, shorter reach: fixes rhythm |
| Long lens | 14 | One narrow, far beam: fixes reach |
| Mirror | 12 + track | Struck by a lamp, throws light where you aimed it: round a ridge |
| Bell buoy | 20 | Ships nearby keep their course by ear, in shadow and in fog |
| Colza field | 12 + track | Oil every dawn. Better beside other fields. Meadow only |

Track runs from the harbour and is priced by distance, so remote headlands cost more.

Two ways to win, both real: **a strong build** that runs itself, or **few lamps and full
casks**, flown by hand. Each coast awards marks for both (Clockwork, Steady Hand) and one for
losing nobody (All Home).

## Ships
Sloop (the baseline), packet (fast, so its rhythm differs), freighter (slow, pays double, takes
longer to refloat).

## Weather
Fog shortens every beam; buoys don't care. A gale strengthens the current. The tide may turn,
which moves the danger to the other side of the lane.

## Coasts
1. **First Light**: the hand, then the first lamp.
2. **Two Clocks**: a tight reef no single lamp can hold. Alternation, then a twin lens.
3. **The Blind Side**: a ridge throws its shadow over the only passage. Mirror.
4. **Yellow Fields**: invest now or be safe tonight. Colza.
5. **Haar**: fog, and up to three lanes. Buoys and lenses, packets and freighters.
6. **The Equinox**: everything, with gales and turning tides.

The last night of every coast changes something (a new lane, a stronger or shifted current), so
the chart that held yesterday has to be looked at again.

**The Long Watch** is endless: lanes open, traffic grows, and from the fourth night **new shoals
rise overnight**, so a coast that was solved yesterday has a new weak point today and no two
watches share a chart. Every third dawn
offers one of two gifts. A flawless night relights a lantern. From the sixth night the crews tire:
ships keep their course a little less long each night, so every watch ends. Fifteen nights earns *Keeper*.

Every coast must pass the headless solver before it ships (`npm run solve`).

## Art direction: the two-plate chart
The coast is a printed sea chart with two plates. The **day plate** is a real Admiralty-style
chart. The **night plate** is the same chart overprinted in deep teal ink. A lamp does not add
glow: **it cuts the night plate away**, so inside the beam you see daytime. Shadow is simply
where night was not removed. Real charts print lights in **magenta**, so that is our accent.

| Day | | Night | |
|---|---|---|---|
| Deep water | `#EAF1EF` | Deep water | `#123440` |
| Mid water | `#D2E6E8` | Mid water | `#173E4A` |
| Shallows | `#B4D7DF` | Shallows | `#1D4A54` |
| Shoal, foreshore | `#A7BF93` | Shoal, foreshore | `#23493F` |
| Land | `#E2C67A` | Land | `#0B1E29` |
| High ground | `#D1AE5C` | High ground | `#102834` |
| Rock | `#8C7B5A` | Quiet line | `#6F9CA0` |
| Colza | `#F4C20D` | Paper ink | `#E8EFE4` |
| Ink | `#1D2B36` | | |
| Magenta | `#A81E63` | Magenta | `#FF7DB4` |
| Danger | `#C8371F` | Danger | `#FF7A5C` |

Light = the day plate, warmed by `#FFF3CF`. Nothing else on screen is that pale at night, so
light owns the eye. Night is teal, never black.

- **Line** (at 1280 wide): coast 2, contours 0.75, hachures 1, lane 1.25, course line 2.25, ship 1.5.
- **Type**: Alegreya Sans. Names of water are italic, names of land upright and letter-spaced.
- **Panels**: flat chart paper with a double rule border. Square corners, no blur, no shadow.
- **Motion**: UI 160 ms ease-out. Dusk sweeps the night plate across from the west; dawn lifts
  it. Reduced motion turns both into short fades.
- **A drifting ship's wake bends with the current.** The bend is the explanation.
- **Wrecks** are stamped on the chart with the real wreck symbol, for good.

## Sound: the coast plays itself
All synthesised. 60 bpm, one turn is one 8-beat bar in D dorian. A lamp sounds its note when its
beam finds a ship, so lamps that alternate make a pattern and lamps in step clash together.
Trouble is one bowed drone that rises with the worst drift. Everything heard is also visible.
