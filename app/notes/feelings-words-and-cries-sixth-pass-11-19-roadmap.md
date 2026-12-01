## Feelings words and cries (sixth pass, 11/19, roadmap rung B1)

What Rob asked for (long-term goal 4: "expressions of feelings", "exclamations"): the pet should be able to say how it feels ("spot hungry"), and make a sound when it is hurt or delighted that the player can then put a word on ("ouch").

**What it is, in plain words**
- **A feeling word.** Say a word while the pet is plainly feeling something (nothing clicked), then pat straight away. The word becomes its word for that feeling. Panel: "lonely = feeling lonely". Log: `It learned "lonely" = feeling lonely`.
- **It then says it by itself** while it plainly feels that way, about once a minute at most, name first if it has one: "spot hungry".
- **Two cries.** Scold it and it yelps. Fuss over it with three quick pats and it squeals. Both are innate sounds, shown in a red or gold bubble so they read as reactions, not talk. Say a word straight after a cry and pat, and that word becomes its word for the cry. From then on it says "ouch!" instead of yelping.
- Each teaching takes: a feeling word one go (30 of 30 for "hungry", 28 of 30 for "lonely"); a cry word two goes in the measurement (the cry, the word, the pat; the first try builds the link, the second makes it known).
- **Hint.** When the pet is plainly feeling something and you have words and a name, the hint offers it: "It's feeling lonely. To teach it a word for that: say lonely (nothing clicked) and pat it straight away." When it is hungry or tired and you already know how to feed it, the same offer rides on the end of that hint. Just after a cry, with no word for it yet, the hint says to say one and pat. Only the first feeling word is hinted, so the line does not fill up.

**Decisions**
- **Feelings are a fourth kind of meaning, cries a fifth.** A word now has links to the five drives and to the two cries, beside things, actions and its name. The same learning rule runs over all of them. Nothing about how a thing or an action is learned changed.
- **A feeling is "present" only above a level, in proportion.** Each drive has its own level in the genome (hunger 0.4, tiredness 0.45, boredom 0.65, loneliness 0.6, upset 0.2) and the feeling grows to full over the next 0.2. So a calm pet attaches nothing: ordinary teaching of a thing and an action leaves no feeling link above 0.05.
- **Pointing and "Name it" mute it, exactly as they mute everything else.** A ravenous pet still learns "ball" and its own name (tested).
- **Heard in passing, a feeling counts for less than an action in full swing (cap 0.6).** Otherwise a hungry pet's action words would go to "hungry" while it was being taught them.
- **The pat is what settles it, and it is about timing.** A word said while the pet is plainly feeling something (the feeling at least 0.9 of the way up) makes it wait 1.5 seconds before it starts guessing, and a pat in that time is about the feeling, not about what it happens to be doing. A pat that comes later is about the action, as it always was. This is why the hint says "straight away". It was the only thing I found that let a feeling word land in one go without taking action words from a pet that is merely a little hungry.
- **If what it is doing eases the feeling, it is not counted.** A word said while it eats is about eating, not about being hungry. Same for resting and tiredness, and playing and boredom.
- **A word for a feeling or a cry lets go of what it was heard with** (the thing it happened to be looking at). Without that, "hungry" kept a stray link to the ball and called for it when heard again.
- **The two cries.** Hurt is a punishment of 0.45 or more, delighted is a reward of 0.85 or more (a scolding is about 0.5, a single pat 0.4 to 0.65, plus a little if the pet happens to be enjoying something, so a plain pat does not squeal; three quick pats do). At most one cry every 8 seconds. A pat or scolding that answers a word never makes it cry: that is an answer, not a surprise. The cry stays on its mind for a few seconds, and is held while the word said within 6 seconds of it waits for the pat. A word said later is not about the cry.
- **The cry itself costs nothing in randomness**, so existing runs are unchanged. It only draws a random number once it knows a feeling word and is deciding whether to say it.
- **Two small reorderings, no effect on old words.** A pat now answers a pending word before it eases the pet's loneliness, and a spoken word is heard before the voice eases it, so "lonely" can be taught to a lonely pet.
- **Saves.** Version 3 to 4. Old saves load: every word gets empty feeling and cry links, the pet has never cried out, missing genome numbers come from the defaults. `deserialize` checks every new field (tested with thirteen broken saves).

**What I measured** (scripted player, 30 pets; `npm run measure` prints a new "Feelings words and cries" section)

| | Result |
|---|---|
| "hungry" (food taken away, fussed over, waited until plainly hungry, said once, pat) | 30 of 30, one go, median 110 s from the first try |
| "lonely" (left alone until plainly lonely and nothing else pressing) | 28 of 30, one go |
| "ouch" after a scolding, "yay" after three quick pats | 30 of 30 each, two goes |
| Any of these kept a stray link of 0.2 or more to a thing or an action | 0 of 120 |
| Cries in ordinary play (a word, a verb, two minutes) | 0.00 per pet |
| Says "hungry" by itself while plainly hungry | 1.0 a minute of plain hunger |
| Five-minute session, all 12 words checked for the right meaning | 358 of 360 (360 of 360 with feelings switched off) |
| A plainly hungry pet taught push, jump, hit and come by say-then-pat | 106 of 120 right (120 of 120 with feelings switched off) |

**Numbers that moved.** Every number in the earlier sections of `npm run measure` came out the same, with one exception: "starved until ill, then food back, taught and looked after": median 57 s as before, but the longest went from 75 s to 106 s (one pet in 30). That flow teaches words to a ravenous pet, which is the one place the new meaning gets in the way.

**What feels off**
1. **A plainly hungry pet can take an action word as "hungry".** If the pet is already doing the action when you say its word and you pat inside 1.5 seconds, the pat lands on the feeling. About one in eight in the measurement, and only above hunger 0.6. A calm pet is unaffected. The fix for the player is the hint's own order: feed it first. I tried four ways to keep both (reduced credit for the action, a tie going to the action, only counting a pat when the pet is idle, a tighter window); every one made the feeling word unteachable or cost more. Actions last a second or two, which is about how fast a person pats, so the pet cannot tell "pat for what I am doing" from "pat for how I feel" by timing alone.
2. **"hungry" is hard to teach in ordinary play.** Since the eating fix the pet feeds itself inside a minute and rarely gets above 0.6. In the measurement I took the food away. "lonely" is the easy one: do not touch it for about two minutes. "upset" comes after two scoldings in a row. Tired and bored almost never get high enough, because it sleeps and plays by itself.
3. **A cry word takes two goes**, not one. The first go builds the link and the pat on the second makes it known.
4. **It says "spot hungry" about once a minute while hungry,** which may still be a lot, and always with its name first (the brief asked for that; the name alone is already 6 times in 10 elsewhere).
5. **Only two cries, no sound.** There is nothing to hear yet, only a bubble.
6. **Two feelings at once are a coin toss.** If it is lonely and starving and you say "lonely", it may take it for hungry. The measurement waits for a clean moment, as a person would.
7. **Review.** An independent read-only review found two real bugs, both fixed with tests: a single praise pat on a young pet made it squeal, so "good dog, jump" taught "jump" as the squeal (the squeal now needs a much stronger reward, and a test covers "good dog, jump" for ten pets), and the cry could be held on its mind for a minute by a chain of later words (now only a word said within 6 seconds counts). Also fixed: a cry bubble could be overwritten by speech the same tick, saves with feeling or cry numbers outside 0 to 1 are now refused, three numbers that were written into the core and the view moved to the genome, and a cry level of 0 now switches that cry off instead of making it cry for ever. Determinism, the 3 to 4 upgrade and NaN paths came back clean.
8. **Checked in the browser** (seeds 5 and 9, real clicks through the page): "lonely" learned in one go and shown as "lonely = feeling lonely", scold made it yelp with the red bubble and the hint, "ouch" learned and then said by itself on the next scolding. No console errors. Not checked: how it looks at phone width, or with the real Mic.
