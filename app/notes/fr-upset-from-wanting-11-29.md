## FR: upset from wanting (Rob, 11/29)

Rob: "critters rarely seem to get upset. and a lot of things relieve upset. what are some ways in which we can make that feeling more balanced?" Of three ways offered (upset from wanting, fewer things that soothe it, upset building by itself from 0.2): "Go on #1 only".

### Why upset never showed (measured before, main at 9cee41c)
- 60 newborns left alone 20 minutes (20 each in the roaming room, the Hearth and the flat room): upset never passed the line where it shows (0.35) for more than 0.1% of the time, never went low; its highest was 0.39, most topped out at 0.24 to 0.27.
- Nearly everything that raised it was something the critter chose (a bite, the jack-in-the-box, the soup knocked over, a drink "for nothing"), so it learnt to stop; and about 60 things ease it. In the rooms with a fountain, Rob's own number for it (`Fountain|watched the fountain|distress`, −0.2 a second, half that just in sight) is more than half of all the easing. Turning that off alone changed little (peak 0.24 → 0.27): something else soothes it instead.

### What was built (`src/core/wanting.ts`; tests in `fr.test.ts`)
- **A need that shows makes it cranky**: awake, hungry or tired past the line where it shows (`lang.feelAbove`) raises upset by up to `chem.wantUpsetPerSec` (0.01) a second, by how far past (none at the line, all of it at the top), not while what it is doing eases that need, and wanting alone takes it no higher than `chem.wantUpsetUpTo` (0.45): plainly upset, short of anger. Called each tick from `sim.ts` after the body's own clockwork.
- **A try that fails** (`action.ts`, the approach): the thing it went for gone, no longer in reach when it gets there, a climb it can't start, or giving up getting there (`body.approachTimeoutSec`): upset `chem.thwartUpset` (0.15).
- **Hungry, it eats something that isn't food** (Rob, 11/30: "If a critter is hungry and tries to eat a lamp, does that make it upset?", then "Yes, add it"; `effects.ts` `applyEffect`, `wanting.ts` `ateForNothing`): hungry past the line, an eat that eases no hunger (the lamp, the empty bowl or urn, the cauldron's rim) is a failed try too: `thwartUpset` by how plainly it feels hungry (all of it from `lang.feelRamp` past the line), never past `wantUpsetUpTo` by this alone. Not a drink: water isn't food, and the fountain's drink "for nothing" is already the biggest upset raiser in the roaming room. Before it, the lamp's lick gave only the yuck (0.025).
- **Woken** by anything but itself (you, the other critter, a sound; `sleep.ts` `wakeUp`): upset `chem.wokenUpset` (0.4) times how tired it still is, so a pat that wakes a critter at tired 0.6 adds 0.24.
- All of it is quiet (`chemistry.ts` `frustrate`): no punishment, since it isn't what it was doing that upset it, and, like LK's upset with a hurt, the measure's watcher isn't told. The harm dial scales it like any rise. Old saves take the new numbers (`completeGenome`).
- `balance.ts`: three body rows for upset (the need counted per second at the top of its rate, as a low state's drift is; the failed try and being woken listed, not counted). `describe.ts`: three lines on the body card.

### Tried and taken out (40 newborns alone in the Hearth, 20 minutes, each way)
- **Lonely as a want.** Cranky and lonely, a critter went for what calms upset instead of company: lonely low 10.2% of the time and 4 in 20 died of loneliness (none before). Lonely makes it sad, not cranky, so it's out.
- **No cap.** At 0.02 to 0.04 a second (8 newborns each), a critter alone in the Hearth went angry (low) 1.2 to 2.9% of the time, and up to the top.
- **A want met calming it** (eating or sleeping while hungry or tired past the line easing upset as much): 4 deaths in 40, 2 of hunger, never seen before. Taken out.
- **The kept numbers, against the rules off, 80 newborns in the Hearth (two sets of 40 seeds)**: deaths 3 and 3; upset showing 0.9% of the time against 0.35%; lonely low 3.9% against 2.6%. Failed tries and waking alone change nothing measurable left alone (no one takes things away or wakes it).

### Balance (`npm run measure -- balance …`, 30 newborns, 20 minutes; deaths left alone / with a light touch)

| Run | GH | FR |
|---|---|---|
| hearth | 1 (lonely) / 1 (tired) | 2 (lonely) / 0 |
| hearth pair | 1 (bored) / 0 | 0 / 0 |
| full room (balance) | 0 / 0 | 0 / 0 |
| full pair | 0 / 1 (tired) | 0 / 0 |
| roam | 0 / 1 (tired) | 0 / 1 (tired) |
| roam pair | 0 / 0 | 0 / 0 |

Single deaths of the same kinds moving between seeds, 3 in all against GH's 5; none hungry, none upset. The same with the hungry eat of a thing that isn't food (11/30): deaths the same in every run; the Hearth alone is now hungry-low 1% of its life (at its worst 0.2%; was 0), the one change. 80 newborns alone in the Hearth (the scratch measure): deaths 3, as before it and with FR off; upset showing 1.4% of the time (0.9% before it, 0.35% with FR off); the roaming and flat rooms unchanged. `status/balance-measured.json` is FR's.

### What it means in play
- Left alone in the roaming room or the flat room, a critter keeps its needs met, so it still rarely gets upset by itself: hungry shows 0.6% of the time there, tired about 2%.
- Upset now comes when wants go unmet or you get in the way: a critter left hungry or tired grows cranky; taking away what it was going for, or waking it, upsets it at once (0.15; 0.4 × its tiredness).
- If Rob wants more upset still, the levers are the other two ways: fewer things that soothe it (his fountain number above is the biggest), or upset building by itself from lower than 0.3.

### Tests changed (on purpose)
- disappointment: two tests pin upset exactly at hunger 0.7, past its line; FR is off for them.
- feelings: the old-save test teaches "hungry" to a very hungry critter with no food about; each bite of a thing that isn't food upsets it now, so it soon sits past halfway up upset's ramp and the scripted teacher finds no clean moment: of seeds 1 to 12 only 11 gives one (as TF and GF step C moved it before). In play: "hungry" taught to a critter starving with no food about now comes with upset.
- New: `fr.test.ts` (28 tests).
