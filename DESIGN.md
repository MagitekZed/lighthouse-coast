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
5. **Drawn in code.** One font is the only asset.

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
- **Uncharted water.** In the campaign the chart says nothing of a channel on the first night ships ever sail it, but for
  a coast's first night: it is drawn as an empty lane, with the way ships run and no marks. The day before says that it opens. The panel
  gives its verdict on the charted ships, and how many sail uncharted water. Once sailed, a channel is charted for good.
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
| Mirror | 8 + track | Struck by a lamp, throws light where you aimed it, nearly as far as a lamp: round a ridge. On The Long Gallery, and under one gift of The Long Watch, a mirror strikes others too |
| Bell buoy | 20 | Ships nearby keep their course by ear, in shadow and in fog. Shallow water only |
| Colza field | 6 + track | Oil every dawn. Better beside other fields. Meadow only |

Track runs from the harbour at 3 oil for 4 squares, so remote headlands cost more. An islet is reached
by a jetty, for 8.

**A field is a choice for the first two days.** Oil is short then and plentiful later, so a field has to be
cheap enough to plant while it still costs something else. With its track the first one on a coast costs 7
to 11. It gives 3 a dawn, and 1 more for each neighbour up to two, so it pays for itself in three or four
dawns alone and in two beside others. Once a night has passed it cannot be sold again, so the nights left have to be
counted: a square of four sold for half the next morning would have paid for itself at once. Planted before the first
lighthouse it can cost a ship that night, and by the middle of the coast it is well ahead. Where a field goes on paying it costs 12: on Watch Island,
whose nights have no end, and on a run, which it outlasts.

**A lighthouse stands where you put its foot, and shines from its lantern**, one square further
north. The foot needs low ground, and track is priced to it; reach and shadow are measured from the
lantern, which may hang over water. It fills both squares, though track may pass behind it. It
cannot stand where high ground would swallow the lantern, or at the very top of the chart.

**A bell buoy needs shallow water**: within a square and a half of a shore (a single square on Yellow Fields, nothing at all on The Long Gallery and The Oxbow), or on a sandbank. Rocks stand up out of
deep water, so it is not enough to be near one. That is the point of the rule. A bell works best beside rocks and asks for no aim,
no track and no oil, so while it could lie anywhere it was nearly always the better buy: bots that build laid
2.4 on each coast of The Long Watch, and 1.0 mirrors. With shallows along the shores and nowhere else they laid about 1.0. The aim is about
1.5, so that a bell is one answer among several. Two gifts lean on bells, Woken bells and One great light, so a run with neither lays fewer
and a run with both more: look at them apart, for the average hides it.

- **The chart shows the shallows**, and brings them forward while a buoy is in hand. They never move: a shoal that rises overnight adds none.
- **A sandbank is no danger to ships.** It is only somewhere a bell can lie.
- **Not every bank is useful.** Each is put where it is by hand. On a coast some earn a bell in most years, some only when the tide
  sets one way or a certain channel is open, and some hardly ever. Shallow water is a place where a bell may lie, not a reason to lay one.
- **Pointing at shallow water is enough.** A square is shallow if its middle is, so near the edge of a bank the buoy slips into the
  nearest shallow square beside the one under the pointer.

Two ways to win, both real: **a strong build** that runs itself, or **few lamps and full
casks**, flown by hand. Each coast awards marks for both (Clockwork, Steady Hand) and one for
losing nobody (All Home).

## Ships
Sloop (the baseline), packet (fast, so its rhythm differs), freighter (slow, pays double, takes
longer to refloat). A run may meet one more: see The Rich Ship, under Stops.

## Weather
Fog shortens every beam; buoys don't care. A gale strengthens the current. The tide may turn,
which moves the danger to the other side of the lane.

## Coasts
1. **First Light**: the hand, then the first lamp.
2. **Two Clocks**: a tight reef no single lamp can hold. Alternation, then a twin lens.
3. **The Blind Side**: a ridge throws its shadow over the only passage. Mirror.
4. **Yellow Fields**: invest now or be safe tonight. Colza.
5. **Stepping Stones**: a row of rocks, each reached by jetty at the same price. Which few to light. Long lens.
6. **Haar**: fog, and up to three lanes. Buoys, and the shallows they need; lenses, packets and freighters.
7. **The Old Station**: four lamps that turn the wrong way for a channel that has moved. Turning them round and
   fitting lenses comes first. From the third night high ground hides the end of the channel from all four, so
   something has to be built. On the last night the old channel opens again, and wants the old lamps turned back.
8. **The Shifting Bar**: new shoals every morning, so the channels have to be lit from end to end.
9. **The Equinox**: everything, with gales and turning tides.
10. **The Long Gallery**: three dark reaches between cliffs, with two bends, and a town at the end. Light handed along from mirror to mirror.
    - **Mirrors light mirrors here**, as a rule of the coast and not a gift. A lamp at the mouth can light all three reaches by way of two mirrors, and
      while it is held on the first, every one after it stays lit as well. No tower can light the second reach by itself, and the ledges at the bends
      have room for a mirror and none for a tower.
    - **It is deep right up to the cliffs**, as in a drowned valley, so the shores make no shallows and a bell lies on one of two sills of sand or nowhere.
      Bots lay a bell on the one across the second reach in about two of five stays, and on the one just inside the mouth, where crews still know their
      course, in about one of four. That keeps bells one answer among several without a limit made for this coast.
    - **More than one build wins**: a lamp whose light is handed along, a lamp at either end with mirrors later, or lamps, bells and a busy hand with
      hardly a mirror, though that last wins only just. Bots nearly always end with mirrors on both ledges, because those are the cheapest light there is.
    - **The first morning is the hard one.** Only a few squares near the first bend can strike the ledge there, so the notes point at the lamp's place first
      and then at each ledge, one making way for the next as it is built.
    - **On the last night fog** shortens what a mirror throws until one bend no longer reaches the other. Light has to come from the town's end as well.
11. **The Oxbow**: a channel that runs nearly all the way round a hill, and a second one that comes in through a pool. Three old lamps burn here already,
    and there is flat water.
    - **Flat water** is one still patch that no light or bell reaches. A ship on it cannot be shown her course, but no tide takes her either. Where it covers
      rocks it keeps ships off them; just short of rocks they come off it lost. One that runs aground on it is safe until boats fetch her, at half pay.
    - **It lies by the lamp that has burned the most nights running**, so by day it is moved by leaving lamps dark. A night in the dark ends a lamp's count. The card
      of each lamp says how long it has burned and shows on the chart where the water might lie instead. In fog two of the old lamps hardly reach a ship,
      and leaving them dark then costs next to nothing.
    - **By night it follows the hand**: it comes toward a light that is held, and for a while goes after a ship that was shown her course by one.
    - **No place for it is good all week.** It opens in the pool, where no ship sails on the first night. Over the Milkmaids it soon does more good than none at all,
      and later the best place depends on what was built. Which lamps stay dark on the fourth night also settles where it lies in the gale on the fifth.
    - **The hill** hides either side of the channel from the other, so no plain lamp does for both.

The last night of every coast changes something (a new lane, a stronger or shifted current), so
the chart that held yesterday has to be looked at again.

### Challenges
A coast that has been kept can be taken on again as a challenge, with all its water uncharted on every night: the chart never says where ships
will strike, or how many. Tonight's ships, tide and weather are shown as ever, and tomorrow's too, so the keeper judges rather than
guesses. Where ships take more than one channel the panel says how many take each.

- **Every attempt is dealt afresh.** The land, the rocks, the harbour, the tools, the oil it opens with and the number of nights are the coast's own,
  and so are how many ships sail each night and of what kinds. Which channel opens first, how busy each is, which nights bring fog or a gale, and the
  tide are dealt (`DEAL` in `tuning.ts`). The first night is always clear, and its tide no stronger than the campaign's. After it the water runs harder
  on most coasts, by as much as each can take. On The Long Gallery, where a whole chain has to be judged by eye, it runs a little weaker. Fog comes only where there are long lenses or bells to answer it, and never before the third night unless
  the coast is known for it. The same deal never comes twice running.
- **No night is empty.** A tide that would carry nearly everyone clear of the rocks, or wreck them off the edge of the chart, is not dealt.
- **Only fair deals are played.** Bots that judge by eye have kept every one of them most times, and lost ships on it now and then; a bot that sees the
  forecast nearly always keeps it, and at least every other time loses nobody.
- **What won last time seldom wins again.** Stood night for night through another deal, an answer that lost nobody again loses nobody 1 to 13 times in
  100 on nine of the coasts, and 36 to 38 on First Light and The Blind Side, which have one channel each. On the campaign's own
  nights it is 55 to 97, and the coast is nearly always kept. `npm run solve alike` measures it.
- **Two badges for each coast**: *By Eye* for keeping it, and *True Eye* for keeping it with no ship lost and no night begun twice. Beginning a day again
  before the lamps are lit costs nothing. A challenge is saved as it stands, mid-night too, so closing the game is neither a second try nor a lost badge.
- **It lies under its coast** in the chart index, as a dark strip below the sheet with its two badges and how far it has come. A coast not kept yet shows
  nothing of it. The first one opens with a short sheet that says what a challenge is; after that nothing stands in the way.
- **The better badge is never lost unsaid.** The pause menu asks twice before a night is begun again while it can still be had, the dawn that puts it out
  of reach says so, the pause menu says it too once it has gone, and the sheets at the end say why it was not earned. The title block, and Continue on the title, call a challenge by its name.
- It earns no marks, opens no coast and has no letters. It may be in progress beside the coast itself.

### The story
A small one, and nothing waits on it. Eleven years ago every light on this coast went out within three weeks, and Edith Fenn, who
kept them, was not seen again. Before each coast there is a letter from J. Pell at the Harbour Office; after it, the
page of Fenn's log that was left there. One press puts either away, each is shown once, and the chart index keeps those that
have been read. Two people wrote them: Pell chats, frets and says too much, Fenn puts down what she saw and did. Neither writes to
impress. A new coast needs a letter and a page of its own, and those on either side of it may need another look.

**Watch Island** is endless: lanes open, traffic grows, and from the fourth night **new shoals
rise overnight**, so a coast that was solved yesterday has a new weak point today and no two
watches share a chart. Every third dawn
offers one of two gifts. A flawless night relights a lantern. From the sixth night the crews tire:
ships keep their course a little less long each night, so every watch ends. Fifteen nights earns *Keeper*.

Every coast must pass the headless solver before it ships (`npm run solve`).

## The Long Watch: a run up four coasts
Four coasts, three nights each, by a way the keeper chooses. About 35 minutes. Every run is its own
year: which coast stands where, how each chart lies, tides, traffic, arrivals and what lies on each road are
drawn from its seed before it sets out, so nothing can be drawn again.

- **The way forks, and most of it is hidden.** Three coasts to begin from, then four, then three, then the last. Two
  roads lead on from every place, and a stop lies on each. What can be sailed to next is shown in full: its chart, its ships
  and what they pay, the tide and weather of its three nights, and the stop on the road to it. Of everything further on the
  map tells only the kind of water, so a road can be chosen for where it leads without knowing what is there. When the run
  is over the whole map is laid open, with all that was passed by.
- **Three kinds of water.** Two ways to different coasts are never in the same kind, and every leg but the last has fair water somewhere.

  | Water | What it means |
  |---|---|
  | Fair | The usual weather for that leg, and the usual pay |
  | Rough | Gales and fog, and harder water. Every ship brings 1 oil more |
  | Uncharted | No channel is charted until ships have sailed it, from the first night on. Every ship brings 2 oil more |

  The last coast is never in fair water.
- **From the second coast on, some coasts have a twist**: one rule that is different there, on all three nights (see Twists). On the second leg
  it lies where the water is fair, so one road always has none; on the third every coast has one, no two alike.
- **Every run ends with one of three last nights** (see Last nights), and names it before it sets out. Nothing else is told so far ahead.
- **Ten coasts for the eleven places on the map.** None is met twice on any way that can be sailed:

  | Coast | May stand on leg |
  |---|---|
  | First Light | 1, 2 |
  | Two Clocks | 1, 2, 3 |
  | Yellow Fields | 1, 2, 3 |
  | Stepping Stones | 1, 2, 3 |
  | The Old Station | 1, 2, 3 |
  | The Blind Side | 2, 3 |
  | Watch Island | 2, 3, 4 |
  | Haar | 2, 3, 4 |
  | The Shifting Bar | 2, 3, 4 |
  | The Equinox | 3, 4 |

  The Long Gallery and The Oxbow are not among them yet.

  A coast has nights, tides and lanes of its own for each leg. All that may stand on one leg see as many ships, of the
  same kinds, and in the same water are about as hard. What makes one harder and richer than another is its water.
- **A chart may be turned over**, left to right, top to bottom or both, and one in four lies as it does in the campaign.
  It is the same coast in a mirror, rock for rock. The lamps still turn with the clock and a lantern still
  stands north of its foot, so what kept it once will not quite do. A name that speaks of north, south, east or west says
  what is true of the chart as it lies. The campaign and the endless watch are never turned.
- **The charts are the campaign's and Watch Island's**, with every tool to hand from the first day, no notes and no lamp
  standing. The first leg is the quietest. Later legs have more ships, stronger water, gales and fog. Lanes
  open one after another, and a year also decides in what order; but The Equinox as the last coast has both of its lanes in use
  from the first night. Each first night is the gentlest, and the last night of
  the run is the hardest of all.
- **The tide moves every night**, so a coast built for today alone is caught out tomorrow. One line by
  day says what tomorrow brings: ships, tide, weather and any lane that opens. Bells sit still and
  cannot be aimed afresh, but fog does not trouble them; on a run they cost 28.
- **Lighthouses do not travel.** Leaving a coast, the harbour pays a **commission**: 30 for keeping the first, 20 for the second and 15 for the third,
  1 for each ship home without a scrape, 5 for each lantern still lit. All that the last dawn brings in
  sails on too, and up to 20 oil that was kept back the night before, so nothing earned is thrown away and
  hoarding buys little. Nothing is sold. The fixed part keeps one bad coast from sinking the next; the
  rest makes a fine stay clearly better than a poor one.
- **Five fresh lanterns on every coast.** Lose all five and the run is over.
- **Money starts tight** and eases for whoever keeps their coasts well. It used to ease so much that the first coast was the hardest and the last the
  easiest, so the harbour now pays less from coast to coast. A run starts with 70 oil, ships
  pay under half of what they do in the campaign, and the harbour sends 5 a dawn. Holding a lamp
  burns twice what it does there, so oil kept back for the night is worth as much thought as what is built
  by day. `RUN.ease` can make every ship and dawn kinder; it stands at nothing since there are gifts.
- **Fields outlast the stay.** A field pays 4 a dawn while you are there and 2 a dawn after you leave,
  to the end of the run. From the fourth on a coast it is 3 and 1, and neighbours add nothing. With
  track a field costs 13 or 14, so planting pays up to the first day of the third coast. A field
  of an earlier day cannot be sold back. The run's own last dawn comes too late for anything it brings.
- **No second tries**, but for one Dream (see Stops). A run is saved as it stands, in the middle of a night too, and goes on from
  that very moment, paused. Opened in two tabs, the one that moved last has the run.
- **Leaving is a farewell.** The last dawn leads to a sheet that shows the coast by night with your own
  lamps still turning on it, then counts out what sails on, piece by piece, and what stays. It can be
  skipped. Then comes the choice of the way on. The last night of all gets its dawn report like any other, and then the end: the last coast by
  night, the run's ships and oil, and the coasts it called at side by side. A run has its own slot and earns
  nothing in the campaign; the three best that kept a coast are remembered.

### Stops
There are eleven. One lies on every road between two coasts, three to a run, so a coast is chosen for its road too. Two roads
that part never call at the same one, and none is met twice in a run. Each asks a single
question, whose best answer depends on the build and on what lies ahead. Prices and terms are always shown before anything is agreed (`STOP` in `tuning.ts`, words in `stops.ts`).

| Stop | It offers |
|---|---|
| Slack Water | **Sleep**, and carry one Dream: once, after a night that went badly or that lost the coast, wake on its morning and keep it again. Never the last night of the run. Or **keep watch** for 12 oil. |
| The Man on the Quay | **Back yourself**: 15 oil now, for 30 if no ship touches bottom on the next coast's first two nights. **Take his advance**: 10 now, and he takes 8 for each ship that does, up to 24. Or sign nothing. |
| The Seed Ship | **Dress the fields** left behind, so that they send half as much again. Before the last coast instead **sell the harvest**: two thirds, now, of all they would still send. **Buy a planted row**: 15 now for 9 at each of the next two dawns. Or wave her on. |
| The Rich Ship | **Light her in** for 10 oil. Or **keep your hands still**: 24 now, and she sails again on the last night of the run. |
| The Old Pilot | **Let him talk**, and the whole map is marked. **Buy his soundings** for 12: the next coast, if it is uncharted, is charted from its first night and pays as before. Or **sell him your log** for 10. |
| The Hull on the Bar | One load of salvage: **her casks**, 8 oil; **her lens**, the first lens fitted on the next coast is free; or **her bell**, 11 oil to raise it and the first bell buoy there is free. |
| The Chandler | **Buy a lantern** for 7 and begin the next coast with six, or **sell him one** for 7 and begin with four. |
| The Yard | One of two trades for the crew, for 10 to 16 oil. |
| The Waiting Ground | **Wait for the neap** for 16: the next coast's tide runs a sixth weaker. **Go out on the spring tide** and be paid 18: it runs a sixth stronger. |
| The Anchorage | **Lead the sloops**: 6 now, and four more sail on the next coast's second night. **Lead the freighters**: 10 now, and two more sail on its last. |
| The Light Opposite | Send away one of two gifts, and see before agreeing which would come back for it. |

**The ship that was let go** is a derelict: one ship more on the run's last night, down one of the lanes then in use.
She is as slow as a freighter and pays nothing, whatever a gift makes other ships pay. She keeps her course only half as long
once a light has left her, or a bell or the horn has told her of it, and puts out a lantern if she founders. A hand can always save her. The offer states her terms in full. Once she is let go
she is on the map of the way, in what tomorrow brings and in the forecast. She can be let go once in a run. No other ship looks like
her: bare masts, a rag of sail and no light at the bow.

A harvest cannot be sold early: three fields on the first coast would buy a lighthouse on the second at once.

### Twists
A twist changes one rule for a whole coast. It stands in full on the coast's card, so it is chosen, and hangs beside the coast's name while one is there.
Numbers are `TWIST` in `tuning.ts`, words in `twists.ts`.

| Twist | What is different | What it asks of you |
|---|---|---|
| Bad oil | The lighthouse that overlooks the most water goes out for the middle third of every night | Two good lamps rather than one great one |
| Sea smoke | Lighthouses left to turn reach 30% less; one in the hand burns through it | Closer lamps, or a busier hand |
| Green crews | Ships keep their course 40% less long | Light more often, not further |
| Quarantine | Ships pay nothing and the harbour sends nothing at dawn. It pays 20 oil on arrival and 70 for keeping the coast | Plan three days on the first morning |

On the second leg keeping a coast with a twist pays 15 oil more, but for quarantine, which has its own terms. Without that hardly anybody would take the road to it.

### Last nights
A rich keeper hardly minds a tide that turns or ships that come all at once. What hurts is losing light, or ships that need more of it. So each of the three
takes away something that has carried the run so far, and leaves two days on the last coast to prepare.

| Last night | What happens | What helps |
|---|---|---|
| The Great Storm | A gale. At midnight the tide turns right round and runs harder, lighthouses reach 45% less and crews keep their course 45% less long | Light on both sides of a channel, bells, oil kept back |
| The Long Dark | Clear air, but the lighthouses go out for good one by one, the furthest from the harbour first. The nearest burns until dawn | Bells, lamps near home, one strong last lamp |
| The Great Ship | Fog, and in the middle of the night one enormous ship. She is slower than any freighter, keeps her course a quarter as long, and puts out three lanterns if she founders | A lit way for her, or a free hand |

- **A night that changes is shown in parts.** Under the forecast lies a strip of the night, and pressing a part shows on the chart how ships fare in it alone:
  its tide, its lamps, its crosses. The figure above the strip is always for the whole night. A small clock beside a lamp says when it goes out.
- **The hand always has something to hold.** The only lamp on a coast never goes out: it burns low instead and reaches half as far. The great light burning low
  reaches as far as a long lens.
- **It is about as hard as this**, for bots that keep a coast well, in lanterns lost: about a sixth on the first coast, a tenth on the second, a third on the third
  and half on the last, where nearly all of it falls on the last night. Nine runs in ten are finished. Before there were twists the first coast cost the most and the last hardly anything.

### The crew
**The crew learn from what still stands when a coast is left**, and it helps for the rest of the run. But at the Yard, nobody
picks a trade from a list; it leans the next coast the way the last one was kept.

| Left standing | Trade | What it brings |
|---|---|---|
| 3 lighthouses | Lampwrights | The first lens fitted on each coast is free |
| 2 mirrors | Glaziers | Mirrors need no track |
| 2 bell buoys | Bellfounders | The first bell buoy on each coast is free |
| 3 fields | Growers | Each of the first three fields left on a coast sends 3 oil a dawn, not 2 |

No trade makes bells cheaper: at about 20 oil a row of them would answer every coast. Only the gift of Woken bells does, and only to 24.

### Gifts
One gift is taken before the first day and one more at the first dawn of each coast: five a run, out of
sixteen. Four favour the clockwork, four the hand, four mirrors and bells, and four are bargains. Three are held out
each time and one is chosen. They follow from the run's seed and from what was chosen before, so closing the game
never brings others. What was just turned down is not offered again at once.

Three rules make a gift:
1. **It changes where you build or what you do.** More oil or longer nights are not gifts.
2. **Whatever acts by itself is in the forecast.** The chart runs the same rules as the night. Only the Blind
   chart, which leaves all water uncharted, says nothing.
3. **None leaves a ship that nothing could have saved.**

| Gift | What it does | What it asks of you |
|---|---|---|
| Cross bearings | A ship lit by two different lamps within 2 seconds keeps its course 3 times as long | Aim lamps to meet |
| Matched pair | Two lamps that face exactly opposite ways each reach a third further | Build and turn in twos |
| Counter-turn | Any lamp may turn the other way | Sweep to meet the ships |
| Field lights | A lighthouse beside a colza field burns no oil, not even while it is held | Weigh the meadow against the better headland |
| Burning glass | A lamp reaches twice as far while held | Fewer lamps, a busier hand |
| Lashed lamp | A held lamp can be tied where it points until dawn, for no oil; one at a time | Pick the one place that matters |
| First hand free | The first 3 seconds of a hold burn no oil; a lamp must fall back into step before it gives them again | Many short touches |
| Two hands | A lamp you let go of stays on the ship it was lighting for 5 seconds, for no oil, as far as it reaches by itself; one at a time | Go from ship to ship |
| Hall of mirrors | Mirrors cost 6, reach a third further and light other mirrors | Lead light round corners |
| Afterglow | Mirrors cost 6, reach a third further and glow for 4 seconds after the beam; the glow guides, but frees nobody | Mirrors where a lamp would have stood |
| Woken bells | Bells cost 24, and one struck by light is heard twice as far for 5 seconds | Bells within reach of a beam |
| Harbour horn | Once every turn the harbour sounds a horn, and every ship within earshot knows her course again, in fog too | Leave the last water to the horn and build further out |
| Blind chart | Every lamp reaches a third further; the chart no longer shows where ships will strike | Read the tide yourself |
| Wreckers' luck | A ship pulled off the rocks pays double, not half | Dare to let one strike |
| Siren coast | Ships pay double, but the current runs a third stronger | Earn it on a harder night |
| One great light | One plain lighthouse only, whose beam crosses the whole chart in any weather, and three bells at the most. Lighthouses that stand come down for all they cost | Find the one spot that sees everything |

One great light is never held together with Cross bearings, Matched pair, Burning glass, Blind chart (it would
make them useless), Lashed lamp (one touch would keep a whole coast) or Field lights (it could be held all night over
the whole chart for nothing).

- **Beside a field** means the eight squares round a lighthouse's foot. A strip of the crop runs from the field to the
  tower it feeds, by day and by night, and the card, the price tag and tonight's sums give the reason that no oil is asked.
- **A lamp left on a ship** goes back to the clockwork when the time is up, or sooner if there is no ship left to light: she is
  in, or lost, or further off than the lamp reaches by itself. So does one that is taken in hand again, or that gives way to
  the next ship let go of. A hold that ends on empty water changes nothing, and on a ship that only the hand could reach no lamp
  stays. It leaves a lashed lamp alone. By keyboard the hand moves on to the ship next in need. The ring round the ship runs down with the time.
- **The horn** sounds as the lamps come round to where they faced at nightfall, always at the same moment of the turn. Its
  earshot is a broken ring round the harbour, by day and by night, and each call goes out to it as a ring that anyone
  can hear: low, soft and in key.
- **On a siren coast** the stronger water is in the tide's name, the drift, the forecast and what the way ahead says of each
  coast. It slackens at the edge of the chart, so no lost ship is carried where no light could follow, and there is rock there too:
  the bargain never buys a night with nothing in danger.

- **The chart shows what a gift does before it is paid for**: a pair's reach and the cord between them, how far
  a lamp reaches in the hand, how far a bell will be heard, which way a lamp turns. Aiming near a match settles on it.
- **Gifts held stand on a small shelf** by the coast's name. Each says what it does when pointed at.
- **The offer can be put aside** for a look at the chart. Nothing can be built until one is taken.
- **How hard a run is** was set with bots that choose well and bots that choose at random. No gift by itself
  should decide a run, and none should be worth less than nothing (`npm run solve gifts`).

## Art direction: two prints of one coast
Every picture in the game follows one idea: the coast is **printed, on two plates**, one for day
and one for night. A lamp does not add glow: **it cuts the night plate away**, so inside the beam
you see what daylight would show. Shadow is simply where night was not removed. Nothing else on
screen is as pale as light at night, so light owns the eye.

A **print** is one way of drawing the whole game, chosen from the prints on the title or in the settings. It changes the drawing
and the panels, never what is on screen, where it sits or what it says. A locked print only hints
at itself: a dark sheet, one lamp, and a narrow beam that crosses it now and then and shows a
sliver of the style, with one line saying how to earn it. The coast that earns it says a new print is
waiting, and the first time the player looks, the beam opens until the night is off the whole picture.

### Linocut: the look of the game
Bold cuts in a block, five inks, no greys and no gradients. Each light cuts the same carving to a
different depth, so the sea and the mountains are one drawing by day, by night and in a beam.

| Ink | Day | Night |
|---|---|---|
| Black, the key block | `#15130F` | `#07090B` |
| Paper | `#F4E9CF` | `#F1E6CA` |
| Sea blue | `#5AA0A0` | `#3F8088` |
| Yellow, the light | `#F2AB27` | `#FFBE3D` |
| Red, the danger | `#CF3019` | `#FF4F2E` |

- **Day** is a surface to plan on: calm blue water with white cuts only round hazards, black land
  gouged in ochre. The pale shallows break up into slivers on their way out, or every island would sit in a ring; with a buoy in hand
  they draw together, and end just where the rule does. **Night** is almost black, with the waves scored faintly in teal.
- **A beam** is paper and yellow, its edges torn into rays. High ground that stops one catches it on
  the faces turned to the lamp.
- **Things stand up** from the chart, as on an old picture map: striped towers, houses, ships in
  profile. A ship that knows its course is pale and solid; a lost one is hollow and red.
- **The sheet round the chart** is part of the picture: open sky with the sun or moon, and a carved
  sea below that runs with tonight's tide. The moon fills as the coast's nights run out. The chart
  sits in a ruled frame with a scale along its edge.
- **Type**: Gouge, a poster face of straight knife cuts made in code, for names, numbers and
  headings; Alegreya Sans for everything read as a sentence.
- **Panels** are labels pulled from small blocks of their own: rough black edges, with the second
  colour slipped a little out of line behind them.
- **Motion** is cut, not faded. Night comes in as long carved teeth from the west. Rays are redrawn
  a few times a second, the way an animated print shivers. Arrivals, rescues and wrecks burst
  outward and ring through the waves, and a few are cried out: *Afloat!*, *Aground!*, *Lost*.
  Reduced motion stills the sea and the shiver, and turns dusk and dawn into short fades.

### Sea Chart: the second print
Earned by keeping every coast of the campaign. The **day plate** is a real Admiralty-style chart;
the **night plate** is the same chart overprinted in deep teal ink, never black. Real charts print
lights in **magenta**, so that is its accent.

| Day | | Night | |
|---|---|---|---|
| Deep water | `#A9CFD9` | Deep water | `#123440` |
| Mid water | `#BBDAE0` | Mid water | `#173E4A` |
| Shallows | `#E3EEE8` | Shallows | `#1D4A54` |
| Shoal, foreshore | `#A7BF93` | Shoal, foreshore | `#23493F` |
| Land | `#E2C67A` | Land | `#0B1E29` |
| High ground | `#D1AE5C` | High ground | `#102834` |
| Rock | `#8C7B5A` | Quiet line | `#6F9CA0` |
| Colza | `#F4C20D` | Paper ink | `#E8EFE4` |
| Ink | `#1D2B36` | | |
| Magenta | `#A81E63` | Magenta | `#FF7DB4` |
| Danger | `#C8371F` | Danger | `#FF7A5C` |

Light = the day plate, warmed by `#FFF3CF`, with the deep hardly tinted, so that a beam is always the palest thing on the sea.

Real charts often print the shallows blue and leave the deep white. Here **the deeper, the darker**, which is what everybody expects of water.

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

Music comes in short phrases with only the sea between them; no tone is held. By night it answers
the lamps, settling when the coast is safe and hanging when it is not. Each coast has its own four
notes, falling at dusk and climbing at dawn. A lost ship is silent until rock is seven seconds
away; then soft knocks quicken and climb until it is lit. A derelict comes in sight to creaking timber and
the two notes of a homecoming, the wrong way round and sinking. Everything heard is also visible.
