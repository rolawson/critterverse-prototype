## The eating fix (fifth pass, 11/19)

Me after playing the health loop: "it won't eat! I don't think it has the basic instinct to eat food. And I can't seem to teach it 'eat' unless it eats, a catch-22."

The complaint was fair, and the cause was my design. To make my words matter I had removed the eating instinct and made the pet wary of biting. That left "eat" as the one action it almost never did, so it was the hardest word to teach at the moment it was most needed.

**What changed**
- **A hungry pet has the urge to put things in its mouth.** It does not know which thing is food. So it bites the ball and the bed (yuck) as well as the food, and finds out the hard way.
- When it isn't hungry it still leaves things out of its mouth.
- Everything in "The health loop" above about a newborn being unable to feed itself is now out of date. The health level, the ill state and the recovery are unchanged.

**What I measured** (scripted player, 30 pets)

| | Before the fix | After |
|---|---|---|
| First bite of anything, left alone | 9 of 30 ever bit anything | 24 seconds, 30 of 30 |
| First real meal, left alone | 4 of 30 ever | 49 seconds, 28 of 30 |
| Bites of the wrong thing | almost none | about 3 per pet in 10 minutes, nearly all in the first two |
| Fell ill when left alone for 10 minutes | 28 of 30 | 3 of 30 |
| Teaching "eat" by waiting for it and saying the word | failed for 25 of 30 | 2 goes, 12 seconds |
| Teaching "eat" by say-then-pat | 15 seconds | 12 seconds |
| Starved until ill, food returned, then looked after | 82 seconds to well | 57 seconds |

**The honest cost.** The pet now looks after itself again, so the health loop has gone quiet: a pet in this room almost never falls ill, and "eat apple" is a help, not a need. The two things could not both be true in a room with one food that is always there. Making your words matter has to come from the world being harder (food that is bad for it, food that has to be fetched), not from the pet being born helpless. That is the next build.

**By hand, in the browser (seed 4, four times speed):** in its first 90 seconds the newborn bit the ball, then ate the food, and the log read "It was hungry and fed itself, without being told." No console errors.

**A saved pet keeps the instincts it was born with.** A pet born before this fix still won't eat by itself. Press "New pet". _(Changed in the eighth pass: an old pet is now given the urge when it loads, and the page says so.)_
