## SC: the phone screen (11/23, merged into main 11/23)

Rob's play notes of 11/23, layout 1 of the mockups with his changes, then "Yes, build it" and "Yes, merge it". The plan is `research/play-notes-plan.md`; the mockups are a private canvas ([private link]). Nothing a critter does changed.

### Try it (about 6 minutes, on the phone)

1. The first screen: the room, the text box, the critter's line and its seven feelings, with no scrolling.
2. Tap **Actions**: Pat, Scold and a picture for each thing you can work, the ice box and the fan bot among them. A word it has learned shows under the thing's picture.
3. Say a word, then tap **↻** in the box to say it again. Hold it for the last six.
4. Tap the critter's line. Its own age, why it did that, what just happened as pictures. **Aa** turns the English on and off.
5. When a critter is hungry, tap the mark over its head: how hungry, and about how long until it is at its worst.

### What was built

- **One menu row:** pause, speed (.5×, 1×, 2×, 4×), + Critter, Actions, ⓘ (the numbers card, with game time in it). Title gone from the phone; Start over and the dev-only Effects link at the foot. + Critter starts a newborn when none is alive.
- **No English names:** things are the game's own drawings in the state they are in (`view/pictures.ts`, drawn once for each kind and look), actions are icons (`view/icons.ts`, all 17 verbs), with the player's own word beside one it has learned. **Aa** (`view/aa.ts`), off at first, shows today's sentences. English stays in Words, the ⓘ card, play reports and notices (a death, storage, the asks). Feelings keep their labels.
- **The log** is picture rows (`view/logmap.ts`, a pure mapper, every event kind tested to name nothing with Aa off). A notable moment takes the folded critter line for 4 s.
- **Feelings** (`view/feelings.ts`): life, heat and seven upright meters, each fill as long as its number; a low one has a thick outline, orange, "!" and bold. Tap for long bars with reward and punishment. The life meter left the room's corner.
- **Over a critter:** tapping its card or mark opens that feeling, with a clock and minutes to its worst while it rises (measured over the last 20 s of play). Pat and Scold over a critter are pills with their icon and word.
- **Text box:** the mic at the left, outside the input, hidden where the browser has none or it is blocked; the input marked as not a sign-in field for 1Password, LastPass, Bitwarden and Dashlane; ↻ at the right. Keyboard dictation is sent after 1.5 s of quiet (`view/dictation.ts`): only text that came in more than one new character at a time, never typing.
- **Each critter's own age:** a birth tick (`born`), 0 for the first critter and for a save from before this.
- **Words** and **How well it's taught** start folded, with a count on the closed line.

### Calls made

- Candle and soup tiles show only with debug on; a lit candle is still blown out from its own button in the room.
- A critter close to death gets pictures of what helps and the seconds left, not the old sentence, which named things.
- A lone critter with no name is "Critter 1" on its line.
- "yelp!", "wheee!" and the like stay in its speech bubbles: they are sounds it makes, not names.
- Near an edge of the room Pat and Scold stack on the open side, so neither covers the critter's face.

### Checked

- 812 tests (80 new), typecheck and build. The sim gives the same numbers with and without a birth tick; a save without one loads and counts from the room's start.
- The built page at 393 by 760: menu, room, text box, hint, critter line and feelings with no scrolling (the feelings end at 618 px). 336 bars, the worst half a point off its number. With Aa off and everything open, two critters, words said and tiles pressed: no thing or action named. The first screen in grayscale and red-green simulation.
- iOS Simulator (iPhone 17, iOS 26.5, Safari, inside a frame like the claude.ai page): keyboard up with the whole room and the box in view; a word typed and sent; ↻ tapped and held, and a tap in the room, all with the keyboard staying up.
- Chrome with real touch events: Pat, Scold, a tile, ↻, its picker and the room keep the cursor in the box; text put in at once is sent after 1.5 s; the same word typed is not.

### Not checked

- Rob's own phone: the keyboard's dictation key, 1Password, and how the page feels on the claude.ai page itself.
- The mic on claude.ai: it isn't in the list of things a page there may ask for (read again 11/23, contract 0.2.47), though that guide's own summary mentions one, so a newer contract may have it. Until then the mic hides itself after the first refused tap, and comes back with the next load.
- `npm run measure` beyond the balance.
