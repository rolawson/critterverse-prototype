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
