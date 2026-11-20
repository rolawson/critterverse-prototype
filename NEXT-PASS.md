# Critters: the twelfth pass, from Rob's notes and answers (11/20)

Source: Rob's SideNotes Critters folder (notes from 11/19 and 11/20, first `/crittersync` check), and Rob's answers in chat on 11/20. Where Rob answered a question, it says **Rob**. Where his note was clear and nobody asked, it says **note**. Where HQ filled a gap, it says **default**: check those with Rob if they matter.

**Built (twelfth pass, 11/20).** Sections 1 to 10 are built, with the "could tapping stop pointing?" test in section 6 run and reported (pointing stays). What was built, the defaults that changed and the numbers are in `app/NOTES.md`, "Twelfth pass". Not built: dancing to the music (on Rob's actions list, not this pass). The last section, "Later, not this pass", is a plan saved for a later pass; none of it is built.

_The plan as it was written before the build:_ when the pass is done, move what was built into `DESIGN.md` and `app/NOTES.md` as usual, and update `status/status.json` (P8 changes, see below).

## 1. How feelings behave

- Hungry, tired, bored and lonely rise by themselves over time, as now. **note**
- Upset and sore rise only when something happens, and **once triggered they keep rising** until something eases them. Today they fade (upset halves every 12 s, sore every 4 s). **Rob: as the note says**
- Scared rises only when something happens, and **holds**: it neither rises nor fades by itself. Today it fades (halves every 6 s). **Rob: as the note says.** (The doll's scare no longer fades by itself either.)
- What eases each one:
  - **Scared:** a pat or your hand, cuddling the doll, sleep, soup. **Rob**
  - **Sore:** soup (the best way), resting on the bed (slowly). **note**
  - **Upset:** soup, a squeak, plus what eases it today (the trampoline, climbing, cuddling the doll). **note**

## 2. Low states (replace "ill")

All six at once, with effects and looks. **Rob.** They replace today's single "ill" state, which comes from hunger or tiredness only and just slows it.

| Feeling high | State | Effects | Look |
|---|---|---|---|
| Hungry | stupor | slow, tired, sore, upset, not interested in doing things | sickly |
| Tired | languor | slow, drives count for less, sleeps longer, looks about less | droopy eyes |
| Bored | depression | tired, drives count for less, looks about less, sticks to habits more | weary |
| Lonely | depression | does less, sad, frowns, cries | sad |
| Upset | anger | less careful, reckless, responds less to pats, scolds, pointing and you | red hot mad |
| Sore | handicapped | slow, tired, upset, scared, does less | hurt |
| Scared | trauma | habits count for less, relies on you more, avoids things, upset, less tired | shaking |

- "High" is a **default**: above 0.7, where today's illness starts to build.
- Soup helps a pet in a low state recover faster. **Rob: soup treats illness as well as sore.**

## 3. Death

- A feeling at its max for **about 3 minutes** means death: it fades into sparkles. **Rob.** This replaces the 11/19 call "ill, but it recovers; nothing dies", so requirement **P8 in `status.json` changes**.
- The 3 minutes count **only while the game window is in view**. **Rob: "with consideration for when the window is in view"**. Check what the simulation does now while the tab is hidden, and say so in the notes.
- The low state always shows first, so the player gets a warning. **default**
- After it dies: a notice says so, and Rob starts a new pet when he's ready; it knows no words. **Rob**
- "At its max" is a **default**: 0.95 or more, since a drive rarely sits at exactly 1.
- **Measure before tuning:** how often a newborn left alone for 10 minutes dies (today 16 of 30 fall ill). Report it to Rob; he decides whether the world is too harsh.

## 4. Things in the room

- **Bed:** sleeping on it is the best way to ease tiredness, and that should hold per second too (today a lie-down on the bed is faster per second: 0.05 against 0.02). Resting on it eases sore slowly. Resting and sleeping on it make it bored and a little hungrier. Bouncing on it: fun, tiring, and it catches the eye briefly. **note**
- **Lava lamp:** watching it eases boredom; it catches the eye a little. Already built. **note**
- **Apple:** the best way to ease hunger (built). Throwing it eases boredom. **note**
- **Soup:** eases hunger, sore (the best way), upset and scared, and makes it sleepy. It speeds recovery from a low state. **note + Rob.** Its "strong smell" stands in as an extra eye-catch for now, stronger just after you fill it, until there is a sense of smell. **default**
- **Doll:**
  - Holding or carrying it eases boredom and tires it. It **no longer eases loneliness**: that comes from squeaking it. **Rob: boredom, as the note says**
  - A squeak eases loneliness, upset and tiredness, scares it, and catches its eye. **note**
  - The squeak's fright creeps back during quiet spells, fully after about 10 minutes. Today it gets used to it for good. **Rob: comes back slowly**
  - Cuddling it eases upset, boredom and (new) scared. It **no longer makes it sleepy**. **Rob, 11/20: "cuddling with the doll doesn't make it sleepy"**
- **Ball:** carrying it eases boredom. Throwing it eases boredom more, and tires it. Pushing and kicking stay as they are. **note**
- **Lit candle:**
  - It hurts to touch, it is the main way to get sore, and it lights up what's near it. Already built.
  - **New:** from a few steps away, its glow makes the pet drowsy (tiredness up). Right next to the flame it perks up (tiredness down). **Rob: drowsy in the glow.** The drowsiness is unpunished, like walking or soup's sleepiness. **default**
- **Jack-in-the-box:**
  - Picking it up still makes it pop. **Rob: keep popping.** This doesn't match the Critters note "when shut, decreases bored when carried"; Rob may want to change that note.
  - When it pops, it raises scared **and upset**. **note**

## 5. Throw

A new taught action for the things it can pick up (apple, ball, candle unlit, doll). **Rob: yes, this pass.** A thrown thing flies and rolls, so it catches the eye like a rolling ball. Throwing the ball tires it.

## 6. What catches the eye

Add these to what catches the eye (`visibility` in `sim.ts`). **note**
- dropping a thing, by you or the pet
- throwing a thing
- the jack popping
- a bounce on the bed, briefly
- filling the soup
- saying its name with your hand by a thing (see the test below)

Things you drag and let go land still today, so they don't catch the eye.

### Test: could tapping stop pointing? (Rob, 11/20)

Rob asked whether these eye-catches could replace tapping a thing to point at it. Don't remove pointing in this pass. Measure first, then show Rob the numbers. He decides.

- Today pointing does two jobs:
  - **It draws the eye.** Its pull is 2.0 (`pointPull`). A fresh squeak is 0.6; a flame or a moving thing is 0.3.
  - **It decides what a new word names.** The thing you tapped gets the full word, and everything else is muted 90% (`pointingGain`, `pointingMutesOthers`). Without a tap, the word goes to whatever it is looking at, at 0.45 strength, with nothing muted (`nounSalienceUnpointed`, `language.ts:380`).
- **The test.** After the eye-catches above are in, run `npm run measure` with pointing switched off. Set the genome numbers to zero for the run only, not in the default genome. Give the player new ways to show things:
  - drop the thing in front of it
  - squeak the doll
  - light the candle
  - fill the soup
  - say the word while it is already looking
- **A second way to test: showing by picking up.** Rob likes this one (11/20). You lift a thing into the critter's view and it counts as shown. It gets the naming boost that pointing gives today, so the thing gets the word and the rest are muted. This needs three things:
  - **The game knows what's in your hand.** Today a drag is invisible to the pet: the thing jumps to its new spot only when you let go (`main.ts:510`), and a drag doesn't point. While you hold a thing, it should move with the hand, so the critter sees it move.
  - **Showing lasts a few seconds after you put it down,** fading like pointing does today (about 3 s). Then you can type the word and press Pat with a free hand. With the mic you can also say the word while you hold it.
  - **A range.** Today nearer things just count more, and there's no line for "can't see it". A shown thing counts only within a set distance. **default:** half the room on the floor, the whole room from the platform.
- **A third way: say its name near a thing.** Rob (11/20).
  - **Today:** saying its name with the pointer over the room makes it stop and come to your hand (`language.ts:600`). It looks at the hand, though, so a new word said next can stick to the hand or to "come".
  - **The change:** when your hand is on or right next to a thing, its name means "come and look at this". It comes to the thing and looks at the thing, not the hand. The pull is about as strong as a word it knows.
  - **This also covers things nothing else draws the eye to:** the bed, the lava lamp and the trampoline.
  - **It gives the name a job.** "What feels off" #2 in `app/NOTES.md` says it leaves no reason to call its name first.
  - **Only the name said on its own counts.** **default.** Then "Spot" plus a new word, said together while your hand rests by the food, doesn't send the word to the food.
  - **Limits:** it works only once it has a name, so a newborn still needs another way. On a phone your hand is in the room only while your finger is down, so you'd touch near the thing and use the mic.
  - **Test it two ways:** as an eye-catch only, and with the pointing boost (the thing gets the word, the rest are muted, as if you had tapped it).
- So the test compares four ways of naming:
  - tapping to point (today)
  - showing by picking up
  - saying its name near a thing
  - eye-catches only
- Compare with pointing on, over 30 pets:
  - **Naming:** does a thing's name still take one go (requirement P2)?
  - **Wrong words:** how often does the word stick to the wrong thing?
  - **Teaching time:** how long does it take to name all the things in the room?
- If pointing were removed, every thing would need a way to catch the eye. Rob's note has none for the bed, the lava lamp or the trampoline, so dropping should work for anything you can drag.
- Also tell Rob what removing it would gain:
  - Tapping a thing would only open its button (section 7), so tapping the candle to light it would no longer draw the pet to the flame.
  - The way the player shows things could become the way critters teach each other ("Teaching between critters" in `DESIGN.md`, which has critters "pointing out things").

## 7. Room controls (Rob, 11/20)

This is page work only and doesn't depend on sections 1 to 6, so it can be built first or on its own.

- **A thing's button shows only once you tap the thing.** Rob. Today the round buttons sit on the things all the time: on the candle (light or blow out), the open jack-in-the-box (shut), the doll (squeeze) and the empty bowl (refill).
  - Tap a thing: it is pointed at, as today, and its button appears over it.
  - The button goes away when you tap somewhere else, or after a few seconds. **default**
  - This also removes two awkward cases in `main.ts`: the candle's button lifted to the pet's head while it is held, and the doll's button overlapping the pet.
- **Pressing the button cancels the pointing from the tap that opened it.** **default.** Otherwise tapping the candle to light it would also point at it and draw the pet to the flame.
- **Tap the critter, and a Pat button appears above it.** Rob. This fits "tap the pet, say the word, press Pat".
  - **Keep the Pat and Scold buttons by the text box too.** **default.** When it is guessing a word, the pat has to land the moment it does the right thing. A button that needs a tap first and moves with the pet is too slow for that.
- **The buttons under the room become icons, not phrases.** Rob.
  - The phrase moves to the tooltip and the screen-reader label.
  - The jack's note ("It's shut. It pops when...") moves to the tooltip too.
  - Add the doll (squeeze) and the soup (refill), so all four things have one always-visible icon. **default**
- A first-time hint: "Tap a thing to see what you can do with it." **default**

## 8. Rest and sleep (Rob, 11/20)

Rob: it sleeps and rests a lot, he can't tell sleep from rest, and sleeping with the doll seems to make it more tired.

**Measured today** (30 newborns alone for 10 minutes, the eleventh-pass build):
- **Lying down:** 9.9 s a minute in all.
  - Short lie-downs take 3.6 s of that: 1.2 a minute, 3 s each.
  - Sleep takes 6.3 s: one sleep about every 5½ minutes, 30 s long.
- **76% of lie-downs happen when it is barely tired.** The median tiredness is 0.18.
- **Where it lies down:** bed 37%, doll 21%, lamp 10%, empty bowl 7%, food 7%, and the rest scattered.
- **Tiredness change for each kind:**

| | Each time | Per second |
|---|---|---|
| Lie-down on the bed | −0.12 | −0.037 |
| Lie-down elsewhere | −0.08 | −0.027 |
| Lying down with the doll (the cuddle) | **+0.05** | +0.014 |
| Sleep on the bed | −0.57 | −0.019 |
| Sleep with the doll | −0.51 | −0.011 |
| Sleep elsewhere | −0.51 | −0.011 |

**Why:**
1. **Rest and sleep look the same.** A 3-second lie-down closes its eyes and shows z's (`render.ts:887`), just like sleep. So 1.2 lie-downs a minute look like it keeps falling asleep.
2. **A lie-down always pays a little.** It eases some tiredness at any level, and nothing marks it as pointless when it isn't tired. Food has that check: it only pays above 0.2 hunger. So the pet learns to lie down anywhere.
3. **The doll cuddle raises tiredness.** Lying down with the doll is a rest, not a sleep, and since the eleventh pass a cuddle makes it sleepy. It shows z's, so it looks like sleeping with the doll makes it more tired. A real sleep with the doll lowers tiredness, but only at the floor rate, about 60% of the bed's.

**Changes:**
- **A rest shows no z's.** Rob. **default:** it lies down with its eyes half open. Sleep keeps closed eyes and z's, curled up, so the two look different at a glance.
- **A pat eases tiredness.** Rob. **default:** −0.1 a pat, and a pat doesn't wake a sleeping pet.
- **Sleeping with the doll eases tiredness faster.** Rob. **default:** faster than the floor but still slower than the bed (0.016 a second, between the floor's 0.012 and the bed's 0.02), since Rob's note says the bed is the most efficient.
- **A cuddle with the doll no longer makes it sleepy.** Rob. So lying down with the doll stops adding tiredness.
- **A lie-down only pays when it is tired enough.** **default:** above 0.3. Below that it costs a little boredom, the way eating when full gives a tummy ache.
- **Target:** less time lying down than today's 9.9 s a minute. **default:** about half. Measure it after everything in section 4 that makes it sleepy (holding the doll, the candle's glow, soup, throwing, the low states), because those push the other way. Show Rob the number.

## 9. The jambox (Rob, 11/20)

A new thing in the room: a music speaker. Press it and it plays for 60 seconds.

- **Who can press it:** you and the critter. **Rob.** The critter presses it by pushing or hitting it, so it can learn to put music on when it is bored, tired or upset. If it does, that's a real case for the emergent rule, so measure it.
- **While it plays,** it eases tiredness, boredom and upset. **Rob.**
- **How strong it is depends on distance.** **Rob:**

| Distance from the jambox | Effect |
|---|---|
| Really close | it gets scared, and gets none of the good effects |
| Pretty close | the strongest good effects, and no fright |
| Farther | weaker good effects |
| Out of sight | no effect at all |

  **default bands:**
  - **Really close:** within its reach, 9 steps.
  - **Pretty close:** 9 to 30 steps.
  - **Farther:** fades to nothing at the edge of sight.
  - **"Out of sight":** the same range as "showing" in section 6, so the game has one rule for what it can see: half the room on the floor, the whole room from the platform.
- **Played too much, it makes the pet upset and bored.** **Rob.** **default:** once it has played more than 3 of the last 10 minutes, more music makes it bored and upset instead of easing them, until it has had a rest from it.
- **default numbers at full strength, while it plays:**
  - tiredness −0.004 a second
  - boredom −0.008 a second
  - upset −0.006 a second
  - when really close, scared +0.01 a second (scared now holds, so this lasts)

  All of these go in the genome. The bed should stay the best way to ease tiredness.
- **It is an on/off button: pressing it while it plays turns it off.** **Rob, 11/20.** Until now a press while it played started the 60 seconds again. Now one press plays, the next stops it, and it does not start again by itself. Starting it catches the eye, like a squeak; turning it off does not. The candle is the same kind of button (it already lit and blew out).
  - **The pet's push or hit on a playing jambox also turns it off.** **default.** Turning it off gives it no fun (no boredom relief), so it is not rewarded for it.
  - Log lines: "You turned the jambox off." and "It turned the jambox off." The overuse log counts only the time it actually played.
  - Each toggle shows its state: in the toolbar the candle shows its flame only while lit and the jambox shows sound waves only while it plays; in the room the jambox's badge is a play icon when off and a stop icon while playing. **Rob, 11/20.**
- **The sound:** a short tune made in the browser, the way the squeak's chirp is. No sound files. **default.**
- **Fitting it in:** it is a new class at the end of `CLASSES` (with a playing state, the way the candle has lit and out). It needs a spot in the full room, its own icon and button (section 7), an info card, and its words. Old saves get a jambox when they load.
- Dancing to the music is on Rob's actions list. It is not in this pass.

## 10. Exercise (Rob, 11/20, added mid-pass)

Rob: "repeated 'exercise' should raise hungry and tired a little. including all jumping, throwing, and climbing, as well as pushing/hitting the ball."

- **What counts:** every jump (on the bed, on the trampoline, and on the spot), every throw, every climb onto the platform, and pushing or hitting the ball. **Rob**
- **Each go costs a little hunger and a little tiredness**, so lots of play adds up while one go barely matters. **default:** start around +0.01 of each a go, and tune. _Built at hunger +0.005 and tiredness +0.005 a go: at 0.01, newborns in the small room tipped into a stupor inside two minutes, and a cared-for pet lay down more._
- **Unpunished**, the way walking's tiring is today, so the pet doesn't learn to stop playing. Numbers in the genome. **default**
- These stack with the costs already there (the bed bounce's tiring, the ball's pointless-effort tiredness). Say in the notes what each action now costs in total.
- Measure it: it mustn't cut play much, or push lying down above the section 8 target.

## The object-effects graph

HQ keeps a claude.ai graph of how each thing affects each feeling. It is built from `world.ts`, `genome.ts` and `sim.ts`, and HQ refreshes it after this pass. Keep every object's effects in those places, as now, so the graph can be rebuilt from the code.

## Watch for

- Feelings that don't fade, plus death, make the world much harsher. That fixes "the health loop has gone quiet" (What feels off #1), but it could overshoot. Measure first.
- Old saves have to load. A saved pet with some upset, sore or scared will now keep it.
- Each new verb (throw) must not slow down teaching (requirement P4).
- Requirements and goals in `status.json` that change: P8 (death). Goal 8 (innate behaviours) gains the low-state looks.

## Later, not this pass: when a critter learns the wrong word (Rob, 11/20)

Rob asked what should happen when a critter learns the wrong word. His answer: let it play out, make it easy to spot, and let the player fix it with pat and scold. The game never corrects it on its own.

- **Today:** a scold fixes a word only while the critter is still unsure of it (`denyPending` in the `scold` case in `sim.ts`). Once it knows the word, a scold punishes the action but leaves the word alone. A firmly known word changes slowly (`stability` 0.8), so the only fixes are slow re-teaching or the × forget button, which `app/NOTES.md` calls a debugger's tool.
- **Let it play out.** It acts on the wrong meaning and uses the wrong word in its own speech. No automatic correction.
- **Make it easy to spot.** The thinking panel shows what each word means. Add "why it thinks that" from the event log (Rob's "Mistakes with receipts" idea in `DESIGN.md`).
- **Fix it with pat and scold.** A scold right after it acts on a word it knows also weakens that word's link to what it just did. The effect is smaller than for an unsure word, because old habits stick. Saying the word and patting the right thing then moves the meaning over. **Target:** a firmly wrong word is fixed in 2 or 3 corrections. Measure it.
- **Show doubt.** When a word is torn between two meanings, it pauses and tilts its head. Head tilt for confusion is on Rob's actions list.
- **Hide the forget ×** in a debug option once fixing works.
- **Stakes:** a wrong word ("eat" meaning "jump") can cost a hungry critter time, but never its life by itself. Its urge to bite when hungry, and feeding by hand, still feed it.
- **With more critters:** a wrong word can spread. Once several critters share it, it's their word: the start of a dialect ("Teaching between critters" in `DESIGN.md`). Don't correct it. The player can teach their own word alongside, since two words for one thing already work.
