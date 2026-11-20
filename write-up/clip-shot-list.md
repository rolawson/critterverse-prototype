# Clip shot list: the pet learns a word (about 55 seconds)

Goal: a viewer sees a pet that knows nothing learn "ball", learn "push", learn its name, then obey "spot push ball".

## Before you record (clean start)

1. In `app/`, run `npm run dev`. Open http://localhost:5173 in Chrome.
2. For a repeatable newborn, use http://localhost:5173/?seed=7 (seed 7 gave "ball" in one pat on an earlier build, so rehearse; results change between builds). Or press **New pet** for a random one. A pet saved before the eating fix won't eat by itself, so always press **New pet** if you did not use a seed.
3. **Mic:** the safe take is **off**. Type the words. Voice has only been checked with a stand-in microphone, and short words get misheard ("eat" as "it"). If you want voice in the clip, rehearse it first, turn Mic on, and keep typing as the fallback.
4. Close other tabs, hide the bookmarks bar, turn on Do Not Disturb. Make the browser window fairly small so the pet is big on screen.
5. Heads up: a newborn first bites something at about 24 seconds and first eats at about 49 seconds, so the pet may go for the food during the "push" beat and the hint may switch to hunger. Ignore it, or wait for it to settle.
6. Do one full practice run first. The action step takes 6 to 21 seconds, depending on the order the pet tries things. If it runs long, re-take with `?seed=7` in the address (a plain reload brings back the trained pet, and New pet asks you to confirm, which would show in the recording).

## Record on a Mac

1. Press **Shift-Command-5**.
2. Choose **Record Selected Portion** and drag over the browser window.
3. Click **Options**, pick a save location, and under Microphone pick **None** (or your mic if you want to speak over it).
4. Click **Record**. Stop with the stop button in the menu bar (or **Command-Control-Esc**).
5. The clip appears as a thumbnail and saves to the folder you chose (Desktop by default). Trim in QuickTime: Edit, then Trim.

Note: the built-in recorder does not capture sound from the computer. The game has no sound anyway.

## Beats

| Time | You do | Viewer should see | Caption |
|---|---|---|---|
| 0:00 to 0:05 | Start recording. Do nothing. | A newborn pet in the room with food, a ball and a bed. The thinking panel shows no words. | "A pet that is born knowing no words. No language model inside." |
| 0:05 to 0:17 | Click the ball. Type `ball`. Press Enter. Click **Pat**. | The pet looks at the ball. The panel shows "ball" gaining strength. The pet says "ball!" | "I point, I say it, I pat. One go." |
| 0:17 to 0:37 | Don't click anything (a click on the pet pats it). Type `push`, Enter. Watch the pet try things and say "push?" as it tries each action. Click **Pat** the moment it pushes the ball. | The pet guessing out loud, then pushing. The word lands. | "Say a word, it guesses. A pat means 'yes, that'." |
| 0:37 to 0:45 | Click **Name it**. Type `spot`, Enter. Click **Pat**. | The pet turns to face the screen. The Name it button goes away. | "It learns its own name." |
| 0:45 to 0:55 | Type `spot push ball`, Enter. | The pet pushes the ball. It may say "push ball" back. | "One combined command. It obeys." |
| 0:55 to 1:00 | Stop. Hold on the pet. | The panel with its words. | "No rules written. It learned this in under a minute." (Only if your take really was that fast.) |

## If something goes wrong

- Pet pushes at the wrong moment: don't pat. Let it guess again. An ignored guess counts as a quiet no.
- Pet learns the wrong meaning: use the × next to the word to forget it and re-take.
- If the pet doesn't obey the last line the first time, repeat it once. Keep it in the clip only if it works.
