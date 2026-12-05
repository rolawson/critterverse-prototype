# Critterverse

[![CI](https://github.com/rolawson/critterverse-prototype/actions/workflows/ci.yml/badge.svg)](https://github.com/rolawson/critterverse-prototype/actions/workflows/ci.yml)

**A tiny creature with a mind of its own.**

Critterverse is a virtual pet that hatches knowing nothing, not even which things are food, and works its world out for itself. Feed it, comfort it, play with it, and it learns from everything you do: a pat says "yes, that", a fright teaches it to keep away. No two turn out the same, because each one is raised by you. Leave it alone too long and it gets lonely, then sick. Bring in a second critter, and they get to know each other and comfort each other.

**Talk to it, and it learns your words.** Any words, in any language: point at the ball and say "blorp", and blorp is what the ball is called. Within a few minutes it answers to its name and does what you ask, and a second critter picks up words from the first. There's no chatbot inside, just a small learning brain of its own, and a panel shows what it's looking at, what it chose and why, so you can watch it think.

**Play it:** [https://rolawson.github.io/critterverse-prototype/](https://rolawson.github.io/critterverse-prototype/)
**Read the one-page write-up:** [write-up/one-page.md](write-up/one-page.md)

You don't need to install anything to play. Open the link, read the hint under the room, and follow it.

![A newborn critter in its room with a ball and a doll, and its feelings in the panel beside it](write-up/room.png)

## What it is

It hatches into a room full of things to play with, eat, climb and be scared of, with feelings that creep up: hungry, tired, bored, lonely, upset, sore and scared. It works out for itself what helps. You can feed it by hand, drag things to it, pat it ("yes, that") or scold it ("no, not that"), and it learns from each. Things in the room make sounds, glow and give off warmth, and it feels hot and cold. If it is left alone and miserable for too long, it falls ill and can die.

Add a second critter and the two get to know each other: they learn each other's names, comfort each other, and pick up words from each other's chatter.

Words are the deepest way to play, and they're optional. Type or say a word while pointing at something, and pat it when it gets it right. It can learn a name for a thing, a name for an action, its own name, words for how it feels, and two- or three-word commands like "spot push ball". "blorp" works as well as "ball".

There is no language model inside the pet. Its brain is a small learning network of its own. A panel beside the room shows what it is looking at, what it chose to do and why, so you can see the learning happen.

## How it learns, in four lines

1. Feelings rise over time. When something the pet does brings a feeling down, its body releases a reward signal. When something pushes a feeling up, it releases a punishment signal.
2. When it hears a word, the link between that word and whatever it is looking at or doing gets stronger.
3. If you point first, the word becomes the name of that thing. If you say a word with no pointing, it tries actions out loud until you pat the right one.
4. Pats and scolds change what it does next.

The decisions, the measurements and what I still don't know are in the [one-page write-up](write-up/one-page.md). The full build log is in [app/NOTES.md](app/NOTES.md).

## How it was built

I designed it, played it, and made every call on how it plays. AI coding agents wrote most of the code from my notes, and about 1,500 tests check the rules.

## Run it on your computer

You need Node 22.12 or newer.

```bash
cd app
npm install
npm run dev
```

Then open http://localhost:5173.

Other commands, all run from `app/`:

| Command | What it does |
|---|---|
| `npm test` | Runs the tests. |
| `npm run typecheck` | Checks the types. |
| `npm run build` | Builds the page into `app/dist`. It works from any folder. |
| `npm run measure` | Runs a scripted player against many pets and prints the numbers the write-up quotes. It runs TypeScript directly, so use Node 23.6 or newer. |
| `npm run naturalist` | A language model reads one pet's event log and writes "field notes" on what it learned. It sits beside the pet and only reads. By default it prints the prompt and calls nothing. With `ANTHROPIC_API_KEY` set, it calls the Claude API, and that is billed to you. An example is in `app/scripts/naturalist/example-notes.md`. |

Add `?seed=7` to the address to start the same newborn every time. A page opened this way does not save.

## Good to know

- **The microphone is optional.** You can type everything. If you use the mic, your browser's speech recognition turns your voice into text, and in Chrome that means your voice goes to its maker's servers. The page itself sends nothing anywhere.
- **It saves in your browser.** Close the tab and come back, and the pet is where you left it. **New pet** starts again.
- **It runs best on a computer.** On a phone it works, but the room scrolls sideways and the thing you want to point at may be off screen. Use the strip under the room to scroll.

## What is in here

| Folder or file | What it holds |
|---|---|
| `app/src/core/` | The pet's world and brain. No browser code, so it runs in tests and in scripts. |
| `app/src/view/` | The page: drawing, the text box, the mic, the thinking panel. |
| `app/scripts/` | The measuring script and the field-notes script. |
| `write-up/` | The one-page write-up. |
| `WORLD.md` | The world the game is growing into. |
| `.github/workflows/` | Tests on every push, and the play-link build. |
| `LICENSE` | The licence. |

"Critters" is the codename. Some files and folders still use it.

## Licence

Copyright (c) 2026 Robert Lawson. Released under the [PolyForm Noncommercial License 1.0.0](LICENSE): you may use, change and share it for any noncommercial purpose. Commercial use needs my permission.
