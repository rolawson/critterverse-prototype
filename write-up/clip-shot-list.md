# Clip shot list: the pet learns a word (about 55 seconds)

_Updated 11/20 for the twelfth-pass build, after rehearsing every beat in the browser (desktop width, `?seed=7`). The earlier list described the 11/19 build._

Goal: a viewer sees a pet that knows nothing learn its name, learn "ball", learn "push", then obey "spot push ball".

## What changed since the first list

- **The first word is the pet's name, not "ball".** The hint under the room starts with it, and the rest follow the hints in this order: name, a thing, an action. There is no **Name it** button any more. You *tap the pet*.
- **Every word is "say it, then press Pat".** After you press Enter the hint says the pet is "unsure". That is normal: press **Pat** and the word is learned. A green line in the log tells you it landed: `It learned its name: "spot"`, `It learned "push" = to push`.
- **The room is bigger and busier.** It scrolls sideways and has a candle, jack-in-the-box, doll, lava lamp, platform, trampoline, soup, jambox. The pet wanders from the first seconds, and it can yelp or squeal (the hint then says "Say a word for that": ignore it).
- **The game has sound now** (a squeak, the jambox tune). The Mac recorder still captures none of it, and the jambox is off unless you press it. Leave it off.
- **Pets can die** if left miserable (a feeling at its worst for 3 minutes while the page is in view). A one-minute clip is far from that. Don't leave the page for long mid-take.

## Before you record (clean start)

1. In `app/`, run `npm run dev`. Open http://localhost:5173/?seed=7 in Chrome.
2. `?seed=7` gives the same newborn each time, never saves, and a reload brings back a fresh newborn. Use a reload for each re-take. (A plain `http://localhost:5173/` brings back a saved pet, so don't use it for the clip.)
3. **Mic:** the safe take is **off**. Type the words. Voice has only been checked with a stand-in microphone, and short words get misheard ("eat" as "it").
4. Close other tabs, hide the bookmarks bar, turn on Do Not Disturb. Make the window about 1280 by 800. At that size you see the room, the hint, the text box, Pat and the log on the left, and the "What it's thinking" panel on the right. Its **Looking at / Doing / Because** lines and the **How it chose** bars are the "no language model, a small brain" story. Leave **Show the numbers** off.
5. **Tap the pet's face, not its body.** At the start the ball sits at its feet, and a tap on the lower body can land on the ball and name the ball "spot" instead. A tap that misses the pet also points at the nearest thing. If "spot" lands on the ball (the log says `spot = the ball`), press the **×** next to it in the panel's word list, or just reload and re-take.
6. **Be quick on the first tap.** The pet starts moving at about 4 seconds. The tap on the pet also fades fast (half its strength every 3 seconds), so tap the face, type the name and press Enter within a few seconds. If the hint stops saying "You tapped it", tap again.
7. Do two or three full practice runs first. The action step is the slow, random one (see "push" below).

## Record on a Mac

1. Press **Shift-Command-5**.
2. Choose **Record Selected Portion** and drag over the browser window (or just its left two-thirds, to keep the pet big).
3. Click **Options**, pick a save location, and under Microphone pick **None** (or your mic if you want to speak over it).
4. Click **Record**. Stop with the stop button in the menu bar (or **Command-Control-Esc**).
5. The clip appears as a thumbnail and saves to the folder you chose (Desktop by default). Trim in QuickTime: Edit, then Trim.

The built-in recorder does not capture the computer's sound.

## Beats

Times are targets. In rehearsal, with a normal pause after each step, the name took about 3 seconds from tap to learned, "ball" about 3, and "push" 2 to 4 once the pet guessed it. Add a few seconds to read each hint.

| Time | You do | Viewer should see | Caption |
|---|---|---|---|
| 0:00 to 0:05 | Start recording on the freshly loaded page. Do nothing. | A newborn pet in the room. The header reads Critterverse. The hint says it knows no words. | "Critterverse: a pet born knowing no words. No language model inside." |
| 0:05 to 0:15 | **Tap the pet's face.** Type `spot`. Press Enter. The hint says it is unsure: press **Pat**. | The hint says "You tapped it". The pet says "spot?". After Pat the log shows `It learned its name: "spot"`. | "I tap it, say a name, pat it. One go." |
| 0:15 to 0:27 | **Click the ball.** Type `ball`. Enter. **Pat**. | The pet looks at the ball. A green log line: `It learned "ball" = ...` (the ball). | "I point, I say it, I pat." |
| 0:27 to 0:50 | **Don't click anything** (a click on the pet taps it). Type `push`, Enter. Watch it try things and say "push?" at each. Click **Pat** the moment it pushes the ball. | The pet guessing out loud, then pushing. Log: `It learned "push" = to push`. | "Say a word, it guesses. A pat means 'yes, that'." |
| 0:50 to 0:58 | Type `spot push ball`. Enter. | The pet pushes the ball. It may say "push ball" back. | "One combined command. It obeys." |
| 0:58 to 1:05 | Stop. Hold on the pet and the panel. | The pet and the "What it's thinking" panel. | "No rules written. It learned this in under a minute." (Only if your take really was that fast.) |

If a hint changes under you, read it and follow it. Most of the time it is telling you the next step.

## "Push" is the one that can take a few tries

The pet tries one action after another and gives up after 20 seconds, in an order that changes with your timing. In rehearsal, saying `push` the first time landed twice and missed twice (the pet didn't reach "push" in time, or I patted a moment early). The miss is not a bug in your take: the hint goes back to "Now an action...". Say `push` again and try once more.

- **Pat while it is pushing**, not while it is walking toward the ball. The panel's **Doing** line says `push` at the right moment (`push (walking over)` is too early).
- If the take is running past a minute here, stop and re-take. Don't try to cut around a long guess round; the guessing is the best part.

## If something goes wrong

- **Pet learns the wrong meaning:** click the **×** next to the word in the panel's word list to forget it, or reload and re-take.
- **Pet yelps or squeals:** the hint will say "Say a word for that right now". Ignore it and carry on.
- **Pet goes for the food or sleeps:** wait for it to settle. The hint may switch to hunger or tiredness. It comes back to the next step.
- **The last line doesn't work the first time:** repeat it once. Keep it in the clip only if it works.
- **Don't record on a phone-sized window.** The room scrolls, the ball can be off screen, and the buttons move as the hint changes length.
