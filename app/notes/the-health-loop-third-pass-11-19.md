## The health loop (third pass, 11/19)

Rob's decision then: a neglected pet can get **ill, but it recovers**. Nothing dies. _(Replaced in the twelfth pass, Rob 11/20: a feeling at its worst for 3 minutes kills it. See "Twelfth pass".)_

**What it is, in plain words**
- The pet has a health level. It falls while the pet stays very hungry or very tired, and climbs back once both are properly dealt with.
- Low health makes it ill: it goes pale, sags, sweats and walks slowly. It gets no worse than that, and it is well again about a minute after its needs are met.
- **A newborn does not know that food fixes hunger.** It is also wary of putting things in its mouth. So it gets hungry, and without you it falls ill at about four and three-quarter minutes.
- You fix it with words: teach "eat", teach a name for the food, say "eat apple". The meal relieves the hunger, the relief is a reward, and the reward teaches it that eating food when hungry is good. After you have told it a couple of times it starts feeding itself.
- It still knows by instinct to lie down when tired. One thing to teach at a time.

**What I measured** (scripted player, 30 pets)

| | Result |
|---|---|
| Left alone for 10 minutes | 28 of 30 fell ill, the first at 4 min 43 s, none before 3 minutes |
| Taught the words, then told "eat apple" whenever it was plainly hungry | 0 of 30 ever fell ill |
| How often you have to say it | 2 times in 10 minutes (range 0 to 4), all in the first six minutes |
| Already ill, then taught the words and looked after | well again in 82 seconds, teaching included (longest 109) |
| Looked after for 3 minutes, then left alone for 5 | 13 of 30 stayed fed and well |
| Looked after for 5 minutes, then left alone for 5 | 22 of 30 |
| Looked after for 8 minutes, then left alone for 5 | 30 of 30 |
| Teaching "eat" by say-then-pat | 15 seconds (it tries eating late, because it is wary) |

**By hand, in the browser (seed 5):** I set the pet hungry and ill to see the look and the hints, then used the page for the rest. "eat" taught by say-then-pat (it tried seven other things first). "apple" with a click, a say and a pat. "eat apple" obeyed. A little later the log read "It was hungry and fed itself, without being told." No console errors.

**Decisions**
- **Health is a slow consequence, not a new feeling.** The brain does not see it. The pet learns from hunger going down, as before; health is what the player sees when that learning hasn't happened.
- **Instincts removed, not hunger sped up.** The first build ate by instinct. Taking that away is what makes your words matter. Hunger itself was slowed a little so the first two minutes stay free for teaching.
- **A tummy ache for eating when barely hungry.** Without it a trained pet ate five times a minute and was never hungry again. With too strong an ache it stopped trusting food and a third of pets fell ill when left alone. The setting is mild: it eats about two and a half times a minute and all 30 stay well.
- **"It fed itself" is its own event**, so the page can say so. It is the moment the training has worked.
- **Tiredness stays instinctive for now.** I tried removing that too. A third of pets then never learned to sleep, and two needs pressing at once in the second minute was too much.
- **Hints put a need before the next lesson.** If it is hungry and you have no word for eating, the hint is how to teach one.
- **Old saves load.** A pet saved before health existed starts well, and keeps the instincts it was born with.
