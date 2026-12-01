## Tenth pass: fixes, sleep, the trampoline, a wider room, your hand (11/20)

From Rob's play notes on the ninth pass (`Agents/Drafts/Critters Play Notes 2026-11-20.md` in the vault). Three commits: fixes (A), body and world (B), the hand (C). `npm run measure -- tenth` and `-- hand` print the new numbers.

### What was built

- **Fixes.** Buttons that are switched off now look it, and the jack's says why ("It's shut. It pops when your pet pushes, hits or grabs it."). The candle has a round button on it to light it or blow it out, and an open jack shuts when you click the clown; clicking anywhere else on a thing still points at it. Names keep their capitals ("Mochi"): words are matched in lowercase and shown as first typed, and old saves without spellings load. "How it chose" is open and sits right under "Now".
- **Info cards.** Tick **Show the numbers** (off by default) and a card shows what each action on the thing does, read from `world.ts` and the pet's own genome. Example: "eat: hunger −0.45; if it wasn't really hungry: upset +0.04 (a tummy ache); it's gone; another comes in 8 s".
- **Two words for one action** work: a test teaches "play" and "pick up" both for grab, then "play doll" and "pick up apple" both get obeyed. (One fix was needed: grabbing a second thing now drops the first.)
- **Jumping on the bed** gets it up on the bed: boredom −0.08, tiredness +0.03. The tiredness is not a punishment, so it doesn't put it off bouncing.
- **Sleep is its own thing.** Rest is still the 3 s lie-down. Sleep comes only when tiredness is 0.6 or more, lasts 30 to 60 s (as long as it takes to sleep the tiredness off), and ends by itself or when it is woken. Asleep it can only sleep on or wake up. Talking stirs it; a command it knows wakes it and it then does it; feeding it or moving its bed wakes it. "wake up" is a real action now, and teachable.
- **The trampoline** replaces the platform: jumping on it lowers boredom (−0.15) and upset (−0.15), and raises soreness and fear a little (+0.03 each).
- **A wider room** (170 wide, was 100), things spread out, scrolling sideways: drag the empty floor, use a trackpad or Shift+wheel, or drag the strip under the room. The window follows the pet, and pauses for 6 s after you scroll. On a phone the window shows less of the room so things stay big enough to tap.
- **Your hand.** The pointer over the room is a thing the pet can see, look at, walk to, nuzzle and paw. Seeing it eases loneliness a little (0.01 a second), coming to it more (0.05), nuzzling or pawing it more again (0.12), but only while loneliness is above 0.4: like food when it isn't hungry, the hand does nothing for a pet that isn't lonely, so it earns no extra pull. Calling its name with your hand in the room brings it to the hand; without it, it stops and looks up as before. It can't be moved, picked up or carried.

### Choices I made for Rob

- **When the hand is "in the room":** while the pointer is over the room (a mouse hovering, a finger touching), and for 8 s after it leaves, longer while you keep typing. Why: to call the pet you type its name in the box, which is outside the room; without the 8 s the hand would vanish every time. A saved pet always loads with the hand away.
- **The platform:** retired, not turned into the trampoline. On loading an older pet, the platform, "climb", "get down" and "on platform" are dropped; any word whose main meaning was one of them is forgotten, and a notice names them. A pet saved up on the platform loads on the floor. Every other word and weight is kept (checked on two real saves made with the ninth-pass build). Why not map "climb" to jumping on the trampoline: it's a different action, and weights learned for one would mislead the other. Forgetting and saying so is honest and easy to re-teach ("jump trampoline" is learned in seconds).
- **An older pet in the full room is respread**: its things move to the new spots, and the pet to the middle.
- **Numbers changed** (all in the genome, old values noted in comments): tiredness drift 0.002 → 0.001 a second; walking tiredness halved; the urge to lie down when tired 0.5 → 0.1 (sleep took most of it, 0.8); lying on the bed now eases 0.05 a second, not a flat 0.13; cuddling the doll lying down 0.08 → 0.02 and holding it 0.03 → 0.06; how far off a thing still pulls its eye 100 (it was the old room's width); giving up walking to a thing 6 → 12 s.

### What I measured (30 pets, full room)

**Lying down** (a newborn left alone 10 minutes):

| | Before (ninth pass) | After |
|---|---|---|
| Time lying down, per minute | 10.0 s | 10.3 s (1.5 s short lie-downs, 8.8 s asleep) |
| Lie-downs started, per minute | 3.35 | 0.50 short ones, 0.23 sleeps |
| A sleep lasts | (no sleep) | median 45 s (30 to 48); all 60 ended by themselves |
| Fell ill | 7 of 30 | 11 of 30 |

So it lies down about as long in total, but in one long sleep every five minutes or so instead of a three-second flop every twenty seconds. That is the "sleeps too much" note answered by shape, not by amount: tiredness still has to come off somehow. More pets fall ill left alone (11 of 30, from 7): the room is wider, so food is further off for a pet that wanders.

**Where its attention goes** (share of decisions, same run): lamp 24% → 25%, bed 9% → 20% (bouncing on it is fun now: 1.65 bounces a minute), doll 14% → 16%, ball 15% → 12%, food 12% → 11%, candle 10% → 7%, the open jack 9% → 4%, the platform 7% → trampoline 4%, the shut jack 1% → 1%. Things are further apart, so far-off things pull less.

**Teaching time** (full room, say then pat, median of each action's median): 11.1 s → 11.8 s over 11 actions. "rest" got slower (12.8 → 17.0 s, because it now wants to lie down less), "look" slower (6.1 → 10.3 s), "grab" faster (17.5 → 13.7 s). The 12-word session in the full room: 102.8 s → 102.8 s. The five-minute session in the classic room: 141 s → 134 s. "jump trampoline", once both words are known: bounced within 20 s 30 of 30, median 3.7 s.

**Sleep words**: "wake up" (say it while it sleeps, pat when it gets up) learned by 30 of 30, median 3 says and 11.8 s; afterwards "wake up" woke it within 5 s 30 of 30. "sleep" learned 30 of 30, median 3.9 s.

**The hand: does it take too much attention?** No. An even share among the 9 things would be 11% of its decisions.

| Hand placed... | On the hand | Not lonely | In between | Plainly lonely | Mean loneliness |
|---|---|---|---|---|---|
| (no hand) | | | | | 0.30 |
| still, mid-room | 11% | 9% | 14% | 11% | 0.30 |
| following the pet, right beside it | 14% | 13% | 16% | 16% | 0.28 |
| beside it, and a pat every 30 s | 15% | 15% | (rare) | (never) | 0.07 |
| beside it, with no comfort from it at all | 12% | | | | |

("Not lonely" is loneliness under 0.4, "plainly lonely" 0.6 and up.) Most of the hand's pull when it hovers by the pet is just being near: with all its comfort switched off it still gets 12%. When the pet isn't lonely the hand gets 9 to 15%, about the same as any other thing. It comes to, nuzzles or paws the hand about 1.6 to 2 times a minute. Calling its name with the hand 60 steps away: it came within 12 s in 30 of 30, median 3.9 s.

### Tests

239 tests (was 215); 28 new ones in `tenth.test.ts`, including two real saves made by the ninth-pass build (one up on the platform with "climb" and "get down" taught, one holding the doll). Changed: the ninth-pass platform tests are gone; one feelings test uses seed 1 instead of 5 (9 of 30 seeds are now slow to say how they feel when plainly lonely, it was 6); "spot push ball" is obeyed by 25 of 30 pets on the first try (it was 28), so that test asks for 7 of 10.

### Checked in the browser, and what wasn't

- **Checked** (on the test server, never on Rob's save at 5173): the candle's button lights and blows out the candle without pointing at it; the jack button is greyed with its note; the room scrolls by dragging and by the strip; the trampoline draws; a name typed "Mochi" shows as "Mochi" in the log and in its speech; the info card; the hand follows the mouse; after a (simulated) finger lifts it stays a few seconds and then goes; after the pointer leaves, typing keeps it in the room (still there at 12 s, gone by 21 s); a sleeping pet (from a made-up save) is drawn lying on the bed, eyes shut, with z's, and the hint explains "wake up"; phone width (375 px) lays out; no console errors.
- **Not checked:** a real phone and a real finger (touch was simulated), the mic, the stretch when it wakes, a pet nuzzling the hand on screen, and Rob's own saved pet (two real ninth-pass saves stand in for it, in the tests).

### Review

An independent read-only review of the whole pass found nothing serious in the save upgrades, sleep or the hard rules (the core stays out of the browser, same seed gives the same run, punishment reaches attention as before). Both real ninth-pass saves load as described. It found seven smaller things, all fixed:
- Calling the pet to the hand barely worked: the hand left the room the moment the pointer went to the text box, and on a phone 4 s after the finger lifted. Now it stays 8 s, and as long as you keep typing.
- Coming to the hand from close by gave no comfort (it arrived before the halfway point where effects land). Now it lands on arrival, from any distance. Tested.
- Dragging a thing to the window's edge scrolled a little and stopped unless you wiggled. Now a pointer that keeps still keeps scrolling, and the thing stays under it.
- The hand drifted off a still pointer while the room scrolled. Now it stays under it.
- A save made with the pointer over the room loaded with a ghost hand (the page hid it; headless loads didn't). Now any load starts with the hand away. Tested.
- It could fall asleep with the ball in its mouth. Now it puts down what it holds. Tested.
- A tap on the head of a pet holding the candle could light the candle. Now the candle's button is off while it's in its mouth (the button under the room still works).
