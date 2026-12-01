## Eighth pass: eating by hand, naming by tap, one input box (11/19)

What Rob said after playing the seventh build:
1. "Say, Mic and Name it should be merged."
2. "He won't eat! And I have no way of getting it to eat if it doesn't know a word for eat. I can say the word for the fruit all day long and it won't eat it. Its eat score on the fruit is extremely low, consistently."
3. "I can't figure out how to get it to learn its name."

### Why it wouldn't eat

I tested each suspect on 30 pets before changing anything.

| Suspect | What I measured | Verdict |
|---|---|---|
| An old saved pet. One born before the 5th pass has no urge to eat when hungry, and the page reloads the saved pet. | Such a pet, left alone 5 minutes: 8 of 30 ever ate. Its eat score on the food stays low whatever its hunger. A pet born today: first meal at 49 s, 28 of 30. | **The cause that fits everything he said.** I could not look at his actual save (reading the browser's storage was refused, rightly), so this is the likely cause, not a proven one. |
| Biting the ball and bed ("yuck") teaches it that eating is bad. | Eat-on-food score in minutes 0 to 5: the same with and without the wrong bites (both climb, 0.16 against 0.21 by minute 5). Eat weights at 5 min the same to two decimals. | Ruled out |
| Saying the food's name only turns its head. | True by design, but a new pet at hunger 0.7 told "apple" ate it within 20 s in 28 of 30. | Not the cause for a new pet |
| Chrome hears "eat" as "it". | Can't measure without a voice. If it hears the same wrong word every time the pet just learns "it"; if it varies, the pet learns two words. | Possible; now visible (below) |
| An unknown word makes it try eat last and give up. | Calm pet: first tries eat at 10 s, never missed in 20 s. Hungry pet: tries eat first, at 2.6 s. | Ruled out |

One more thing I found while testing the fix: a pet that starved for minutes (any old pet) has learned to jump, come and push *while hungry*, because those were rewarded while hunger was high. Giving it the urge back is not enough on its own: its eat score is 0.16 against 0.6 for its favourite action.

### What changed

- **Feed it by hand.** Drag the apple to the pet and let go: it eats from your hand. No words needed. It chews for 3 s (a meal it takes itself is 1.6 s), long enough to say "eat" over it and press Pat. A click on the apple without dragging still points at it, as before. Let go anywhere else and the apple goes back.
  - It is a real meal: a hungry pet feels the relief, which is a reward, so it also teaches the pet that food is good when hungry.
  - The bite is the player's doing, so it counts as "this is what we're doing", like pointing: a word said over it is about eating, never about how lonely or bored the pet is, and a pat on it counts from the first moment (the late-pat rule doesn't apply).
  - The hint for a hungry pet with no word for eating now says: "Drag the food to it and it will eat from your hand. While it chews, say eat and press Pat."
- **Old saves are upgraded, and the page says so.** On load, a pet saved by an earlier build that was born without the urge to eat when hungry is given that one instinct (nothing else; an instinct it has keeps its own weight). A red notice stays at the top until closed: "This pet was born before pets knew to eat by themselves, so it may never have fed itself. It has that urge now. If it still won't eat, drag the food to it, or press New pet for a fresh one." The upgraded pet is saved, so the notice shows once.
- **Its name, by tapping.** A pet with no name takes the first tapped word as its name, whatever it is feeling. Once it has a name, tapping works as in the 7th pass (a feeling if it has one, otherwise a name). Under the 7th pass, a hungry or lonely unnamed pet that was tapped took the word as the feeling, 30 of 30, which is almost certainly what happened to Rob: a pet that won't eat is always hungry.
- **The first hint now teaches the name:** "It knows no words yet. Give it a name: tap the pet, say a name (type it and press Enter, or use the mic), then press Pat." Then a thing, then an action.
- **One input.** One text box; Enter sends; the mic is an icon inside the box (tap it on, tap it off, red while listening). What the mic hears appears in the box in grey italics as you speak and stays a moment after it is sent, so a mishearing ("it" for "eat") is visible. The Say and Name it buttons are gone; Pat and Scold stay. At phone width the box is full width with Pat and Scold under it.
- **Saves** go from version 5 to 6 (one new flag, "eating from your hand"). Old saves load.

### What I measured (30 pets; `npm run measure` prints a new "Eighth pass" section)

| | Result |
|---|---|
| Newborn left alone: first meal | median 49 s; 17 of 30 within a minute, 24 within two, 28 ever (same as the 5th pass) |
| Food dragged to the pet | it ate it, 30 of 30 |
| "eat" from a hand-fed bite, one say and one pat (say first, or drag first and say while it chews) | 30 of 30 both ways for a newborn and for a plainly hungry pet; 29 and 30 of 30 for a plainly lonely pet; about 3 s |
| Then "eat" said to a hungry pet with the food on its plate | ate it within 8 s, 89 of 90 |
| Unnamed pet, tap + "spot" + Pat, one go | 30 of 30 calm, 30 of 30 plainly hungry, 30 of 30 plainly lonely (7th pass: 0 of 30 hungry, 0 of 30 lonely) |
| Named that way, then tap + "famished" + Pat while hungry | 30 of 30 (feelings by tap still work) |
| Old pet (no urge), reloaded by this build | notice 30 of 30; fed itself within a minute 19 of 30, within 3 minutes 27 of 30 |
| Old pet starved 5 minutes, then reloaded | fed itself within 3 minutes 20 of 30; "eat" taught by hand 30 of 30 |

**Numbers that moved.** Everything in the earlier sections of `npm run measure` is unchanged except the three tap-for-feeling lines, which now name the pet first (an unnamed pet takes a tapped word as its name). Same results, 30 of 30; "famished" median 61 s instead of 63 s.

**Checked in the browser** (dev server, seeds 7 and 9): tapped the pet, typed "spot", Enter, Pat: "It learned its name". Dragged the apple to the pet, typed "eat", Enter, Pat: "It learned 'eat' = to eat". A plain click on the apple still points at it; a drag dropped on an empty spot does nothing. Mic with a stand-in recogniser: "i…" shown in the box while hearing, "it" sent and shown, box cleared after. A planted pre-5th-pass save showed the notice, and not again after a reload. Phone width (375 px): no sideways scroll. No console errors. My first browser run found a real bug the scripted player could not: a word and a pat in the same instant as the drop were pinned on what it did before. Fixed, with a test.

**Tests:** 150 core tests (20 new in `src/core/eighth.test.ts`; three 7th-pass tap tests now name the pet first, and the version checks say 6).

**Review fixes (same night).** The upgrade now runs only on saves made before this build (version under 6) and adds only the eating urge, so a pet saved by this build, custom genome or not, reloads exactly as it was. The version alone can't mark pets born before the eating fix, because later builds re-saved them as versions 4 and 5. A bite fed by hand while the pet is guessing a word sets the guess aside (the clock pauses; an unpatted bite is not a "no, not eat"). Typing over what the mic heard now replaces it instead of adding to it (`src/view/heard.ts`, tested). The mic button is now a 44 px tap target inside a 48 px box, with no overflow at 375 px. At phone width I checked by hand: typed "eat" over a stand-in mic's "i…" and "eat" was sent; said "eat", dragged the apple, pressed Pat, and it learned "eat". 153 core tests (188 with the naturalist's and the mic session's); measure numbers unchanged.

### What still feels off

1. **Rob's own save was not inspected.** The old-save explanation fits everything he said, but it is the likely cause, not a proven one. If his pet still won't eat after reloading this build, the notice will tell him whether it was an old pet.
2. **A starved old pet is only partly rescued by the upgrade.** 20 of 30 feed themselves within 3 minutes; the rest need the hand-fed "eat" (30 of 30) and then a word when hungry. New pet is the clean fix.
3. **Hand-feeding always works.** It never refuses, and a full pet that is fed by hand gets the usual tummy ache. That is honest, but it means you can't use it to show "it's not hungry now".
4. **Drag only.** "Click the food, then the pet" would clash with clicking the food to name it, so I left it out. There is no keyboard way to feed it.
5. **The room no longer scrolls the page on a phone.** Dragging the apple needs the canvas to keep the finger; swipe on the text or panel to scroll. Not tried on a real phone.
6. **Tapping a named, calm pet still gives it a second name.** Rare, but it would surprise someone.
7. **The mic is still unchecked with a real voice.**
8. **An interrupted hand-fed bite leaves the apple on the floor** by the pet until it eats it. It goes back to its plate after.
