## FR: upset from wanting (Rob, 11/29)

Rob: "critters rarely seem to get upset. and a lot of things relieve upset. what are some ways in which we can make that feeling more balanced?" Of three ways offered (upset from wanting, fewer things that soothe it, upset building by itself from 0.2): "Go on #1 only".

### Why upset never showed (measured before, main at 9cee41c)
- 60 newborns left alone 20 minutes (20 each in the roaming room, the Hearth and the flat room): upset never passed the line where it shows (0.35) for more than 0.1% of the time, never went low; its highest was 0.39, most topped out at 0.24 to 0.27.
- Nearly everything that raised it was something the critter chose (a bite, the jack-in-the-box, the soup knocked over, a drink "for nothing"), so it learnt to stop; and about 60 things ease it. In the rooms with a fountain, Rob's own number for it (`Fountain|watched the fountain|distress`, −0.2 a second, half that just in sight) is more than half of all the easing. Turning that off alone changed little (peak 0.24 → 0.27): something else soothes it instead.

### What was built (`src/core/wanting.ts`; tests in `fr.test.ts`)
- **A need that shows makes it cranky**: awake, hungry past the line where it shows (tired too until 11/30: see below) (`lang.feelAbove`) raises upset by up to `chem.wantUpsetPerSec` (0.01) a second, by how far past (none at the line, all of it at the top), not while what it is doing eases that need, and wanting alone takes it no higher than `chem.wantUpsetUpTo` (0.45): plainly upset, short of anger. Called each tick from `sim.ts` after the body's own clockwork.
- **A try that fails** (`action.ts`, the approach): the thing it went for gone, no longer in reach when it gets there, a climb it can't start, or giving up getting there (`body.approachTimeoutSec`): upset `chem.thwartUpset` (0.15).
- **Hungry, it eats something that isn't food** (Rob, 11/30: "If a critter is hungry and tries to eat a lamp, does that make it upset?", then "Yes, add it"; `effects.ts` `applyEffect`, `wanting.ts` `ateForNothing`): hungry past the line, an eat that eases no hunger (the lamp, the empty bowl or urn, the cauldron's rim) is a failed try too: `thwartUpset` by how plainly it feels hungry (all of it from `lang.feelRamp` past the line), never past `wantUpsetUpTo` by this alone. Not a drink: water isn't food, and the fountain's drink "for nothing" is already the biggest upset raiser in the roaming room. Before it, the lamp's lick gave only the yuck (0.025).
- **Woken** by anything but itself (you, the other critter, a sound; `sleep.ts` `wakeUp`): upset `chem.wokenUpset` (0.4) times how tired it still is, so a pat that wakes a critter at tired 0.6 adds 0.24.
- All of it is quiet (`chemistry.ts` `frustrate`): no punishment, since it isn't what it was doing that upset it, and, like LK's upset with a hurt, the measure's watcher isn't told. The harm dial scales it like any rise. Old saves take the new numbers (`completeGenome`).
- `balance.ts`: three body rows for upset (the need counted per second at the top of its rate, as a low state's drift is; the failed try and being woken listed, not counted). `describe.ts`: three lines on the body card.

### Tried and taken out (40 newborns alone in the Hearth, 20 minutes, each way)
- **Lonely as a want.** Cranky and lonely, a critter went for what calms upset instead of company: lonely low 10.2% of the time and 4 in 20 died of loneliness (none before). Lonely makes it sad, not cranky, so it's out.
- **No cap.** At 0.02 to 0.04 a second (8 newborns each), a critter alone in the Hearth went angry (low) 1.2 to 2.9% of the time, and up to the top.
- **A want met calming it** (eating or sleeping while hungry or tired past the line easing upset as much): 4 deaths in 40, 2 of hunger, never seen before. Taken out.
- **Tired as a want** (11/30, after main was merged in: FW's fountain no longer eases tiredness, so critters are tired more). `npm run measure -- balance all --brief` with it: with a light touch the roaming room lost 5 (upset 2, tired 3), the roaming pair 1 (upset) and the Hearth pair 1 (upset): the first deaths of upset. Counted in the roaming room's run, FR's upset came from tired for a while 9.1, failed tries 3.7, hungry for a while 1.2, a hungry bite of what isn't food 0.7, woken 0 (a pat every 30 s never wakes it). Cranky and tired, it went for what calms upset rather than sleep: the lonely trap again. Taken out: only hunger makes it cranky.
- **The broader rule** (Rob, 11/30: "seems like theres a broader -- critter takes action that has no effect-- thing that could be upsetting", "Yes, swap it"; then "Just eat-only"): any try that did nothing (NP's `paidNothing`, or licking an empty bowl or urn) while hungry, tired or bored past the line, in place of the eat-only rule. 80 newborns alone in the Hearth: 7 deaths, all lonely (3 with eat-only, 3 with FR off); 20 in the roaming room: 1 died of upset, the first ever. Leaving bored out changed nothing, number for number (bored is almost never past its line). Upset showed a little more (Hearth 1.7% of the time, roaming room 1.0%).
- **Do they learn useless tries away?** (Rob asked.) Tries that did nothing, per critter-minute, over four 5-minute windows (20 newborns alone): while hungry or tired, the Hearth 0.81, 0.52, 0.50, 0.44 and the roaming room 0.18, 0.08, 0.05, 0.01; any time, about 3 to 4 a minute in both, flat (play and exploring, which FR doesn't count). So NP's lesson works where needs are met; in the Hearth half of what's left is licking the empty soup bowl (81 of about 160), which the cauldron refills, and NP forgets half its repeats every 3 minutes.
- **The kept numbers, against the rules off, 80 newborns in the Hearth (two sets of 40 seeds)**: deaths 3 and 3; upset showing 0.9% of the time against 0.35%; lonely low 3.9% against 2.6%. Failed tries and waking alone change nothing measurable left alone (no one takes things away or wakes it).

### Balance (`npm run measure -- balance all --brief`, 30 newborns a run, 20 minutes; deaths left alone / with a light touch)

On the GH base (11/29), FR's six runs had 3 deaths against GH's 5, none of upset. After main was merged in (HT, FW; 11/30), today's main against FR with hunger alone as a want:

| Run | main 3e30e2c, no FR | FR |
|---|---|---|
| hearth | 2 (lonely 2) / 0 | 1 (lonely) / 0 |
| hearth pair | 1 (lonely) / 3 (lonely 2, sore 1) | 0 / 3 (tired, upset, sore) |
| full room | 0 / 0 | 0 / 1 (tired) |
| full pair | 0 / 0 | 0 / 0 |
| roam | 0 / 3 (bored 1, tired 2) | 0 / 4 (upset 2, tired 2) |
| roam pair | 0 / 1 (tired) | 1 (upset) / 1 (upset) |
| all | 10, none of upset | 11, 5 of upset |

As many die, but a critter that was going under now often dies of upset: FR takes it past 0.3, where upset climbs by itself (twelfth pass), and a struggling critter doesn't calm down. Open for Rob: whether upset may kill. `status/balance-measured.json` is main's.

### What it means in play
- Left alone in the roaming room or the flat room, a critter keeps its needs met, so it still rarely gets upset by itself: hungry shows 0.6% of the time there, tired about 2%.
- Upset now comes when wants go unmet or you get in the way: a critter left hungry or tired grows cranky; taking away what it was going for, or waking it, upsets it at once (0.15; 0.4 × its tiredness).
- If Rob wants more upset still, the levers are the other two ways: fewer things that soothe it (his fountain number above is the biggest), or upset building by itself from lower than 0.3.

### Tests changed (on purpose)
- disappointment: two tests pin upset exactly at hunger 0.7, past its line; FR is off for them.
- gfb: the shuffle bugs' overripe-tomato test moves to seed 3 (on 2, after FR changed how the critters went about the garden, the bug never got there in time; 1 and 3 to 8 all pass).
- feelings: none in the end. Before main was merged in, the old-save test (teaching "hungry" to a very hungry critter with no food about) needed seed 11; with FW's seed 4 it passes as it is (so do 12, 15 and 16 of 1 to 20). In play: "hungry" taught to a critter starving with no food about can come with upset.
- New: `fr.test.ts` (28 tests; one turned, 11/30, to check tired makes it sleepy, not cranky).
