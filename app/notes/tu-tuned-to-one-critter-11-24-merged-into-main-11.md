## TU: tuned to one critter (11/24, merged into main 11/24)

Rob played it on his Mac (11/24, 01:20: "feels better"), then "Yes, merge it". The numbers below were measured against main 7fa5d87, before SL.

Rob, 11/24: "spacing is fine but not the core issue"; following each other more when they like each other more is fine; "if they dont like each other they shouldnt be following each other". And on 11/23, the calls: Snap and Wag on the tapped thing (Rob, 11/24: yes), words heard by all and acted on by the tuned one.

**What changed (no save change; numbers are in `genome.ts`, `social` and `brain.tapLook`):**

- **Your gestures go to the tuned critter** (the selected one): pointing, holding a thing up, Snap, Wag. What drops, throws or lights still reaches every critter whose own senses catch it. A tap on a critter no longer draws the other over; it can still learn the name in one go (`decide.ts`, `movement.ts`, `learning.ts`).
- **Words:** the tuned one acts; the other overhears. Its own name in front tunes in for that sentence, whichever critter you are tuned to (`commands.ts` `forIt`). Just after you tap one critter, a word the other doesn't know may be that one's name, and it hears it in full.
- **A tap is a look:** with another critter in the room, a tap with no word for an action is "look at this" (`tapLook` 0.8). Alone, a tap is what it was, so a lone critter's numbers don't move.
- **Snap and Wag** (`snap`, `wag` commands; buttons beside the thing, `overlays.ts` `gestureSpot`): Snap is a point and the call "come", with no reward in it. Wag is the lesson "no candle" teaches (`tickAim`), about that thing, with no pull (since WG it also backs off the thing). Shown for 6 s, only for a thing the tuned critter can see.
- **Liking drives following** (`sight.ts` `likedPull`, `action.ts` `canDo`): the other's pull on its eye is scaled by how much it likes it (none at 0.1, all at 0.5, up to 1.25 times), and under 0.3 it doesn't go to it by itself (come, nuzzle, swat or nip), named or told it does.

**Measured** (Rob's effect numbers and the 75% harm dial in, against main 7fa5d87; "tuned" is this branch):

| | main | tuned |
|---|---|---|
| A tap: the tuned one goes (10 s) / the other goes | 45% / 49% | 38% / 15% (no tap: 12% / 12%) |
| Snap brings it to the thing (8 s; no such command on main) | 66% of 151 by chance | 100% of 152 |
| Two critters, 24 pairs, 15 min, taught by taps, words and pats: within 30 steps / bodies overlap | 65% / 38% | 45% / 24% |
| ... left alone | 61% / 33% | 57% / 31% |
| Name "ball" (alone; with a second) | 5.7 s; 5.7 s | 5.7 s; 5.7 s |
| Teach "push" by pat, n = 150: alone | 11.5 s, 8 failed | 11.5 s, 8 failed |
| ... with a second in the room | 9.8 s, 2 failed | **11.9 s, 7 failed** |

**Shaky, or for Rob:**

- **"Push" is slower with a second critter in the room** (9.8 s to 11.9 s, 2 to 7 failures of 150); alone it's the same. An earlier run on the branch had the same shape (10.1 to 11.3). Switching the liking rule off brought it back (10.4 s, 1 failure, earlier run), so the likeliest cause is that the two no longer wander to each other while you teach; not proven.
- **Time within 30 steps while left alone barely moved** (61% to 57%): the rule is about not following, and they come to like each other by being close.
- The going-to-it-by-liking numbers in chat were taken before main was merged in (0%, 0.4%, 9%, 18% for liking under 0.1, 0.1 to 0.3, 0.3 to 0.5, over 0.5).
- Left alone 10 minutes, 19 of 30 pairs come to each other (30 of 30 on main): strangers don't go over by themselves. All 30 still meet or nuzzle. `twocritters.test.ts`'s pair is started liking each other (0.6), since its test is about going to each other.
- `twocritters.test.ts`: the test that words without a name reach both critters now says the tuned one hears them as its own and the other overhears. Changed on purpose.
- Not built: a thing in use pulling less, and each critter's own curiosity and reaction time (rule 4 of the plan), spacing, holding Snap to call everyone. C2 calls from far off land about 4 times in 10 for a critter that likes the caller, the same on main; left alone.
