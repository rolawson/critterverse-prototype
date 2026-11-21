// The look and screen lab (L1). Made-up critters, no simulation, nothing saved.
// Pages: Looks (twelve critters, a control for every gene), Faces and poses (every state and action over any body),
// and the two-critter screen (UI1 to UI9).

import {
  ACTIONS,
  DEFAULT_LOOK,
  LOW_STATES,
  STATES,
  LATER_NOTES,
  completeLook,
  drawPuppet,
  type PartsLook,
  type PuppetAction,
  type PuppetState,
} from '../view/puppet.ts';
import { GENES, MO_LOOK, PIP_LOOK, makeRng, rollLook, rollSet } from './genes.ts';
import { mountScreen } from './screen.ts';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------------------------------------------------------------
// Time, and the things drawn every frame

const frozenAt = params.has('t') ? Number(params.get('t')) : null;
let paused = frozenAt !== null;
let pausedTime = frozenAt ?? 0;
let clock = 0;

function now(): number {
  return paused ? pausedTime : clock;
}

type Painter = (t: number) => void;
const painters = new Set<Painter>();

function frame(ms: number): void {
  clock = ms / 1000;
  if (!paused) pausedTime = clock;
  for (const p of painters) p(now());
  requestAnimationFrame(frame);
}

export function sizeCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export function getTime(): number {
  return now();
}

// ---------------------------------------------------------------------------------------------------------------------
// States and actions, with what each one shows (X2: shape, pose or motion; colour is only an extra)

type PoseKey = PuppetState | PuppetAction;

const POSES: { key: PoseKey; label: string; note: string }[] = [
  { key: 'content', label: 'Content', note: 'Upright, a smile, ears perked, tail wagging, a slow blink.' },
  { key: 'hungry', label: 'Hungry', note: 'A hand on its tummy, a wobbly mouth, eyes up at a thought cloud with food in it, rumble lines by its belly.' },
  { key: 'tired', label: 'Tired', note: 'Sagging low and wide, heavy flat lids with bags under them, ears down, a slow nod and a big yawn.' },
  { key: 'asleep', label: 'Asleep', note: 'Lying flat like a bun, eyes shut, ears flat, z’s drifting up. The flattest shape of all.' },
  { key: 'bored', label: 'Bored', note: 'Leaning to one side, one ear flopped, eyes wandering up and away, a flat mouth, three dots coming one by one.' },
  { key: 'lonely', label: 'Lonely', note: 'Small and hunched, looking aside at empty space, a frown, one slow tear, an empty heart outline over its head.' },
  { key: 'upset', label: 'Upset', note: 'Wailing: a wide open mouth, tears streaming from both eyes, hands at its eyes, a sobbing shudder.' },
  { key: 'angry', label: 'Angry', note: 'Puffed up and pulsing, a glare with slanted brows, gritted teeth, stamping feet, steam from its head, a pop mark.' },
  { key: 'sore', label: 'Sore', note: 'Leaning off a bandaged side, one eye screwed shut, one foot held up, a pain burst, a wobbly wince.' },
  { key: 'scared', label: 'Scared', note: 'Shrunk back and trembling, huge ringed eyes with tiny pupils, hands at its cheeks, a “!” over its head.' },
  { key: 'hot', label: 'Hot', note: 'Flat and spread out, ears flopped, a panting tongue, sweat drops flying off, heat rising in wavy lines.' },
  { key: 'cold', label: 'Cold', note: 'Hunched narrow and shivering, hugging itself, eyes screwed shut, chattering teeth, snowflakes by it.' },
  { key: 'feverish', label: 'Feverish', note: 'Swaying, swirly eyes, a thermometer in its mouth, a drop of sweat, wide flushed cheeks.' },
  { key: 'stupor', label: 'Stupor (low hunger)', note: 'Sagging, glazed eyes with a heavy lid and a pupil drifting on its own, a slack mouth with the tongue out and a long drip of drool, an empty bowl outline over its head.' },
  { key: 'languor', label: 'Languor (low tiredness)', note: 'Flat and limp, lids almost shut, bags, a mouth left open, a slow sway as if about to topple, down chevrons sinking over its head.' },
  { key: 'depression', label: 'Depression (low bored or lonely)', note: 'Head hanging forward and to one side, eyes cast down under a sad slant, a long frown, a rain cloud over its head.' },
  { key: 'handicapped', label: 'Handicapped (low sore)', note: 'A limp that stays: one foot held up in a white cast, a crutch under the arm, worried brows, a pinched flat mouth.' },
  { key: 'trauma', label: 'Trauma (low scared)', note: 'Curled small and shuddering, both hands clamped over its head, eyes screwed shut, a wobbly frown, a jagged bolt over its head.' },
  { key: 'walking', label: 'Walking', note: 'A bounce in the step, feet taking turns, arms swinging. The face stays the state’s.' },
  { key: 'nuzzling', label: 'Nuzzling (push)', note: 'Leaning its head and arms in against what it is looking at, the near arm out ahead.' },
  { key: 'swatting', label: 'Swatting (hit)', note: 'The near arm winds up high and swings down and across, an impact star where it lands.' },
  { key: 'grabbing', label: 'Grabbing', note: 'Both arms reach out ahead and down, then close.' },
  { key: 'carrying', label: 'Carrying', note: 'Both hands hold a thing out at its chest and chin.' },
  { key: 'throwing', label: 'Throwing', note: 'An overarm throw: the near arm goes back and up, then over and forward as it lets go.' },
  { key: 'climbing', label: 'Climbing', note: 'Reaching up hand over hand, feet taking turns, eyes on the top.' },
  { key: 'looking', label: 'Looking', note: 'Stretching toward the thing with wide eyes and ears up.' },
  { key: 'resting', label: 'Resting', note: 'Lying down for a short rest: low and wide, eyes half open, arms down, no z’s (so it does not read as asleep).' },
  { key: 'waking', label: 'Waking up', note: 'A big stretch upward with both arms, a yawn, the eyes opening halfway through.' },
  { key: 'jumping', label: 'Jumping', note: 'Springs off the floor with both arms up and feet tucked, a squash before and after, a grin, motion lines and stars.' },
  { key: 'eating', label: 'Eating', note: 'Both hands hold a fruit to its mouth, the mouth chews, crumbs fly, and the fruit is bitten smaller.' },
];

function poseFor(key: PoseKey, time: number, extra: { facing?: 1 | -1; talking?: boolean } = {}): Parameters<typeof drawPuppet>[2] {
  const isAction = (ACTIONS as readonly string[]).includes(key);
  return {
    state: isAction ? 'content' : (key as PuppetState),
    action: isAction ? (key as PuppetAction) : null,
    time,
    facing: extra.facing ?? 1,
    talking: extra.talking ?? false,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Shared lab state

let roll = Number(params.get('roll')) || 1;
let critters: PartsLook[] = rollSet(roll);
let showLater = params.get('later') === '1';

// ---------------------------------------------------------------------------------------------------------------------
// Looks page

const CARD_W = 190;
const CARD_H = 250;

function earTailName(l: PartsLook): string {
  return `${l.earShape} ears, ${l.tailShape === 'none' ? 'no tail' : `${l.tailShape} tail`}`;
}

const cardPainters: Painter[] = [];

function buildGrid(): void {
  for (const p of cardPainters) painters.delete(p);
  cardPainters.length = 0;
  const grid = $('grid');
  grid.innerHTML = '';
  critters.forEach((look, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.setAttribute('aria-label', `Critter ${i + 1}: ${earTailName(look)}. Open it big.`);
    const canvas = document.createElement('canvas');
    const ctx = sizeCanvas(canvas, CARD_W, CARD_H);
    const cap = document.createElement('span');
    cap.className = 'cap';
    cap.innerHTML = `<strong>${i + 1}</strong> ${earTailName(look)}`;
    btn.append(canvas, cap);
    btn.addEventListener('click', () => openDetail(i));
    li.append(btn);
    grid.append(li);
    const paint: Painter = (t) => {
      const l = critters[i] ?? look;
      ctx.clearRect(0, 0, CARD_W, CARD_H);
      drawPuppet(ctx, l, poseFor(cardState, t, { facing: i % 2 === 0 ? 1 : -1 }), CARD_W / 2, CARD_H - 34, 0.98);
    };
    cardPainters.push(paint);
    painters.add(paint);
  });
  $('rollno').textContent = String(roll);
}

let cardState: PoseKey = (params.get('state') as PoseKey) || 'content';

function fillPoseSelect(sel: HTMLSelectElement, value: PoseKey): void {
  sel.innerHTML = '';
  for (const p of POSES) {
    const o = document.createElement('option');
    o.value = p.key;
    o.textContent = p.label;
    sel.append(o);
  }
  sel.value = value;
}

$('reroll').addEventListener('click', () => {
  roll = Math.floor(Math.random() * 9000) + 2;
  critters = rollSet(roll);
  buildGrid();
  refreshCritterSelect();
});

const cardStateSel = $<HTMLSelectElement>('cardstate');
fillPoseSelect(cardStateSel, cardState);
cardStateSel.addEventListener('change', () => {
  cardState = cardStateSel.value as PoseKey;
});

// ---------------------------------------------------------------------------------------------------------------------
// The big view of one critter, with a control for every gene

let detailIndex = 0;
let detailPose: PoseKey = 'content';
const DETAIL_W = 340;
const DETAIL_H = 400;
let detailCtx: CanvasRenderingContext2D | null = null;

const detailPainter: Painter = (t) => {
  if (!detailCtx || $('detail').hidden) return;
  detailCtx.clearRect(0, 0, DETAIL_W, DETAIL_H);
  drawPuppet(detailCtx, critters[detailIndex] ?? DEFAULT_LOOK, poseFor(detailPose, t), DETAIL_W / 2, DETAIL_H - 40, 2);
};

function buildGeneControls(): void {
  const form = $('genes');
  form.innerHTML = '';
  const look = critters[detailIndex];
  if (!look) return;
  const groups: [string, 'today' | 'new'][] = [
    ['Today’s eight genes', 'today'],
    ['Six new slots (LK2)', 'new'],
  ];
  for (const [title, group] of groups) {
    const fs = document.createElement('fieldset');
    const lg = document.createElement('legend');
    lg.textContent = title;
    fs.append(lg);
    for (const def of GENES.filter((d) => d.group === group)) {
      const row = document.createElement('div');
      row.className = 'gene';
      const id = `gene-${def.key}`;
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = def.label;
      label.title = def.hint;
      row.append(label);
      const value = look[def.key];
      if (def.kind === 'range') {
        const input = document.createElement('input');
        input.type = 'range';
        input.id = id;
        input.min = String(def.min);
        input.max = String(def.max);
        input.step = String(def.step);
        input.value = String(value);
        const out = document.createElement('output');
        out.htmlFor = id;
        out.textContent = String(value);
        input.addEventListener('input', () => {
          (look as unknown as Record<string, unknown>)[def.key] = Number(input.value);
          out.textContent = input.value;
        });
        row.append(input, out);
      } else if (def.kind === 'colour') {
        const input = document.createElement('input');
        input.type = 'color';
        input.id = id;
        input.value = String(value);
        const out = document.createElement('output');
        out.htmlFor = id;
        out.textContent = String(value);
        input.addEventListener('input', () => {
          (look as unknown as Record<string, unknown>)[def.key] = input.value;
          out.textContent = input.value;
        });
        row.append(input, out);
      } else {
        const group = document.createElement('div');
        group.className = 'seg';
        group.setAttribute('role', 'radiogroup');
        group.setAttribute('aria-label', def.label);
        const shown = [...def.options, ...(def.later ?? []).filter((o) => showLater || value === o)];
        for (const opt of shown) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = opt;
          if (def.later?.includes(opt)) {
            b.classList.add('later');
            const note = document.createElement('small');
            note.textContent = LATER_NOTES[opt] ?? 'later';
            b.append(note);
          }
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(value === opt));
          b.addEventListener('click', () => {
            (look as unknown as Record<string, unknown>)[def.key] = opt;
            for (const sib of group.querySelectorAll('button')) sib.setAttribute('aria-checked', String(sib === b));
          });
          group.append(b);
        }
        row.append(group);
      }
      fs.append(row);
    }
    form.append(fs);
  }
}

function openDetail(i: number): void {
  detailIndex = i;
  $('detailtitle').textContent = `Critter ${i + 1}`;
  $('detail').hidden = false;
  document.body.classList.add('modal');
  detailCtx = sizeCanvas($<HTMLCanvasElement>('detailcanvas'), DETAIL_W, DETAIL_H);
  fillPoseSelect($<HTMLSelectElement>('detailstate'), detailPose);
  buildGeneControls();
  $('detailcopied').textContent = '';
  $('detailclose').focus();
}

function closeDetail(): void {
  $('detail').hidden = true;
  document.body.classList.remove('modal');
}

$('detailclose').addEventListener('click', closeDetail);
$('detail').addEventListener('click', (e) => {
  if (e.target === $('detail')) closeDetail();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('detail').hidden) closeDetail();
});
$<HTMLSelectElement>('detailstate').addEventListener('change', (e) => {
  detailPose = (e.target as HTMLSelectElement).value as PoseKey;
});
$('detailroll').addEventListener('click', () => {
  const rng = makeRng(Math.floor(Math.random() * 1e9));
  const old = critters[detailIndex];
  critters[detailIndex] = rollLook(rng, old?.earShape, old?.tailShape);
  buildGeneControls();
  refreshCritterSelect();
});
$('detailcopy').addEventListener('click', async () => {
  const text = JSON.stringify(critters[detailIndex], null, 2);
  try {
    await navigator.clipboard.writeText(text);
    $('detailcopied').textContent = 'Copied. Paste it into a note to keep this look.';
  } catch {
    $('detailcopied').textContent = text;
  }
});
painters.add(detailPainter);

// ---------------------------------------------------------------------------------------------------------------------
// Faces and poses page

let stateCritter = 'c0';
let statePose: PoseKey = (params.get('state') as PoseKey) || 'content';
const BIG_W = 300;
const BIG_H = 330;
const SHEET_W = 170;
const SHEET_H = 200;

function stateLook(): PartsLook {
  if (stateCritter === 'mo') return MO_LOOK;
  if (stateCritter === 'pip') return PIP_LOOK;
  if (stateCritter === 'today') return DEFAULT_LOOK;
  return critters[Number(stateCritter.slice(1))] ?? DEFAULT_LOOK;
}

function refreshCritterSelect(): void {
  const sel = $<HTMLSelectElement>('statecritter');
  const keep = stateCritter;
  sel.innerHTML = '';
  const add = (value: string, text: string): void => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    sel.append(o);
  };
  critters.forEach((l, i) => add(`c${i}`, `${i + 1}: ${earTailName(l)}`));
  add('mo', 'Mo (the screen mock)');
  add('pip', 'Pip (the screen mock)');
  add('today', 'Today’s pet (what the game draws now)');
  sel.value = keep;
}

function buildStates(): void {
  refreshCritterSelect();
  const pick = $('statepick');
  pick.innerHTML = '';
  const list = (title: string, keys: PoseKey[]): void => {
    const h = document.createElement('h3');
    h.textContent = title;
    pick.append(h);
    const wrap = document.createElement('div');
    wrap.className = 'chips';
    for (const k of keys) {
      const p = POSES.find((x) => x.key === k);
      if (!p) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.label;
      b.dataset.key = k;
      b.setAttribute('aria-pressed', String(k === statePose));
      b.addEventListener('click', () => choosePose(k));
      wrap.append(b);
    }
    pick.append(wrap);
  };
  list('How it feels', STATES as unknown as PoseKey[]);
  list('Low states (what a feeling left high turns into; anger is “Angry”)', LOW_STATES as unknown as PoseKey[]);
  list('What it is doing', ACTIONS as unknown as PoseKey[]);

  const big = $<HTMLCanvasElement>('statebig');
  const bigCtx = sizeCanvas(big, BIG_W, BIG_H);
  painters.add((t) => {
    if (tab !== 'states') return;
    bigCtx.clearRect(0, 0, BIG_W, BIG_H);
    drawPuppet(bigCtx, stateLook(), poseFor(statePose, t, faceOpts()), BIG_W / 2, BIG_H - 36, 1.9);
  });

  const sheet = $('sheet');
  sheet.innerHTML = '';
  for (const p of POSES) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell';
    b.dataset.key = p.key;
    const canvas = document.createElement('canvas');
    const ctx = sizeCanvas(canvas, SHEET_W, SHEET_H);
    const cap = document.createElement('span');
    cap.className = 'cap';
    cap.textContent = p.label;
    b.append(canvas, cap);
    b.addEventListener('click', () => choosePose(p.key));
    li.append(b);
    sheet.append(li);
    painters.add((t) => {
      if (tab !== 'states') return;
      ctx.clearRect(0, 0, SHEET_W, SHEET_H);
      drawPuppet(ctx, stateLook(), poseFor(p.key, t, faceOpts()), SHEET_W / 2, SHEET_H - 26, 0.88);
    });
  }
  choosePose(statePose);
}

function faceOpts(): { facing: 1 | -1; talking: boolean } {
  return { facing: $<HTMLInputElement>('faceleft').checked ? -1 : 1, talking: $<HTMLInputElement>('talking').checked };
}

function choosePose(k: PoseKey): void {
  statePose = k;
  const p = POSES.find((x) => x.key === k);
  $('statename').textContent = p?.label ?? '';
  $('statenote').textContent = p?.note ?? '';
  for (const b of document.querySelectorAll<HTMLButtonElement>('#statepick button')) b.setAttribute('aria-pressed', String(b.dataset.key === k));
  for (const b of document.querySelectorAll<HTMLButtonElement>('#sheet button')) b.setAttribute('aria-current', String(b.dataset.key === k));
}

$<HTMLSelectElement>('statecritter').addEventListener('change', (e) => {
  stateCritter = (e.target as HTMLSelectElement).value;
});

// ---------------------------------------------------------------------------------------------------------------------
// Tabs, view filter, pause

type Tab = 'looks' | 'states' | 'screen';
let tab: Tab = 'looks';

function showTab(next: Tab): void {
  tab = next;
  for (const t of ['looks', 'states', 'screen'] as Tab[]) $(`tab-${t}`).hidden = t !== next;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tab')) b.setAttribute('aria-pressed', String(b.dataset.tab === next));
  if (location.hash !== `#${next}`) history.replaceState(null, '', `#${next}`);
  document.dispatchEvent(new CustomEvent('lab-tab', { detail: next }));
}

for (const b of document.querySelectorAll<HTMLButtonElement>('.tab')) {
  b.addEventListener('click', () => showTab(b.dataset.tab as Tab));
}

const viewSel = $<HTMLSelectElement>('view');
function applyView(): void {
  document.body.classList.toggle('view-gray', viewSel.value === 'gray');
  document.body.classList.toggle('view-deutan', viewSel.value === 'deutan');
}
viewSel.value = params.get('view') === 'gray' || params.get('view') === 'deutan' ? (params.get('view') as string) : 'normal';
viewSel.addEventListener('change', applyView);
applyView();

const laterBox = $<HTMLInputElement>('later');
laterBox.checked = showLater;
const LATER_DEMOS: { label: string; note: string; patch: Partial<PartsLook> }[] = [
  { label: 'fin ears', note: LATER_NOTES.fin ?? '', patch: { earShape: 'fin' } },
  { label: 'leaf ears', note: LATER_NOTES.leaf ?? '', patch: { earShape: 'leaf' } },
  { label: 'leaf tail', note: LATER_NOTES.leaf ?? '', patch: { tailShape: 'leaf' } },
  { label: 'sprout top', note: LATER_NOTES.sprout ?? '', patch: { topShape: 'sprout' } },
];
function buildLater(): void {
  $('laterbox').hidden = !showLater;
  const grid = $('latergrid');
  if (grid.childElementCount > 0) return;
  for (const demo of LATER_DEMOS) {
    const li = document.createElement('li');
    const card = document.createElement('div');
    card.className = 'card static';
    const canvas = document.createElement('canvas');
    const ctx = sizeCanvas(canvas, CARD_W, CARD_H);
    const cap = document.createElement('span');
    cap.className = 'cap';
    cap.innerHTML = `<strong>${demo.label}</strong><br /><small>${demo.note}</small>`;
    card.append(canvas, cap);
    li.append(card);
    grid.append(li);
    painters.add((t) => {
      if (!showLater || tab !== 'looks') return;
      const look: PartsLook = { ...(critters[0] ?? DEFAULT_LOOK), tailShape: 'curl', topShape: 'bare', earShape: 'lobe', ...demo.patch };
      ctx.clearRect(0, 0, CARD_W, CARD_H);
      drawPuppet(ctx, look, poseFor('content', t), CARD_W / 2 + 10, CARD_H - 34, 0.88);
    });
  }
}
laterBox.addEventListener('change', () => {
  showLater = laterBox.checked;
  buildLater();
  if (!$('detail').hidden) buildGeneControls();
});
buildLater();

const pauseBox = $<HTMLInputElement>('pause');
pauseBox.checked = paused;
pauseBox.addEventListener('change', () => {
  paused = pauseBox.checked;
  if (paused) pausedTime = clock;
});

// ---------------------------------------------------------------------------------------------------------------------
// Start

buildGrid();
buildStates();
mountScreen($('tab-screen'), { painters, sizeCanvas, getTime, params });

const first = location.hash.replace('#', '');
showTab(first === 'states' || first === 'screen' ? first : 'looks');
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '');
  if ((h === 'looks' || h === 'states' || h === 'screen') && h !== tab) showTab(h);
});
requestAnimationFrame(frame);

// Anything that wants to check the lab from the console (and the tests) can reach the pieces here.
(window as unknown as Record<string, unknown>).__lab = {
  critters: () => critters,
  completeLook,
};
