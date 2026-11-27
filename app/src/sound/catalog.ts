// Sounds (SN): the first sounds on the board, in the order the board shows them.

import type { SoundDef } from './types.ts';

export const CATALOG: SoundDef[] = [
  // --- Critters: the voice is the star. The three versions are three kinds of voice.
  { id: 'say', family: 'critter', pic: 'critter-content', label: 'Says a word', loop: false, versions: ['babble', 'whistle', 'thumb piano'], uses: ['voice', 'mood', 'word'] },
  { id: 'ask', family: 'critter', pic: 'critter-content', label: 'Asks', loop: false, versions: ['babble', 'whistle', 'thumb piano'], uses: ['voice', 'mood', 'word'] },
  { id: 'cry-delighted', family: 'critter', pic: 'critter-content', label: 'Delighted', loop: false, versions: ['babble', 'whistle', 'thumb piano'], uses: ['voice', 'mood'] },
  { id: 'cry-hurt', family: 'critter', pic: 'critter-pain', label: 'Hurt', loop: false, versions: ['babble', 'whistle', 'thumb piano'], uses: ['voice', 'mood'] },
  { id: 'whimper', family: 'critter', pic: 'critter-distress', label: 'In trouble', loop: false, versions: ['babble', 'whistle', 'thumb piano'], uses: ['voice', 'mood'] },

  // --- What a thing does when it is used.
  { id: 'squeak', family: 'action', pic: 'doll-squeaking', label: 'Doll squeak', loop: false, versions: ['as in the game', 'squeeze and let go', 'low and round'], uses: [], inGame: true },

  // --- What a thing gives off all the time.
  { id: 'fountain', family: 'ambient', pic: 'fountain', label: 'Fountain', loop: true, versions: ['trickle', 'bubbling', 'soft spray'], uses: [] },
  { id: 'tune', family: 'ambient', pic: 'jambox-playing', label: 'Jambox tune', loop: true, versions: ['as in the game', 'music box', 'soft organ'], uses: [], inGame: true },

  // --- A thing landing: made from what it is made of and how hard it landed.
  { id: 'drop-wood', family: 'impact', pic: 'platform', label: 'Wood', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-cloth', family: 'impact', pic: 'doll', label: 'Cloth', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-ceramic', family: 'impact', pic: 'urn-full', label: 'Pottery', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-rubber', family: 'impact', pic: 'ball', label: 'Rubber', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },

  // --- Alerts: as few as possible. The critter's own voice ("In trouble", above) is the first.
  { id: 'alert-worst', family: 'alert', pic: 'critter-distress', label: 'A feeling at its worst', loop: false, versions: ['two low notes', 'heartbeat', 'falling breath'], uses: [] },
];

export function soundDef(id: string): SoundDef | undefined {
  return CATALOG.find((d) => d.id === id);
}
