// Sound for the 3D page (SN, objects only: Rob, 11/28). The flat game's own sounds, from the one engine (sound/game.ts):
// the same cues for what just happened, the same loops for the room (the jambox, the fountain, fire, the cauldron, the
// hums), in the versions and with the sliders Rob kept on the sound board (sounds.json). This page only says where a
// place in the room is for the player (its `Ear`), from the camera: left or right of the middle of the picture, and
// farther the more it is off to a side, as the flat game's middle of the window. The Room and the Hearth both.
//
// Browsers (Safari on a phone most of all) only let a page make sound once the player has touched it, from inside that
// touch. So `unlock` is called at every press anywhere on the page, and anything before the first is silent.
//
// Also here, so main.ts only makes the sound and hands it each frame: the Sound fold's switches (shared with the flat
// game, in this browser), quiet while the page is put away, and turned down while the microphone listens.

import { Vector3 } from 'three';
import type { Camera } from 'three';
import soundPicks from '../../sounds.json';
import { GROUPS, SHOWN_GROUPS, createGameSound } from '../sound/game.ts';
import type { Ear, Group, Switches } from '../sound/game.ts';
import type { Frame } from '../view/client.ts';
import { roomToPx } from '../view/render/stage.ts';
import { mountSoundTweaks } from '../view/soundfold.ts';
import { onMicChange } from '../view/voice.ts';

/** The flat game's own key: one set of switches for both pages in a browser. */
const SOUND_KEY = 'critters.sound.v1';
/** The 3D page's units: 50 of the flat game's pixels each (room3d.ts and main.ts). */
const PX = 50;

function savedSwitches(): Partial<Switches> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SOUND_KEY) ?? '{}');
    return raw && typeof raw === 'object' ? (raw as Partial<Switches>) : {};
  } catch {
    return {};
  }
}

const LABELS: Record<Group, string> = {
  voices: 'Critter voices',
  things: 'Things: what they do, and how they land',
  room: 'The room: the fountain, the jambox, fire and hums',
};

export interface Sound3D {
  /**
   * Every frame: play what just happened and keep the loops in step, placed by where the camera stands. `depth` is how
   * far from the back the camera looks (units), where a sound is taken to be; `quiet` plays nothing (paused, the lab).
   */
  frame(f: Frame, camera: Camera, depth: number, quiet: boolean): void;
}

export function makeSound(): Sound3D {
  const sound = createGameSound(soundPicks, savedSwitches());
  // (Rob, 11/27: heard on the Mac and not on his iPhone. iPhones count the end of a touch, not its start, as the
  // player's own act, so it is switched on there too: a guess, not checked on a phone. The ring switch also silences it.)
  for (const on of ['pointerdown', 'touchend', 'click'] as const) document.addEventListener(on, () => sound.unlock(), { capture: true });
  onMicChange((on) => sound.listening(on));
  // (For checking, as on the flat page: `critterSound.recent()`.)
  (window as unknown as { critterSound?: unknown }).critterSound = sound;
  // Put away, the page draws no frames: the loops stop now, and start again with the next frame.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sound.room(null, () => ({ pan: 0, dist: 0 }), true);
  });

  const spot = new Vector3();
  let view: Camera | null = null;
  let deep = 0;
  const ear: Ear = (x) => {
    if (!view) return { pan: 0, dist: 0.12 };
    const off = spot.set(roomToPx(x) / PX, 0, deep).project(view).x;
    return { pan: Math.min(1, Math.max(-1, off * 0.8)), dist: Math.min(1, 0.12 + Math.abs(off) * 0.3) };
  };
  let last: Frame['state'] | null = null;
  let lastQuiet = true;

  mountFold(sound, () => sound.room(last, ear, lastQuiet), () => last);

  return {
    frame(f, camera, depth, quiet) {
      view = camera;
      deep = depth;
      last = f.state;
      lastQuiet = quiet || document.hidden;
      // (Every frame: the Garden's log is read there too, HT slice 2's melon cracking.)
      sound.hear(f.events, f.state, ear, lastQuiet);
      sound.room(f.state, ear, lastQuiet);
    },
  };
}

/** The Sound fold, in the side panel's settings beside the harm dial: the switches the flat game shows. */
function mountFold(sound: ReturnType<typeof createGameSound>, sync: () => void, state: () => Frame['state'] | null): void {
  const lane = document.getElementById('lane-records');
  if (!lane) return;
  const fold = document.createElement('details');
  fold.className = 'fold';
  fold.id = 'recsoundfold';
  fold.innerHTML = '<summary class="foldhead"><b>Sound</b><span class="chev" aria-hidden="true"></span></summary><div class="foldbody"><p class="taught-note">What the game plays, in this browser only (the flat game’s switches are the same ones). A phone’s ring switch may silence all of it.</p></div>';
  const body = fold.querySelector('.foldbody')!;
  for (const group of GROUPS) {
    if (!SHOWN_GROUPS.includes(group)) continue;
    const row = document.createElement('label');
    row.className = 'switch small';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = `recsound-${group}`;
    box.checked = sound.switches()[group];
    row.append(box, ` ${LABELS[group]}`);
    body.append(row);
    box.addEventListener('change', () => {
      sound.set(group, box.checked);
      // (Only the switches shown are saved: a "voices" saved before is kept as it was.)
      const keep = savedSwitches();
      for (const g of SHOWN_GROUPS) keep[g] = sound.switches()[g];
      try {
        localStorage.setItem(SOUND_KEY, JSON.stringify(keep));
      } catch {
        // Storage is unavailable: the switch holds until the page closes.
      }
      sync();
    });
  }
  lane.insertBefore(fold, document.getElementById('recharmfold'));
  // SQb: the sounds heard lately, each with quieter, less often, off and as made (view/soundfold.ts).
  const host = document.createElement('div');
  body.append(host);
  mountSoundTweaks({ host, fold, sound, state });
}
