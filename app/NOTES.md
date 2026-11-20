# Critters, Stage 1 prototype: build notes

_Written 2026-11-19 as the prototype was built, and updated the same afternoon after Rob's first play (see "Rob's first play") and again for the health loop (see "The health loop"). Numbers come from `npm run measure` (a scripted player, 30 pets) unless marked "by hand"._

## Run it

```bash
npm run dev
```

Run that inside `app/`, then open http://localhost:5173. First time only, run `npm install` before it.

- `npm test` runs the 92 core tests.
- `npm run measure` reprints every number in this note (needs Node 23.6 or newer).
- `npm run build` makes a static copy in `dist/` that works from any folder.
- Add `?seed=7` to the address to get the same newborn every time. Without it the pet is saved in the browser and comes back when you reload.

## The question, and the honest answer

**Does teaching the pet a word feel good within five minutes?**

Rob's answer after playing it by hand (11/19): **"game is fun", but "takes too long to teach words".** So: yes to the idea, no to the pace. The pace is what the second pass changed.

- Before: a thing's name took 3 tries, an action's name about 4, and for an action you had to wait for the pet to do it by itself.
- Now: a thing's name takes one go (click it, type the word, pat). An action takes one go too: type the word, the pet tries things, pat it when it does the one you meant. That takes about 10 seconds.
- Still unproven: whether the new pace feels right. I drove it through an automated browser again, so the next five minutes of real play is still Rob's to do.

## Rob's first play (11/19) and what changed

| Rob said | What changed | Status |
|---|---|---|
| Takes too long to teach words | A pat now means "yes, that". One say and one pat teaches a word. The pet also guesses out loud instead of making you wait. | Done |
| Can't do compound verbs like "wake up" | A run of new words is taken as one word. "lie down", "wake up" and "look at" all work. | Done |
| Not sure how to teach "sleep" | Type "sleep" with nothing clicked. It tries things. Pat it when it lies down. | Done |
| The pet should learn its name, and use it ("Spot eat apple") | New Call button: press it, type the name, pat. It then stops and looks up at its name, and says "spot push ball". | Done |
| Needs a way to learn its owner | Not yet. Needs you to exist in the room (a hand it can look at). | Next |
| Verbs it doesn't obviously do, like "look" | Added a ninth action, look: it stretches toward the thing with wide eyes. Teach it like any other. | Done |
| "Framing": shared traits like "round" and "toy" | Not yet. Needs more than three things in the room, each with traits. | Next |
| The game is about training it with more specific commands so it stays healthy | Agreed, and built as a first cut the same day: see "The health loop" below. | First cut done |

"wake up" has a catch: nothing in the pet's body is "waking" yet, so the phrase ends up meaning whatever you pat (often a jump). Sleep is still a three-second lie-down, not a state it has to be woken from.

## The health loop (third pass, 11/19)

Rob's decision: a neglected pet can get **ill, but it recovers**. Nothing dies.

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

## How the brain learns (the version to say out loud)

> The pet has no rules for what's good. It has feelings, like hunger and boredom, which are just numbers that creep up. When something it does brings a feeling down, its body releases a reward signal. When something pushes a feeling up, it releases a punishment signal. Food only rewards it when it's actually hungry.
>
> The brain is two small layers. One picks what to look at. The other picks one of eight things to do to it. Whichever connections were pushing for the thing it just did get tagged "recently responsible", and the tag fades over a few seconds. Reward strengthens the tagged connections, punishment strengthens their brakes. That's why a pat two seconds late still teaches the right thing.
>
> Each connection has a fast weight and a slow weight. A scolding moves the fast one a lot, so it stops right now, but most of that fades in a minute. Only a quarter sticks. So one telling-off doesn't scar it, and repeated ones become its real opinion.
>
> Words work the same simple way. It's born knowing none. When it hears a word, the link between that word and whatever it's looking at and doing gets a little stronger, and the links to everything else get weaker. If I point at the ball first, it takes the word as the ball's name. If I call the pet first, it takes the word as its own name. If I just say a word out of the blue, it starts guessing: it tries one action after another, asking "sleep?" each time.
>
> Then I answer the way you would with a dog. A pat means "yes, that" and pins the word on what it's doing right now. A scold means "no, not that". A guess I ignore counts as a quiet no. One say and one pat is enough for it to know the word, obey it, and start using it itself. Nothing in there knows English: "blorp" works as well as "ball", and "lie down" is one word to it.

## What's in the box

| Piece | Where | What it is |
|---|---|---|
| Genome | `src/core/genome.ts` | Every tunable number: drive rates, learning rates, instincts, appearance |
| Body | `src/core/chemistry.ts` | Five drives plus reward and punishment, as chemicals |
| World | `src/core/world.ts` | Three objects as data: what each gives off when acted on |
| Brain | `src/core/brain.ts` | Attention layer, decision layer, the learning rule |
| Language | `src/core/language.ts` | Word-to-thing links, hearing, pointing |
| Loop | `src/core/sim.ts` | `createSim(seed)` and `step(state, commands)` |
| Readout | `src/core/inspect.ts` | The "what it's thinking" summary |
| Scripted player | `src/core/testkit.ts` | Teaches like a person would, for tests and measurements |
| View | `src/view/` | Canvas room, text box, thinking panel |

The core never touches the browser. It is type-checked on its own with no browser types (`tsconfig.core.json`), so that stays true.

## Decisions, one at a time

**Simulation**
- **Fixed tick, 10 per second.** The view chops real time into whole ticks, so the pet behaves the same on any machine.
- **One seeded random number, kept in the state.** Same seed and same inputs give the same run. A test checks it, and another checks that save-then-load carries on identically.
- **State is plain data.** The whole pet is about 9 KB of JSON. Saving is `JSON.stringify`.
- **The view talks through a small client** (`src/view/client.ts`): commands in, frames out. Moving the core to a Web Worker, or into a desktop wrapper for Steam, replaces that one file.

**Body**
- **Five drives:** hunger, tiredness, boredom, loneliness, distress. Each drifts up by itself; distress fades by itself.
- **Reward comes only from a drive falling, punishment only from a drive being pushed up.** Drift is not punished, or the pet would be punished all day for existing.
- **Pointless effort costs a little.** Eating when full gives a tummy ache; playing when not bored is tiring. Without this, anything once rewarded became a habit it never dropped (the first build pushed the ball 39% of the time).
- **One exception to "no direct reward": the hand.** A pat eases loneliness (reward follows), plus a fixed reward so teaching still works when the pet isn't lonely. Same for scolding. Both are genome numbers.

**Brain**
- **Attention picks a class, not an object.** Scores come from learned drive-to-object pulls, nearness, movement, the player pointing, a word just heard, a bonus for staying put and boredom with staring.
- **Eight verbs:** wait, come, leave, push, hit, eat, rest, jump. Actions that need touching walk over first.
- **Input cells watch one or two things:** "sees ball", "hungry", "hungry and sees food", "heard a word for push". Learning on the simple cells is what carries experience to new situations; the two-thing cells let it learn exceptions.
- **A few weak instincts** (eat when hungry and looking at food, rest when tired, listen to known words) so a newborn looks sensible. Everything else is noise and experience.
- **Repeating itself gets less appealing for a few seconds.** That keeps it varied without scripting variety.

**Language** (the paper says almost nothing here, so this part is my design)
- **Pointing means "this is its name".** Click a thing, then type: the word goes to that thing and everything else is muted. No click: the word goes mostly to the action. This fixed the worst early problem: "bed" typed while the pet slept on the bed was learned as "sleep".
- **The pet notes the moment you start typing.** People take a second or two to type, and by then the pet has moved on. The word is pinned on the first keystroke; the moment it arrives counts half.
- **A thing that already has a word resists a second one.** That's why "push" doesn't stick to the ball once "ball" does.
- **Known words change slowly, and using a word firms it up.** Otherwise using "ball" as a command while it looked at the food slowly untaught it.
- **Faint links are silent.** A stray 5% link from one unlucky moment no longer steers the pet.
- **Speech:** "word?" while unsure, "word!" when learned, then verb-plus-noun phrases when it starts an action it has words for.
- **A forget button** (the × by each word). It's a debugger's tool, not a game mechanic.

Added after Rob's first play:
- **A pat is an answer.** For ten seconds after a word it isn't sure of, a pat means "yes, that" and a scold means "no, not that". This is the change that made teaching fast, and it is how you train a dog.
- **It guesses out loud.** A new word with nothing pointed at makes it try each action once, least-likely last, saying "sleep?" as it goes. It never just stands there while guessing. It gives up after 20 seconds.
- **An ignored guess is a quiet no.** Without this, saying a word at random moments slowly taught it the wrong thing: it would guess whatever it had been doing, and hearing the word again made that stick.
- **A pat is about one action.** People pat a moment late, so for the first 0.4 seconds of a new action a pat still counts for the one before. Other recent actions get little credit. This removed every wrong-meaning case in the measurements.
- **A new word doesn't interrupt it.** It finishes what it's doing first, so you have time to pat the thing you were naming.
- **A run of new words is one word.** "wake up" is stored whole. Words it already knows are kept apart, so "push ball" is still two words once it knows either one.
- **Its name is a third kind of meaning** next to things and actions. The Call button singles the pet out the way a click singles out the ball. Once a name has landed, the pointing or calling is used up, so the next word starts clean.
- **Hearing its name alone makes it stop and look up.** With a command after it ("spot push ball"), it does the command.
- **Typing a word each time it does the thing, with no pat, still works** but takes 3 to 5 goes. The fast road is the pat.

**View**
- Shapes on a canvas, colours and proportions read from the genome. No art pipeline.
- The panel shows drives, what it's looking at and doing, the reason in words, what a pat would land on right now, and each word with its strength.

## What I measured

Scripted player, 30 pets, default genome.

**Words**

| | Result |
|---|---|
| A thing's name: click it, say it, pat | 1 go, every time |
| A thing's name with no pat: click it, say it, again | 2 goes, every time |
| Its own name: Call, say it, pat | 1 go, every time |
| An action: say the word, pat when it does it | 1 say, all 8 actions, 30 of 30 pets each |
| Time from saying an action word to it being known | median 6 to 15 seconds by action (eat is the slowest), longest 21 |
| An action with no pat: type it each time it does the thing | median 3 to 6 goes by action. Not possible for eat, which it no longer does unprompted |
| Learned as the wrong thing | 0 of 240 (say then pat), 1 of 150 (no pat) |
| First word known | 11 seconds into play |
| First action word known | 24 seconds |
| Its name known | 30 seconds |
| All 12 words (3 things, 8 actions, its name) | 2 minutes 15 seconds, in 30 of 30 sessions |

Before the second pass the same rows read: 3 goes for a thing, a median of 4 for an action, first word at 23 seconds, first action word at 67.

**Responding**

| | Result |
|---|---|
| Hears its word for ball while looking elsewhere, and looks | 169 of 169 |
| Hears its word for push, and pushes | 180 of 180 |
| Hears "push ball", and pushes the ball | 179 of 180 |
| Says "push ball" itself in the next few seconds | 157 of 180 |

**Pat, scold and the world**

| | Result |
|---|---|
| Jumping, untouched | 15% of choices |
| Jumping, patted each time | 46% |
| Pushing, untouched | 16% |
| Pushing, scolded each time | 2% |
| Bites of things that aren't food, nobody teaching | 0.2 per pet in minutes 0 to 2, none in minutes 8 to 10 (it is wary now) |

**By hand, in the browser, first pass (seed 7):** "ball" learned at 0:29 on the third try, "push" at 1:02 on the fourth, "push ball" obeyed at 1:28 with the pet saying "push ball" back. Pat, scold, forget, save-and-reload and a phone-width layout all checked.

**By hand, in the browser, second pass (seeds 7 and 11):** "ball" with one say and one pat. "spot" as its name with Call, one say and one pat; it turned to face the screen. "lie down" as one word, learned as rest with one pat. "push" said out of the blue: it tried rest, jump, eat, leave, hit, look, come and then push (the unlucky order, about 14 seconds), and one pat taught it. "spot push ball" obeyed. Phone-width layout checked with the fourth button. No console errors.

**Tuning history.** First build: names failed 25 times in 90 and the pet obeyed a known word about half the time. After the pointing rule, the effort cost, and making a known word call at full volume: no failures, 97% or better.

## Review

An independent read-only review of the core (11/19) found no determinism or save/load faults in normal use, and one real bug: a save made by an older build, missing a newer genome number, turned word links into "not a number". Fixed, with tests:
- Loading fills missing genome numbers from the defaults and refuses a save whose shape is wrong.
- If the simulation ever throws, the page starts a newborn instead of freezing.
- Pointing after you've started typing now counts.
- The last few numbers that were written into the logic moved into the genome or the world data.
- Accented words are one word however they were typed.

A second review, of the afternoon's changes, found four small bugs in the new rules. All fixed, with tests where a test could pin them:
- A pat that came a moment late was credited to the right action, but the next guess was then let off as if it had been patted.
- A scold marked the wrong action as "tried" when it came just as the pet switched.
- With "wake up" and "up" both known, "please wake up" was split in the wrong place.
- With its memory full, a new sentence could push out its own first word to make room for its last.

It also raised three things I agreed with and changed: loading now checks every field of a save, a new command lets go of the thing the last word was about (so "push" said straight after naming the pet isn't taken as a second name), and a half-learned lump like "push ball" is dropped once it knows "ball".

A third review, of the health loop, found three small bugs. None showed with the default numbers; all are fixed, with tests:
- A pet whose genes had the "ill below" and "well above" levels the wrong way round would flip between ill and well every tick.
- "Was that meal worth it?" was judged by the reward, which depends on the pet's genes, instead of by how hungry it was.
- A meal that followed a click on the food could be logged as "fed itself, without being told". The pet now remembers whether you had a hand in each choice.

Also from that review: a save with a health level out of range is refused, and the hint for an ill pet no longer says "give it a minute" while it is still too hungry to mend.

## The eating fix (fifth pass, 11/19)

Rob after playing the health loop: "it won't eat! I don't think it has the basic instinct to eat food. And I can't seem to teach it 'eat' unless it eats, a catch-22."

He was right, and the cause was my design. To make his words matter I had removed the eating instinct and made the pet wary of biting. That left "eat" as the one action it almost never did, so it was the hardest word to teach at the moment it was most needed.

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

**A saved pet keeps the instincts it was born with.** A pet born before this fix still won't eat by itself. Press "New pet".

## Voice, and "Name it" (fourth pass, 11/19)

Rob after playing: "I really need mic functionality, there's too much typing", and "I'm confused by Call".

- **A Mic button.** Turn it on and say the words; it stays on until you turn it off. It uses the speech recognition built into the browser, so there is nothing to install and no key. What it hears goes to the pet exactly as if it had been typed.
- **The pet pins the word on the moment you start speaking**, the same way it uses the first keystroke when you type. Recognition takes about a second, and without this the word would land on whatever the pet did next.
- **Call is now "Name it", and it goes away once the pet has a name.** After that, saying the name does what the button did.
- **Limits, stated plainly:**
  - It works in Chrome, Edge and Safari. Firefox has no voice input, and the button is greyed out there.
  - In Chrome the browser sends the audio to Google to be turned into text. That is the browser's doing, not the game's, but it is worth knowing.
  - It only knows real words. A made-up word like "blorp" will come back as something else. Typing still works for those.
  - Short words get misheard ("eat" as "it"). The pet doesn't care what the word is as long as it comes back the same each time, but if the browser hears it two ways the pet learns two words.
- **Checked with a stand-in microphone, not a real voice.** I can't speak into the page. I replaced the browser's recogniser with a fake one and fed it "ba…" then "Ball.": the pet heard "ball" and learned it, the name was taught by voice, a blocked microphone turned the button off with a message. Whether real speech is quick and accurate enough is Rob's to find out.

## What feels off

1. **The health loop has gone quiet.** Since the eating fix the pet feeds itself inside a minute, so it almost never falls ill and your words are a help, not a need. "More and more specific commands" needs a harder world: food that is bad for it, food that has to be fetched.
2. **It obeys nearly every time.** Good for a demo, light on character, and it leaves no reason to call its name first.
3. **A newborn bites the furniture.** About three wrong bites in its first two minutes. That is the point of the fix, but it may read as broken rather than hungry.
4. **A trained pet nibbles** about two and a half times a minute. Better than five, still greedy.
5. **Being ill costs little.** It is slow and looks miserable, and that is all. It still learns and obeys as well as ever.
6. **"wake up" has nothing real to mean.** Sleep is a three-second lie-down, not a state it stays in.
7. **Scold has little to do.** It means "no, not that" while the pet is guessing a word, and it stops a habit. But nothing in the room is bad for the pet, so there is rarely a habit worth stopping. It earns its place when there are things it shouldn't eat or touch.
8. **It says its name a lot** (about 6 times in 10 when it talks).
9. **Scolding is far stronger than patting** (16% to 2%, against 15% to 46%).
10. **Loneliness climbs to the top if you never pat it, and nothing visible happens.**
11. **Not checked:** how it feels at full frame rate, sound (there is none), touch on a real phone, a second browser. The ill look was checked by setting the state, not by waiting five minutes.


## Next

1. **Rob plays the new build** with a new pet and the mic on. Does it now eat, and can he put a word on it?
2. **More things, with traits ("framing"), and a harder world.** Apple, doll, a second toy, something that looks like food and isn't. Each thing carries traits (round, toy, food). A word heard across several things that share a trait attaches to the trait, so "round" and "toy" can be learned and "push toy" works on any toy. This is also what makes commands need to get more specific.
3. **The owner.** A hand in the room that the pet can look at and name, so it can say "rob pat spot" and come when you call.
4. **Sleep as a real state**, so "wake up" means something, and tiredness can become the second thing it has to be taught.
5. Record the 30 to 60 second clip (the second milestone item), then the go or no-go on putting the browser build online. Needs Rob's go-ahead; nothing is deployed.
