// The game in 3D (pass 3D; research/3d-prototype.md). Two views on one page:
//
// The room (slice 2): the live game, run by the same simulation client the flat game uses, drawn as a 3D room that
// turns (room3d.ts). Drag slides along the room, pinch zooms, the two arrows turn a quarter. It keeps its own save
// (it starts from a copy of the flat game's, where this browser has one), so it never writes over the flat game's.
// Looking only, for now: no taps, no words, no bars.
//
// The lab (slices 1a and 1b, C1 and C6): one critter built from its look genes, that turns, with the flat puppet of the
// same genes beside it to compare.
//
// Made-up critters, no simulation, as the flat lab (lab.html) is. Drag the picture to turn it, pinch to zoom, the two
// arrows turn a quarter. "Roll" makes a new critter, "Today's" goes back to today's pet, the two pickers set how it
// feels and what it is doing (slice 1b: every feeling and action the flat puppet has), "Five" stands five rolled
// critters on the floor at about room size (do the genes still show?), "Sight" shows it in grayscale and as a
// red-green colour-blind eye sees it, and "Genes" opens one control for every gene.
//
// Slice 0 (does 3D run on the phone, in the private link?) was answered on 11/27: yes, with no slowing under load. Its
// speed read-out stays.

import { AmbientLight, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three';
import { TICK_HZ, canGoInIcebox, inIcebox, living, meaningOf } from '../core/index.ts';
import { MOVE_BUTTON, ROLLS, UNMOVABLE, canGoOnHighFloor, canGoOnWall, canHang } from '../core/world.ts';
import { hookFree } from '../core/movement.ts';
import { hangDrop } from './ht3d.ts';
import { BASKET_TAKES as RULES_BASKET_TAKES, bowlFits, floorFits } from '../core/living/actions.ts';
import { WHIMSY_HALF } from '../core/hearth.ts';
import { bowlSpot, solidsOf } from '../core/room.ts';
import { solidsAt } from '../core/solids.ts';
import { COURT } from '../core/hearth.ts';
import { PLACE } from '../mock3d/layout.ts';
import type { SimState } from '../core/index.ts';
import { harmFrom, setHarmDial } from '../core/harm.ts';
import { setEffectOverrides } from '../core/overrides.ts';
import effectNumbers from '../../effects.json';
import { DEFAULT_LOOK, completeGameLook } from '../core/look.ts';
import type { LookGenes } from '../core/look.ts';
import { GENES, makeRng, rollLook, rollSet } from '../lab/genes.ts';
import { LocalSimClient } from '../view/client.ts';
import { Feelings } from '../view/feelings.ts';
import { HARM_LOCAL_KEY, readHarmPct } from '../view/harmlocal.ts';
import { iconSvg } from '../view/icons.ts';
import { selectedOf } from '../view/render/critter.ts';
import { badgeSpot, drawBadge } from '../view/render/overlays.ts';
import { canGoUp } from '../view/render/hit.ts';
import { clunk } from '../view/render/sources.ts';
import { noteTap } from '../view/render/reach.ts';
import { FLOOR_Y, pxToRoom, roomToPx } from '../view/render/stage.ts';
import { ACTIONS, LOW_STATES, STATES, drawPuppet } from '../view/puppet.ts';
import type { PuppetAction, PuppetPose, PuppetState } from '../view/puppet.ts';
import { buildCritter } from './critter3d.ts';
import type { Critter3D } from './critter3d.ts';
import { lifeBarHtml, makeItemButtons } from './items3d.ts';
import { BOWL_TARGET, gardenDraws } from './garden3d.ts';
import { catchUpWhileClosed, gardenView, livingThings } from '../core/living/index.ts';
import { GARDEN_THINGS } from '../core/living/kinds.ts';
import { apartFrom } from '../core/place.ts';
import { step as stepSim } from '../core/index.ts';
import { buildRoom } from './room3d.ts';
import { nightHooks } from '../mock3d/space.ts';
import { makeSound } from './sound3d.ts';
import type { Shell } from './shell3d.ts';
import type { Frame } from '../view/client.ts';
import { mountTalk } from './talk3d.ts';
import { mountCritterFold } from './critter3d-fold.ts';
import { mountRecords } from './records3d.ts';
import type { Handle, Room3D, Target } from './room3d.ts';

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** Which world this browser played last: 'roam' (the Room) or 'hearth'. */
const WORLD_KEY = 'critters.3d.world';

const canvas = el<HTMLCanvasElement>('stage3d');
const wrap = el('stagewrap');

/** Say why there is no picture, in place of a blank page. */
function noGo(why: string): void {
  el('nogowhy').textContent = why;
  el('nogo').hidden = false;
  el('readout').hidden = true;
}

// The look being shown is kept in this browser, so a reload (or a new build) comes back to the same critter.
const KEEP = 'critters.lab3d.look';
function kept(): LookGenes {
  try {
    const raw = localStorage.getItem(KEEP);
    if (raw) return completeGameLook(JSON.parse(raw));
  } catch {
    /* no storage here: start from today's pet */
  }
  return { ...DEFAULT_LOOK };
}
function keep(look: LookGenes): void {
  try {
    localStorage.setItem(KEEP, JSON.stringify(look));
  } catch {
    /* no storage here */
  }
}

/** HT slice 5: the night button's two pictures, no words: a sun with its rays by day, a crescent moon at night. */
const SUN_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="4.6" fill="currentColor" /><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6M5.1 5.1l1.8 1.8M17.1 17.1l1.8 1.8M5.1 18.9l1.8-1.8M17.1 6.9l1.8-1.8" /></g></svg>';
const MOON_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15.5 3.2a9 9 0 1 0 5.3 14.6A7.4 7.4 0 0 1 15.5 3.2z" fill="currentColor" /></svg>';

function start(): void {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    noGo(`The browser said: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  // A phone's screen has up to 3 device pixels a point; past 2 the picture costs far more and looks no better.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  // HH (Rob, 11/28: "I dont think this world will fully replace the Room for quite some time. Both need to be
  // available on main."): the page opens on the world used last here (the Room or the Hearth, each with its own save),
  // and a brand-new player on the Room. `?room=roam` or `?room=hearth` opens that one.
  const forcedRoom = new URLSearchParams(location.search).get('room');
  const lastWorld = ((): string | null => {
    try {
      return localStorage.getItem(WORLD_KEY);
    } catch {
      return null;
    }
  })();
  const hearthRoom = forcedRoom === 'roam' || forcedRoom === 'hearth' ? forcedRoom === 'hearth' : lastWorld === 'hearth';
  try {
    localStorage.setItem(WORLD_KEY, hearthRoom ? 'hearth' : 'roam');
  } catch {
    /* no storage: the Room next time */
  }
  const scene = new Scene();
  scene.background = new Color(hearthRoom ? '#bfe0f5' : '#f8e9da');

  // Soft light (DESIGN.md, "The room's things"): smooth light and shade from the upper left, nothing harsh.
  // (Warm, like a room with the sun in it: a golden sun, and the shade filled from a peach floor, not a grey one.)
  // (HH: outdoors, the mock-up's day: a pale sky, the shade filled from warm earth, a high sun from the upper left.)
  // (HH, Rob 11/28: "the world is a bit dark, esp in the hearth area": more sky light, and the shade under the tree's
  // crown and the deck lighter, so the courtyard under them reads in the open; the sun's own strength and way are kept.)
  const hemi = hearthRoom ? new HemisphereLight('#eaf4ff', '#d6c08e', 1.75) : new HemisphereLight('#fff4e2', '#e8b890', 1.6);
  scene.add(hemi);
  const ambient = new AmbientLight('#fff3e6', hearthRoom ? 0.2 : 0.34);
  scene.add(ambient);
  const sun = new DirectionalLight(hearthRoom ? '#fff0d4' : '#ffe9c8', hearthRoom ? 2.5 : 2.35);
  /** Where the sun is from what the camera looks at; how far its shadows reach round that (the Hearth is bigger). */
  const SUN_FROM = hearthRoom ? new Vector3(-18, 34, 14).multiplyScalar(0.62) : new Vector3(-7, 12, 6);
  // HT slice 5: the day as set up here, and the mock-up's night (mock3d/main.ts NIGHT, setNight): a deep blue sky, the
  // shade filled from cool dark ground, the moon pale blue and from the other side, higher. The Room gets the same night
  // through its window (its own day's strengths kept in proportion).
  const DAY_LIGHT = { sky: scene.background.getHexString(), hemiSky: hemi.color.getHexString(), hemiGround: hemi.groundColor.getHexString(), hemi: hemi.intensity, ambient: ambient.intensity, sun: sun.color.getHexString(), sunI: sun.intensity, from: SUN_FROM.clone() };
  const dim = hearthRoom ? 1 : 1.6 / 1.75;
  const NIGHT_LIGHT = { sky: '1b2340', hemiSky: '53609a', hemiGround: '272c44', hemi: 0.55 * dim, ambient: DAY_LIGHT.ambient * 0.5, sun: 'a9bcff', sunI: 0.55 * dim, from: hearthRoom ? new Vector3(16, 40, -6).multiplyScalar(0.62) : new Vector3(6, 14, -3) };
  let nightShown: boolean | null = null;
  /** Day or night on the page (the rules' `s.night`, saved with the world): the sky, the light, the moon and the night hooks. */
  function showNight(on: boolean): void {
    if (on === nightShown) return;
    nightShown = on;
    const t = on ? NIGHT_LIGHT : DAY_LIGHT;
    (scene.background as Color).set(`#${t.sky}`);
    hemi.color.set(`#${t.hemiSky}`);
    hemi.groundColor.set(`#${t.hemiGround}`);
    hemi.intensity = t.hemi;
    ambient.intensity = t.ambient;
    sun.color.set(`#${t.sun}`);
    sun.intensity = t.sunI;
    SUN_FROM.copy(t.from);
    for (const f of nightHooks) f(on);
    const b = document.getElementById('night');
    if (b) {
      b.innerHTML = on ? MOON_ICON : SUN_ICON;
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Night: tap for day' : 'Day: tap for night');
    }
  }
  const SHADE = hearthRoom ? 31 : 13;
  sun.position.copy(SUN_FROM);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -SHADE;
  sun.shadow.camera.right = SHADE;
  sun.shadow.camera.top = SHADE;
  sun.shadow.camera.bottom = -SHADE;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = hearthRoom ? 150 : 50;
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  /** How dark a shadow is (1 is none of the sun at all): lighter outdoors, where the crown and the deck shade so much. */
  sun.shadow.intensity = hearthRoom ? 0.68 : 0.85;
  scene.add(sun, sun.target);

  // The lab's own floor and critters hang off one group, the room off another: only one shows at a time.
  const lab = new Group();
  scene.add(lab);

  const floor = new Mesh(new CylinderGeometry(9, 9, 0.6, 64), new MeshStandardMaterial({ color: '#ecd3b0', roughness: 0.95 }));
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  lab.add(floor);
  const rug = new Mesh(new CircleGeometry(4.2, 48), new MeshStandardMaterial({ color: '#f3e3c8', roughness: 0.95 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.01;
  rug.receiveShadow = true;
  lab.add(rug);

  // The critters: the one being looked at, and (for "Five") a row of rolled ones.
  let look = kept();
  let one: Critter3D = buildCritter(look);
  lab.add(one.group);
  let five: Critter3D[] = [];
  let fiveSeed = 1;
  let grouped = false;
  let feeling: PuppetState = 'content';
  let doing: PuppetAction | null = null;
  // For checking a pose by eye: `?feel=hungry&do=jumping&freeze=0.37` opens on that pose, stopped at that second.
  const asked = new URLSearchParams(location.search);
  const frozen = asked.has('freeze') ? Number(asked.get('freeze')) : NaN;
  if (([...STATES, ...LOW_STATES] as string[]).includes(asked.get('feel') ?? '')) feeling = asked.get('feel') as PuppetState;
  if ((ACTIONS as readonly string[]).includes(asked.get('do') ?? '')) doing = asked.get('do') as PuppetAction;
  const pose = (t: number): PuppetPose => ({ state: feeling, action: doing, time: Number.isFinite(frozen) ? frozen : t });

  function rebuild(): void {
    lab.remove(one.group);
    one.dispose();
    one = buildCritter(look);
    one.group.visible = !grouped;
    lab.add(one.group);
    keep(look);
    drawFlat(performance.now() / 1000);
  }
  function clearFive(): void {
    for (const c of five) {
      lab.remove(c.group);
      c.dispose();
    }
    five = [];
  }
  function standFive(): void {
    clearFive();
    const looks = rollSet(fiveSeed, 5);
    looks.forEach((l, i) => {
      const c = buildCritter(l);
      // In a loose row, some nearer than others, each turned a little its own way.
      c.group.position.set((i - 2) * 2.5, 0, i % 2 === 0 ? 0.9 : -0.9);
      c.group.rotation.y = (i - 2) * 0.25;
      lab.add(c.group);
      five.push(c);
    });
  }

  // The room: the live game. The same client the flat game uses runs the rules; this page only looks.
  type Mode = 'room' | 'lab';
  let mode: Mode = new URLSearchParams(location.search).get('view') === 'lab' ? 'lab' : 'room';
  let room: Room3D | null = null;
  let latest: SimState | null = null;
  /** Where the camera looks on the floor: along the room, and from the back wall (RR: it slides both ways). */
  const pan = { x: 0, z: 0 };
  let draggedAt = -1e9;
  /** The view was slid with the keys: it stays there until a critter is tapped or picked. */
  let keyPanned = false;
  /** `?at=` or `?deep=` was asked: the camera never goes back to following a critter, even after a carry. */
  let held = false;
  // (RR: the roaming room has its own save. The 3D page's save from before it, `critters.3d.save`, and the flat game's
  // are in other rooms, and a critter can't be moved between rooms yet; both are left as they are.)
  // (HH: the Hearth has its own too, and a fresh pair the first time.)
  const ROOM_NAME = hearthRoom ? 'hearth' : 'roam';
  // (HH, 11/28: the Hearth grew from 180 by 120 to 252 by 168 after Rob's first play, so the first build's save, at the
  // old spots, is left behind and the bigger Hearth starts with a new pair.)
  const ROOM_SAVE = hearthRoom ? 'critters.3d.hearth2.save' : 'critters.3d.roam.save';
  const read = (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  /** GA (section 9): the save's own clock, when it was written, so the plants can catch up on the time it was shut. */
  const SAVED_AT = `${ROOM_SAVE}.at`;
  /** How long the save was shut (seconds), until the first picture of it catches the Garden up. */
  let closedFor = 0;
  const startGame = (): LocalSimClient => {
    // Its own save; else newborns, in the roaming room.
    // (`?new=1` starts from newborns and keeps nothing, for checking: the saved game is left as it was.)
    for (const key of asked.has('new') ? [] : [ROOM_SAVE]) {
      const save = read(key);
      if (!save) continue;
      try {
        const loaded = new LocalSimClient(save, ROOM_NAME);
        const at = Number(read(SAVED_AT));
        if (Number.isFinite(at) && at > 0) closedFor = Math.max(0, (Date.now() - at) / 1000);
        return loaded;
      } catch {
        /* a save this build can't read: try the next */
      }
    }
    const fresh = new LocalSimClient((Date.now() % 1_000_000) | 0, ROOM_NAME);
    // A pair, as the flat game has had since C1a.
    fresh.send({ type: 'add' });
    return fresh;
  };
  // The same game as the flat page: Rob's own effect numbers and the harm dial (effects.json), and over that this
  // browser's own dial if the flat game set one here. Without them the room ran the rules' raw numbers, with every
  // fright and every hunger landing in full, and critters died sooner here than there (found 11/27).
  setEffectOverrides(effectNumbers as Record<string, number>);
  setHarmDial(harmFrom(effectNumbers as Record<string, number>));
  try {
    const own = readHarmPct(localStorage.getItem(HARM_LOCAL_KEY));
    if (own !== null) setHarmDial(own / 100);
  } catch {
    /* no storage: the shared dial */
  }
  const client = startGame();
  // (In the dev server only, for checking by hand: the state as last drawn, and what the page has sent.)
  if (import.meta.env.DEV) {
    const sent: unknown[] = [];
    const send = client.send.bind(client);
    client.send = (c) => {
      sent.push(c);
      if (sent.length > 200) sent.shift();
      send(c);
    };
    // (`at`: where on the page a thing is drawn, by its id, or a critter by `critter: true`.)
    const at = (id: number, critter = false): { x: number; y: number } | null => {
      const t = room?.targets().find((h) => h.id === id && (h.kind === 'critter') === critter);
      if (!t) return null;
      const box = wrap.getBoundingClientRect();
      const p = onScreen(t.x, t.y, t.z);
      return { x: box.left + p.x, y: box.top + p.y };
    };
    // (`info`: what the last picture cost, draw calls and triangles; `merged`: the Hearth's scenery meshes, before and after merging.)
    (window as unknown as { critters3d?: unknown }).critters3d = { sent, state: () => latest, at, send: client.send, scene, info: () => ({ ...renderer.info.render }), merged: () => room?.merged, zoom: (z?: number) => (z === undefined ? zoom : (zoom = z)), view: (y?: number, t?: number) => { if (y !== undefined) yaw = yawGoal = y; if (t !== undefined) tilt = t; return { yaw, tilt }; }, platforms: () => (room?.platforms ? { meshes: room.platforms.meshes, shown: room.platforms.shown() } : null), target: () => ({ ...target, yaw, zoom, following: !keyPanned }),
      // (GA, GB: every living thing as the rules have it, the Garden's shared things, and the game run on by `sec`
      // seconds at once; `look` holds the camera over a spot in room units.)
      living: () => (latest ? livingThings(latest) : []),
      garden: () => (latest ? gardenView(latest) : undefined),
      run: (sec: number) => {
        if (!latest) return 0;
        const n = Math.round(sec * TICK_HZ);
        for (let i = 0; i < n; i++) stepSim(latest, []);
        return latest.tick;
      },
      look: (x: number, z: number) => {
        if (!room) return;
        pan.x = roomToPx(x) / 50;
        pan.z = room.floorZ(z);
        draggedAt = Infinity;
        held = true;
      },
      garden3d: gardenDraws,
    };
  }

  // Sound (SN): the flat game's own, from the one engine, placed by the camera; unlocked by a touch (sound3d.ts).
  const sound = makeSound();

  // The feelings (the flat game's own bars, for the selected critter), and whose they are when there are two.
  const feelings = new Feelings(el('feelings'));
  const SHOW_UNSEEN = false;
  let unseen: { kind: string; until: number } | null = null;
  /** Its own name, as the player spelled it, once it knows one. */
  const nameOf = (c: SimState['critters'][number]): string => {
    const w = c.lang.words.find((x) => x.known && meaningOf(x)?.kind === 'who');
    return w ? (w.spelling ?? w.text) : `Critter ${c.id + 1}`;
  };
  const who = el('who');
  function showWho(s: SimState): void {
    const two = living(s).length > 1;
    who.hidden = !two;
    if (!two) return;
    const name = nameOf(selectedOf(s));
    if (who.textContent !== name) who.textContent = name;
  }
  // Saved every five seconds, and when the page is put away. Never before the game has moved on a step: the first
  // picture of a new game comes before the second newborn is in it, and a save of that would bring back only one.
  let savedAt = 0;
  let began = false;
  /** Paused (shell3d.ts): time stands still, and so does the jambox's tune, as in the flat game. */
  let pausedNow = false;
  /** What the parts that came over from the flat game asked to be told (shell3d.ts): every frame, and every tap. */
  const frameFns: ((f: Frame) => void)[] = [];
  const tapFns: ((hit: { kind: 'thing' | 'critter'; id: number }) => void)[] = [];
  const saveGame = (): void => {
    if (!began || asked.has('new')) return;
    savedAt = performance.now();
    try {
      localStorage.setItem(ROOM_SAVE, client.save());
      localStorage.setItem(SAVED_AT, String(Date.now()));
    } catch {
      /* no storage here: it lives until the page closes */
    }
  };
  client.start(
    (f) => {
      latest = f.state;
      // GA (section 9): the Garden's plants carry on for the time the save was shut (up to the rules' cap), once.
      if (closedFor > 0) {
        catchUpWhileClosed(f.state, closedFor);
        closedFor = 0;
      }
      if (f.ticked) began = true;
      for (const e of f.events) {
        // (The bread box pressed with a loaf already out: it clunks, and its shape jolts.)
        if (e.type === 'pressed' && !e.gave) clunk.at = performance.now() / 1000;
        // (A tap on a thing the selected critter can't see from where it is does no pointing. A crossed-out eye over the
        // thing said so, and is switched off: Rob, 11/27, "a strange crossed out eye icon that appears over some objects.
        // Odd." To come back, in a form that explains itself, when the buttons and bars are redone.)
        if (SHOW_UNSEEN && e.type === 'unseen' && (typeof e.who !== 'number' || e.who === f.state.selected)) unseen = { kind: e.kind, until: performance.now() + 2500 };
      }
      // (GF: the can's pour, for the room's picture of it.)
      if (f.events.length) room?.heard(f.events);
      sound.frame(f, camera, target.z, mode !== 'room' || pausedNow);
      // The bars are the selected critter's, as in the flat game.
      if (f.ticked && f.state.critters.length) {
        feelings.track(f.state);
        feelings.update(selectedOf(f.state), f.thinking);
        showWho(f.state);
      }
      if (performance.now() - savedAt > 5000) saveGame();
      // (The parts that came over from the flat game: shell3d.ts.)
      for (const fn of frameFns) fn(f);
    },
    () => {
      try {
        if (!asked.has('new')) localStorage.removeItem(ROOM_SAVE);
      } catch {
        /* nothing to clear */
      }
    },
  );
  // Its life only counts while the page is showing, as in the flat game.
  document.addEventListener('visibilitychange', () => {
    client.send({ type: 'seen', on: !document.hidden });
    if (document.hidden) saveGame();
  });
  window.addEventListener('pagehide', saveGame);

  // The camera: no perspective, looking down at 30 degrees (requirement B1). `yaw` is which way round it stands.
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 260);
  // (HH: a little steeper over the courtyard, as the mock-up's view of it, so the deck shows under the crown.)
  const TILT = hearthRoom ? 0.62 : (30 * Math.PI) / 180;
  // (HH, Rob 11/28: "I'm not sure how to rotate the camera". Over the Hearth a drag on open ground turns the view round
  // the courtyard and tilts it, as the mock-up's page does; two fingers, a right-drag or a shift-drag slide it.)
  /** How far the Hearth's view tilts: from nearly level (under the deck) to nearly straight down, as the mock-up's. */
  const TILT_LOW = 0.2;
  const TILT_HIGH = 1.45;
  /** Lower than this, the camera looks in under the bedroom deck, and the platforms fade. */
  const UNDER_TILT = 0.36;
  let tilt = Math.min(TILT_HIGH, Math.max(TILT_LOW, Number(asked.get('tilt')) || TILT));
  const DISTANCE = 80;
  // (`?turn=` opens it that many quarter turns round, for checking.)
  // (HH: straight from the front, as the mock-up's view of the Hearth: the fire in the middle, the deck behind it.)
  let yaw = (hearthRoom ? 0 : Math.PI / 7) + (Number(asked.get('turn')) || 0) * (hearthRoom ? Math.PI / 4 : Math.PI / 2);
  let yawGoal = yaw;
  // (RR: far enough out to see the whole roaming room on a phone.)
  // (HH: the Hearth opens at 1, the whole courtyard, and zooms out to the Garden beyond the fence, or in to a critter.)
  const ZOOM_OUT = hearthRoom ? 0.5 : 0.32;
  const ZOOM_IN = hearthRoom ? 8 : 3;
  /** HH: closer than this the crown is faded and the camera follows the first critter. */
  const CLOSE = 1.6;
  /** HH: at this zoom or closer the tree's crown is faded (the opening view is 1). */
  const FADE_FROM = 0.85;
  // (`?zoom=` opens it that much closer, for checking a thing.)
  let zoom = Math.min(ZOOM_IN, Math.max(ZOOM_OUT, Number(asked.get('zoom')) || 1));
  /** How much of the world has to fit: across, and up and down. One critter close up, the row of five, or the room. */
  // (HH: at zoom 1, the whole courtyard, about as the mock-up's view of the Hearth.)
  const SPANS = { one: { w: 4.4, h: 4.6, y: 1.25 }, five: { w: 13.5, h: 6, y: 1.1 }, room: hearthRoom ? { w: 42, h: 39, y: 2.4 } : { w: 8.4, h: 10.2, y: 3.4 } };
  let span = SPANS.one;
  const shown = { ...span };
  /** What the camera looks at, along the room and front to back. The lab's critter stands at the middle of the world. */
  const target = { x: 0, z: 0 };

  function aim(): void {
    const flat = Math.cos(tilt) * DISTANCE;
    camera.position.set(target.x + Math.sin(yaw) * flat, shown.y + Math.sin(tilt) * DISTANCE, target.z + Math.cos(yaw) * flat);
    camera.lookAt(target.x, shown.y, target.z);
    // The light and its shadows go where the camera looks, so a long room is lit wherever you are in it.
    sun.position.set(target.x + SUN_FROM.x, SUN_FROM.y, target.z + SUN_FROM.z);
    sun.target.position.set(target.x, 0, target.z);
  }
  function frame(): void {
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const halfW = Math.max(shown.w / 2, (shown.h / 2) * aspect) / zoom;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfW / aspect;
    camera.bottom = -halfW / aspect;
    camera.updateProjectionMatrix();
  }
  frame();
  aim();
  new ResizeObserver(frame).observe(wrap);

  // Turning and zooming: one finger turns, two pinch. (The keys and the trackpad: further down, by the wheel.)
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  // A press that lifts where it landed, soon, is a tap (E1); one that moves is a slide or a turn.
  let press: { x: number; y: number; at: number; slid: boolean; grab: Grab | null; slide: boolean } | null = null;
  /** The two fingers' middle, last move: a two-finger drag slides the view by how far it moves. */
  let mid: { x: number; y: number } | null = null;
  /** Slide the view over the floor by a drag of (dx, dy) pixels, the way the picture moves under the finger. */
  const slideBy = (dx: number, dy0: number): void => {
    // (Whichever way the camera stands: across the screen is across the view, up and down is nearer and further.)
    const perPixel = (camera.right - camera.left) / (wrap.clientWidth || 1);
    const dy = dy0 / Math.max(0.3, Math.sin(tilt));
    pan.x -= perPixel * (dx * Math.cos(yaw) + dy * Math.sin(yaw));
    pan.z -= perPixel * (dy * Math.cos(yaw) - dx * Math.sin(yaw));
    draggedAt = performance.now();
  };
  // (A right-drag slides: no menu over the picture.)
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
    if (touches.size !== 1 && press?.grab) letGo(true);
    // (In move mode a press grabs nothing: the drag moves the piece, from wherever it starts.)
    // (A right-press or a shift-press slides the view, and grabs nothing.)
    const slide = e.button === 2 || e.shiftKey;
    press = touches.size === 1 ? { x: e.clientX, y: e.clientY, at: performance.now(), slid: false, grab: mode === 'room' && !moving && !slide ? grabAt(e.clientX, e.clientY) : null, slide } : null;
    mid = null;
    if (press && moving && room) {
      const h = handleOf(moving.piece, moving.id);
      moving.from = h ? { ...h.at } : null;
      moving.start = floorAt(e.clientX, e.clientY, 0);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    if (press && !press.slid && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.slid = true;
    if (moving && touches.size === 1) {
      // Move mode: the drag moves the piece, and never slides the floor.
      if (press?.slid) moveTo(e.clientX, e.clientY, false);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    if (press?.grab && press.slid && touches.size === 1) {
      // A thing under the finger goes with it (E2), rather than the room sliding.
      carryTo(press.grab, e.clientX, e.clientY);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    if (touches.size === 1 && (mode === 'lab' || !press || press.slid)) {
      const dx = e.clientX - was.x;
      if (mode === 'lab') {
        yawGoal -= dx * 0.012;
        yaw = yawGoal;
      } else if (room?.hearth && !press?.slide) {
        // HH: over the Hearth a drag on open ground turns the view round the courtyard; up and down tilts it.
        yawGoal -= dx * 0.008;
        yaw = yawGoal;
        tilt = Math.min(TILT_HIGH, Math.max(TILT_LOW, tilt + (e.clientY - was.y) * 0.006));
        draggedAt = performance.now();
      } else {
        // In the roaming room (and over the Hearth with a right-drag or a shift-drag) a drag slides over the floor both
        // ways (RR).
        slideBy(dx, e.clientY - was.y);
      }
    }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoom = Math.min(ZOOM_IN, Math.max(ZOOM_OUT, (zoom * apart) / pinch));
      pinch = apart;
      // (HH: and the two fingers' middle slides the view, as the mock-up's page does.)
      const now = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (mid && mode === 'room' && room?.hearth && !moving) slideBy(now.x - mid.x, now.y - mid.y);
      mid = now;
    }
  });
  const lift = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
    pinch = 0;
    mid = null;
  };
  canvas.addEventListener('pointerup', (e) => {
    const tapped = press && !press.slid && performance.now() - press.at < 600 && touches.size === 1;
    const carried = press?.grab && press.slid ? press.grab : null;
    const slid = !!press?.slid;
    lift(e);
    press = null;
    if (moving) {
      // Lifting the finger sets it down; a tap without a drag lets it be. Either way move mode ends.
      if (slid && moving.dragged) moveTo(e.clientX, e.clientY, true);
      if (slid || tapped) stopMoving();
      return;
    }
    dropping = carried;
    if (carried) letGo(false);
    else if (tapped && mode === 'room') tapAt(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', (e) => {
    if (moving?.dragged) {
      // (Taken away mid-drag: it stays where it was last sent, and move mode ends.)
      if (moving.piece === 'platform') client.send({ type: 'move', id: moving.id, x: moving.sentX, z: moving.sentZ });
      stopMoving();
    }
    dropping = press?.grab && press.slid ? press.grab : null;
    lift(e);
    press = null;
    if (dropping) letGo(true);
  });

  // `?try=candle:lit,jambox:playing,plant:flower` shows those things in those states, for checking a look. Only the
  // picture: the game behind it is as it was.
  const tries = new Map((asked.get('try') ?? '').split(',').filter((x) => x.includes(':')).map((x) => x.split(':') as [string, string]));
  // (`?meet=1` draws every critter at the first one's place and level, to check that they don't stand inside each other.)
  const meet = asked.has('meet');
  // (`?show=fruit,leaf,bread` also puts out one of each of those kinds that is away, in a row from where it would be.)
  const shows = new Set((asked.get('show') ?? '').split(',').filter(Boolean));
  const tried = (s: SimState): SimState => {
    if (tries.size === 0 && shows.size === 0 && !meet) return s;
    const first = s.critters[0]?.pet;
    const out = new Set<string>();
    return {
      ...s,
      objects: s.objects.map((o) => {
        let shown = o;
        if (shows.has(o.kind) && !o.present && !out.has(o.kind)) {
          out.add(o.kind);
          shown = { ...o, present: true, on: -1, x: o.x + out.size * 8 };
        }
        return tries.has(o.kind) ? { ...shown, state: tries.get(o.kind)! } : shown;
      }),
      critters: meet && first ? s.critters.map((c) => ({ ...c, pet: { ...c.pet, x: first.x, perch: first.perch, up: first.up } })) : s.critters,
    };
  };

  // Taps (E1): tap a critter and its Pat and Scold show beside it; tap a thing and it is pointed at, with its own
  // button over it and Snap and Wag beside it. The same commands the flat game sends, and the same drawings on the
  // buttons. They are page buttons laid over the picture, moved each picture to stay with what they belong to.
  const BADGE_MS = 6000;
  const taps = el('taps');
  let open: { kind: Target['kind']; id: number; until: number } | null = null;
  const button = (label: string, cls: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tap ${cls}`;
    b.setAttribute('aria-label', label);
    b.hidden = true;
    taps.append(b);
    return b;
  };
  const pill = (name: 'pat' | 'scold' | 'snap' | 'wag', label: string): HTMLButtonElement => {
    // (Blue round the two "do"s and orange round the two "don't"s, as in the flat game; told apart by the drawing.)
    const b = button(label, name === 'pat' || name === 'snap' ? 'do' : 'dont');
    b.innerHTML = iconSvg(name, 30);
    return b;
  };
  const bPat = pill('pat', 'Pat');
  const bScold = pill('scold', 'Scold');
  const bSnap = pill('snap', 'Snap: come to this');
  const bWag = pill('wag', 'Wag: stay off this');
  const bDo = button('', 'round');
  // The Move button (a four-way arrow), and the pill that stays near the top while move mode is on.
  const MOVE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"><g fill="none" stroke="#2c2320" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 5v22M5 16h22"/><path d="M12 9l4-4 4 4M12 23l4 4 4-4M9 12l-4 4 4 4M23 12l4 4-4 4"/></g></svg>';
  const bMove = button('Move it', 'move');
  bMove.innerHTML = MOVE_SVG;
  bMove.addEventListener('click', startMoving);
  const movePill = el('movepill');
  movePill.innerHTML = MOVE_SVG;
  const doCanvas = document.createElement('canvas');
  doCanvas.width = doCanvas.height = 92;
  bDo.append(doCanvas);
  let doIcon = '';
  const DO_SAYS: Record<string, string> = { light: 'Light it', blow: 'Blow it out', shut: 'Shut it', squeak: 'Squeeze it', refill: 'Refill it', water: 'Fill it', play: 'Play', stop: 'Stop', power: 'Switch it', bread: 'Press it', fly: 'Fly' };
  const stay = (): void => {
    if (open) open.until = performance.now() + BADGE_MS;
  };
  // What is in the ice box, and what can be pulled off the plant: a button each, over the thing (Rob, 11/27: "the ice box
  // doesnt have the button that allows me to take the soup bowl out, so it's stuck there forever").
  const items = makeItemButtons(taps, (c) => client.send(c), stay);
  const thingOpen = (): SimState['objects'][number] | undefined => (open?.kind === 'thing' ? latest?.objects.find((o) => o.id === open!.id) : undefined);
  bPat.addEventListener('click', () => {
    if (open?.kind === 'critter') client.send({ type: 'pat', who: open.id });
    // (GF: a tapped shuffle bug has Pat too, the same drawing: it curls up into a rock.)
    else if (thingOpen()?.kind === 'shufflebug') client.send({ type: 'patBug', id: open!.id });
    stay();
  });
  // GF: a tapped fish's or bug's life force (an outline that empties) and its phase (egg, young, adult), under it.
  const lifeBar = document.createElement('div');
  lifeBar.className = 'lifebar';
  lifeBar.hidden = true;
  taps.append(lifeBar);
  let lifeKey = '';
  // GF: on a Mac, a soft light outline round the thing or critter under the pointer (phones have no hover).
  const hoverMark = document.createElement('div');
  hoverMark.className = 'hovermark';
  hoverMark.hidden = true;
  taps.append(hoverMark);
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  let hoverAt: { x: number; y: number } | null = null;
  bScold.addEventListener('click', () => {
    if (open?.kind === 'critter') client.send({ type: 'scold', who: open.id });
    stay();
  });
  bSnap.addEventListener('click', () => {
    const o = thingOpen();
    if (o) client.send({ type: 'snap', cls: o.cls });
    stay();
  });
  bWag.addEventListener('click', () => {
    const o = thingOpen();
    if (o) client.send({ type: 'wag', cls: o.cls });
    stay();
  });
  bDo.addEventListener('click', () => {
    const o = thingOpen();
    if (!o) return;
    // (The tap that opened the button was about the button, not about naming the thing: its pointing is taken back.)
    client.send({ type: 'toggle', id: o.id });
    client.send({ type: 'unpoint' });
    stay();
  });
  const spot = new Vector3();
  /** Where a place in the room is on the picture, in page pixels from its top left. */
  const onScreen = (x: number, y: number, z: number): { x: number; y: number } => {
    spot.set(x, y, z).project(camera);
    return { x: ((spot.x + 1) / 2) * wrap.clientWidth, y: ((1 - spot.y) / 2) * wrap.clientHeight };
  };
  const perUnit = (): number => wrap.clientWidth / (camera.right - camera.left);
  /** The nearest thing or critter whose round this point is inside, and how near its middle (0) or its edge (1). */
  function pickAt(clientX: number, clientY: number): { hit: Target; score: number } | null {
    if (!room) return null;
    const box = wrap.getBoundingClientRect();
    const px = clientX - box.left;
    const py = clientY - box.top;
    // A small thing still takes a finger (E3).
    let hit: Target | null = null;
    let best = 1;
    for (const t of room.targets()) {
      const at = onScreen(t.x, t.y, t.z);
      const score = Math.hypot(px - at.x, py - at.y) / Math.max(26, t.r * perUnit());
      if (score < best) {
        best = score;
        hit = t;
      }
    }
    return hit ? { hit, score: best } : null;
  }

  // Dragging (E2; redone 11/27 from Rob's notes: the torch "can be taken across the floor along the wall ... but not
  // back up the wall", and putting things on platforms "is awkward and very approximate"). Press on a thing and move,
  // and it is in your hand. On every move the place it would land is worked out, and it is drawn there with a mark
  // under it: on the top of a shelf or the platform, or on a wall spot (the torch alone), when the line through where it
  // is drawn meets one; else on the floor. Let go and it is put down there; held to a critter (food) it is fed, held to
  // the ice box (if it fits) it goes in.
  interface Land {
    /** Where it comes down (units here) and on what: a surface's level, or none for the floor. */
    x: number;
    z: number;
    onto: number | null;
    /** How high its foot is there. */
    y: number;
    /** A wall spot: the mark stands on the wall. */
    wall: boolean;
    /** Where it is drawn meanwhile (its foot): over the landing spot, or up a wall at the finger's height. */
    draw: { x: number; y: number; z: number };
    /** Held to a critter's mouth (food), or to the ice box: what letting go does instead. */
    fed: number | null;
    inBox: boolean;
    /** GA, GB: held over the basket (it goes in), over an empty pot (a flower stands in it), or, the full can, over the
     *  fishbowl (it tops it up): the target it goes to, else null. */
    into?: { kind: 'basket' | 'pot' | 'bowl'; id: number } | null;
  }
  interface Grab {
    id: number;
    /** How far above its foot its middle is, so it is judged on the picture by where it is drawn. */
    off: number;
    /** From the finger to the thing's foot on the picture when it was taken (page pixels), so it doesn't jump. */
    dx: number;
    dy: number;
    /** About how big round its foot is, for the mark. */
    r: number;
    land: Land | null;
    sentAt: number;
    sentX: number;
    sentZ: number;
    /** Where its landing spot on the floor has been lately (room units, by the clock), for a flick (RR). */
    trail: { t: number; x: number; z: number }[];
  }
  /** A flick (RR): how far back the finger's speed is judged, and below what speed (room units a second) it is just put down. */
  const FLICK_WINDOW_MS = 100;
  const FLICK_LEAST = 12;
  /** The speed the finger set it going at, as it let go: over the last `FLICK_WINDOW_MS` of the drag. None if too slow. */
  function flickOf(g: Grab, now: number): { vx: number; vz: number } | null {
    const last = g.trail[g.trail.length - 1];
    if (!last) return null;
    // (The spot it was at about a window ago: the newest sample at least that old, else the oldest there is.)
    let from = g.trail[0]!;
    for (const p of g.trail) if (now - p.t >= FLICK_WINDOW_MS) from = p;
    const dt = (now - from.t) / 1000;
    if (dt < 0.03 || now - last.t > FLICK_WINDOW_MS) return null;
    const vx = (last.x - from.x) / dt;
    const vz = (last.z - from.z) / dt;
    return Math.hypot(vx, vz) >= FLICK_LEAST ? { vx: Math.round(vx * 10) / 10, vz: Math.round(vz * 10) / 10 } : null;
  }
  /** How high a carried thing's foot hangs over where it will land. */
  const HOVER = 0.35;
  /** How high up a wall a carried thing can be drawn: the walls' own height. */
  const WALL_TOP = FLOOR_Y / 50;
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  function grabAt(clientX: number, clientY: number): Grab | null {
    const pick = pickAt(clientX, clientY);
    // (Squarely on a thing: a press beside it is a tap, or the start of a slide over the floor.)
    if (!pick || pick.hit.kind !== 'thing' || pick.score > 0.8) return null;
    const t = pick.hit;
    // (GF: the goldfish never leaves its bowl and the gate hangs in the fence: a drag on either turns the view.)
    const kind = t.id === BOWL_TARGET ? null : latest?.objects.find((o) => o.id === t.id)?.kind;
    if (!kind || UNMOVABLE.includes(kind)) return null;
    // (GF step C, note 13: the pot, the plant and the mound move by their Move button, never by a drag.)
    if (MOVE_BUTTON[kind] !== undefined) return null;
    const box = wrap.getBoundingClientRect();
    const foot = onScreen(t.x, t.foot, t.z);
    return { id: t.id, off: t.y - t.foot, dx: foot.x - (clientX - box.left), dy: foot.y - (clientY - box.top), r: clamp(t.r * 0.8, 0.35, 1.2), land: null, sentAt: 0, sentX: NaN, sentZ: NaN, trail: [] };
  }
  const ray = { from: new Vector3(), way: new Vector3() };
  /** The line into the room through a point on the picture (page pixels from its top left). */
  function rayAt(px: number, py: number): void {
    ray.from.set((px / (wrap.clientWidth || 1)) * 2 - 1, 1 - (py / (wrap.clientHeight || 1)) * 2, -1).unproject(camera);
    camera.getWorldDirection(ray.way);
  }
  /** Where the finger's line meets the level `y` units up: a spot over the floor. */
  function floorAt(clientX: number, clientY: number, y: number): { x: number; z: number } {
    const box = wrap.getBoundingClientRect();
    rayAt(clientX - box.left, clientY - box.top);
    const k = (y - ray.from.y) / ray.way.y;
    return { x: ray.from.x + ray.way.x * k, z: ray.from.z + ray.way.z * k };
  }
  /** How far beyond the fire ring's edge a held cauldron still goes back on the fire (room units). */
  const CAULDRON_SNAP = 6;
  /** Where a thing held with this grab would come down, with the finger here. */
  function landFor(g: Grab, clientX: number, clientY: number): Land | null {
    if (!room || !latest) return null;
    const o = latest.objects.find((t) => t.id === g.id);
    if (!o) return null;
    const box = wrap.getBoundingClientRect();
    rayAt(clientX - box.left + g.dx, clientY - box.top + g.dy);
    const { from, way } = ray;
    let land: Land | null = null;
    // Up on something first, if it can go up: the one nearest the camera along the line, if the line meets two.
    // (HH, Rob 11/28: "when I pick up the bed, I can't put it back down on the upper floor". Each surface by its own
    // rule, the rules' own: the bedroom deck takes what the high floor takes, the bed too; a shelf, the platform or a
    // post what a platform takes.)
    const onPlatform = o.kind !== 'platform' && canGoUp(o.kind);
    const onHighFloor = canGoOnHighFloor(o.kind);
    // (HT: a candle lantern or a starfly jar hangs on a free lantern hook, held near it.)
    const hangs = canHang(o.kind);
    if (onPlatform || onHighFloor || hangs) {
      let nearest = Infinity;
      for (const sf of room.surfaces()) {
        if (sf.on === o.id) continue;
        if (sf.hook ? !hangs || !hookFree(latest, sf.on, o.id) : !(sf.area ? onHighFloor : onPlatform)) continue;
        let k: number;
        let hx: number;
        let hz = sf.a.z;
        if (sf.hook) {
          // (Where the line passes nearest its hang point, near enough it: drawn hanging from it, its loop on the hook.)
          const to = new Vector3(sf.a.x - from.x, sf.a.y - from.y, sf.a.z - from.z);
          k = to.dot(way);
          if (to.addScaledVector(way, -k).length() > 1.3 || k >= nearest) continue;
          nearest = k;
          const foot = sf.a.y - hangDrop(o.kind);
          land = { x: sf.a.x, z: sf.a.z, onto: sf.on, y: sf.a.y, wall: false, draw: { x: sf.a.x, y: foot, z: sf.a.z }, fed: null, inBox: false };
          continue;
        } else if (sf.post) {
          // (HH: the torch's post out in the courtyard: where the line passes nearest its ring, near enough it.)
          if (!canGoOnWall(o.kind)) continue;
          const to = new Vector3(sf.a.x - from.x, sf.a.y - from.y, sf.a.z - from.z);
          k = to.dot(way);
          const miss = to.addScaledVector(way, -k).length();
          if (miss > 0.9) continue;
          hx = sf.a.x;
        } else if (sf.area) {
          // (HH: the bedroom deck: where the line meets its planks, if that is on it.)
          if (Math.abs(way.y) < 1e-4) continue;
          k = (sf.a.y - from.y) / way.y;
          hx = from.x + way.x * k;
          hz = from.z + way.z * k;
          if (!sf.area(hx, hz)) continue;
        } else if (sf.wall) {
          // (A wall spot: where the line meets the back wall, near enough its ring. Only while the back wall faces you.)
          if (!canGoOnWall(o.kind) || way.z > -1e-4) continue;
          k = (sf.a.z - from.z) / way.z;
          hx = from.x + way.x * k;
          const hy = from.y + way.y * k;
          if (Math.abs(hx - sf.a.x) > 0.9 || Math.abs(hy - sf.a.y) > 1.1) continue;
        } else {
          // (A top: where the line meets its level, inside its length and its depth, give or take a little.)
          if (Math.abs(way.y) < 1e-4) continue;
          k = (sf.a.y - from.y) / way.y;
          hx = from.x + way.x * k;
          const hz = from.z + way.z * k;
          if (hx < sf.a.x - 0.3 || hx > sf.b.x + 0.3 || Math.abs(hz - sf.a.z) > sf.half + 0.3) continue;
        }
        if (k >= nearest) continue;
        nearest = k;
        // (Along its top as the rules will put it: no further than its ends. On the deck, where the finger is; on a
        // post, on its ring, with the mark lying flat on its top.)
        const x = clamp(hx, sf.a.x, sf.b.x);
        const wall = sf.wall && !sf.post;
        land = { x, z: hz, onto: sf.on, y: sf.foot, wall, draw: { x, y: sf.foot + (wall ? 0.05 : HOVER * 0.6), z: hz }, fed: null, inBox: false };
      }
    }
    if (!land) {
      // Else the floor, inside the walls.
      const k = -from.y / way.y;
      const fx = from.x + way.x * k;
      const fz = from.z + way.z * k;
      // (HH: inside the fence and off the ramp.)
      const { x, z } = room.floorSpot(fx, fz);
      land = { x, z, onto: null, y: 0, wall: false, draw: { x, y: HOVER, z }, fed: null, inBox: false };
      // (HH, Rob 11/28: "when I take the cauldron off the fire, I can't put it back on". Held over the fire ring or near
      // it, the cauldron goes back on the fire, in its middle. The rules have to let it stand inside the ring: see
      // putOnFloor in core/room.ts.)
      if (room.hearth && o.kind === 'cauldron' && apartFrom({ x: COURT.cx, z: COURT.cz }, pxToRoom(fx * 50), room.roomZ(fz)) <= COURT.fire + CAULDRON_SNAP) {
        const fire = { x: roomToPx(COURT.cx) / 50, z: room.floorZ(COURT.cz) };
        land = { ...land, ...fire, draw: { ...fire, y: HOVER } };
      }
      // With the finger past a wall, it lands at the foot of that wall, and is drawn up the wall at the finger's height:
      // where the line, coming back toward you from the floor, crosses into the room. (The Hearth has no walls.)
      if (!room.hearth && (x !== fx || z !== fz)) {
        let kw = -Infinity;
        if (x !== fx && Math.abs(way.x) > 1e-6) kw = Math.max(kw, (x - from.x) / way.x);
        if (z !== fz && Math.abs(way.z) > 1e-6) kw = Math.max(kw, (z - from.z) / way.z);
        if (kw > -Infinity && kw < k) {
          land.draw = {
            x: clamp(from.x + way.x * kw, 0.3, room.width - 0.3),
            y: clamp(from.y + way.y * kw, HOVER, WALL_TOP),
            z: clamp(from.z + way.z * kw, 0.3, room.depth - 0.3),
          };
          // (It would fall straight down from there, so that is where it lands.)
          land.x = land.draw.x;
          land.z = land.draw.z;
        }
      }
    }
    // Held to a critter (food) or to the ice box (if it fits): judged on the picture, by where the thing is drawn.
    const mid = onScreen(land.draw.x, land.draw.y + g.off, land.draw.z);
    const on = (t: Target): boolean => {
      const at = onScreen(t.x, t.y, t.z);
      return Math.hypot(mid.x - at.x, mid.y - at.y) <= Math.max(26, t.r * perUnit());
    };
    const spots = room.targets();
    if (o.kind === 'food' || o.kind === 'bread') {
      const fed = spots.find((t) => t.kind === 'critter' && on(t) && !latest!.critters.find((c) => c.id === t.id)?.pet.dead);
      if (fed) land.fed = fed.id;
    }
    const holds = latest.critters[0]?.genome.world.iceboxHolds ?? 0;
    const fits = canGoInIcebox(o.kind) && !(o.kind === 'candle' && o.state === 'lit') && !inIcebox(latest, o.id) && (latest.icebox?.length ?? 0) < holds;
    const icebox = fits ? latest.objects.find((t) => t.kind === 'icebox' && t.present) : undefined;
    if (land.fed === null && icebox) land.inBox = spots.some((t) => t.kind === 'thing' && t.id === icebox.id && on(t));
    // GA, GB: the Garden's own places to put things: the basket, a pot, the fishbowl (the rules say what each takes).
    if (land.fed === null && !land.inBox && latest.garden) {
      const g = gardenView(latest);
      const over = (id: number): boolean => spots.some((t) => t.kind === 'thing' && t.id === id && on(t));
      if (g?.basket && BASKET_TAKES.includes(o.kind) && g.basket.things.length < GARDEN_THINGS.basketHolds && over(g.basket.id)) land.into = { kind: 'basket', id: g.basket.id };
      else if (o.kind === 'bloom') {
        const pot = g?.pots.find((p) => !p.flower && over(p.id));
        if (pot) land.into = { kind: 'pot', id: pot.id };
      }
      // (GF step C: the can over the bowl no longer tops it up when let go: held still over it, it pours, `pourHold`.)
    }
    return land;
  }
  /** What the basket takes: the rules' own list (picked things, seeds, eggs and food), and since GF step C a live bug. */
  const BASKET_TAKES: readonly string[] = [...RULES_BASKET_TAKES, 'shufflebug'];
  function carryTo(g: Grab, clientX: number, clientY: number): void {
    if (!room || !latest) return;
    const land = landFor(g, clientX, clientY);
    if (!land) return;
    g.land = land;
    open = null;
    moveOpen = null;
    room.carry = { id: g.id, ...land.draw };
    // The mark: where it lands; round the critter's feet, or round the ice box, when that is where it goes.
    const into = land.into ?? null;
    const to = land.fed !== null || land.inBox || into ? room.targets().find((t) => (land.fed !== null ? t.kind === 'critter' && t.id === land.fed : into ? t.kind === 'thing' && t.id === into.id : t.kind === 'thing' && latest!.objects.find((o) => o.id === t.id)?.kind === 'icebox')) : undefined;
    room.landing = to ? { x: to.x, y: to.foot, z: to.z, r: Math.max(0.5, to.r * 0.9) } : land.wall ? { x: land.x, y: land.y, z: 0.04, r: 0.75, wall: true, on: land.onto ?? -1 } : { x: land.x, y: land.y, z: land.z, r: g.r, on: land.onto ?? -1 };
    draggedAt = performance.now();
    // Only news is sent: a hand at rest needs none.
    const x = pxToRoom(land.x * 50);
    const z = room.roomZ(land.z);
    const now = performance.now();
    // (For a flick: where it would land on the floor, lately. Anywhere else, the trail starts again.)
    if (land.onto === null && land.fed === null && !land.inBox && !into) {
      g.trail.push({ t: now, x, z });
      while (g.trail.length > 2 && now - g.trail[1]!.t > FLICK_WINDOW_MS * 2) g.trail.shift();
    } else g.trail.length = 0;
    if (Math.abs(x - g.sentX) < 0.5 && Math.abs(z - g.sentZ) < 0.5 && now - g.sentAt < 250) return;
    g.sentAt = now;
    g.sentX = x;
    g.sentZ = z;
    client.send({ type: 'hold', id: g.id, x, z });
  }
  /** How near a point on the picture is to the line from a to b in the room, in page pixels. */
  function nearLine(px: number, py: number, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
    const p = { ...onScreen(a.x, a.y, a.z) };
    const q = { ...onScreen(b.x, b.y, b.z) };
    const len2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 || 1;
    const u = Math.min(1, Math.max(0, ((px - p.x) * (q.x - p.x) + (py - p.y) * (q.y - p.y)) / len2));
    return Math.hypot(px - (p.x + (q.x - p.x) * u), py - (p.y + (q.y - p.y) * u));
  }
  function letGo(cancelled: boolean): void {
    const g = press?.grab ?? dropping;
    dropping = null;
    const held = room;
    if (room) {
      room.carry = null;
      room.landing = null;
    }
    const land = g?.land;
    if (!g || !land || !latest || !held || cancelled || !latest.objects.some((t) => t.id === g.id)) {
      client.send({ type: 'hold', id: -1 });
      return;
    }
    const x = pxToRoom(land.x * 50);
    const z = held.roomZ(land.z);
    const kindNow = latest.objects.find((t) => t.id === g.id);
    if (land.fed !== null) client.send({ type: 'feed', who: land.fed });
    else if (land.inBox) client.send({ type: 'icebox', id: g.id, put: true });
    // GA, GB: into the basket, a flower into a pot, the full can over the bowl to top it up.
    else if (land.into?.kind === 'basket') client.send({ type: 'basket', id: g.id, put: true });
    else if (land.into?.kind === 'pot') client.send({ type: 'pot', id: g.id, pot: land.into.id });
    // (A seed or an egg put down on the ground: planted there, as the rules have it.)
    else if (land.onto === null && (kindNow?.kind === 'seed' || kindNow?.kind === 'egg')) client.send({ type: 'plant', id: g.id, x, z });
    // (GF step C, note 4: the can let go of just sets down; it pours only held still over something, `pourHold`.)
    else if (land.onto !== null) client.send({ type: 'move', id: g.id, x, z, onto: land.onto });
    else {
      // (RR: a thing that rolls, let go of while the finger is moving, leaves it at the finger's speed. The rules say
      // which things roll and cap the speed; an ordinary put-down sends none.)
      const kind = latest.objects.find((t) => t.id === g.id)?.kind;
      const flick = kind && ROLLS.includes(kind) ? flickOf(g, performance.now()) : null;
      client.send(flick ? { type: 'move', id: g.id, x, z, ...flick } : { type: 'move', id: g.id, x, z });
    }
  }

  // Moving the room's pieces and the floating platform (Rob, 11/27: "mobile platforms move on just one axis ... perhaps
  // should have an action button that allows it to be relocated, rather than the immediate drag"). A tap on one opens
  // its Move button; pressing that lifts it, and the next drag anywhere on the picture moves it both ways over the floor,
  // by as much as the finger moves. Lifting the finger sets it down; a tap without a drag lets it be.
  // (GF step C, note 13: 'heavy' is a pot, the plant or the mound, `MOVE_BUTTON`: moved in one go onto open floor.)
  type PieceKind = Handle['piece'] | 'bowl' | 'gong' | 'heavy';
  /** The Move button showing, and for what. */
  let moveOpen: { piece: PieceKind; id: number; until: number } | null = null;
  /** Move mode: what is being moved, where it was and where the finger was when the drag began (units here). */
  let moving: { piece: PieceKind; id: number; from: { x: number; z: number } | null; start: { x: number; z: number } | null; dragged: boolean; sentAt: number; sentX: number; sentZ: number } | null = null;
  const handleOf = (piece: PieceKind, id: number): Pick<Handle, 'a' | 'b' | 'at' | 'half'> | undefined => {
    if (piece !== 'bowl' && piece !== 'gong' && piece !== 'heavy') return room?.handles().find((h) => h.piece === piece && h.id === id);
    // (GF: the fishbowl, and in step B the gong, by its tap round: its middle on the floor and its top's height.)
    const t = room?.targets().find((x) => x.kind === 'thing' && x.id === id);
    return t ? { a: { x: t.x, y: t.top, z: t.z }, b: { x: t.x, y: t.top, z: t.z }, at: { x: t.x, z: t.z }, half: t.r } : undefined;
  };
  function pieceAt(clientX: number, clientY: number): Handle | null {
    if (!room) return null;
    const box = wrap.getBoundingClientRect();
    const px = clientX - box.left;
    const py = clientY - box.top;
    let best: Handle | null = null;
    let bestD = 1;
    for (const h of room.handles()) {
      // How far the finger is from the piece's line, on the screen, against how near counts.
      const d = nearLine(px, py, h.a, h.b) / Math.max(24, h.near * perUnit());
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best;
  }
  function startMoving(): void {
    if (!moveOpen || !room) return;
    moving = { piece: moveOpen.piece, id: moveOpen.id, from: null, start: null, dragged: false, sentAt: 0, sentX: NaN, sentZ: NaN };
    moveOpen = null;
    open = null;
    const h = handleOf(moving.piece, moving.id);
    if (moving.piece === 'platform') room.carry = h ? { id: moving.id, x: h.at.x, y: LIFT, z: h.at.z } : null;
    else if (moving.piece === 'bowl') room.bowlMove = h ? { x: h.at.x, z: h.at.z, fits: true } : null;
    else if (moving.piece === 'gong' || moving.piece === 'heavy') room.gongMove = h ? { id: moving.id, x: h.at.x, z: h.at.z, fits: true } : null;
    else room.raised = moving.piece;
  }
  function moveTo(clientX: number, clientY: number, final: boolean): void {
    const m = moving;
    if (!m || !m.from || !m.start || !room) return;
    m.dragged = true;
    draggedAt = performance.now();
    const at = floorAt(clientX, clientY, 0);
    const { x, z } = room.floorSpot(m.from.x + at.x - m.start.x, m.from.z + at.z - m.start.z);
    if (m.piece === 'platform') room.carry = { id: m.id, x, y: LIFT, z };
    const rx = pxToRoom(x * 50);
    const rz = room.roomZ(z);
    if (m.piece === 'gong' || m.piece === 'heavy') {
      // (GF step B: the gong lands only on clear floor: the rules' own test, as `moveGong` makes it. GF step C: the pot,
      // the plant and the mound the same, each by its own clearance, `MOVE_BUTTON`, as `moveHeavy` tests it.)
      const kind = latest?.objects.find((t) => t.id === m.id)?.kind;
      const r = m.piece === 'gong' ? WHIMSY_HALF.gong : kind ? MOVE_BUTTON[kind] : undefined;
      const fits = !!latest && r !== undefined && floorFits(latest, rx, rz, r, solidsAt(solidsOf(latest), 'ground'), (t) => t.id === m.id);
      room.gongMove = { id: m.id, x, z, fits };
      if (final && fits) client.send(m.piece === 'gong' ? { type: 'moveGong', x: rx, z: rz } : { type: 'move', id: m.id, x: rx, z: rz });
      return;
    }
    if (m.piece === 'bowl') {
      // (GF: the bowl lands only on open floor, `bowlFits`, the rules' own test: elsewhere it shows it can't.)
      const fits = !!latest && bowlFits(latest, rx, rz);
      room.bowlMove = { x, z, fits };
      if (final && fits) client.send({ type: 'moveBowl', x: rx, z: rz });
      return;
    }
    const now = performance.now();
    if (!final && Math.abs(rx - m.sentX) < 0.5 && Math.abs(rz - m.sentZ) < 0.5 && now - m.sentAt < 250) return;
    m.sentAt = now;
    m.sentX = rx;
    m.sentZ = rz;
    if (m.piece === 'platform') client.send(final ? { type: 'move', id: m.id, x: rx, z: rz } : { type: 'hold', id: m.id, x: rx, z: rz });
    // (The rules clamp it, and take along what is on a shelf: it is drawn from what they say.)
    else client.send({ type: 'piece', piece: m.piece, x: rx, z: rz });
  }
  function stopMoving(): void {
    const m = moving;
    moving = null;
    if (!room) return;
    room.raised = null;
    room.landing = null;
    room.bowlMove = null;
    room.gongMove = null;
    if (m?.piece === 'platform') room.carry = null;
  }
  /** How high a piece in move mode is drawn lifted (room3d's own). */
  const LIFT = 0.15;

  /** The grab being let go of, kept for `letGo` once the press itself is cleared. */
  let dropping: Grab | null = null;

  function tapAt(clientX: number, clientY: number): void {
    if (!room || !latest) return;
    const hit = pickAt(clientX, clientY)?.hit ?? null;
    if (!hit) {
      open = null;
      // On a piece of the room or the platform: its Move button.
      const h = pieceAt(clientX, clientY);
      moveOpen = h ? { piece: h.piece, id: h.id, until: performance.now() + BADGE_MS } : null;
      return;
    }
    // (GF: the fishbowl and its stump have a Move button, as the platform has.)
    const hitKind = hit.kind === 'thing' ? latest.objects.find((o) => o.id === hit!.id)?.kind : undefined;
    const gongHit = hitKind === 'gong';
    // (GF step C, note 13: the pot, the plant and the mound have one too.)
    const heavyHit = hitKind !== undefined && MOVE_BUTTON[hitKind] !== undefined;
    moveOpen = hit.kind === 'thing' && (hit.id === BOWL_TARGET || gongHit || heavyHit) ? { piece: gongHit ? 'gong' : heavyHit ? 'heavy' : 'bowl', id: hit.id, until: performance.now() + BADGE_MS } : null;
    for (const fn of tapFns) fn({ kind: hit.kind, id: hit.id });
    if (hit.kind === 'critter') {
      client.send({ type: 'select', who: hit.id });
      keyPanned = false;
    } else {
      const o = latest.objects.find((t) => t.id === hit!.id);
      if (o) client.send({ type: 'point', cls: o.cls });
      // GA: a ripe (or overripe) fruit, or a flower or a seed head, still on its plant comes off at a tap (PL6), into
      // your hand to carry. An unripe one stays: it is only pointed at.
      // (HT slice 2: and the same for the sweet melon, the apples and the rose bush's rose.)
      // (HT slice 3: and a corn cob on its stalk, and the brassica's head.)
      const pickable = o?.kind === 'bloom' || o?.kind === 'seedhead' || o?.kind === 'rose' || o?.kind === 'cob' || o?.kind === 'brassicahead' || ((o?.kind === 'tomato' || o?.kind === 'melon' || o?.kind === 'apple') && o.life?.phase !== 'unripe');
      if (o && o.life?.stem !== undefined && pickable) client.send({ type: 'pick', id: o.id });
      // (What it gives off shows stronger for a moment, as in the flat game.)
      if (o) noteTap(hit.id);
    }
    open = { kind: hit.kind, id: hit.id, until: performance.now() + BADGE_MS };
  }
  const put = (b: HTMLButtonElement, x: number, y: number): void => {
    b.hidden = false;
    b.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
  /** Two buttons, one each side of something; near an edge of the picture both go on the open side, one over the other. */
  const beside = (left: HTMLButtonElement, right: HTMLButtonElement, x: number, y: number, half: number): void => {
    const lo = 28;
    const hi = wrap.clientWidth - 28;
    const l = x - half - 30;
    const r = x + half + 30;
    const side = l < lo ? Math.min(hi, r) : r > hi ? Math.max(lo, l) : null;
    if (side !== null) {
      put(left, side, y - 26);
      put(right, side, y + 26);
    } else {
      put(left, l, y);
      put(right, r, y);
    }
  };
  // GF step C (Rob 11/29, note 4: "my instinct is to hover over things while holding it"): the can, with pours left, held
  // still over a plant, a critter, a fire or the fishbowl for `POUR_HOLD_MS`, tips and pours there: one `water` each
  // stop. Moved on more than `STILL_PX` and stopped again, it can pour again. Let go, it just sets down.
  const POUR_HOLD_MS = 500;
  const STILL_PX = 6;
  /** What a pour is aimed at: plants (the Garden's, the houseplant, a pot), a fire, and critters and the fishbowl. */
  const POUR_ON = ['tomatoplant', 'dayflower', 'plant', 'pot', 'torch', 'candle', 'cauldron'];
  let still: { x: number; y: number; at: number; poured: boolean } | null = null;
  /** Where the held can would pour, by where it is drawn on the picture: the nearest thing it is over, in the rules' units. */
  function pourAim(g: Grab): { x: number; z: number } | null {
    if (!room || !latest || !g.land) return null;
    const d = g.land.draw;
    const mid = onScreen(d.x, d.y + g.off, d.z);
    let best: { x: number; z: number } | null = null;
    let bestD = Infinity;
    for (const t of room.targets()) {
      let spot: { x: number; z: number } | null = null;
      if (t.kind === 'critter') {
        if (!latest.critters.find((c) => c.id === t.id)?.pet.dead) spot = { x: pxToRoom(t.x * 50), z: room.roomZ(t.z) };
      } else if (t.id === BOWL_TARGET) spot = bowlSpot(latest);
      else {
        const o = latest.objects.find((x) => x.id === t.id);
        if (o && POUR_ON.includes(o.kind)) spot = { x: pxToRoom(t.x * 50), z: room.roomZ(t.z) };
      }
      if (!spot) continue;
      const at = onScreen(t.x, t.y, t.z);
      const dist = Math.hypot(mid.x - at.x, mid.y - at.y);
      if (dist <= Math.max(30, t.r * perUnit()) && dist < bestD) {
        bestD = dist;
        best = spot;
      }
    }
    return best;
  }
  function pourHold(now: number): void {
    const g = press?.grab;
    const can = g && press?.slid && touches.size === 1 && latest ? latest.objects.find((o) => o.id === g.id) : undefined;
    const pours = can?.kind === 'can' && latest ? (gardenView(latest)?.can?.pours ?? 0) : 0;
    const f = [...touches.values()][0];
    // (GF step C: an empty can held still over something shows it's empty, `room.dry`, and sends nothing.)
    if (!g || !can || can.kind !== 'can' || !f) {
      still = null;
      return;
    }
    if (!still || Math.hypot(f.x - still.x, f.y - still.y) > STILL_PX) {
      still = { x: f.x, y: f.y, at: now, poured: false };
      return;
    }
    if (still.poured || now - still.at < POUR_HOLD_MS) return;
    const aim = pourAim(g);
    if (!aim) return;
    still.poured = true;
    if (pours > 0) client.send({ type: 'water', x: aim.x, z: aim.z });
    else room?.dry(can.id);
  }
  function placeTaps(now: number): void {
    pourHold(now);
    placeMove(now);
    const at = placeOpen(now);
    if (latest) items.place(latest, at && open ? { kind: open.kind, id: open.id } : null, at, wrap.clientWidth, now / 1000);
  }
  /** Puts the Move button by its piece, shows the pill while move mode is on, and keeps the mark under what is moved. */
  function placeMove(now: number): void {
    bMove.hidden = true;
    movePill.hidden = !moving || mode !== 'room';
    if (moving && room) {
      const h = handleOf(moving.piece, moving.id);
      const bm = moving.piece === 'bowl' ? room.bowlMove : moving.piece === 'gong' || moving.piece === 'heavy' ? room.gongMove : null;
      // (The bowl's mark is where it is drawn now, and none where it can't land.)
      room.landing = bm ? (bm.fits ? { x: bm.x, y: 0, z: bm.z, r: 1.1 } : null) : h ? { x: h.at.x, y: 0, z: h.at.z, r: Math.min(1.4, Math.max(0.5, h.half)) } : null;
    }
    if (mode !== 'room' || !room || !moveOpen || moving) return;
    const h = now < moveOpen.until ? handleOf(moveOpen.piece, moveOpen.id) : undefined;
    if (!h) {
      moveOpen = null;
      return;
    }
    // (Over the middle of its line, a little above it. The bowl's beside it: its own buttons are in a row over it.)
    const at = onScreen((h.a.x + h.b.x) / 2, Math.max(h.a.y, h.b.y), (h.a.z + h.b.z) / 2);
    if (moveOpen.piece === 'bowl' || moveOpen.piece === 'gong' || moveOpen.piece === 'heavy') {
      // (The gong, a pot, the plant and the mound have Snap and Wag beside their middle too: Move goes up level with the
      // top, clear of them.)
      const high = moveOpen.piece !== 'bowl';
      const mid = onScreen(h.at.x, high ? h.a.y : (h.a.y * 2) / 3, h.at.z);
      const side = h.half * perUnit() + 34;
      put(bMove, mid.x + side < wrap.clientWidth - 28 ? mid.x + side : Math.max(28, mid.x - side), high ? Math.max(30, mid.y - 30) : mid.y);
      return;
    }
    put(bMove, clamp(at.x, 28, wrap.clientWidth - 28), Math.max(30, at.y - 40));
  }
  /** Puts the open critter's or thing's buttons by it. Where a thing's middle and top are on the picture, for its item buttons. */
  function placeOpen(now: number): { x: number; y: number; top: number } | null {
    for (const b of [bPat, bScold, bSnap, bWag, bDo]) b.hidden = true;
    lifeBar.hidden = true;
    placeHover();
    if (mode !== 'room' || !room || !latest || !open) return null;
    const t = now < open.until ? room.targets().find((x) => x.kind === open!.kind && x.id === open!.id) : undefined;
    if (!t) {
      open = null;
      return null;
    }
    const at = onScreen(t.x, t.y, t.z);
    const half = t.r * perUnit();
    // GB: the fishbowl (the Hearth's own, not a thing): just its buttons, over it.
    if (t.kind === 'thing' && t.id === BOWL_TARGET) return { x: at.x, y: at.y, top: onScreen(t.x, t.top, t.z).y };
    if (t.kind === 'critter') {
      const me = latest.critters.find((c) => c.id === t.id);
      if (!me || me.pet.dead) return null;
      beside(bPat, bScold, at.x, at.y, half);
      return null;
    }
    const o = latest.objects.find((x) => x.id === t.id);
    if (!o) return null;
    const alive = latest.critters.some((c) => !c.pet.dead);
    if (alive) beside(bSnap, bWag, at.x, at.y + half * 0.5, Math.min(half, 60));
    // GF: a fish or a bug: its life force and phase under it; a live bug, Pat over it.
    const life = o.kind === 'goldfish' || o.kind === 'shufflebug' ? livingThings(latest).find((v) => v.id === o.id) : undefined;
    if (life && life.force !== undefined) {
      const key = lifeBarKey(o.kind, life.phase, life.force);
      if (key !== lifeKey) {
        lifeKey = key;
        lifeBar.innerHTML = lifeBarHtml(o.kind, life.phase, life.force);
      }
      lifeBar.hidden = false;
      lifeBar.style.transform = `translate(${Math.round(clamp(at.x, 70, wrap.clientWidth - 70))}px, ${Math.round(Math.min(wrap.clientHeight - 24, at.y + Math.max(half, 18) + 30))}px)`;
    }
    if (o.kind === 'shufflebug' && o.state !== 'dead') put(bPat, clamp(at.x, 28, wrap.clientWidth - 28), Math.max(30, onScreen(t.x, t.top, t.z).y - 34));
    // Its own button, over it, if it has one right now and no critter is holding it.
    // (HT: a lit candle lantern's button puts it out, the candle's own drawing; unlit, it has none: light it by bringing a flame.)
    const badge = alive && !latest.critters.some((c) => c.pet.holding === o.id) ? (o.kind === 'lantern' ? (o.state === 'lit' ? { icon: 'blow' as const } : null) : badgeSpot(latest, o, roomToPx(o.x))) : null;
    const top = onScreen(t.x, t.top, t.z);
    const where = { x: at.x, y: at.y, top: top.y };
    if (!badge) return where;
    if (badge.icon !== doIcon) {
      doIcon = badge.icon;
      const ctx = doCanvas.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 92, 92);
      ctx.setTransform(2.3, 0, 0, 2.3, 0, 0);
      drawBadge(ctx, 20, 20, badge.icon, false);
      bDo.setAttribute('aria-label', DO_SAYS[badge.icon] ?? 'Use it');
    }
    put(bDo, Math.min(wrap.clientWidth - 28, Math.max(28, at.x)), Math.max(30, top.y - 32));
    return where;
  }

  /** The life bar's content changes only when what it shows does (a hundredth of force). */
  const lifeBarKey = (kind: string, phase: string, force: number): string => `${kind}:${phase}:${Math.round(force * 100)}`;
  /** GF: the hover mark, round what is under the pointer on a Mac. Not while dragging, moving or off the room. */
  function placeHover(): void {
    hoverMark.hidden = true;
    if (!canHover.matches || !hoverAt || mode !== 'room' || touches.size > 0 || moving || !room) return;
    const pick = pickAt(hoverAt.x, hoverAt.y);
    if (!pick || pick.score > 0.8) {
      canvas.style.cursor = '';
      return;
    }
    const t = pick.hit;
    const at = onScreen(t.x, t.y, t.z);
    const r = Math.max(18, Math.min(140, t.r * perUnit() * 1.05));
    hoverMark.hidden = false;
    hoverMark.style.width = hoverMark.style.height = `${Math.round(r * 2)}px`;
    hoverMark.style.transform = `translate(${Math.round(at.x - r)}px, ${Math.round(at.y - r)}px)`;
    canvas.style.cursor = 'pointer';
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') hoverAt = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerleave', () => {
    hoverAt = null;
  });

  // Words (the flat game's own way). The box itself, the microphone, the keyboard's dictation and the last six words are
  // talk3d.ts (parity, RR part 4); here, what you said shows for a moment over the picture.
  const sayBox = el<HTMLInputElement>('say');
  const narrow = window.matchMedia('(max-width: 880px)');
  /** You are typing, or the microphone is hearing you (talk3d.ts): the critters show they are listening. */
  let listening = false;
  let youSaidAt = -Infinity;
  const youSaid = el('yousaid');
  function sayToPet(text: string): void {
    client.send({ type: 'say', text });
    youSaid.textContent = `You: ${text}`;
    youSaid.hidden = false;
    youSaidAt = performance.now();
  }
  // On a phone the keyboard takes the lower half. While the box has the cursor the picture is kept as tall as what the
  // keyboard leaves (three.css has a guess for where the browser won't say), and the page is held at its top.
  const touchScreen = window.matchMedia('(pointer: coarse)');
  const fitTyping = (): void => {
    const vv = window.visualViewport;
    // (Only where a keyboard comes up over the page: a touch screen. A narrow window on a Mac has none, and kept its
    // picture short for nothing: Rob, 11/27.)
    const on = document.activeElement === sayBox && narrow.matches && touchScreen.matches;
    document.body.classList.toggle('typing', on);
    const left = on && vv && vv.height < window.innerHeight - 120 ? vv.height - el('talk').offsetHeight - 6 : 0;
    wrap.style.flex = left > 120 ? `0 0 ${Math.round(left)}px` : '';
    if (on) window.scrollTo(0, 0);
  };
  sayBox.addEventListener('focus', () => {
    fitTyping();
    window.setTimeout(fitTyping, 350);
  });
  sayBox.addEventListener('blur', fitTyping);
  window.visualViewport?.addEventListener('resize', fitTyping);
  // Every critter has died (with two, the notice waits for the last, as in the flat game): it says how the last one
  // went, and a new pair starts when you are ready. They are newborns: they know no words.
  const gone = el('gone');
  const FEELING_WORDS: Record<string, string> = { hunger: 'hungry', tiredness: 'tired', boredom: 'bored', loneliness: 'lonely', distress: 'upset', pain: 'sore', fear: 'scared' };
  function showGone(): void {
    const s = latest;
    const all = mode === 'room' && !!s && s.critters.length > 0 && living(s).length === 0;
    if (gone.hidden === !all) return;
    gone.hidden = !all;
    if (!all || !s) return;
    const last = s.critters.reduce((a, b) => (b.pet.diedAt > a.pet.diedAt ? b : a));
    const drive = last.pet.diedOf >= 0 ? s.layout.drives[last.pet.diedOf] : '';
    const both = s.critters.length > 1 ? ' Both your critters are gone now.' : '';
    el('gonetext').textContent = `${nameOf(last)} has died. It was too ${FEELING_WORDS[drive ?? ''] ?? 'unwell'} for too long.${both} A new pair will know no words.`;
  }
  function newPair(): void {
    client.reset((Date.now() % 1_000_000) | 0);
    // A pair, as a new game here always is.
    client.send({ type: 'add' });
    client.send({ type: 'seen', on: !document.hidden });
    // (Nothing is kept until the new game has moved on a step, with both of them in it.)
    began = false;
    open = null;
    unseen = null;
    try {
      if (!asked.has('new')) localStorage.removeItem(ROOM_SAVE);
    } catch {
      /* nothing to clear */
    }
    // (And the old game is not shown again while the new one takes its first step.)
    latest = null;
    gone.hidden = true;
  }
  el('newpair').addEventListener('click', newPair);

  // Pat and Scold, always to hand in the row: for the selected critter, about what it is doing right now.
  const rowPat = el<HTMLButtonElement>('pat');
  const rowScold = el<HTMLButtonElement>('scold');
  rowPat.innerHTML = iconSvg('pat', 30);
  rowScold.innerHTML = iconSvg('scold', 30);
  rowPat.addEventListener('click', () => {
    if (latest?.critters.length) client.send({ type: 'pat', who: selectedOf(latest).id });
  });
  rowScold.addEventListener('click', () => {
    if (latest?.critters.length) client.send({ type: 'scold', who: selectedOf(latest).id });
  });

  // What goes over a critter (the flat game's own marks, as page pieces laid over the picture so they read from any
  // side): what it says, in a bubble; two hearts rising after a pat; a scribble after a scolding. And over a thing it
  // couldn't see when you tapped it, the crossed-out eye.
  const says = el('says');
  interface Over {
    bubble: HTMLDivElement;
    hearts: HTMLDivElement;
    scribble: HTMLDivElement;
    /** When (page time) the pat and the scolding now showing were first seen, so they move smoothly between steps. */
    pat: { tick: number; at: number };
    scold: { tick: number; at: number };
  }
  const overs = new Map<number, Over>();
  const piece = (cls: string, html = ''): HTMLDivElement => {
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    d.hidden = true;
    says.append(d);
    return d;
  };
  const SCRIBBLE = '<svg viewBox="0 -18 64 38" width="64" height="38" aria-hidden="true"><path d="M3 16l6-16M19 16l6-22M35 16l6-16M51 16l6-22" fill="none" stroke="#fffdf8" stroke-width="7" stroke-linecap="round"/><path d="M3 16l6-16M19 16l6-22M35 16l6-16M51 16l6-22" fill="none" stroke="#3a2a22" stroke-width="3.4" stroke-linecap="round"/></svg>';
  const blind = piece('mark unseen', iconSvg('unseen', 30));
  // A second critter (HH, Rob 11/28: "my second critter disapepared from 3D hearth test. need a second"): the flat game's
  // "+ Critter" (view/main.ts), here a picture. A newborn that knows no words takes the dead one's place (core/pair.ts).
  const addCritter = el<HTMLButtonElement>('addcritter');
  addCritter.addEventListener('click', () => {
    if (!latest || living(latest).length !== 1) return;
    client.send({ type: 'add' });
    addCritter.hidden = true;
  });
  function placeSays(now: number): void {
    if (!youSaid.hidden && now - youSaidAt > 2500) youSaid.hidden = true;
    showGone();
    blind.hidden = true;
    const s = latest;
    const live = new Set<number>();
    if (mode === 'room' && room && s) {
      const k = perUnit() / 50;
      for (const t of room.targets()) {
        if (t.kind === 'thing') {
          if (unseen && now < unseen.until && s.objects.find((o) => o.id === t.id)?.kind === unseen.kind && blind.hidden) {
            const at = onScreen(t.x, t.top, t.z);
            blind.hidden = false;
            blind.style.transform = `translate(${Math.round(at.x - 22)}px, ${Math.round(Math.max(4, at.y - 50))}px)`;
          }
          continue;
        }
        const me = s.critters.find((c) => c.id === t.id);
        if (!me) continue;
        live.add(t.id);
        let o = overs.get(t.id);
        if (!o) {
          o = { bubble: piece('bubble'), hearts: piece('hearts', '<span>♥</span><span>♥</span>'), scribble: piece('scribble', SCRIBBLE), pat: { tick: me.pet.lastPattedAt, at: -Infinity }, scold: { tick: me.pet.lastScoldedAt, at: -Infinity } };
          overs.set(t.id, o);
        }
        // (The top of its head and ears.)
        const head = onScreen(t.x, t.y + t.r * 1.2, t.z);

        if (me.pet.lastPattedAt !== o.pat.tick) o.pat = { tick: me.pet.lastPattedAt, at: now };
        const sincePat = (now - o.pat.at) / 1000;
        o.hearts.hidden = !(sincePat < 1.4);
        if (!o.hearts.hidden) {
          o.hearts.style.fontSize = `${Math.round(26 * k)}px`;
          o.hearts.style.transform = `translate(${Math.round(head.x)}px, ${Math.round(head.y - sincePat * 34 * k)}px)`;
          o.hearts.style.opacity = String(1 - sincePat / 1.4);
        }
        if (me.pet.lastScoldedAt !== o.scold.tick) o.scold = { tick: me.pet.lastScoldedAt, at: now };
        const sinceScold = (now - o.scold.at) / 1000;
        o.scribble.hidden = !(sinceScold < 1.2);
        if (!o.scribble.hidden) {
          o.scribble.style.transform = `translate(${Math.round(head.x - 32 * k)}px, ${Math.round(head.y - 34 * k)}px) scale(${k.toFixed(2)})`;
          o.scribble.style.opacity = String(1 - sinceScold / 1.2);
        }

        const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
        const speaking = me.pet.said.text !== '' && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6;
        o.bubble.hidden = !speaking;
        if (speaking) {
          // (Over the hearts or the scribble, when there are any: a scolded critter often cries out.)
          // A cry (or the word it has for one) has its own look, so it reads as a reaction and not as talk.
          const cry = me.pet.lastYelp.kind >= 0 && me.pet.lastYelp.tick === me.pet.said.tick ? me.pet.lastYelp.kind : -1;
          if (o.bubble.textContent !== me.pet.said.text) o.bubble.textContent = me.pet.said.text;
          o.bubble.classList.toggle('cry', cry >= 0);
          o.bubble.style.background = cry === 0 ? '#ffe9e6' : cry === 1 ? '#fff6d6' : '#fff';
          const w = o.bubble.offsetWidth;
          const h = o.bubble.offsetHeight;
          const left = Math.min(wrap.clientWidth - w - 6, Math.max(6, head.x - w / 2));
          o.bubble.style.setProperty('--tail', `${Math.round(Math.min(w - 16, Math.max(16, head.x - left)))}px`);
          o.bubble.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(6, head.y - h - 16 - (o.hearts.hidden && o.scribble.hidden ? 0 : 36 * k)))}px)`;
          o.bubble.style.opacity = String(Math.min(1, (2.6 - sinceSaid) * 3));
        }
      }
    }
    for (const [id, o] of overs) {
      if (live.has(id)) continue;
      o.bubble.remove();
      o.hearts.remove();
      o.scribble.remove();
      overs.delete(id);
    }
    // (A second critter: its button only while exactly one is alive, in the Room or the Hearth. With none alive, the
    // gone notice's new pair covers it.)
    const one = mode === 'room' && !!s && living(s).length === 1;
    if (addCritter.hidden === one) addCritter.hidden = !one;
    // (No one left to pat or scold.)
    const none = !s || living(s).length === 0;
    if (rowPat.disabled !== none) rowPat.disabled = rowScold.disabled = none;
  }

  // The wheel (HH, Rob 11/28): a pinch on a trackpad (a wheel with ctrlKey) zooms; a two-finger swipe slides the view over
  // the ground the way the picture moves under the fingers, as in a map; a plain mouse wheel (whole lines, or big whole
  // steps straight up and down) zooms. Once a sideways swipe is seen, it is a trackpad for a second after.
  let trackpadAt = -Infinity;
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const now = performance.now();
      if (e.deltaMode === 0 && e.deltaX !== 0) trackpadAt = now;
      const wheel = e.deltaMode !== 0 || (now - trackpadAt > 1000 && e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50);
      if (e.ctrlKey) zoom = Math.min(ZOOM_IN, Math.max(ZOOM_OUT, zoom * Math.exp(-e.deltaY * 0.01)));
      else if (wheel) zoom = Math.min(ZOOM_IN, Math.max(ZOOM_OUT, zoom * Math.exp(-(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * 0.0015)));
      else if (mode === 'room') slideBy(-e.deltaX, -e.deltaY);
    },
    { passive: false },
  );

  // The Room or the Hearth (HH): the one shown is pressed. A switch saves this world's game first, remembers the other as
  // the one to open, and opens the page again on it, with its own save (the two set up their light and camera at load).
  el('worldroom').setAttribute('aria-pressed', String(!hearthRoom));
  el('worldhearth').setAttribute('aria-pressed', String(hearthRoom));
  const goTo = (hearth: boolean): void => {
    if (hearth === hearthRoom) return;
    saveGame();
    const want = hearth ? 'hearth' : 'roam';
    let kept = false;
    try {
      localStorage.setItem(WORLD_KEY, want);
      kept = localStorage.getItem(WORLD_KEY) === want;
    } catch {
      /* no storage: the address says which */
    }
    // (An address that asked for one world asks for the other now; a plain one stays plain while storage remembers.)
    const url = new URL(location.href);
    if (forcedRoom !== null || !kept) url.searchParams.set('room', want);
    location.replace(url.href);
  };
  el('worldroom').addEventListener('click', () => goTo(false));
  el('worldhearth').addEventListener('click', () => goTo(true));

  // HT slice 5: day or night, yours alone (core/night.ts; saved with the world, so the page opens on what it was). The
  // picture says which it is now: the sun by day, the moon (pressed) at night.
  el('night').addEventListener('click', () => {
    if (latest) client.send({ type: 'night', on: !latest.night });
  });

  // The keys (HH, Rob 11/28: "perhaps I wanted the arrows to move forward, back, left, and right, like a vehicle"): ↑
  // goes forward over the ground the way the camera faces, ↓ back; ← → turn the view round the point it looks at, about
  // a quarter turn a second while held; with Shift they slide sideways instead. Each eases in and out. Moving is the same
  // share of the picture a second however far in it is zoomed.
  // W A S D are a pad of their own for what the arrows don't do (HH, Rob 11/28: "can you also make WASD a separate
  // arrowpad for rotating etc? that would help a lot", then "the WASD pad should handle whatever the regular arrow pad
  // does not already handle"): A and D slide the view sideways across the screen, as Shift with ← → does; W tilts it
  // toward looking straight down, S toward level (the Hearth's one-finger drag tilt, as far as TILT_LOW and TILT_HIGH;
  // low enough, the decks fade). Shift does nothing special with them. Every key starts at speed, so a tap moves a little. Not while typing in the word box, nor
  // with Cmd, Ctrl or Alt held. After a key move the camera stays where it was put until a critter is tapped or picked.
  const AHEAD: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 };
  const SIDE: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
  const PAD_SLIDE: Record<string, number> = { KeyA: -1, KeyD: 1 };
  const PAD_TILT: Record<string, number> = { KeyW: 1, KeyS: -1 };
  /** How much of the picture's width a held key moves in a second. */
  const GLIDE = 0.55;
  /** How fast a held key turns the view, in radians a second: a quarter turn. */
  const SPIN = Math.PI / 2;
  /** How fast W or S tilts the view, in radians a second: from level to straight down in about two seconds. */
  const TIP = 0.6;
  /** Driving forward closes in by e^DOLLY a second, up to DRIVE_ZOOM; backing up widens out at the same rate. */
  const DOLLY = 0.9;
  const DRIVE_ZOOM = hearthRoom ? 3 : 2;
  const keysDown = new Set<string>();
  let shiftDown = false;
  /** The glide now, across and forward, in shares of the picture's width a second, the turn and the tilt: eased toward the keys. */
  const gliding = { across: 0, ahead: 0, turn: 0, tip: 0 };
  const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || !!t.closest('input, textarea, select, [contenteditable]'));
  window.addEventListener('keydown', (e) => {
    shiftDown = e.shiftKey;
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    // (Moving, sliding and tilting are the room's; turning works in the lab too.)
    if (((AHEAD[e.code] || PAD_SLIDE[e.code] || PAD_TILT[e.code]) && mode === 'room') || SIDE[e.code]) {
      keysDown.add(e.code);
      e.preventDefault();
      // (Rob, 11/28: "up and down buttons still dont propel forward/back like driving". A press starts at full speed, so a
      // quick tap moves a little instead of nothing; held, it keeps going.)
      if (!e.repeat) {
        if (AHEAD[e.code]) gliding.ahead = AHEAD[e.code];
        else if (PAD_SLIDE[e.code]) gliding.across = PAD_SLIDE[e.code];
        else if (PAD_TILT[e.code]) gliding.tip = PAD_TILT[e.code];
        else if (shiftDown && mode === 'room') gliding.across = SIDE[e.code];
        else gliding.turn = SIDE[e.code];
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    shiftDown = e.shiftKey;
    keysDown.delete(e.code);
  });
  // (A key let go while the page wasn't looking would glide on for ever.)
  const letKeysGo = (): void => {
    keysDown.clear();
    shiftDown = false;
  };
  window.addEventListener('blur', letKeysGo);
  document.addEventListener('visibilitychange', letKeysGo);
  /** ← → without Shift: turn the view; W S: tilt it. Every picture; turning in the lab as in the room. */
  function turnByKeys(dt: number): void {
    let turn = 0;
    let tip = 0;
    for (const k of keysDown) {
      if (!(shiftDown && mode === 'room')) turn += SIDE[k] ?? 0;
      tip += PAD_TILT[k] ?? 0;
    }
    turn = Math.sign(turn);
    tip = Math.sign(tip);
    gliding.turn += (turn - gliding.turn) * Math.min(1, dt * 5);
    if (turn === 0 && Math.abs(gliding.turn) < 0.01) gliding.turn = 0;
    // (Left turns the view left, as the old ↺ button did.)
    if (gliding.turn !== 0) yawGoal += gliding.turn * SPIN * dt;
    gliding.tip += (tip - gliding.tip) * Math.min(1, dt * 5);
    if (tip === 0 && Math.abs(gliding.tip) < 0.01) gliding.tip = 0;
    if (gliding.tip !== 0) tilt = Math.min(TILT_HIGH, Math.max(TILT_LOW, tilt + gliding.tip * TIP * dt));
  }
  function glide(dt: number): void {
    let across = 0;
    let ahead = 0;
    for (const k of keysDown) {
      ahead += AHEAD[k] ?? 0;
      if (shiftDown) across += SIDE[k] ?? 0;
      across += PAD_SLIDE[k] ?? 0;
    }
    across = Math.sign(across);
    ahead = Math.sign(ahead);
    const n = Math.hypot(across, ahead);
    if (n > 0) {
      across /= n;
      ahead /= n;
    }
    const ease = Math.min(1, dt * 7);
    gliding.across += (across - gliding.across) * ease;
    gliding.ahead += (ahead - gliding.ahead) * ease;
    if (n === 0 && Math.hypot(gliding.across, gliding.ahead) < 0.01) {
      gliding.across = gliding.ahead = 0;
      return;
    }
    // (Driving in: going forward also closes in, so what is ahead comes toward you, up to `DRIVE_ZOOM`, and from there it
    // only moves on; backing up widens out again, as far as the whole place. Rob, 11/28: "propel forward/back like driving".)
    if (gliding.ahead > 0 && zoom < DRIVE_ZOOM) zoom = Math.min(DRIVE_ZOOM, zoom * Math.exp(DOLLY * gliding.ahead * dt));
    else if (gliding.ahead < 0 && zoom > ZOOM_OUT) zoom = Math.max(ZOOM_OUT, zoom * Math.exp(DOLLY * gliding.ahead * dt));
    const step = GLIDE * (camera.right - camera.left) * dt;
    // (Across the screen is (cos yaw, -sin yaw) on the ground; away from the camera is (-sin yaw, -cos yaw).)
    pan.x += step * (gliding.across * Math.cos(yaw) - gliding.ahead * Math.sin(yaw));
    pan.z += step * (-gliding.across * Math.sin(yaw) - gliding.ahead * Math.cos(yaw));
    keyPanned = true;
  }

  // The flat puppet of the same genes, in its corner.
  const flat = el<HTMLCanvasElement>('flat');
  const fctx = flat.getContext('2d')!;
  function drawFlat(t: number): void {
    fctx.clearRect(0, 0, flat.width, flat.height);
    drawPuppet(fctx, look, pose(t), flat.width / 2, flat.height - 12, 0.6 / Math.max(1, look.size));
  }

  // The buttons.
  el('roll').addEventListener('click', () => {
    if (grouped) {
      fiveSeed++;
      standFive();
      return;
    }
    look = rollLook(makeRng((Math.random() * 2 ** 31) | 0));
    rebuild();
    fillGenes();
  });
  el('today').addEventListener('click', () => {
    look = { ...DEFAULT_LOOK };
    rebuild();
    fillGenes();
  });
  // How it feels and what it is doing: every one the flat puppet has.
  const feelingPick = el<HTMLSelectElement>('feeling');
  for (const s of [...STATES, ...LOW_STATES]) feelingPick.add(new Option(s, s));
  feelingPick.value = feeling;
  feelingPick.addEventListener('change', () => (feeling = feelingPick.value as PuppetState));
  const doingPick = el<HTMLSelectElement>('doing');
  doingPick.add(new Option('standing', ''));
  for (const a of ACTIONS) doingPick.add(new Option(a, a));
  doingPick.value = doing ?? '';
  doingPick.addEventListener('change', () => (doing = (doingPick.value || null) as PuppetAction | null));
  el('group').addEventListener('click', () => {
    grouped = !grouped;
    el('group').setAttribute('aria-pressed', String(grouped));
    one.group.visible = !grouped;
    if (grouped) standFive();
    else clearFive();
    span = grouped ? SPANS.five : SPANS.one;
    el('flatbox').hidden = grouped;
    el('roll').textContent = grouped ? 'Roll five' : 'Roll';
  });
  const SIGHTS = [
    ['', 'Sight', 'as it is'],
    ['gray', 'Gray', 'in grayscale'],
    ['deutan', 'Red-green', 'as a red-green colour-blind eye sees it'],
  ] as const;
  let sight = 0;
  const see = (): void => {
    const [cls, label, how] = SIGHTS[sight]!;
    // (The picture, and everything laid over it or set under it: the bubbles and marks, the buttons, the bars.)
    for (const c of [canvas, flat, el('says'), el('taps'), el('movepill'), el('feelings'), el('pat'), el('scold'), el('yousaid'), el('gone')]) {
      c.classList.remove('gray', 'deutan');
      if (cls) c.classList.add(cls);
    }
    el('sight').textContent = label;
    el('sight').setAttribute('aria-label', `How it is seen: ${how}`);
    el('sight').setAttribute('aria-pressed', String(sight !== 0));
  };
  el('sight').addEventListener('click', () => {
    sight = (sight + 1) % SIGHTS.length;
    see();
  });
  // `?see=gray` or `?see=deutan` opens in that view, as the dashboard's preview does.
  sight = Math.max(0, SIGHTS.findIndex(([cls]) => cls !== '' && cls === asked.get('see')));
  if (sight) see();

  // Room or lab.
  function showMode(): void {
    const inLab = mode === 'lab';
    for (const e of document.querySelectorAll<HTMLElement>('.roomonly')) e.hidden = inLab || (e.id === 'who' && e.hidden);
    for (const e of document.querySelectorAll<HTMLElement>('.labonly')) e.hidden = !inLab || (e.id === 'genes' && el('genesbtn').getAttribute('aria-expanded') !== 'true') || (e.id === 'flatbox' && grouped);
    lab.visible = inLab;
    if (room) room.group.visible = !inLab;
    // (The lab is always by day; the room shows the world's own day or night again on its next picture.)
    if (inLab) showNight(false);
    el('mode').textContent = inLab ? 'Room' : 'Lab';
    el('mode').setAttribute('aria-label', inLab ? 'Go to the room' : 'Go to the lab');
    span = inLab ? (grouped ? SPANS.five : SPANS.one) : SPANS.room;
    if (inLab) target.x = target.z = 0;
    canvas.setAttribute('aria-label', inLab ? 'A critter drawn in 3D. Drag to turn it.' : room?.hearth || hearthRoom ? 'The Hearth and its critters drawn in 3D. Drag to turn the view, pinch to zoom, two fingers to slide.' : 'The room and its critters drawn in 3D. Drag to slide over the floor.');
  }
  el('mode').addEventListener('click', () => {
    mode = mode === 'lab' ? 'room' : 'lab';
    showMode();
  });

  // One control for every gene.
  const genes = el('genes');
  let pending = false;
  function changed(): void {
    // A dragged slider fires many times a picture: rebuild once, on the next one.
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      rebuild();
    });
  }
  function fillGenes(): void {
    genes.textContent = '';
    for (const def of GENES) {
      const label = document.createElement('label');
      label.className = 'gene';
      label.title = def.hint;
      const name = document.createElement('span');
      name.textContent = def.label;
      label.append(name);
      const set = (v: string | number): void => {
        (look as unknown as Record<string, string | number>)[def.key] = v;
        changed();
      };
      if (def.kind === 'options') {
        const s = document.createElement('select');
        s.id = `gene-${def.key}`;
        for (const o of def.options) s.add(new Option(o, o, false, look[def.key] === o));
        s.addEventListener('change', () => set(s.value));
        label.append(s);
      } else {
        const i = document.createElement('input');
        i.id = `gene-${def.key}`;
        i.type = def.kind === 'colour' ? 'color' : 'range';
        if (def.kind === 'range') {
          i.min = String(def.min);
          i.max = String(def.max);
          i.step = String(def.step);
        }
        i.value = String(look[def.key]);
        i.addEventListener('input', () => set(def.kind === 'range' ? Number(i.value) : i.value));
        label.append(i);
      }
      genes.append(label);
    }
  }
  fillGenes();
  showMode();
  Object.assign(shown, span);
  el('genesbtn').addEventListener('click', () => {
    genes.hidden = !genes.hidden;
    el('genesbtn').setAttribute('aria-expanded', String(!genes.hidden));
    el('genesbtn').textContent = genes.hidden ? 'Genes ▾' : 'Genes ▴';
  });

  // GA (the phone budget): a tap on the read-out shows what a picture costs, draws and triangles; another hides it. This
  // browser remembers which.
  const COST_KEY = 'critters.3d.cost';
  const costBox = el('cost');
  try {
    costBox.hidden = localStorage.getItem(COST_KEY) !== '1';
  } catch {
    /* no storage: hidden */
  }
  el('readout').addEventListener('click', () => {
    costBox.hidden = !costBox.hidden;
    try {
      localStorage.setItem(COST_KEY, costBox.hidden ? '0' : '1');
    } catch {
      /* no storage: for this page only */
    }
  });
  // The read-out. "Lowest" is the slowest half-second since the page settled, so a hiccup while things load doesn't count.
  let frames = 0;
  let since = performance.now();
  let lowest = Infinity;
  const settledAt = performance.now() + 2000;
  let last = performance.now();
  let flatAt = 0;
  renderer.setAnimationLoop((now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    // A smooth swing toward the turn asked for, and toward the close-up or the wide view.
    turnByKeys(dt);
    const ease = Math.min(1, dt * 6);
    yaw += (yawGoal - yaw) * ease;
    shown.w += (span.w - shown.w) * ease;
    shown.h += (span.h - shown.h) * ease;
    shown.y += (span.y - shown.y) * ease;
    frame();
    aim();

    if (mode === 'room') {
      if (latest && (!room || room.state !== latest)) {
        // The first picture of a game, or a new game after a crash: build its room.
        if (room) {
          scene.remove(room.group);
          room.dispose();
        }
        room = buildRoom(latest);
        scene.add(room.group);
        room.update(latest, t, dt, yaw);
        // (HH: the courtyard's middle, a little toward the back, as the mock-up's view of the Hearth.)
        Object.assign(pan, room.hearth ? { x: room.width / 2, z: room.floorZ(COURT.cz - 6) } : room.focus());
        // `?at=` (room units along the room) and `?deep=` (room units from the back wall) hold the camera there, for
        // checking a place.
        const at = Number(asked.get('at') ?? NaN);
        const deep = Number(asked.get('deep') ?? NaN);
        if (Number.isFinite(at) || Number.isFinite(deep)) {
          if (Number.isFinite(at)) pan.x = roomToPx(at) / 50;
          pan.z = Number.isFinite(deep) ? room.floorZ(deep) : room.depth / 2;
          draggedAt = Infinity;
          held = true;
        }
      }
      if (room && latest) {
        showNight(!!latest.night);
        const shownNow = tried(latest);
        const sel = shownNow.critters.length ? selectedOf(shownNow) : null;
        room.listening = listening || (!!sel && sel.lang.listening.tick >= 0 && shownNow.tick - sel.lang.listening.tick < TICK_HZ);
        room.update(shownNow, t, dt, yaw);
        // It follows the first critter over the floor, both ways (RR), unless you slid it yourself in the last few seconds.
        // (HH: only when zoomed in on it: further out, the whole courtyard stays put.)
        if (!held && !keyPanned && now - draggedAt > 6000 && (!room.hearth || zoom > CLOSE)) {
          const to = room.focus();
          pan.x += (to.x - pan.x) * Math.min(1, dt * 1.5);
          pan.z += (to.z - pan.z) * Math.min(1, dt * 1.5);
        }
        glide(dt);
        // (HH: over the courtyard, and out over the Garden as far as its far hedge.)
        pan.x = Math.min(room.width - 2, Math.max(2, pan.x));
        pan.z = Math.min(room.hearth ? room.floorZ(PLACE.depth - 8) : room.depth - 1, Math.max(1, pan.z));
        target.x = pan.x;
        target.z = pan.z;
      }
    } else if (grouped) five.forEach((c, i) => c.update(pose(t + i * 0.9)));
    else one.update(pose(t));
    // (HH: the crown fades over the courtyard's own views, so the deck always shows; zoomed out to the Garden it is
    // whole, unless it would hide a critter or the selected thing.)
    if (mode === 'room' && room) {
      // (And the platforms fade with the camera low, under the deck, or over the tapped thing.)
      const tapped = open && open.kind === 'thing' && now < open.until ? room.targets().find((t) => t.kind === 'thing' && t.id === open!.id) : undefined;
      room.look(camera, zoom >= FADE_FROM, dt, room.hearth && tilt < UNDER_TILT, tapped ? [tapped] : []);
    }
    renderer.render(scene, camera);
    placeTaps(now);
    placeSays(now);

    // The flat puppet doesn't need every picture: twelve a second is plenty for its breathing.
    if (mode === 'lab' && !grouped && now - flatAt > 80) {
      flatAt = now;
      drawFlat(t);
    }

    frames++;
    if (now - since >= 500) {
      const fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
      el('fps').textContent = String(Math.round(fps));
      if (!costBox.hidden) {
        el('calls').textContent = String(renderer.info.render.calls);
        el('tris').textContent = `${Math.round(renderer.info.render.triangles / 1000)}k`;
      }
      if (now > settledAt) {
        lowest = Math.min(lowest, fps);
        el('low').textContent = String(Math.round(lowest));
      }
    }
  });

  // --- The parts that came over from the flat game (parity, RR part 4): each its own file, given the shell. ---------
  const side = el('side');
  const more = el<HTMLButtonElement>('more');
  const openSide = (open: boolean): void => {
    document.body.classList.toggle('sideopen', open);
    more.setAttribute('aria-expanded', String(open));
  };
  more.addEventListener('click', () => openSide(!document.body.classList.contains('sideopen')));
  el('sideclose').addEventListener('click', () => openSide(false));
  // (Esc closes the sheet, as it closes any.)
  side.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') openSide(false);
  });
  const shell: Shell = {
    client,
    state: () => latest,
    onFrame: (fn) => void frameFns.push(fn),
    onTap: (fn) => void tapFns.push(fn),
    say: (text) => talk.say(text),
    sayBox,
    hear: sayToPet,
    setListening: (on) => void (listening = on),
    startOver: newPair,
    save: saveGame,
    load: (save) => {
      try {
        client.load(save);
      } catch {
        return false;
      }
      client.send({ type: 'seen', on: !document.hidden });
      began = false;
      latest = null;
      gone.hidden = true;
      return true;
    },
    setPaused: (on) => {
      pausedNow = on;
      client.setPaused(on);
    },
    saveKey: ROOM_SAVE,
    keepsNothing: asked.has('new'),
    openSide,
    setMoreCount: (n) => {
      const badge = el('morecount');
      badge.hidden = n === null;
      if (n !== null) badge.textContent = String(n);
    },
  };
  const talk = mountTalk(shell);
  mountCritterFold(shell);
  mountRecords(shell);
}

start();
