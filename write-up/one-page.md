# Critterverse: a pet that learns your words from nothing

**Try it:** [rolawson.github.io/critterverse-prototype](https://rolawson.github.io/critterverse-prototype/) **Clip:** [CLIP LINK GOES HERE]

**What it is.** Critterverse is a game about a small virtual pet, born knowing no words, that learns them from me. You teach it by typing or speaking and by pointing with the mouse. Its brain is a small learning network of its own.

**How it learns.** The pet has feelings, like hunger, that creep up. When something it does brings a feeling down, its body releases a reward signal. When something pushes a feeling up, it releases a punishment signal. Words work the same simple way. When it hears a word, the link between that word and whatever it is looking at or doing gets stronger. If I point at the ball first, the word becomes the ball's name. If I say a word out of the blue, it guesses out loud, trying one action after another. I answer like a dog trainer: a pat means "yes, that", a scold means "no". "blorp" works as well as "ball".

**Decisions I made**

- **The pat means "yes, that."** My first verdict was "game is fun" but "takes too long to teach words." Now a pat pins the word on what the pet is doing. An action's name went from a median of 4 tries to one say and one pat.
- **Voice input.** Typing was the friction, so I added a Mic button using the browser's built-in speech recognition.
- **I took the eating instinct away, then gave it a different one.** I wanted my words to matter for its health. I hit a catch-22: it wouldn't eat, so I couldn't teach "eat". Now a hungry pet bites things without knowing which is food. The cost is that illness almost never happens, so the answer is a harder world, not a helpless pet.
- **No language model in the pet's decisions.** Beside the pet, a large model could write field notes on what it did, or act as a second teacher.

**What I measured.** A scripted player taught 30 pets, on the Room version (measured 12/4). This is not people.

- A thing's name (click, say, pat): 1 go, every time.
- An action: a median of 1 say, each of 8 actions (not "wait"), 30 of 30 pets each. Learned as the wrong thing: 0 of 240.
- All 12 words: a median of 2 minutes 28 seconds, in 30 of 30 sessions.
- Hears "push ball" and pushes the ball: 178 of 180.

**Still unproven.** Whether the faster teaching feels right in real play, and voice with a real voice (I used a stand-in microphone). It also obeys nearly every time.

**Next, and why.** More things in the room with traits, so commands need to be specific and health matters again. Then feelings words, so it can say "spot hungry". Then a second critter. Nobody wants to re-teach each new pet, so critters should teach each other, and perhaps language-model bots too. Breeding and genetics come after, and the genome already holds every tunable number. I also want sound, and a voice that runs locally, with no per-use cost, so critters talk in a cute voice.
