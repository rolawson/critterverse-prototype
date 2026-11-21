# Critters: the thirteenth pass, from Rob's answers (11/20)

Source: Rob's answers in chat on 11/20 to the calls the twelfth pass left open, and seven things he added later the same day (sections 8 to 14: a plant, a water urn, boredom in a bare view, glimmers between things that go together, a lava lamp that switches on and off, a thing that lets it down, and a jack-in-the-box that's fun as well as scary). Sections 15 and 16 came from the dashboard's balance score that evening. Where Rob answered, it says **Rob**. Where HQ filled a gap, it says **default**: check those with Rob if they matter.

**Order. default:** build sections 2 to 7 first, then 8 to 14, then measure section 1's target with everything in. The new things pull both ways: the boredom rule makes it harsher, the water and the flower make it gentler.

**Not built yet.** When the pass is done, move what was built into `DESIGN.md` and `app/NOTES.md` as usual, and update `status/status.json` by the steps in `status/README.md`. The twelfth pass's plan is in git (`git show 29526ef:NEXT-PASS.md`); what it built is in `app/NOTES.md`, "Twelfth pass".

## 1. How harsh: a few die

- **Today** (twelfth pass, measured): a newborn left alone dies 14 times in 30 within 10 minutes, and 30 in 30 within 20. Fed by hand and then left alone, 16 of 30 die, of upset. A light touch (a pat every 30 s, food when hungry, soup refilled) loses 1 of 30.
- **Target. Rob:** left alone for 20 minutes, a few die. **default:** 2 to 6 of 30. With a light touch, none. Fed by hand and then left alone, no more than left alone from birth.
- **How. default:** section 2 first (more things ease upset). If that doesn't reach the target, tell Rob before changing how upset climbs, the low states or the death clock.
- Death still counts only while the game is in view.

## 2. More things ease upset, a little (Rob)

Today only the doll cuddle, the trampoline, climbing, soup and the squeak ease upset.

| Thing | What it does | Upset eased (**default**) |
|---|---|---|
| Apple | eats it | −0.04 a bite |
| Ball | pushes, hits or throws it | −0.03 a go |
| Bed | rests or sleeps on it | −0.002 a second |
| Lit candle | sits in its glow (within its light, beyond its reach) | −0.001 a second |
| Lava lamp | watches it | −0.01 a second |
| Your hand | nuzzles or paws it | −0.04 |
| Pat | you pat it | −0.04 a pat |

- **Small on purpose. default:** the doll cuddle (−0.03 a second), soup (−0.12) and the trampoline (−0.15) stay the strong comforts.
- **What counts as relief. default:** the critter's own actions (the apple, ball, bed, lamp and hand) count as relief, so it can learn to calm itself by playing. That's the emergent rule at work, so measure whether it does. The pat's part and the candle's glow are quiet (no reward of their own), like the pat's tiredness and fear relief today, so a pat teaches as strongly as before.
- Every number goes in the genome, so the object-effects graph picks it up.

## 3. Pointing only at what it can see (Rob)

- **Rob:** tapping to point is very convenient, so it stays. Holding a thing up is hard; it stays too, but it isn't the main way.
- **Rob:** a tap points only at a thing within the critter's sight. Sight is the one rule the game already uses (`inSight`): half the room's width on each side on the floor, the whole room from the platform.
- **Today** a tap points at anything in the room: the `point` case in `sim.ts` has no sight check.
- **default:** a tap on a thing out of sight makes no point and clears any earlier one. The thing doesn't light up, and a hint says "It can't see that from here." The thing's round button still shows, so you can still light a far candle or play a far jambox.
- **Check:** teaching time (requirement P4) holds. Most teaching happens close up.

## 4. Waking up (Rob)

Today it wakes by itself, or when you feed it, say a word it knows, or pull the bed or doll out from under it. A pat doesn't wake it.

- **One pat doesn't wake it; a few do. Rob. default:** 3 pats within 5 seconds. Each pat still eases tiredness (−0.1).
- **These wake it. Rob:** the jambox turned on nearby, the doll squeezed (its squeak), the jack-in-the-box popping open. **default:** "nearby" means within its sight, the same range the music works in. Asleep it hears rather than sees, but one range is simpler.
- Woken by a fright (the squeak or the pop), it also gets the fright's tiredness drop (section 5).
- **A lit candle nearby spoils sleep. Rob:** "like sleeping with the lights on". **default:** within the candle's light, sleep eases tiredness at half the rate. The sleep doesn't last any longer because of it, so it wakes less rested and lies down again sooner.
- **The glow still makes it drowsy. Rob:** it both lulls it and spoils its sleep ("kinda funny"). Keep `candleDrowsyPerSec`.

## 5. Rest and sleep rest it more (Rob)

- **Today:** alone, it lies down 10.6 s a minute. The target is about 5 (twelfth pass, `app/NOTES.md`). **Rob:** it should be less.
- **The lever:** it sleeps long enough to sleep its tiredness off at that spot's rate, within the genome's limits (`fallAsleep` in `sim.ts`). So a sleep that rests it more is a shorter sleep.
- **Rob's order**, with today's rates and **default** new ones (tiredness eased each second):

| Where | Rob | Today | New (**default**) |
|---|---|---|---|
| Sleep in bed with the doll | quite effective, especially with the doll | (doesn't exist) | 0.07 |
| Sleep in bed | quite effective | 0.03 | 0.05 |
| Sleep by the doll, away from the bed | (pretty effective) | 0.024 | 0.035 |
| Sleep anywhere else | pretty effective | 0.018 | 0.03 |
| Rest in bed | pretty effective | 0.018 | 0.03 |
| Rest anywhere else | somewhat effective | 0.01 | 0.015 |

- **"With the doll". Rob:** the doll just has to be near the critter and the bed. **default:** within the critter's reach (9 steps) while it sleeps on the bed. You can drag the doll there. The critter learning to bring the doll to bed itself is not this pass: see "Bringing the doll to bed" below.
- The bed keeps easing soreness as it does now.
- **A fright eases tiredness a lot. Rob. default:** tiredness falls by as much as fear rises: the jack's pop (+0.45), a fresh squeak (+0.3), a fall from the platform (+0.25), the jambox up close (+0.01 a second). It is quiet (no reward), so it doesn't learn to scare itself awake.
- **Tune to the target**, then check that `sleepMinSec` and `sleepMaxSec` aren't holding sleeps long. Measure alone and with a light touch, and show Rob both numbers. The jambox's tiredness relief stays below the bed's.

## 6. Learning to leave the lit candle alone (Rob)

- **Rob:** over time it should learn to stop doing certain things to the lit candle.
- **Why it doesn't today** (ninth pass, `app/NOTES.md`): the lesson sticks to one action at a time. Burned for pushing the candle, it still bites, grabs and swats it. There are six ways to touch it (push, hit, bite, grab, carry, throw), so six lessons. By minutes 8 to 10, a burned critter touches the lit candle as often as an unburned one touches the unlit candle.
- **Change. default:** a touch that hurts teaches every touching action on that thing at once. When pain punishes a touch, the same punishment reaches every touching action, but only on the connections about that thing (seeing it, and each feeling paired with seeing it). Its general habits (bias, and feelings on their own) aren't touched. So it learns "don't touch the lit candle" without learning "don't grab anything".
- **Only pain spreads. default.** Yuck (biting the bed) and the jack's fright stay one action at a time.
- Looking at the candle and sitting in its glow stay fine, and still pay.
- It shouldn't spread to the unlit candle, which the brain already tells apart from the lit one.
- **"Over time"** is the usual fast and slow weights: one burn helps, and repeats make it last.
- **Target. default:** by minutes 8 to 10, a burned critter touches the lit candle less than a third as often as an unburned one touches the unlit candle. Touches of other things don't change.
- This changes the learning rule, so the teaching tests must still hold.

## 7. Why three words got harder to teach (Rob: look into it)

The twelfth pass measured three drops, and `app/NOTES.md` gives first guesses. Test each guess: turn the suspected cause off in a test run and see whether the number comes back. Report what you find. Fix it only where the fix is within Rob's answers in this plan; otherwise propose.

| Word | Now | Was | First guess |
|---|---|---|---|
| "lonely" (a feeling word) | 15 of 30 learn it | 27 | Loneliness builds more slowly now, and upset that won't go away gets in the way. Section 2 should help. |
| "sleep", said to a tired pet | 21 of 30 | 30 | A pat no longer wakes a critter that fell asleep before the word, and patting it in its sleep names the thing it sleeps on. Section 4 (a few pats wake it) may help. |
| "eat", to a hungry pet with the apple back | 52 of 90 eat within 8 s | 73 | More of them bite whatever they're looking at, often the bed or the ball. |

- **Loneliness. Rob:** a pat or naming something should make it less lonely. It already does: a pat eases loneliness a lot (−0.25) and anything you say eases it a little (−0.04). **No change. default:** raising them would make "lonely" harder to teach, since the word can only be taught while it feels lonely.

## 8. A plant that grows (Rob, added 11/20)

**Why. Rob:** to test a mostly passive decor object whose effects change as it changes over time.

- **Five stages. Rob:** from a little sprout to a beautiful flower, each stage longer than the one before. **default:** sprout, seedling, leafy, in bud, in flower. Each step takes half again as long as the one before: 2, 3, 4.5 and 6.75 minutes of game time. On its own that's about 16 minutes from sprout to flower. It stays in flower until the flower is eaten.
- **By a window it grows faster. Rob.** **default:** twice as fast. "By a window" means under one. Today the windows are only drawn (`render.ts`). They become part of the room in `world.ts`, at today's places (about steps 42 to 58, 116 to 133 and 191 to 205), and the view draws them from there.
- **Watered, it grows faster:** section 9.
- **Moving it. default:** you drag it, like anything else. The critter can't pick it up (a pot is heavy, like the lava lamp). Pushing or hitting it nudges the pot.
- **It never wilts. default.** Left alone, it just grows slowly. Wilting is a later choice.
- **Game time only. default:** it grows while the game is open. Whether time passes while the game is closed is still an open question in `status.json`.

**Looking at it eases upset and loneliness. Rob:** the bigger the plant, the stronger. **default** (a second, while it watches):

| Stage | Share | Upset | Loneliness |
|---|---|---|---|
| Sprout | 0.2 | −0.003 | −0.002 |
| Seedling | 0.4 | −0.006 | −0.004 |
| Leafy | 0.6 | −0.009 | −0.006 |
| In bud | 0.8 | −0.012 | −0.008 |
| In flower | 1 | −0.015 | −0.01 |

- For scale: section 2 gives the lava lamp −0.01 upset a second, and loneliness drifts up 0.0015 a second.
- Looking is its own action, so by section 2's rule it counts as relief. A bigger plant should earn more looks as it grows. **Measure** looks a minute, by stage.
- **In flower it catches the eye a little. default:** half the lava lamp's pull (0.08).

**Eating the flower cures it and cuts the plant back to a sprout. Rob.**

- **It cures at a rate, not at once. Rob.** **default:** a bite eases each feeling it's low in by 0.05 straight away. Then, for a minute, each one eases 0.01 a second more, down to 0.6 at the lowest (where low states start to end). A feeling at its worst (0.95) gets back to 0.6 in about 30 seconds. Low states then end the usual way.
- **Why the first part lands at once. default:** the brain learns only from what happens within a few seconds. The bite's 0.05 is a reward, so a low critter can learn that the flower helps. The rest of the cure is quiet (no reward); otherwise it would reward whatever the critter happened to be doing during that minute.
- **The death clock** isn't cleared. It runs back down, as usual, once the feeling is under 0.95. So the flower saves a dying critter only if it eats it in time.
- **Soup stays the other medicine:** it only speeds recovery once the feeling has eased. The two can work together.
- **Eaten while it's well (in no low state). default:** bitter (upset +0.04, the soup's ache), and the plant is cut back anyway. So it should learn to save the flower for when it's low. **Measure:** of the flowers eaten, how many were eaten while it was low.
- **Bitten before it flowers. default:** leafy and bitter, like biting a toy (upset +0.025). The plant isn't harmed.
- **Two things to the brain. default:** "plant" (sprout to bud) and "plant in flower", the way the brain tells the lit candle from the unlit one. So it can learn to eat the flower without learning to bite the sprout.

## 9. A glass urn of water (Rob, added 11/20)

**Why. Rob:** to test nurturing an object to make it more effective. Could a critter learn to look after an object on its own? (The answer is at the end of this section.)

**Drinking. default:** it's the eat action on the urn, so there's no new verb and teaching stays as fast (the caution in `ACTIONS.md`). The log says "drank the water".

| Feeling | Rob | A drink (**default**) | For scale |
|---|---|---|---|
| Hunger | better than soup | −0.38 | soup −0.3, the apple −0.45 |
| Tiredness | very effective | −0.3 | a pat −0.1 |
| Upset | a bit | −0.04 | section 2's small comforts |
| Scared | a bit | −0.04 | |

- **How much water. default:** the urn holds 3 drinks. A drink or a watering uses one. Empty, it stays empty until you refill it with its round button, like the soup. The view shows the level.
- **Drinking when there's nothing to ease. default:** like the soup, a small ache (`soupWorthAbove`, `soupAche`).
- **Handling. default:** it can be picked up and carried. Knocking it over (hit) spills it all, with no upset: it's only water. Throwing it spills it where it lands. Nothing breaks.
- **Two things to the brain. default:** "water" and "empty urn", like the soup and the empty bowl.

**Dropped by the plant, it waters the plant. Rob.**

- **"By" the plant. default:** within reach (9 steps) when the critter lets go of it, or when you drag the urn there. An empty urn waters nothing.
- **What water does. default:** a watered plant grows twice as fast for the next 5 minutes. Watering again in that time restarts the 5 minutes; it doesn't add up. By a window and watered, it grows four times as fast, so it can flower in about 4 minutes.
- **The payoff at the time** is the glimmer (section 11).

**Could it learn to look after the plant by itself? HQ's answer: not for the plant's sake, not with today's brain.** It's the same need as bringing the doll to bed (below). The real payoff, a bigger plant that comforts it more, comes minutes later, from a different action (looking). The brain's credit for an action fades within seconds. What this pass can show:

- **By chance, then by habit, with the glimmer.** Section 11 pays it at the moment it puts the urn down by the plant, and lets it know what it's holding, so "holding the water, go to the plant" can form. **Measure** it there.
- **Taught.** A pat right after it drops the urn by the plant is a reward, like any habit you teach. **Measure:** how long it takes to teach it to water the plant.
- **For the plant's sake: rung B4.** Once the brain can learn a step whose payoff comes later from another thing, watering for the plant's sake comes with it, along with harvest-then-eat and the doll to bed.

## 10. Boredom builds faster in a bare view (Rob, added 11/20)

- **Rob:** boredom builds faster when there are fewer things in view.
- **"In view". default:** things within its sight (`inSight`) that are in the room, not counting your hand. Up on the platform, that's everything.
- **How much faster. default:** today's rate (0.006 a second) when it sees 10 things or more, up to twice that when it sees none, in a straight line between. With the plant and the urn the full room has 13 things. From the middle or the platform it sees all of them, so nothing changes there. By the bed or the jambox it sees about 6 to 8, so boredom builds 1.2 to 1.4 times as fast.
- **Asleep. default:** the rule is for when it's awake. Asleep, boredom builds as it does today.
- **The small classic room. default:** the rule holds there too (3 things, 1.7 times as fast). Fix the older tests that use it rather than exempting the room.
- **What it should do:** in a corner it gets bored sooner, so it should drift back to the middle more often. Boredom has a low state (depression) and can kill, so check section 1.
- Both numbers go in the genome (**default** names: `boredomBareTimes` 2, `boredomBusyAt` 10).
- **The balance score. default:** `balance.ts` reads both numbers, and the Bored card draws two build-up lines: a full view and a bare one. Today it draws one, at today's rate.

## 11. Glimmers: things that go together (Rob, added 11/20)

- **Rob:** some things glimmer when they're next to a thing they go with. The glimmer pays the critter at once, so it can link the two.
- **The pairs. Rob:** the doll with the bed, the water with the plant, the plant with a window.
- **"Next to". default:** within reach (9 steps); for the plant, under a window.
- **The look. default:** a soft sparkle over both things for about 2 seconds. It catches the critter's eye, the way a drop does (`dropCatch`).
- **The payoff. default:** boredom eases 0.1 at once, the same as throwing the apple. Watering's payoff is this glimmer.

**Guards. default** (without them it goes wrong):

1. **It pays only when the critter made the pair**, by putting the thing down or throwing it so it lands there. When you make a pair, it glimmers and catches the critter's eye, but pays nothing. Otherwise it would reward whatever the critter happened to be doing.
2. **It pays only when the pair does something.** The water pays only when it really waters the plant (the urn has water, and the plant isn't already watered). The doll and the bed pay once, then not again until they've been apart for 2 minutes.
3. **It wears off with repeats**, like the squeak. Each glimmer of a pair pays 70% of the one before, and it forgets half of that every 2 minutes. So it can't farm glimmers by picking a thing up and putting it down again.
4. **The plant and the window are a hint for you.** The critter can't move the pot, so this pair only glimmers when you put the plant under a window, and pays nothing.

- Every number goes in the genome. Glimmer pay set to 0 turns the payoff off, for testing rung B4 later without it.

**Knowing what it holds. default** (the brain change that makes the glimmer link the two things):

- **Today:** the decision layer has one input, "holding something", and doesn't know what. The attention layer has none: it hears only feelings and words. So a glimmer alone would teach "holding something and looking at the bed, put it down". Nothing would send it to the bed because of what it carries.
- **Change:** both layers get a "holding: X" input for each thing, as strong as seeing a thing (`seeActivity`). The general "holding something" input stays.
- **What it can then learn:** where it looked when the glimmer came gets credit, so "holding the doll, look at the bed" grows. The decision layer learns "holding the doll and seeing the bed, put it down".
- **The credit has to reach back.** It walks 24 steps a second, and credit for an action halves every 3 seconds. The doll starts 18 steps from the bed, so the grab, the look and the drop all fit. Keep the urn within about 40 steps of the plant (under 2 seconds' walk).
- **Measure:** of 30 untaught critters over 20 minutes, how many bring the doll to the bed, how many water the plant, and whether they do it more in the second 10 minutes than in the first. Then the same with the glimmer pay at 0, to compare.
- **Check:** teaching time (requirement P4) with the new inputs, and whether it carries things about much more than before.
- This is one piece of rung B4. The other piece, a payoff that comes minutes later, is still for later.

## 12. The lava lamp turns on and off (Rob, added 11/20)

- **Rob:** it has to be turned on and off. Its blobs only move while it's on. On, it gives off a lot of light, so it's hard to rest or sleep near it. Off, it does nothing.
- **States. default:** off and on, two things to the brain, like the candle and the jambox. It starts off in a new room; an old save's lamp comes in off too, with a notice.
- **Switching it. default:** its round button, like the jambox's. The critter can switch it too by pushing or hitting it (the jambox's rule). Switching it on catches its eye as the blobs start (the music's catch, 0.6), with no fun of its own; the fun is in watching it.
- **On:** watching it eases boredom as today (`lampLookPerSec`), and upset by section 2's amount. It catches the eye as today (`lampDrawsEye`).
- **Its light. default:** like the candle's light, but more. Things within 35 steps catch the eye up to +0.35 more, the nearer the more (the candle: 30 steps, +0.25). Within that light, rest and sleep ease tiredness at a third of the rate (section 4 gives the lit candle half). Where the two lights overlap, the stronger one counts. Unlike the candle's glow, the lamp's light doesn't make it drowsy.
- **The bed is in its light.** The lamp stands 31 steps from the bed, so a lamp left on spoils sleep in bed. Turning it off at bedtime is your job. That's the point (**default**); say if the lamp should move.
- **Off:** no blobs, no light, no catch, and watching it is an ordinary look.
- **Harshness:** a lamp that starts off takes away a comfort a critter left alone had. Measure it in section 1.
- **Measure:** does a bored critter learn to switch the lamp on and watch it?

## 13. A thing that lets it down (Rob, added 11/20)

- **Rob:** when a thing isn't doing what the critter wants from it, that upsets it a little. Seeing the empty bowl while hungry for the soup is upsetting.
- **The rule. default:** while it looks at a thing that can't give it what it needs right now, upset rises 0.01 a second. It's a punishment, so it learns to look elsewhere rather than stare at the empty bowl.
- **Only when it expects it. default:** only once that thing has eased that feeling for it before (the way the doll is only company once it has squeaked), and only while the feeling is strong enough to show (`feelAbove`). A newborn doesn't know the bowl ever held soup.
- **The cases. default** (things it can't fix itself):

| Thing, as it is | It wanted | While it feels |
|---|---|---|
| Empty bowl | soup | hungry |
| Empty urn (section 9) | water | hungry or tired |
| Plant not in flower (section 8) | the flower | in any low state |

- **Not things it can switch on itself. default:** the jambox and the lava lamp when off. It can press them, so a let-down would only teach it to look away. Say if they should count too.
- **The look:** a small frown while it looks at the thing, so you can see what it's missing and refill the bowl.
- **Measure:** seconds spent looking at the empty bowl while hungry, before and after; and that it doesn't add deaths in section 1.

## 14. The jack-in-the-box is scary and fun, and a little company (Rob, added 11/20)

- **Today:** the pop is a fright (scared +0.45) and upsets it (+0.1). The open jack does nothing when boinged.
- **Fun. Rob.** **default:** the pop also eases boredom 0.15 (the trampoline's amount). Boinging the open jack eases boredom 0.05.
- **Company. Rob:** it's a doll of sorts. **default:** the pop eases loneliness 0.05, and boinging the open jack eases it 0.03.
- **It gets used to the fright. default:** like the squeak, each pop scares it 80% as much as the one before, and it forgets half of that every 90 quiet seconds. So it starts out scary, and the fun wins once it's used to it.
- **Kept:** the pop's upset (+0.1, twelfth pass) and section 5's fright that clears tiredness, which shrinks along with the fright.
- **Every number goes in the genome**, with names of its own (`jackFun`, `jackCompany`, `jackGetsUsed`, and so on).
- **Measure:** pops per 10 minutes for a critter left alone, before and after, and whether it comes back to the jack once it's used to it. The ninth pass's lesson (it pops the jack a third as often after a fright) will weaken on purpose; report by how much.

## 15. Getting about tires it (Rob, added 11/20)

- **Rob:** all exercise should raise tiredness, especially jumping and climbing. That includes walking, picking things up and so on.
- **Today:** walking tires it 0.0024 a second (`walkTirePerUnit` 0.0001 a step at 24 steps a second), about +0.14 for a minute of non-stop walking. Each jump, throw or climb adds +0.005 (`exerciseTire`), and a throw +0.02 on top (`throwTire`). Pushing something heavy adds +0.03. Picking up and carrying add nothing. By itself it gets 0.06 a minute more tired. On the dashboard's grid, the "Body: walking" and "Body: exercise" rows show how small this is next to sleep.
- **How much. default:**
  - Walking twice as tiring (`walkTirePerUnit` 0.0002).
  - Each jump and climb +0.03 (`exerciseTire` 0.03); a throw keeps its +0.02 on top.
  - Picking something up +0.01 (new `grabTire`).
  - Carrying +0.0001 a step on top of walking (new `carryTirePerUnit`), so carrying the doll to bed costs a little.
  - Exercise makes it hungrier as it does today (`exerciseHunger` 0.005) unless Rob says otherwise.
- **What it should do:** a busy critter gets sleepy sooner and sleeps more often; a still one less. Measure how often it sleeps a minute, before and after.
- **The balance score. default:** `balance.ts` works out how often a sleep comes round from how tired it gets while busy (by itself, plus walking half the time and a jump a minute), not by itself alone as now (about every 10 minutes). Tired's raised side and the sleeps' share both grow.

## 16. Where the numbers and play disagree (from the balance score, 11/20)

The dashboard now marks each feeling where the numbers in the code and the measure in play disagree. Today:
- **Harder in play: Hungry, Lonely, Upset.** The apple comes back 6 seconds after it's eaten, yet 11 of 30 critters left alone died hungry. Find out whether it doesn't eat when hungry, can't get to the apple, or is put off by tummy aches. For Lonely, a sleep with the doll comes round about every 10 minutes, and squeezing the doll comforts it but frightens it (+0.3). Upset's strongest ease is the jambox's music, which it has to turn on.
- **Kinder in play: Sore.** It keeps away from the lit candle, so the burns the numbers count once a minute rarely happen. Nothing to change.
- **What to add. default:** `npm run measure -- balance` also counts how often each thing raised or eased each feeling, a minute, left alone. The dashboard shows that beside how often the code says it could come round, and the score can use what it really does once that's in.
  - *Built (11/20, side session).* The counts are in `status/balance-measured.json` under `uses`, and on the dashboard in the effects table and under each card's strongest ease. Left alone (a minute of a critter's life, strongest ease against what the code assumes): **Hungry** eats the apple 1.8 times a minute (the code assumes 1) but each bite eases it only 0.11 (the code has 0.45), so it eats often when barely hungry; **Lonely** sleeps with the doll 0.015 times a minute (about once in 67 minutes; the code assumes once in 10); **Upset** has the jambox's music 0.05 times a minute (the code assumes 1), each time easing it by 0.03 (the code has 0.36). The score doesn't use them yet.

## Fitting them in (sections 8, 9 and 11)

- **The room. default:** add the two things to the full room. Widen it if they don't fit (about 25 steps), and show Rob a screenshot. The plant starts on the floor away from a window, a short drag from one. The urn starts with the apple and the soup, within about 40 steps of the plant.
- **Words.** Each new thing gets the usual instinct: hear its word, look at it.
- **Old saves.** The new things join the room (the plant as a sprout, the urn full), with a notice, as in the ninth pass. The brain gains four things (plant, plant in flower, water, empty urn) and the "holding: X" inputs, all starting at zero.
- **Info cards and the graph.** Both things get their info cards ("show the numbers"), and every number goes in the genome.

## The object-effects graph

HQ refreshes the claude.ai graph after this pass. Keep every object's effects in `world.ts`, `genome.ts` and `sim.ts`, as now, so the graph can be rebuilt from the code. That includes the plant (by stage) and the water.

## Watch for

- The new comforts near the candle (its glow eases upset) may keep the critter by the flame more. The burn lesson (section 6) should hold the touches down. Measure them.
- Shorter sleeps mean more of them. Measure the total time lying down, not the length of a sleep.
- A fright that clears tiredness: check a critter can't be kept going on frights alone. Fear and upset rise with each one, so it should cost.
- The flower can save a dying critter if it eats it in time. With the plant in the room, a critter left alone may eat the flower when low and live. The plant starts as a sprout and flowers at about 16 minutes on its own, inside the 20-minute test. Measure section 1 with the plant as a newborn's room has it.
- Glimmers: watch for a critter that keeps picking things up and putting them down. Guard 3 should stop it; measure drops a minute before and after.
- The water eases tiredness a lot, so it may lie down less. That's section 5's direction, but measure lying-down time with and without the urn so the two aren't confused.
- Boredom in corners: the bed is in one. Measure time spent in each corner before and after section 10.
- Old saves have to load.
- Teaching time (requirement P4) must hold. Four more things in the room give the attention layer more to choose from.
- **The balance score.** The dashboard scores how balanced each feeling is, read from the code (`app/src/core/balance.ts`; how it's worked out is on the dashboard). On 11/20 it began counting how often each thing can come round: a sleep about every 10 minutes, and the soup not at all without you. Before this pass (out of 100, 100 is even):
  - hungry 56 and tired 67 (a little easy);
  - bored 27 (too easy);
  - lonely 99 and upset 84 (about even, but harder in play);
  - sore 4 (too hard, but kinder in play);
  - scared 11 (too hard).

  Report the after scores beside these, and say which ones play still disagrees with. The plant, the water, the glimmer, the lamp's light, the let-down and the jack's fun add effects, so `balance.test.ts` will fail until `balance.ts` reads them; that's on purpose.

## Later, not this pass: bringing the doll to bed (Rob, 11/20)

Rob asked whether the critter should learn to bring the doll to the bed, and called it a structural question rather than a task. HQ agrees. The brain learns "this action on this thing, right now, felt good or bad", and the credit fades within seconds. Where it looks can't depend on what it holds: the attention layer only hears feelings and words. So carrying the doll to the bed gives it nothing it can feel at the time; the payoff comes later, from a different thing. That's the same need as "harvest, then eat" in rung B4 (`DESIGN.md`, Roadmap). Build it once there, for every two-step chain, and bringing the doll to bed comes with it. So does watering the plant for the plant's sake (section 9).

**Update (Rob, 11/20):** this pass tries a short cut for two pairs. The glimmer (section 11) pays at the moment the doll lands by the bed, and the brain learns what it holds. That can teach the habit without B4. B4 is still what lets a later payoff teach any chain, with no pair picked by hand.

## Built (11/21, pass 15, not merged): when a critter learns the wrong word (Rob, 11/20)

**Built** on branch `claude/pass-15-7d26d9` (`107513a`): a firmly wrong "eat" is fixed in a median 3 corrections (2 with the apple shown), the head tilts, the forget × is behind a debug switch. What was built and measured: `app/NOTES.md`, "Fifteenth pass". The plan as written:

Rob asked what should happen when a critter learns the wrong word. His answer: let it play out, make it easy to spot, and let the player fix it with pat and scold. The game never corrects it on its own.

- **Today:** a scold fixes a word only while the critter is still unsure of it (`denyPending` in the `scold` case in `sim.ts`). Once it knows the word, a scold punishes the action but leaves the word alone. A firmly known word changes slowly (`stability` 0.8), so the only fixes are slow re-teaching or the × forget button, which `app/NOTES.md` calls a debugger's tool.
- **Let it play out.** It acts on the wrong meaning and uses the wrong word in its own speech. No automatic correction.
- **Make it easy to spot.** The thinking panel shows what each word means. Add "why it thinks that" from the event log (Rob's "Mistakes with receipts" idea in `DESIGN.md`).
- **Fix it with pat and scold.** A scold right after it acts on a word it knows also weakens that word's link to what it just did. The effect is smaller than for an unsure word, because old habits stick. Saying the word and patting the right thing then moves the meaning over. **Target:** a firmly wrong word is fixed in 2 or 3 corrections. Measure it.
- **Show doubt.** When a word is torn between two meanings, it pauses and tilts its head. Head tilt for confusion is on Rob's actions list.
- **Hide the forget ×** in a debug option once fixing works.
- **Stakes:** a wrong word ("eat" meaning "jump") can cost a hungry critter time, but never its life by itself. Its urge to bite when hungry, and feeding by hand, still feed it.
- **With more critters:** a wrong word can spread. Once several critters share it, it's their word: the start of a dialect ("Teaching between critters" in `DESIGN.md`). Don't correct it. The player can teach their own word alongside, since two words for one thing already work.

## Built (11/21): the critter hears a near-word as a word it knows (Rob, 11/20)

**Done:** both parts are on main: the mic's spelling (`707334a`, 11/20) and the critter asking "bed?" (`f6b139b`, 11/21). The wrong-word fix it was to be built with (the section above) and the praise and scold words (below) were built in pass 15 (11/21), not merged yet. The plan as written:

Rob: the mic is unusable because spelling is so unforgiving. He says "beddy" and it writes "betty", "beddie" or "baddie"; he says "sleepa" and it writes "sleeper" or "sleepah". He asked for the mic to choose near-words already in the vocabulary, and for the critter itself to approximate to the nearest word when appropriate.

- **Two parts.** The mic part (same sound, different spelling, fixed quietly in `app/src/view/soundalike.ts`) was built alongside the thirteenth pass and merged into main on 11/20 (`707334a`; see "Mic spelling" in `app/NOTES.md`). This part is the critter's. It waits for the thirteenth pass, because it changes the save (the thirteenth pass moves it to version 12) and the pat and scold handling in `sim.ts`.
- **What it does. default:** a word it doesn't know yet (never met, or met but not known) that is one sound away from a word it knows (one vowel off, "baddie" for "beddy" or "bad" for "bed", or one letter more or less in a longer word) is heard as that word, but unsure. It says "bed?" and acts on it at half strength. A pat means yes: the new spelling joins the word, so next time it's heard plainly. A scold means no: the two are kept apart for good, and the new one is learned as a word of its own.
- **It asks, never swaps quietly.** A different real word is often one vowel off ("buddy", "body"), so the critter checks instead of assuming. Because it asks, short words count too. That's the only fix for "bad" heard for "bed" (Rob, 11/20): the mic can't choose between two words the pet has met. Two words it already knows are never mixed up.
- **Typed and spoken alike.** It's the core, so a typo gets the same "beddy?".
- **Your typed spelling wins. default:** type a word that sounds the same as one it learned from the mic, and the word takes your spelling: it shows "beddy", not "betty".
- **How forgiving its ears are** is a genome number, so critters can differ.
- **Goes with** "when a critter learns the wrong word" above: both are fixed with pat and scold, so build them in the same pass.
- **Measure:** teaching time for "beddy" and "sleepa" with a stand-in player who misspells them a third of the time, against one who never does.

## Built (11/21, pass 15, not merged): praise and scold words (Rob, 11/20 and 11/21)

**Built** on branch `claude/pass-15-7d26d9` (`2582e00`): "no" and "good" known in 3 pairings, teaching by "good" 8% slower than Pat, "good" at 38% of its pull after 20 unbacked uses, "no candle" just short of its target. A spoken "no" scolds only once it is its word for its hurt cry (the plan's default, below). What was built and measured: `app/NOTES.md`, "Fifteenth pass". The plan as written:

Rob wants to praise and scold in words as well as with the Pat and Scold buttons, so a sentence can carry more ("no touch candle"). His idea: a word heard while it's patted again and again means yes; a word heard while it's scolded again and again means no. **Any words work:** "good" and "no", "yes" and "stop", or the player's own. Nothing in the critter knows English. **Rob's call (11/21): they are its words for its two cries.**

- **Today:** three quick pats make it squeal and a scolding makes it yelp. A word said straight after a cry, then a pat, becomes its word for that cry in two goes ("ouch", "yay"; sixth pass in `app/NOTES.md`), and from then on it says the word instead of crying. Without the pat, a word said after a cry links to it only weakly (`innerCap`). Hearing a cry word later does nothing to it.
- **Teaching. default:** say the word straight after the cry (within `yelpWordWindowSec`), each time. No pat needed, since patting to confirm a "no" is backwards. Each pairing counts as about a third of a pat's "yes", so it takes a few, as Rob described. The pat route still works. **Target:** known after 3 pairings. Measure it.
- **Order matters.** A word said before a pat or a scold still names what it's doing. The praise or scold word comes after.
- **The one new rule: hearing it brings back a little of the feeling.** A word whose main meaning is a cry gives a share of that cry's reward or punishment. **default:** about half a single pat or scold, as genome numbers. It also answers like the buttons: "yes, that" or "no, not that" for a word on its mind. It doesn't ease loneliness, fear or tiredness; those still come from your hand.
- **Only words already on its mind.** In "jump good", "good" must not answer "jump" from the same sentence before it has jumped. Same trap as the sixth pass's "good dog, jump" bug.
- **It wears off. default:** each time the word is heard without a real pat or scold (or that cry) within a few seconds, its pull drops a little; each time it's backed, the pull recovers. The meaning stays; only the strength of the feeling it brings back changes. That's how a marker word works with a dog. **Measure:** after 20 unbacked uses it gives less than half its first pull.
- **"No" and a thing aims at the thing.** Hearing "candle" already makes it look at the candle. **default:** the scold word's punishment arrives half a second after the sentence, so the look comes first, and it spreads over every touching action on that thing, the way pain does in section 6 (without raising pain itself). So "no candle" teaches "leave the candle alone" without a burn. "touch" isn't needed, and isn't an action. **Target:** told "no candle" at each touch of the unlit candle, by minutes 8 to 10 it touches it less than a third as often as an untold critter.
- **Not reachable:** "no throw ball" while it isn't throwing. Aiming at an action it isn't doing needs word order ("HQ's read" in `DESIGN.md`). "no" while it's doing the thing works like a scold.
- **It says them too.** As its cry words, it says "no!" when it's hurt (a scolding, a burn, a fall) and "good!" when it's delighted. Rob's call: that's wanted.
- **More than one, and new ones.** Two words for one cry both work. A word it already uses for something else has to push that meaning out first, so the hint suggests a word it doesn't know. The mic may write "no" as "know" or "now", which `soundalike.ts` doesn't fold; the box shows what it heard, and the near-word section above helps.
- **Fixing words by voice.** With both words, the wrong-word fix above needs no buttons: it bites when told "jump" → "no" → "jump" → it jumps → "good". Swapping "ball" for "orb" is the same.
- **Goes with** the two sections above: all three change the pat and scold handling in `sim.ts` and the save, so one pass. Build the wrong-word fix first; this uses it.
- **Measure:** pairings until known; teaching a thing and an action by voice only (praise word instead of Pat) against with Pat, **target** within 20% of the Pat time; "no candle" against section 6's burn numbers; the wear-off.
