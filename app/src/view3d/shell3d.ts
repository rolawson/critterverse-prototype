// What the 3D page's own code offers the parts that came over from the flat game (parity, RR part 4): the microphone,
// the words it knows, the critter's own fold, pause and speed, the records. Each part is its own file with a `mount`
// taking this, so none of them reaches into main.ts and they can be built side by side.

import type { SimState } from '../core/index.ts';
import type { Frame, LocalSimClient } from '../view/client.ts';

export interface Shell {
  /** The game. Send commands with `client.send`; speed with `client.setSpeed`. (Pause with `setPaused` below, not the client's.) */
  client: LocalSimClient;
  /** The game as last shown. None before the first picture, and while a new game takes its first step. */
  state(): SimState | null;
  /** Called with every frame the game sends, after the page's own handling of it. */
  onFrame(fn: (frame: Frame) => void): void;
  /** Called when a thing or a critter in the picture is tapped (not dragged). */
  onTap(fn: (hit: { kind: 'thing' | 'critter'; id: number }) => void): void;
  /** Say words to the critter, exactly as typing them in the box and pressing Enter does (it is shown as "You: ..."). */
  say(text: string): void;
  /** The word box. */
  sayBox: HTMLInputElement;
  /** The critter hears this word, and it shows as "You: ...": nothing more (no 'listen' first, and it is not kept with
   *  the last six). For the talk part (talk3d.ts), which decides those. */
  hear(text: string): void;
  /** You are typing, or the microphone is hearing you (talk3d.ts): the critters show they are listening. */
  setListening(on: boolean): void;
  /** A new pair of newborns, as the death notice's button starts one: the saved game is cleared. */
  startOver(): void;
  /** Pause or go on: time stands still, and the jambox's tune with it. */
  setPaused(on: boolean): void;
  /** Save the game now. */
  save(): void;
  /** Load a saved game in place of this one (a copy brought back), as text from `client.save()`. False if it can't be read. */
  load(save: string): boolean;
  /** The key the roaming room's game is saved under in this browser. */
  saveKey: string;
  /** `?new=1`: a page for checking that keeps nothing. Parts that store things should store nothing either. */
  keepsNothing: boolean;
  /** Open or close the side panel (on a phone it is a sheet over the game; on a wide window it is always there). */
  openSide(open: boolean): void;
  /** A number on the More button (how many words it knows); none hides it. */
  setMoreCount(n: number | null): void;
}
