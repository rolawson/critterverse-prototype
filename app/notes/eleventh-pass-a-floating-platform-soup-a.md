## Eleventh pass: a floating platform, soup, a squeaking doll, candle light (11/20)

Rob's asks, the same afternoon. `npm run measure -- eleventh` prints the new numbers.

### What was built

- **"Visibility"**: how much a thing catches the pet's eye right now, before anything it has learned. One function (`visibility` in sim.ts) adds up nearness, moving, a thing's own eye-catch (a flame, the lava lamp), the candle's light and a fresh squeak. The brain uses it, and the strip under the room shows it: each thing's bar is taller and stronger the more it catches the eye.
- **The floating platform** hangs on a cloud between the play mat and the candle. "climb" (it walks underneath and hops up) eases boredom (−0.1) and upset (−0.08), and is a little scary (+0.03). Up there it sees the whole room: far things count as much as near ones. "descend" brings it down. Up there it can't walk off, pick things up or go to sleep. It may fall: about once in 100 seconds keeping still, six times as often bouncing, pushing or hitting. A fall: soreness +0.2, fear +0.25, upset +0.15, and those rises punish whatever it was doing up there.
- **Soup**, in a bowl beside the apple: hunger −0.3 (the apple is −0.45), upset −0.12, tiredness +0.06 (sleepy, not a punishment). Then the bowl is empty until you press its refill button. Knocking it over spills it.
- **The doll squeaks** when you press its button or the pet pushes or hits it: "squeak!", a short chirp (made in the browser; no sound files) and a log line. A squeak scares it +0.3 the first time (the jack-in-the-box is 0.45), 80% of that each time after (0.30, 0.24, 0.19, 0.15, 0.12, 0.10); eases loneliness (−0.06) and tiredness (−0.04); and catches its eye for a few seconds. Holding the doll (or sleeping with it) is company only once it has heard a squeak. A cuddle (lying down with it) eases upset and boredom and makes it sleepy (Rob's note mid-pass).
- **A lit candle lights up what's near it**: things within 30 steps catch the eye up to +0.25 more, the nearer the more. A warm glow shows how far.
- **The drawn hand is gone.** The hand still works (the cursor shows where it is).

### Choices I made for Rob

- **Visibility** read as above, with "the platform increases visibility" meaning it sees the whole room from up there.
- **The doll's comfort switches on at its first squeak, for good** (not only for a while after each squeak).
- **The refill is yours**: a round button on the empty bowl. It never refills by itself.
- **The ninth pass's platform words come back.** An old pet that knew "platform", "climb" and "get down" keeps them; "get down" now means descend (a rename, so its weights carry over). Nothing is forgotten any more.
- **The room is 190 wide** (was 170); older pets' things move to the new spots.
- **One fix along the way:** a word that woke it (say "eat apple" to a sleeping pet) stays on its mind while it stretches, so it does what you said once it's up. Before, the word faded during the stretch and it sometimes bit the bed.

### What I measured (30 pets, full room, a newborn left alone 10 minutes unless it says otherwise)

| | Tenth pass | Eleventh |
|---|---|---|
| Mean loneliness, left alone | 0.30 | 0.63 |
| Loneliness with you squeezing the doll every 30 s | | 0.09 |
| Fell ill, left alone | 11 of 30 | 13 of 30 |
| Fell ill, soup refilled 10 s after it empties | | 5 of 30 |
| Time lying down, per minute | 10.3 s | 9.2 s |
| Teaching, median of 11 actions' medians | 11.8 s | 11.0 s |
| 12-word session, full room | 102.8 s, 30 of 30 right | 96.6 s, 29 of 30 right |
| Five-minute session, classic room | 134 s | 141 s |

- **Loneliness more than doubled** for a pet left alone: a cuddle no longer eases it (Rob's change), and holding the doll only does once it has squeaked. The doll now needs you. Squeezing it every 30 s keeps loneliness near zero, and those pets keep coming back to the doll (0.8 pushes or hits a minute in minutes 1-2, 0.7 in 9-10). Left alone, a pet that squeaks the doll itself gets a fright and goes off it (0.48 a minute, then 0.12).
- **The platform:** 24 of 30 newborns climbed it in 10 minutes, about once every four minutes, but each stays up only about 2 seconds, so only 2 of 30 fell. Nothing makes staying up there pay. Taught: "climb" learned 30 of 30 (median 12.5 s with the platform named first), then "climb platform" obeyed 30 of 30.
- **Soup**, never refilled: eaten by 16 of 30. Refilled: about one bowl a minute, and far fewer pets fall ill.
- **Candle light:** the share of its attention on the things beside the candle (the platform, the jack-in-the-box) goes from 8% to 11% when it's lit.
- **Attention, left alone:** lamp 26%, bed 20%, food 11%, doll 10%, ball 9%, the empty bowl 8%, candle 4%, open jack 4%, platform 4%, trampoline 2%, soup 2%, shut jack 1%.
- **The hand still doesn't hog attention:** 12% of decisions resting mid-room, 17% hovering beside the pet (an even share is now 9%). It's a little more than before because pets are lonelier now.

### Tests

255 tests (was 239). 16 new ones in `eleventh.test.ts`. Changed: the save version (9), the room width, the real ninth-pass saves now keep their platform words, holding the doll needs a squeak first, and one health test now checks only the meal (a ball push already under way could land after the click and count as looking after itself).

### Checked in the browser, and what wasn't

- **Checked** (test server only, never Rob's save): the floating platform draws above the pet, and a pet up there stands on it (from a made-up save); the soup steams, and the refill button refills an empty bowl ("You filled the soup bowl."); the doll's button squeaks it, the pet yelps and looks at it, and its bar on the strip jumps; the candle's glow; no drawn hand; no console errors.
- **Not checked:** whether the chirp is audible (the pane can't play sound to me), a fall on screen, the climb animation, phone width for this pass, and Rob's own saved pet.

### Review

An independent read-only review found nothing serious: the rename, the platform rules, the doll's gate, the soup on load, and the hard rules (core out of the browser, same seed same run, punishment reaches attention as before) all hold. Fixed from it: the squeak's sound may never have played on an iPhone (now switched on at the first press); dragging the platform drew it far above the pointer; food dropped on a pet up on the platform didn't feed it; a tap on the pet beside its doll squeezed the doll; a tenth-pass pet saved asleep woke up in the middle of the floor; the doll's no-company rule was missing from its feelings words; two numbers weren't in the genome.

**Rob's call (11/20): your squeeze is about the doll only.** Before, the fright landed on whatever the pet was doing (squeeze it mid-meal and eating the apple got a little scary). Now a squeeze startles it: it stops, turns to look at the doll, and what it was doing stops counting as the cause, so the fright and the comfort both land on looking at the doll. Asleep, it wakes looking at the doll. The pet's own push or hit is unchanged: that fright follows what it did, like the jack-in-the-box. Tested: a squeeze mid-meal leaves eating the apple untouched, and looking at the doll takes the fright. Measured (30 pets): squeezed every 30 s, a pet looks at the doll more and more, 16% of its choices in minutes 1-2, 21%, 23%, 27%, 27% in minutes 9-10 (not squeezed: 10-13%; rerun after platform round two). The early frights don't put it off; the comfort wins as it gets used to the noise.

Left for Rob:
- ~~**It doesn't stay on the platform.**~~ _Done: Rob said "make it linger", see "Platform, round two" below._
- A doll the pet is holding can't be squeezed (its button is on the pet's mouth, and there is no button under the room for it).

### Platform, round two: it lingers, and you can put things on it (11/20)

Rob: "make it linger, and make the platform bigger so I can put things on it. with things on it, it may be less boring."

- **It lingers.** Being up there eases boredom a little each second (−0.03 a second), and its inborn pull to come down is now a pull to stay. A stay went from about 2 seconds to about 10.
- **The platform is twice as wide** (28 steps), and the pet walks along the top.
- **You can put things on it**: drag anything but the furniture (bed, trampoline) onto the top of the cloud and let go. The log says "You put the soup bowl up on the platform." From the floor it can't reach what's up there; from up there it can (eat the soup, push the ball, cuddle the doll). A ball pushed along the top rolls off the end; a nudge never knocks a thing off. What it picks up up there it puts down up there. Drag the platform and the pet and everything on it go along.
- Old saves load as before (save version 10; nothing is on the platform).

Measured (30 newborns alone 10 minutes, `npm run measure -- eleventh`):

| On the platform | Climbs a minute | Time up there | A stay | Falls a minute |
|---|---|---|---|---|
| Nothing (before this round) | about 0.25 | under 1% | about 2 s | under 0.01 |
| Nothing | 0.18 | 3.2% | 10.4 s | 0.04 |
| Ball and doll | 0.24 | 4.1% | 10.3 s | 0.06 |
| Ball, doll and soup | 0.43 | 11.4% | 15.9 s | 0.13 |

Toys up there add little; the soup is what draws it up and keeps it there. More time up there means more falls, about one every eight minutes with all three up. Everything else held: teaching 11.0 s (median of medians), the 12-word session 97.9 s with 29 of 30 right, loneliness 0.62 alone. Fell ill 16 of 30 left alone (13 before this round; within the run-to-run noise of 30 pets, about ±3). Candle light now pulls a little harder on the things beside it (8% to 14% of its attention when lit), because the wider platform reaches into the light.

Review (independent, read-only), all fixed, with two new tests (262 now):
- **A save that wouldn't load.** Holding the apple out to it while it had the apple in its mouth, up on the platform, left a state the loader refused, and the page would have started a new pet. Now it lets go first.
- **An apple that came back out of reach.** Eaten up there, the apple came back floating above its plate, where it could only reach it by climbing. The apple's plate now always stays on the floor: an apple you put up there comes back on its plate once eaten.
- **Taps under the platform** went to whatever stood on top of it (the pet climbing beneath, the floor). Now only where the thing is drawn.
- **A squeeze while it was guessing a word** counted as a wrong guess of "look". Now it's set aside, like a bite from your hand. (A squeeze doesn't cancel a naming window: "doll", squeeze, Pat still names the doll. That's on purpose.)
- A squeeze was logged as two decisions, and the "put up on the platform" log line could name the wrong case. Both fixed.
