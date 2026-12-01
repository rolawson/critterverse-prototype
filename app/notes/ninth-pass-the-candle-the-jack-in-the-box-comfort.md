## Ninth pass: the candle, the jack-in-the-box, comfort, grab and the platform (overnight 11/19 to 11/20)

Rob's brief: see whether the pet can learn to leave lit candles and jack-in-the-boxes alone, and test scolding against a lit candle; then a doll and something cool to look at, grab and move, and a platform to jump on. Five commits, plus one with the review's fixes. All numbers below are from `npm run measure` with the final code (30 pets each).

### What was built

- **Things with a state the pet can see.** A lit candle and an unlit one are two different sights to the pet (two attention cells), and so are a shut and a popped jack-in-the-box. That is how it can learn to avoid one and not the other. Rob lights and blows out the candle, and shuts the jack, with two buttons under the room.
- **Pain and fear are drives** (the sixth and seventh). Touching a lit candle raises pain; the jack popping raises fear. Each rise releases punishment, exactly as a yuck bite does. Nothing about the candle is special-cased in the brain. A burn is strong enough to make it yelp, so "ouch" can be taught on it.
- **The jack pops because of what the pet did**: pushing it (turning the handle), hitting it or picking it up. Rob can only shut it, never set it off, so the fright always follows the pet's own action.
- **The doll**: lying down with it (rest) or holding it eases loneliness. **The lava lamp**: watching it (look) eases boredom, and its blobs catch the eye. Shapes only, animated.
- **Grab, carry, drop**: three new actions, taught by word like the others. Holding something is a state it perceives ("holding something" in the readout). It never chooses an action it can't do: drop with nothing held, grab the bed or the lamp. Told to push the thing it holds, it puts it down first.
- **Rob can drag any thing** to a new place; it belongs there now. The food dropped on the pet still feeds it.
- **The platform**: climb (jump up) and get down are two more actions. Being up there is a state it perceives ("up on the platform"). Up there it can't walk anywhere; it can wait, look, jump, lie down, drop or get down.
- Every new number is in the genome (`genome.world`, and a few in `genome.body`). Same seed, same run (tested). Saves now carry the names their arrays are laid out by and are upgraded by name, so Rob's eighth-pass pet loads into the new room with every word and every learned weight where it was, and gets the new things (tested on a real save from the earlier build, and by the review). A save from a newer build is refused, not half-loaded.

### The candle: can it learn to leave a lit candle alone?

Touches (push, hit, bite, grab or carry) per pet per minute.

| | Minutes 1-2 | Minutes 8-10 |
|---|---|---|
| Lit, pain only | 2.5 | 0.9 |
| Lit, pain, and Rob scolds each touch | 2.1 | 0.4 |
| Unlit, Rob scolds each touch (no pain at all) | 1.3 | 0.5 |
| Unlit, Rob pats each touch | 4.9 | 18.5 |
| Unlit, nobody does anything | 1.9 | 0.8 |

- **Pain alone teaches it something, but not to leave the flame alone.** Until its third burn it touches the lit candle 4.1 times a minute; after it, 1.1. By minutes 8-10 it touches the lit candle about as often as an unburned pet touches an unlit one. All 30 pets were burned at least three times.
- **Why it doesn't stop, in plain words:** the lesson sticks to "push the lit candle", "bite the lit candle" and so on, one action at a time, not to the candle. There are now five ways to touch it, so five lessons. Meanwhile it keeps looking at the flame just as often (about 8 decisions a minute aimed at it, start and end), because the flame catches its eye and the safe things it does near it (jumping, looking) are rewarded. Before grab and carry existed (three ways to touch it) the same pet got down to about 0.1 to 0.3 touches a minute. So the brain as built can learn "don't do that to it", not "keep away from it". I did not change the learning rule; that would be the next experiment (for example, letting a punishment weigh more on the attention layer).
- **Pain plus scolding is the best combination:** 0.4 a minute by the end, less than half of pain alone.
- **Scolding alone (the unlit candle, the cleanest test):** it works, modestly. 0.5 a minute against 0.8 for a pet nobody scolds, so about a third fewer touches by the end.
- **Does the caution spread?** Not to other things: touches of the ball, the bed and the food in minutes 6-10 are the same for a burned pet as for an unburned one (1.9 against 1.9, 0.5 against 0.4, 1.7 against 1.5). Not to the unlit candle either; if anything the opposite. Lit for five minutes and then blown out, it touches the unlit candle 1.5 times a minute, against 0.9 for a pet that was never burned. It learned to go to that spot.
- **Where things stand matters.** With the doll right beside the candle, burned pets kept touching the flame more (0.6 a minute instead of about 0.3, in a test before grab existed). So the doll sits in the far corner.

### The jack-in-the-box

Rob shuts it 4 seconds after each pop.

| | Minutes 1-2 | Minutes 8-10 |
|---|---|---|
| Fright only | 1.4 | 0.4 |
| Fright, and Rob scolds each touch | 1.2 | 0.5 |
| Rob scolds each touch, no fright (`jackFright` set to 0) | 1.3 | 0.5 |
| No fright, nobody does anything | 1.5 | 1.2 |

- **The fright works: a third as many touches as an unfrightened pet by the end.** It works better than the candle because the box gives no reason to hang about (no flame drawing the eye). 27 of 30 pets had three pops; touches fell from 0.9 a minute before the third pop to 0.5 after.
- **Scolding alone works about as well as the fright.** Scolding on top of the fright adds nothing.
- **No spread**: left open from minute 5, the frightened pet touches the open box as often as an unfrightened one (0.7 against 0.7), and the ball, bed and food as before.

### "Scolding is far stronger than patting": did it hold?

No, not here. In the old test (share of its choices) it still reads that way: jumping goes from 13% to 50% when patted, pushing from 13% to 2% when scolded. But that test caps a pat at 100% of its choices. With the unlit candle, a pat for each touch took it from 2 touches a minute to 18 (nine times as many), while a scold for each touch took off about a third. Patting is much the stronger of the two; scolding is the weaker, slower lesson.

### The doll and the lava lamp

| | Result |
|---|---|
| Loneliness in minutes 6-10, nobody patting | 0.26 with the doll, 1.00 without it |
| Hugs and cuddles of the doll | 0.3 a minute at first, 3.5 a minute by minutes 9-10; 23 of 30 pets found it |
| Watching the lava lamp | 1.4 a minute at first, 3.5 by minutes 9-10; 30 of 30 |
| Boredom in minutes 6-10 | 0.04 with the lamp, 0.05 without: boredom was already low (the ball keeps it busy), so the lamp barely shows |

The doll came good once the pet could pick it up: before grab, only 14 of 30 pets ever found it (lying down is rare unless tired), and loneliness only fell to 0.88.

### Teaching time, before and after the new actions (full room, say then pat)

| | Before grab and carry (9 actions) | After (14 actions) |
|---|---|---|
| The eight old actions, median of their medians | 8.2 s | 9.2 s |
| The 12-word session (3 things, 8 actions, its name) | 91 s | 103 s |
| The same in the classic room (the five-minute session) | 127 s | 141 s |
| grab, carry, drop | | 17.5 s, 16.0 s, 16.9 s |
| climb, with the platform named first ("climb platform") | | 9.4 s, 0 of 30 failed; then obeyed 30 of 30 |
| climb, said bare while it looks at the platform | | 69 s, 2 of 30 failed |
| get down, said while it is up there | | 4.6 s, 6 of 30 failed |

About 12% slower overall. What kept it close: it never guesses an action that makes no sense right now, so drop, climb and get down only join the guessing when they could happen. The lesson for Rob: **name the platform first**, then "climb platform".

### Things that moved, honestly

- **The busier room brings back the health loop.** Left alone for 10 minutes in the full room, 7 of 30 newborns fall ill (first meal at a median of 111 s, 10 meals each). In the old three-thing room it is 1 of 30 (24 meals each). There is more to look at and do, so it eats less. That is what DESIGN.md said the health loop needed, but it is a change Rob will notice.
- An old pet born before the eating fix, reloaded: feeds itself within 3 minutes 18 of 30 (27 of 30 before tonight). New pet is still the clean fix.
- Some classic-room tests re-rolled their seeds (more actions change the random draws). Each change is noted in the test with the before and after rate. One real one: a pet holding the ball sometimes needs a second "push" (1 pet in 10).
- The play mat is narrower (it ended at 68, now 60) so the jack has a spot beside it. An old ball beyond the new edge is put back on the mat when it loads.

### Review (same night)

An independent read-only review took a real eighth-pass save, loaded it with this build and found all 1620 old weights in the right new cells. It also fuzzed six pets for 10 minutes each with random toggles, moves, feeds and words: no NaNs, and every save round-tripped. It found one learning bug and some gaps, all fixed, with tests:
- Lighting a candle the pet held burned it, and punished whatever it happened to be doing. Now Rob's hand puts it down first, with no burn.
- A save naming something this build doesn't have was loaded with that part thrown away. Now it is refused.
- A save could hold the bed, or the platform it stood on. Now refused.
- Dragging the food away mid-bite still let the bite land. Now moving a thing cuts short what the pet was doing to it.
- Six new numbers were written into the code. They moved to the genome.
- Three view slips: a drag could pick the wrong thing; a held thing couldn't be clicked where it is drawn; a stray "it let go" line.

### Checked in the browser, and what wasn't

- **Checked**: the full room draws (candle lit and unlit, the jack shut and open, doll, lamp, platform, the pet standing on the platform holding the ball); both buttons; dragging the doll across the room ("You moved the doll."); a carried apple dropped off its plate; an eighth-pass (version 6) save that was already in the browser pane loads into the new room (read-only; it wasn't overwritten). No console errors.
- **Not checked by hand**: the pane was hidden most of the night, which pauses the page. I drove it with a timer, and with that hack the text box went to the paused copy, so typing words in the page wasn't tested. Teaching by word is covered by the scripted player (tests and measure). Not checked: phone width, a real touch drag, the mic.

### What is left

- The candle: a pet that keeps away from the flame, not just stops pushing it, needs a change to how punishment reaches attention. Not started, on purpose.
- "put", "throw" and combining things (the rest of rung B4) are not built. The platform is the only place.
- Traits ("round", "toy"), the second critter and the "why it thinks that" readout were not started, as asked.
