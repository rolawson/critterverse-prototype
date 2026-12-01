// Sounds (SN): the sounds on the board, in the order the board shows them.

import type { SoundDef } from './types.ts';

export const CATALOG: SoundDef[] = [
  // --- Critters: the voice is the star. The three versions are three kinds of voice.
  { id: 'say', family: 'critter', pic: 'critter-content', label: 'Says a word', loop: false, versions: ['coo', 'ocarina', 'thumb piano'], uses: ['voice', 'mood', 'word'] },
  { id: 'ask', family: 'critter', pic: 'critter-content', label: 'Asks', loop: false, versions: ['coo', 'ocarina', 'thumb piano'], uses: ['voice', 'mood', 'word'] },
  { id: 'cry-delighted', family: 'critter', pic: 'critter-content', label: 'Delighted', loop: false, versions: ['coo', 'ocarina', 'thumb piano'], uses: ['voice', 'mood'] },
  { id: 'cry-hurt', family: 'critter', pic: 'critter-pain', label: 'Hurt', loop: false, versions: ['coo', 'ocarina', 'thumb piano'], uses: ['voice', 'mood'] },
  { id: 'whimper', family: 'critter', pic: 'critter-distress', label: 'In trouble', loop: false, versions: ['coo', 'ocarina', 'thumb piano'], uses: ['voice', 'mood'] },

  // --- What a thing does when it is used.
  { id: 'squeak', family: 'action', pic: 'doll-squeaking', label: 'Doll squeak', loop: false, versions: ['as in the game', 'squeeze and let go', 'low and round'], uses: [], inGame: true },
  // (SN part 3, 11/28.)
  { id: 'jack-pop', family: 'action', pic: 'jack-open', label: 'Jack pops', loop: false, versions: ['spring and pop', 'cork', 'chime'], uses: [] },
  { id: 'jack-shut', family: 'action', pic: 'jack-shut', label: "Jack's lid shut", loop: false, versions: ['wooden clap', 'press and latch', 'felted thud'], uses: [] },
  { id: 'lamp-switch', family: 'action', pic: 'lamp-on', label: 'Lamp on or off', loop: false, versions: ['click and glow', 'two soft notes', 'a bubble'], uses: [] },
  { id: 'bread-give', family: 'action', pic: 'breadbox-given', label: 'Bread box gives', loop: false, versions: ['slide and settle', 'spring up', 'low bell'], uses: [] },
  { id: 'icebox-switch', family: 'action', pic: 'icebox-on', label: 'Ice box on or off', loop: false, versions: ['clunk and hum', 'seal and latch', 'cold glint'], uses: [] },
  { id: 'torch-light', family: 'action', pic: 'torch-lit', label: 'Torch lit', loop: false, versions: ['whoomph', 'match', 'puff'], uses: [] },
  { id: 'bounce', family: 'action', pic: 'trampoline', label: 'Trampoline bounce', loop: false, versions: ['boing', 'drum', 'springs'], uses: [] },
  { id: 'slide', family: 'action', pic: 'slide', label: 'Down the slide', loop: false, versions: ['whoosh', 'over the planks', 'soft glide'], uses: [] },
  // (GF step B, 11/29: the gong, rung by you or a critter.)
  { id: 'gong', family: 'action', pic: 'gong', label: 'Gong', loop: false, versions: ['warm bong', 'temple gong', 'singing bowl'], uses: [] },
  // (HT slice 2, 11/30: a whole sweet melon cracking open where it lands; soft and quiet to start.)
  { id: 'melon-crack', family: 'action', pic: 'fruit-ripe', label: 'Melon cracks', loop: false, versions: ['soft crack', 'split and settle', 'juicy thud'], uses: [] },
  // (HT slice 4, 11/30: the humming warb singing, from the Garden's log; soft and quiet to start. No warb picture yet.)
  { id: 'warb-song', family: 'action', pic: 'icon-music', label: 'Warb sings', loop: false, versions: ['three chirps', 'a trill', 'soft whistle'], uses: [] },
  { id: 'drink', family: 'action', pic: 'urn-full', label: 'Drinks from the urn', loop: false, versions: ['gulps', 'lapping', 'a sip'], uses: [] },

  // --- What a thing gives off all the time.
  { id: 'fountain', family: 'ambient', pic: 'fountain', label: 'Fountain', loop: true, versions: ['trickle', 'bubbling', 'soft spray'], uses: [] },
  { id: 'tune', family: 'ambient', pic: 'jambox-playing', label: 'Jambox tune', loop: true, versions: ['as in the game', 'music box', 'soft organ'], uses: [], inGame: true },
  { id: 'fire', family: 'ambient', pic: 'torch-lit', label: 'Fire', loop: true, versions: ['crackling', 'low roar', 'embers'], uses: [] },
  { id: 'cauldron', family: 'ambient', pic: 'cauldron-lit', label: 'Cauldron bubbling', loop: true, versions: ['simmer', 'slow blub', 'soft boil'], uses: [] },
  { id: 'fan-hum', family: 'ambient', pic: 'fan-on', label: 'Fan bot humming', loop: true, versions: ['soft hum', 'breeze', 'purr'], uses: [] },
  // (HT slice 4, 11/30: the bees by the hive while any are out; soft and quiet to start. No bee picture yet: a flower.)
  { id: 'bee-hum', family: 'ambient', pic: 'flower', label: 'Bees humming', loop: true, versions: ['soft buzz', 'drowsy drone', 'one passing'], uses: [] },
  { id: 'icebox-hum', family: 'ambient', pic: 'icebox-on', label: 'Ice box humming', loop: true, versions: ['low hum', 'hum and ticks', 'deep drone'], uses: [] },

  // --- A thing landing: made from what it is made of and how hard it landed.
  { id: 'drop-wood', family: 'impact', pic: 'platform', label: 'Wood', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-cloth', family: 'impact', pic: 'doll', label: 'Cloth', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-ceramic', family: 'impact', pic: 'urn-full', label: 'Pottery', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-rubber', family: 'impact', pic: 'ball', label: 'Rubber', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-metal', family: 'impact', pic: 'cauldron-out', label: 'Metal', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-food', family: 'impact', pic: 'bread-tepid', label: 'Food', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },
  { id: 'drop-leaf', family: 'impact', pic: 'leaf', label: 'Leaf', loop: false, versions: ['plain', 'felted', 'tuned'], uses: ['force'] },

  // --- Alerts: as few as possible. The critter's own voice ("In trouble", above) is the first.
  { id: 'alert-worst', family: 'alert', pic: 'critter-distress', label: 'A feeling at its worst', loop: false, versions: ['two low notes', 'heartbeat', 'falling breath'], uses: [] },
];

export function soundDef(id: string): SoundDef | undefined {
  return CATALOG.find((d) => d.id === id);
}
