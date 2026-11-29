// Parity (RR part 4): pause and speed, start over, the harm dial, play reports, lives and the cloud copy. Built from the flat game's own modules (src/view/).
//
// The 3D game has its own critters in its own room, so what it keeps is kept apart from the flat game's:
//  - the records and the play-report choice sit under keys of their own ('3d.' in them);
//  - the cloud copy's place is `where` (cloud.ts offers back only a copy whose `where` matches exactly), and this page says
//    "<device> 3D" where the flat game says "<device>", so neither page is ever offered the other's copy. Each page's saves
//    also go under its own browser id (Lives' own key), so they never share a slot.

import './records3d.css';
import effectNumbers from '../../effects.json';
import { TICK_HZ, deserialize, living, meaningOf } from '../core/index.ts';
import type { SimState } from '../core/index.ts';
import { harmDial, harmFrom, setHarmDial } from '../core/harm.ts';
import { startCloud } from '../view/cloud.ts';
import type { Cloud, CloudStatus, KeptCopy } from '../view/cloud.ts';
import { harmAtMax, harmAtMin, stepHarmPct } from '../view/harmlocal.ts';
import { HARM_WHERE, saveLocalDial, startSharedDial } from '../view/harmshare.ts';
import type { SharedDial } from '../view/harmshare.ts';
import { Lives, hashText, whereFrom } from '../view/lives.ts';
import { SPEEDS, START_SPEED_INDEX, nextSpeedIndex, speedLabel, speedSpoken } from '../view/speeds.ts';
import type { Shell } from './shell3d.ts';

declare const __BUILD__: string;

const LIVES_KEY = '3d.critters.lives.v1';
const REPORTS_KEY = '3d.critters.reports';

const PAUSE_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" fill="currentColor"></rect><rect x="9.5" y="2" width="3.5" height="12" fill="currentColor"></rect></svg>';
const PLAY_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2l10 6-10 6z" fill="currentColor"></path></svg>';

const REPORT_STATUS: Record<CloudStatus, string> = {
  none: "This page can't send them by itself. Copy one below and paste it to whoever gave you the game.",
  ask: 'Nothing is sent unless you turn this on.',
  off: 'Off: nothing is sent.',
  on: 'On: sent about once a minute while you play.',
  refused: "This page isn't allowed to send them from here. Copy one below and paste it to whoever gave you the game.",
};

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function mountRecords(shell: Shell): void {
  // ---- Pause and speed (flat main.ts: showPaused, showSpeed) ----------------------------------------------------------
  let paused = false;
  const pauseBtn = el('recpause');
  function showPaused(): void {
    pauseBtn.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
    pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  }
  showPaused();
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    shell.setPaused(paused);
    showPaused();
  });

  let speedIndex = START_SPEED_INDEX;
  const speedBtn = el('recspeed');
  function showSpeed(): void {
    speedBtn.textContent = speedLabel(SPEEDS[speedIndex]);
    speedBtn.setAttribute('aria-label', speedSpoken(SPEEDS[speedIndex]));
  }
  showSpeed();
  speedBtn.addEventListener('click', () => {
    speedIndex = nextSpeedIndex(speedIndex);
    shell.client.setSpeed(SPEEDS[speedIndex]);
    lives?.setOdd(SPEEDS[speedIndex] !== 1);
    showSpeed();
  });

  // ---- Lives (the records of each critter's life, kept in this browser) ------------------------------------------------
  const BUILD = `${__BUILD__} effects ${hashText(JSON.stringify(effectNumbers))} 3d`;
  const WHERE = `${whereFrom(navigator.userAgent, navigator.maxTouchPoints)} 3D`;
  /** Not on a page for checking (`?new=1`): it isn't a pet of yours, and nothing of it is kept. */
  const lives = shell.keepsNothing ? null : new Lives({ get: () => localStorage.getItem(LIVES_KEY), set: (t) => localStorage.setItem(LIVES_KEY, t) }, { build: BUILD, where: WHERE });
  let cloud: Cloud | null = null;
  let reportsChoice: boolean | null = null;
  try {
    const kept = localStorage.getItem(REPORTS_KEY);
    reportsChoice = kept === 'yes' ? true : kept === 'no' ? false : null;
  } catch {
    // Storage is unavailable: it asks again next time.
  }
  /** This browser had no game of its own when the page opened: a first visit, or it forgot (some apps do). */
  let startedWithNone = false;
  try {
    startedWithNone = !shell.keepsNothing && localStorage.getItem(shell.saveKey) === null;
  } catch {
    // (Storage is unavailable: it forgets everything, so it counts as having none.)
    startedWithNone = true;
  }
  /** The player has done something on the page since it opened (not just looked). */
  let touched = false;
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => (touched = true), { capture: true, passive: true });

  lives?.setOdd(false);
  shell.onFrame((frame) => {
    if (!frame.ticked || !lives) return;
    lives.frame(frame.state, frame.events);
    // A death is written and sent at once: the page is often closed right after.
    if (frame.events.some((e) => e.type === 'died')) {
      lives.save();
      cloud?.flush();
    }
  });
  if (lives) {
    // (The flat game writes the records with each save: every 5 seconds, and when the page is hidden.)
    setInterval(() => {
      if (!document.hidden) lives.save();
    }, 5000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) lives.save();
    });
  }

  // ---- A notice that stays until it is closed, and the questions (over the side sheet too) ---------------------------------
  const notices = document.createElement('div');
  notices.id = 'rec-notices';
  document.body.appendChild(notices);

  function showNotice(text: string): void {
    const p = document.createElement('p');
    p.className = 'notice';
    p.setAttribute('role', 'status');
    const span = document.createElement('span');
    span.textContent = text;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.setAttribute('aria-label', 'Close this notice');
    close.textContent = '×';
    close.addEventListener('click', () => p.remove());
    p.append(span, close);
    notices.appendChild(p);
  }

  function makeAsk(text: string, no: string, yes: string): { box: HTMLElement; no: HTMLButtonElement; yes: HTMLButtonElement; text: HTMLElement } {
    const box = document.createElement('p');
    box.className = 'notice ask';
    box.setAttribute('role', 'status');
    box.hidden = true;
    const span = document.createElement('span');
    span.textContent = text;
    const b1 = document.createElement('button');
    b1.type = 'button';
    b1.className = 'tb';
    b1.textContent = no;
    const b2 = document.createElement('button');
    b2.type = 'button';
    b2.className = 'tb primary';
    b2.textContent = yes;
    box.append(span, b1, b2);
    notices.appendChild(box);
    return { box, no: b1, yes: b2, text: span };
  }

  // ---- Start over (flat main.ts: newPet, #newpet) --------------------------------------------------------------------------
  let offered: KeptCopy | null = null;
  const copyAsk = makeAsk('', 'Keep this newborn', 'Bring them back');

  const twoAlive = (s: SimState | null): boolean => !!s && living(s).length > 1;
  function startedOver(): void {
    lives?.roomGone('new pet');
    touched = true;
    // (A new pair was asked for: the kept ones are no longer offered.)
    offered = null;
    copyAsk.box.hidden = true;
  }
  el('recnewpet').addEventListener('click', () => {
    const s = shell.state();
    if (s && living(s).length > 0 && !confirm(`Start again with newborns? ${twoAlive(s) ? 'Both critters' : 'This pet'} and ${twoAlive(s) ? 'their' : 'its'} words will be gone.`)) return;
    startedOver();
    shell.startOver();
  });
  // The death notice's own button starts a new pair in main.ts; this runs first (capture), so the records say "new pet".
  el('newpair').addEventListener('click', startedOver, true);

  // ---- The harm dial (flat main.ts: showHarm, setHarm) ----------------------------------------------------------------------
  const sharedHarmPct = Math.round(harmFrom(effectNumbers as Record<string, number>) * 100);
  function showHarm(): void {
    const pct = Math.round(harmDial() * 100);
    el('recharmval').textContent = pct + '%';
    el('recharmgame').textContent = String(sharedHarmPct);
    el('recharmcount').textContent = pct === sharedHarmPct ? '' : pct + '%';
    el<HTMLButtonElement>('recharmdown').disabled = harmAtMin(pct);
    el<HTMLButtonElement>('recharmup').disabled = harmAtMax(pct);
    el<HTMLButtonElement>('recharmreset').disabled = pct === sharedHarmPct;
    lives?.setHarm(pct);
  }
  function setHarm(pct: number): void {
    setHarmDial(pct / 100);
    const at = Date.now();
    try {
      saveLocalDial(localStorage, pct, sharedHarmPct, at);
    } catch {
      // Not remembered: it holds until the page reloads.
    }
    sharedDial?.changed({ pct, at });
    showHarm();
  }
  // The shared dial on the claude.ai copy (pass ST, view/harmshare.ts): newest wins.
  let sharedDial: SharedDial | null = null;
  void startSharedDial({
    gamePct: sharedHarmPct,
    store: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) },
    apply: (pct) => {
      setHarmDial(pct / 100);
      showHarm();
    },
    onKind: (kind) => {
      el('recharmwhere').textContent = HARM_WHERE[kind];
    },
  }).then((d) => {
    sharedDial = d;
  });
  el('recharmdown').addEventListener('click', () => setHarm(stepHarmPct(Math.round(harmDial() * 100), -1)));
  el('recharmup').addEventListener('click', () => setHarm(stepHarmPct(Math.round(harmDial() * 100), 1)));
  el('recharmreset').addEventListener('click', () => setHarm(sharedHarmPct));
  showHarm();

  // ---- Play reports (flat main.ts: onReportStatus, chooseReports, copyReports) ----------------------------------------------
  const reportAsk = makeAsk(
    'May this game send play reports to its maker? They say how long each critter lived, how it was looked after and what kind of device you play on, under an ID from claude.ai. No names, and not the words you teach.',
    'No thanks',
    'Send them',
  );
  let askPutOff = false;
  function onReportStatus(status: CloudStatus, owner: boolean): void {
    el('recreportstatus').textContent = REPORT_STATUS[status];
    el('recreportown').hidden = !owner;
    const canSend = status === 'ask' || status === 'off' || status === 'on';
    el('recreportsendrow').hidden = !canSend;
    el<HTMLInputElement>('recreportsend').checked = status === 'on';
    reportAsk.box.hidden = status !== 'ask' || askPutOff;
  }
  function chooseReports(on: boolean): void {
    reportsChoice = on;
    try {
      localStorage.setItem(REPORTS_KEY, on ? 'yes' : 'no');
    } catch {
      // Not remembered: it asks again next time.
    }
    cloud?.chosen();
  }
  el<HTMLInputElement>('recreportsend').addEventListener('change', () => chooseReports(el<HTMLInputElement>('recreportsend').checked));
  reportAsk.yes.addEventListener('click', () => chooseReports(true));
  reportAsk.no.addEventListener('click', () => {
    askPutOff = true;
    chooseReports(false);
  });

  /** Put the newest reports on the clipboard, or (where the page may not) show them selected, ready to copy by hand. */
  async function copyReports(button: HTMLElement): Promise<void> {
    if (!lives) return;
    const text = lives.reportText();
    const label = button.dataset.label ?? (button.dataset.label = button.textContent ?? '');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
      setTimeout(() => {
        button.textContent = label;
      }, 2500);
    } catch {
      const box = el<HTMLTextAreaElement>('recreporttext');
      shell.openSide(true);
      el<HTMLDetailsElement>('recreports').open = true;
      box.hidden = false;
      box.value = text;
      box.scrollIntoView({ block: 'center' });
      box.focus();
      box.select();
      el('recreportstatus').textContent = "Copying isn't allowed here: the report is in the box below, selected. Copy it from there.";
    }
  }
  for (const id of ['recreportcopy', 'gonecopy']) el(id).addEventListener('click', () => void copyReports(el(id)));
  el('recreports').hidden = lives === null;
  el('gonecopy').hidden = lives === null;

  // ---- Critters this browser forgot: the owner's page finds the newest copy from the same kind of place (cloud.ts) ------------
  let broughtBack = false;
  const copyTime = (copy: KeptCopy): string => new Date(copy.updatedAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

  function bringBack(copy: KeptCopy): boolean {
    let tick: number;
    try {
      const s = deserialize(copy.text);
      // (Nobody left alive in it: nothing to bring back.)
      if (living(s).length === 0) return false;
      tick = s.tick;
    } catch {
      return false;
    }
    if (!shell.load(copy.text)) return false;
    lives?.rejoin({ browser: copy.browser, room: copy.room, open: copy.open, records: copy.records, tick });
    broughtBack = true;
    shell.save();
    lives?.save();
    return true;
  }
  function onCopy(copy: KeptCopy): void {
    if (touched) {
      try {
        if (living(deserialize(copy.text)).length === 0) return;
      } catch {
        return;
      }
      offered = copy;
      copyAsk.text.textContent = `This app forgot your critters. A copy from ${copyTime(copy)} was kept. Bring them back in place of this newborn pair?`;
      copyAsk.box.hidden = false;
    } else if (bringBack(copy)) showNotice(`This app forgot your critters, so they were brought back from the copy kept ${copyTime(copy)}.`);
  }
  copyAsk.yes.addEventListener('click', () => {
    if (offered) bringBack(offered);
    offered = null;
    copyAsk.box.hidden = true;
  });
  copyAsk.no.addEventListener('click', () => {
    offered = null;
    copyAsk.box.hidden = true;
  });

  // (Where the page has a database, the published phone copy, the records go there: see cloud.ts. Anywhere else this does
  // nothing. Not for a page that keeps nothing.)
  if (lives) {
    void startCloud({
      state: () => shell.state(),
      saveText: () => shell.client.save(),
      nameOf: (s, id) => {
        const c = s.critters.find((x) => x.id === id) ?? s.critters[0];
        const w = c.lang.words.find((x) => x.known && meaningOf(x)?.kind === 'who');
        return w ? (w.spelling ?? w.text) : `Critter ${c.id + 1}`;
      },
      lives,
      build: BUILD,
      where: WHERE,
      choice: () => reportsChoice,
      onStatus: onReportStatus,
      forgot: startedWithNone,
      onCopy,
      worthKeeping: () => !startedWithNone || broughtBack || touched || (shell.state()?.tick ?? 0) > 180 * TICK_HZ,
    })
      .then((c) => {
        cloud = c;
      })
      .catch(() => undefined);
  }
}
