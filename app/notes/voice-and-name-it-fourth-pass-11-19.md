## Voice, and "Name it" (fourth pass, 11/19)

Rob after playing: "I really need mic functionality, there's too much typing", and "I'm confused by Call".

_(The eighth pass merged Say, Mic and Name it into one box with a mic icon inside it, and tapping the pet replaced Name it. See "Eighth pass".)_

- **A Mic button.** Turn it on and say the words; it stays on until you turn it off. It uses the speech recognition built into the browser, so there is nothing to install and no key. What it hears goes to the pet exactly as if it had been typed.
- **The pet pins the word on the moment you start speaking**, the same way it uses the first keystroke when you type. Recognition takes about a second, and without this the word would land on whatever the pet did next.
- **Call is now "Name it", and it goes away once the pet has a name.** After that, saying the name does what the button did.
- **Limits, stated plainly:**
  - It works in Chrome, Edge and Safari. Firefox has no voice input, and the button is greyed out there.
  - In Chrome the browser sends the audio to Google to be turned into text. That is the browser's doing, not the game's, but it is worth knowing.
  - It only knows real words. A made-up word like "blorp" will come back as something else. Typing still works for those.
  - Short words get misheard ("eat" as "it"). The pet doesn't care what the word is as long as it comes back the same each time, but if the browser hears it two ways the pet learns two words.
- **Checked with a stand-in microphone, not a real voice.** I can't speak into the page. I replaced the browser's recogniser with a fake one and fed it "ba…" then "Ball.": the pet heard "ball" and learned it, the name was taught by voice, a blocked microphone turned the button off with a message. Whether real speech is quick and accurate enough is Rob's to find out.
