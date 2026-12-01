## Phone controls and the keyboard (11/22)

Rob, playing on his iPhone inside the claude.ai page: the keyboard pushed the room out of view, Pat and Scold took up room, the page was awkward to scroll with the room off screen, and every word had to be typed again.

### Try it (5 minutes, on the phone)

1. Tap the text box. The whole room should stay in view above it, with the hint under the box.
2. Type a word and press Enter. While it tries things, tap the **heart** over the pet (that's Pat) or the **✕** (Scold). The keyboard stays up.
3. Close the keyboard (✓). Under the buttons, **Say again** lists what you said. Tap one to say it again, no typing.
4. Swipe up and down on the room's wall or floor: the page scrolls. Sideways still scrolls the room.

### What was built

- **Pat and Scold** are square buttons at the head of the things' row. With two critters the chosen one's name is in their label (and the ring at its feet), not on the button.
- **The map** of the whole room lies on the empty front of the floor, so it takes no height of its own.
- **Say again**: the last 6 things you said, newest first, under the buttons. A tap says it at once. A word said again from the row keeps its place, so the row doesn't shift under your finger. Typing a word brings it to the front. In the box, Up and Down step through them (on a computer). Kept in this browser (`critters.recent`).
- **The keyboard stays put.** Pat, Scold, the things' buttons, the say-again words and a tap in the room no longer take the cursor out of the box. On an iPhone it's the made-up mouse press after a tap that moves the cursor, so `mousedown` is held back as well as `pointerdown`.
- **A tap on the box scrolls the room to the top first**, then gives the box the cursor without letting Safari scroll to it (`focus({ preventScroll: true })`). Left alone, Safari puts the box in the middle of what the keyboard leaves. Inside a frame, as on claude.ai, it moved the whole outer page to do that, and the top third of the room went under the clock.
- **Up and down on the room scrolls the page** (`touch-action: pan-y`). A finger that lands on a thing, a critter, a piece or a button over one holds the page still, so dragging works in any direction.
- **On a touch screen a tap in the room no longer brings up the keyboard.** If it was up, it stays up. With a mouse, a tap still puts the cursor in the box.

### Checked (iOS Simulator, iPhone 17, iOS 26.5, Safari)

In plain Safari and inside a stand-in for the claude.ai page (a 52 px header over a cross-origin frame):
- Keyboard up: the whole room shows, with the box and the hint under it. In the frame the header stays and nothing pans.
- With the keyboard up, a tap on the wall, a thing or the pet keeps it up (the event log showed no blur).
- Swiping up or down on the room scrolls the page both ways. Swiping sideways scrolls the room.
- In the desktop browser: Say again fills, merges "mochi" and "Mochi", a tap says the word without moving the row, Up and Down step through it, and nothing breaks on the wide layout.

### Found, not fixed

- **With the keyboard up, Safari keeps a band about 90 points tall above it** for its address pill and the ✓ bar. A tap there only closes the keyboard and never reaches the page. With a three-line hint, the Pat and Scold row sits in that band, so while typing, use the heart and ✕ over the pet. They show whenever a word is on its mind, which is when you need them.
- The simulator's keyboard takes 1.5 to 3 seconds to come up. A tap in that time lands on whatever has scrolled under the finger. A real phone is faster.

### Not checked

- Rob's real phone, and the real claude.ai page (the simulator isn't signed in). The stand-in frame is a guess at its shape.
- The microphone, dragging food to the pet with a real finger, and phones smaller than the iPhone 17.
