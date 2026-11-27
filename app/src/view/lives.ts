// One record for each critter's life (11/23), so "they die too fast" can be checked against what players really did:
// which build, how long it lived, what it died of, how its feelings rose, and how often it was fed, patted, scolded and
// spoken to. Counts only: never its name, the words it was taught, or what was said to it.
//
// The records are kept in this browser, next to the save, whether or not they are ever sent. cloud.ts sends them where
// the page has a database and the player agreed; "Copy play report" in the panel is the way out everywhere else.
//
// It only reads the simulation's state and events, and never changes either.

import type { SimEvent, SimState } from '../core/index.ts';
import { DRIVES, TICK_HZ } from '../core/index.ts';

/**
 * How a record ended: it died, the player started a new pet, the game stopped on an error, the save went missing, or the
 * player's kept critters were brought back in its place.
 */
export type LifeEnd = 'died' | 'new pet' | 'crash' | 'lost' | 'swapped';

export interface LifeRecord {
  v: 1;
  /** Its own id, rolled when the record begins: a new critter never takes an old one's place. */
  id: string;
  /** The room it lived in: two critters kept together share it. */
  room: string;
  /** Which of the room's critters it is (0 or 1). */
  slot: number;
  /** The builds it was played on, first to last. */
  builds: string[];
  /** The kind of device, and a browser or inside an app (`whereFrom`). Missing in a record from before 11/23's fix. */
  where?: string;
  startedAt: string;
  lastAt: string;
  /** It was already alive when the record began (an older save): its earlier life isn't counted. */
  midLife: boolean;
  /** The page was sped up, or the debug tools were on, at some point: not a fair life to count. */
  odd: boolean;
  /** Each harm dial it lived under, in percent, in order (pass GD: the phone's own can differ). Missing before 11/26. */
  harms?: number[];
  /** Seconds of game time recorded (the game stops while it is out of view). */
  ageSec: number;
  alive: boolean;
  diedOf: string | null;
  ended: LifeEnd | null;
  /** The feelings' names, in the order the two lists below use. */
  drives: string[];
  /** Seconds spent in each feeling's low state. */
  lowSec: number[];
  /** The first low state it fell into, and when. */
  firstLow: { sec: number; drive: string } | null;
  /** How many times a feeling reached its worst and the death clock started. */
  closeCalls: number;
  /** Tries at eating anything (the fountain, the other critter and an empty bowl too). */
  eats: number;
  /** Those that took its hunger down: real meals. Missing in a record from before 11/23's meal count. */
  meals?: number;
  /** Seconds with nothing to eat in reach of the room: an empty bowl and no loaf, apple or fruit out. Missing likewise. */
  noFoodSec?: number;
  handfed: number;
  pats: number;
  scolds: number;
  /** Lines you said to it that it took in. */
  said: number;
  learned: number;
  falls: number;
  /** Seconds between the rows below: 15, doubled each time there are too many. */
  every: number;
  /** [age, each feeling 0 to 100, said so far, pats so far, eats so far, meals so far (since the meal count)] */
  curve: number[][];
}

/** A room's records, for carrying on with them in a browser that forgot them. */
export interface Rejoin {
  browser: string;
  room: string | null;
  open: Record<string, string>;
  records: LifeRecord[];
  tick: number;
}

/** How far hunger must fall for a try at eating to count as a meal (most things it tries ease nothing). */
const MEAL = 0.02;
const HUNGER = DRIVES.indexOf('hunger');

/** Is there anything to eat out in the room? */
export function foodOut(s: SimState): boolean {
  return s.objects.some((o) => o.present && (o.kind === 'food' || o.kind === 'bread' || o.kind === 'fruit' || (o.kind === 'soup' && o.state !== 'empty')));
}

interface Kept {
  v: 1;
  /** This browser's own id, so the owner's save copies from two browsers don't share a slot. */
  browser: string;
  room: string;
  /** The room's tick when this was written: a loaded save that is younger is a different pet. */
  tick: number;
  /** The record of each critter in the room, by slot. */
  open: Record<string, string>;
  lives: LifeRecord[];
  /** What each record said when it was last sent (`stampOf`), by id. */
  sent: Record<string, string>;
}

export interface LivesStore {
  get(): string | null;
  set(text: string): void;
}

export interface LivesOptions {
  build: string;
  where?: string;
  now?: () => Date;
  newId?: () => string;
}

const FIRST_EVERY = 15;
/** Rows of feelings kept for a life (then every other one goes, and the gap doubles). */
export const MAX_ROWS = 120;
/** Lives kept in this browser, newest last. (Those sent stay in the database.) */
export const MAX_LIVES = 60;
/** The save and the records are written together; a save may still be this much older (the page closed between them). */
const SLACK_TICKS = 10 * TICK_HZ;

function randomId(): string {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

/** A short mark for a text, so two builds' tuned numbers can be told apart (FNV-1a). */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/**
 * The kind of device and whether it is a browser or inside an app, from what the browser says it is: "iPhone Safari",
 * "iPhone app". Nothing finer. (A page inside an app, as in Claude's, has no "Safari/" in its name on an iPhone, and has
 * "; wv)" on Android. An iPad calls itself a Mac, but has a touch screen.)
 */
export function whereFrom(ua: string, touchPoints = 0): string {
  const device = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Macintosh/.test(ua)
          ? 'Mac'
          : /Windows/.test(ua)
            ? 'Windows'
            : 'other';
  const apple = device === 'iPhone' || device === 'iPad';
  if (/\bClaude\//i.test(ua) || /; wv\)/.test(ua) || (apple && !/Safari\//.test(ua)) || /Electron\//.test(ua)) return `${device} app`;
  const name = /CriOS\/|Chrome\//.test(ua) && !/Edg/.test(ua) ? 'Chrome' : /FxiOS\/|Firefox\//.test(ua) ? 'Firefox' : /Edg/.test(ua) ? 'Edge' : /Safari\//.test(ua) ? 'Safari' : 'browser';
  return `${device} ${name}`;
}

/** What decides whether a record has anything new to send. */
export function stampOf(r: LifeRecord): string {
  return `${Math.floor(r.ageSec)}|${r.ended ?? ''}|${r.pats}|${r.said}${r.where ? `|${r.where}` : ''}`;
}

export function isRecord(r: unknown): r is LifeRecord {
  const x = r as Partial<LifeRecord> | null;
  return x?.v === 1 && typeof x.id === 'string' && typeof x.ageSec === 'number' && Array.isArray(x.curve) && Array.isArray(x.lowSec);
}

function parseKept(text: string | null): Kept | null {
  if (!text) return null;
  try {
    const k = JSON.parse(text) as Kept;
    if (k?.v !== 1 || !Array.isArray(k.lives) || typeof k.tick !== 'number' || typeof k.room !== 'string') return null;
    // (A row that isn't a record, from a broken write, is dropped.)
    k.lives = k.lives.filter(isRecord);
    k.open = k.open && typeof k.open === 'object' ? k.open : {};
    k.sent = k.sent && typeof k.sent === 'object' ? k.sent : {};
    if (typeof k.browser !== 'string' || !/^[\w-]{1,40}$/.test(k.browser)) k.browser = '';
    return k;
  } catch {
    return null;
  }
}

export class Lives {
  private readonly store: LivesStore;
  private readonly build: string;
  private readonly where: string | undefined;
  private readonly now: () => Date;
  private readonly newId: () => string;
  private kept: Kept;
  private started = false;
  private odd = false;
  private harm: number | null = null;
  /** Each critter's hunger at the end of the last frame, to tell a meal from a try. */
  private readonly hunger = new Map<number, number>();

  constructor(store: LivesStore, opts: LivesOptions) {
    this.store = store;
    this.build = opts.build;
    this.where = opts.where;
    this.now = opts.now ?? (() => new Date());
    this.newId = opts.newId ?? randomId;
    let text: string | null = null;
    try {
      text = store.get();
    } catch {
      // Storage is unavailable: the records last as long as the page.
    }
    this.kept = parseKept(text) ?? { v: 1, browser: '', room: this.newId(), tick: 0, open: {}, lives: [], sent: {} };
    if (!this.kept.browser) this.kept.browser = this.newId();
  }

  /** Every life on record, oldest first. */
  all(): readonly LifeRecord[] {
    return this.kept.lives;
  }

  /** This browser's id: random, kept with the records. */
  browser(): string {
    return this.kept.browser;
  }

  /** The record of the critter in this slot of the room now. */
  idOf(slot: number): string | null {
    return this.kept.open[slot] ?? null;
  }

  private openIn(slot: number): LifeRecord | undefined {
    const id = this.kept.open[slot];
    return id === undefined ? undefined : this.kept.lives.find((r) => r.id === id);
  }

  /** Sped up or with the debug tools on: the lives going on now aren't fair ones to count. */
  setOdd(on: boolean): void {
    this.odd = on;
  }

  /** The harm dial now, in percent: each life going on notes it when it changes. */
  setHarm(pct: number): void {
    this.harm = pct;
  }

  /** The room is gone (a new pet, or an error): every life still open in it is over. */
  roomGone(why: LifeEnd): void {
    const at = this.now().toISOString();
    for (const slot of Object.keys(this.kept.open)) {
      const r = this.openIn(Number(slot));
      if (!r || r.ended) continue;
      r.ended = why;
      r.lastAt = at;
    }
    this.kept.open = {};
    this.kept.room = this.newId();
    this.kept.tick = 0;
    this.hunger.clear();
    this.started = true;
  }

  /** What goes with a copy of the save, so another start of the page can carry on with these records. */
  place(): { room: string; open: Record<string, string> } {
    return { room: this.kept.room, open: { ...this.kept.open } };
  }

  /**
   * The player's kept critters are back in the room: carry on with their records. The newborn's that was here goes (it
   * was never sent) or ends.
   */
  rejoin(to: Rejoin): void {
    const at = this.now().toISOString();
    for (const slot of Object.keys(this.kept.open)) {
      const r = this.openIn(Number(slot));
      if (!r || r.ended) continue;
      if (this.kept.sent[r.id] === undefined) this.kept.lives = this.kept.lives.filter((x) => x !== r);
      else {
        r.ended = 'swapped';
        r.lastAt = at;
      }
    }
    const back = to.records.filter((r) => isRecord(r) && Object.values(to.open).includes(r.id));
    this.kept.lives = [...this.kept.lives.filter((x) => !back.some((r) => r.id === x.id)), ...back.map(tidy)];
    this.kept.open = Object.fromEntries(Object.entries(to.open).filter(([, id]) => back.some((r) => r.id === id)));
    for (const r of back) this.kept.sent[r.id] = stampOf(r);
    this.kept.room = to.room ?? this.newId();
    if (/^[\w-]{1,40}$/.test(to.browser)) this.kept.browser = to.browser;
    this.kept.tick = to.tick;
    this.hunger.clear();
    this.started = true;
  }

  private begin(s: SimState, slot: number, midLife: boolean): LifeRecord {
    const at = this.now().toISOString();
    const r: LifeRecord = {
      v: 1,
      id: this.newId(),
      room: this.kept.room,
      slot,
      builds: [this.build],
      ...(this.where ? { where: this.where } : {}),
      startedAt: at,
      lastAt: at,
      midLife,
      odd: this.odd,
      ...(this.harm !== null ? { harms: [this.harm] } : {}),
      ageSec: 0,
      alive: true,
      diedOf: null,
      ended: null,
      drives: [...DRIVES],
      lowSec: DRIVES.map(() => 0),
      firstLow: null,
      closeCalls: 0,
      eats: 0,
      meals: 0,
      noFoodSec: 0,
      handfed: 0,
      pats: 0,
      scolds: 0,
      said: 0,
      learned: 0,
      falls: 0,
      every: FIRST_EVERY,
      curve: [],
    };
    this.kept.open[slot] = r.id;
    this.kept.lives.push(r);
    while (this.kept.lives.length > MAX_LIVES) {
      const gone = this.kept.lives.shift()!;
      delete this.kept.sent[gone.id];
    }
    this.sample(s, r);
    return r;
  }

  private sample(s: SimState, r: LifeRecord): void {
    const me = s.critters.find((c) => c.id === r.slot);
    if (!me) return;
    const feelings = me.chem.drives.map((v) => Math.round(v * 100));
    r.curve.push([Math.round(r.ageSec), ...feelings, r.said, r.pats, r.eats, ...(r.meals === undefined ? [] : [r.meals])]);
    if (r.curve.length > MAX_ROWS) {
      // (The first row is kept: where it started.)
      r.curve = r.curve.filter((_, i) => i % 2 === 0);
      r.every *= 2;
    }
  }

  /** A frame that ran at least one tick, with everything that happened in it. */
  frame(s: SimState, events: readonly SimEvent[]): void {
    if (!this.started) {
      this.started = true;
      // A room younger than the records' is another pet (its save was lost or refused).
      const open = Object.keys(this.kept.open).length > 0;
      if (open && s.tick < this.kept.tick - SLACK_TICKS) this.roomGone('lost');
    } else if (s.tick < this.kept.tick) this.roomGone('lost');
    const dt = Math.max(0, s.tick - this.kept.tick) / TICK_HZ;
    const before = this.kept.tick;
    this.kept.tick = s.tick;

    const bare = !foodOut(s);
    for (const e of events) if (e.type === 'arrived' && typeof e.who === 'number') delete this.kept.open[e.who];
    for (const c of s.critters) {
      let r = this.openIn(c.id);
      if (!r) {
        if (c.pet.dead) continue;
        // (Newborn if the room is, or if it just came in.)
        const newborn = s.tick <= SLACK_TICKS || events.some((e) => e.type === 'arrived' && e.who === c.id);
        r = this.begin(s, c.id, !newborn);
        this.count(r, s, c.id, events);
        continue;
      }
      if (r.ended) continue;
      if (r.builds[r.builds.length - 1] !== this.build) r.builds.push(this.build);
      if (this.odd) r.odd = true;
      if (this.harm !== null && r.harms?.[r.harms.length - 1] !== this.harm) (r.harms ??= []).push(this.harm);
      // (A record from before it said where: this browser's own, so this is where.)
      if (!r.where && this.where) r.where = this.where;
      // (The first frame after a load may be far ahead of the last record: that stretch wasn't watched.)
      if (before > 0 || s.tick <= SLACK_TICKS) {
        r.ageSec += Math.min(dt, 60);
        if (bare && r.noFoodSec !== undefined) r.noFoodSec += Math.min(dt, 60);
        for (let d = 0; d < r.lowSec.length; d++) if ((c.pet.low?.[d] ?? 0) > 0) r.lowSec[d] += Math.min(dt, 60);
      }
      r.lastAt = this.now().toISOString();
      this.count(r, s, c.id, events);
      const last = r.curve[r.curve.length - 1];
      if (!last || r.ageSec - last[0] >= r.every || r.ended) this.sample(s, r);
    }
  }

  private count(r: LifeRecord, s: SimState, slot: number, events: readonly SimEvent[]): void {
    let tried = false;
    for (const e of events) {
      if (e.who !== slot) continue;
      switch (e.type) {
        case 'heard':
          if (e.from === undefined && !e.overheard) r.said++;
          break;
        case 'reward':
          if (e.source === 'a pat') r.pats++;
          break;
        case 'punishment':
          if (e.source === 'a scolding') r.scolds++;
          break;
        case 'effect':
          if (e.verb === 'eat') {
            r.eats++;
            tried = true;
          }
          break;
        case 'handfed':
          r.handfed++;
          break;
        case 'learned':
          r.learned++;
          break;
        case 'fell':
          r.falls++;
          break;
        case 'low':
          if (e.on && !r.firstLow) r.firstLow = { sec: Math.round(r.ageSec), drive: e.drive };
          break;
        case 'dying':
          r.closeCalls++;
          break;
        case 'died':
          r.alive = false;
          r.diedOf = e.drive;
          r.ended = 'died';
          break;
        default:
      }
    }
    const c = s.critters.find((x) => x.id === slot);
    if (c) {
      const was = this.hunger.get(slot);
      const is = c.chem.drives[HUNGER];
      if (tried && was !== undefined && was - is >= MEAL && r.meals !== undefined) r.meals++;
      this.hunger.set(slot, is);
    }
    if (c?.pet.dead && !r.ended) {
      r.alive = false;
      r.diedOf = c.pet.diedOf >= 0 ? (DRIVES[c.pet.diedOf] ?? null) : null;
      r.ended = 'died';
    }
  }

  /** Written next to the save (and when the page is hidden). */
  save(): void {
    try {
      this.store.set(JSON.stringify(this.kept));
    } catch {
      // Private window or storage full: the records last as long as the page.
    }
  }

  /** The records with something new since they were last sent. */
  unsent(): LifeRecord[] {
    return this.kept.lives.filter((r) => this.kept.sent[r.id] !== stampOf(r));
  }

  markSent(id: string, stamp: string): void {
    if (this.kept.lives.some((r) => r.id === id)) this.kept.sent[id] = stamp;
  }

  /** The newest few, as text to paste to whoever made the game. */
  reportText(count = 3): string {
    return `Critterverse play report\n${JSON.stringify({ v: 1, reports: this.kept.lives.slice(-count).map(tidy) })}`;
  }
}

/** A copy with its seconds rounded: shorter to send, and nothing finer is meant. */
export function tidy(r: LifeRecord): LifeRecord {
  return { ...r, ageSec: Math.round(r.ageSec), lowSec: r.lowSec.map((v) => Math.round(v)), ...(r.noFoodSec === undefined ? {} : { noFoodSec: Math.round(r.noFoodSec) }), builds: [...r.builds], drives: [...r.drives], curve: r.curve.map((row) => [...row]) };
}
