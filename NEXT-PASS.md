# Critters: the thirteenth pass, from Rob's answers (11/20)

Source: Rob's answers in chat on 11/20 to the calls the twelfth pass left open. Where Rob answered, it says **Rob**. Where HQ filled a gap, it says **default**: check those with Rob if they matter.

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

## The object-effects graph

HQ refreshes the claude.ai graph after this pass. Keep every object's effects in `world.ts`, `genome.ts` and `sim.ts`, as now, so the graph can be rebuilt from the code.

## Watch for

- The new comforts near the candle (its glow eases upset) may keep the critter by the flame more. The burn lesson (section 6) should hold the touches down. Measure them.
- Shorter sleeps mean more of them. Measure the total time lying down, not the length of a sleep.
- A fright that clears tiredness: check a critter can't be kept going on frights alone. Fear and upset rise with each one, so it should cost.
- Old saves have to load.
- Teaching time (requirement P4) must hold.

## Later, not this pass: bringing the doll to bed (Rob, 11/20)

Rob asked whether the critter should learn to bring the doll to the bed, and called it a structural question rather than a task. HQ agrees. The brain learns "this action on this thing, right now, felt good or bad", and the credit fades within seconds. Where it looks can't depend on what it holds: the attention layer only hears feelings and words. So carrying the doll to the bed gives it nothing it can feel at the time; the payoff comes later, from a different thing. That's the same need as "harvest, then eat" in rung B4 (`DESIGN.md`, Roadmap). Build it once there, for every two-step chain, and bringing the doll to bed comes with it.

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
