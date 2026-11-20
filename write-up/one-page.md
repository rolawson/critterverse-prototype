# Critters: a pet that learns words from nothing

**Try it:** [LINK GOES HERE. Not deployed yet.] **Clip:** [CLIP LINK GOES HERE]

**What it is.** Critters is a small virtual pet, born knowing no words, that learns them from me. There is no language model inside it: a language model already knows English, so "teaching" it would be theatre. I wanted one that really starts empty.

**How it learns.** The pet has feelings, like hunger and boredom, that creep up on their own. When something it does brings a feeling down, its body releases a reward signal. When something pushes a feeling up, it releases a punishment signal. Words work the same simple way. When it hears a word, the link between that word and whatever it is looking at or doing gets stronger. If I point at the ball first, the word becomes the ball's name. If I say a word out of the blue, it guesses out loud, trying one action after another. I answer as you would with a dog: a pat means "yes, that", a scold means "no". "blorp" works as well as "ball".

**Decisions I made**

- **The pat means "yes, that."** My first verdict was "game is fun" but "takes too long to teach words." Now a pat pins the word on what the pet is doing. An action's name went from a median of 4 tries to one say and one pat.
- **I took the eating instinct away, then put it back.** I wanted my words to matter for its health. Then I hit a catch-22: it wouldn't eat, so I couldn't teach "eat". The cause was my design. The cost of the fix is that health went quiet, so the answer is a harder world, not a helpless pet.
- **A language model is a tool beside the pet, not its brain.** The product question is where a large model helps and where a small one is better.
- **Voice input.** I said "there's too much typing", so I added a Mic button using the browser's built-in speech recognition.

**What I measured.** A scripted player taught 30 pets. This is not people.

- A thing's name (click, say, pat): 1 go, every time.
- An action: 1 say, all 8 actions, 30 of 30 pets each. Learned as the wrong thing: 0 of 240.
- All 12 words: 2 minutes 15 seconds, in 30 of 30 sessions.
- Hears "push ball" and pushes the ball: 179 of 180.

I have also played it by hand and run it through an automated browser.

**Still unproven.** Whether the faster teaching feels right in real play. Whether voice works with a real voice: I only checked with a stand-in microphone. And it obeys nearly every time, which lacks character.

**Next, and why.** More things in the room with traits (an apple, a doll, something that looks like food and isn't). That makes commands need to be specific and makes health matter again. Then feelings words, so the pet can say "spot hungry". Then a language model as a naturalist beside the pet, reading its event log and writing field notes. It is the best story for AI product work: a small brain that learns, a large model that explains.
