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
import { TICK_HZ, canGoInIcebox, inIcebox, living, meaningOf, wallSpotIndex } from '../core/index.ts';
import { canGoOnWall } from '../core/world.ts';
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
import { pxToRoom, roomToPx } from '../view/render/stage.ts';
import { ACTIONS, LOW_STATES, STATES, drawPuppet } from '../view/puppet.ts';
import type { PuppetAction, PuppetPose, PuppetState } from '../view/puppet.ts';
import { buildCritter } from './critter3d.ts';
import type { Critter3D } from './critter3d.ts';
import { buildRoom } from './room3d.ts';
import { makeSound } from './sound3d.ts';
import type { Room3D, Target } from './room3d.ts';

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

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

  const scene = new Scene();
  scene.background = new Color('#f8e9da');

  // Soft light (DESIGN.md, "The room's things"): smooth light and shade from the upper left, nothing harsh.
  // (Warm, like a room with the sun in it: a golden sun, and the shade filled from a peach floor, not a grey one.)
  scene.add(new HemisphereLight('#fff4e2', '#e8b890', 1.5));
  scene.add(new AmbientLight('#fff3e6', 0.32));
  const sun = new DirectionalLight('#ffe9c8', 2.35);
  sun.position.set(-7, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -13;
  sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 13;
  sun.shadow.camera.bottom = -13;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 50;
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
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
  // (RR: the roaming room has its own save. The 3D page's save from before it, `critters.3d.save`, and the flat game's
  // are in other rooms, and a critter can't be moved between rooms yet; both are left as they are.)
  const ROOM_SAVE = 'critters.3d.roam.save';
  const read = (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const startGame = (): LocalSimClient => {
    // Its own save; else newborns, in the roaming room.
    // (`?new=1` starts from newborns and keeps nothing, for checking: the saved game is left as it was.)
    for (const key of asked.has('new') ? [] : [ROOM_SAVE]) {
      const save = read(key);
      if (!save) continue;
      try {
        return new LocalSimClient(save, 'roam');
      } catch {
        /* a save this build can't read: try the next */
      }
    }
    const fresh = new LocalSimClient((Date.now() % 1_000_000) | 0, 'roam');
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

  // Sound (the flat game's own: the jambox's tune and the doll's squeak). Browsers only let it out after a touch, so
  // it is switched on at the first press anywhere on the page.
  const sound = makeSound();
  // (Rob, 11/27: he hears it on the Mac and not on his iPhone. Not found yet. iPhones count the end of a touch, not its
  // start, as the player's own act, so it is switched on there too: a guess, not checked on a phone. The phone's ring
  // switch also silences a page's sound.)
  for (const on of ['pointerdown', 'touchend', 'click'] as const) document.addEventListener(on, () => sound.unlock(), { capture: true });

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
  const saveGame = (): void => {
    if (!began || asked.has('new')) return;
    savedAt = performance.now();
    try {
      localStorage.setItem(ROOM_SAVE, client.save());
    } catch {
      /* no storage here: it lives until the page closes */
    }
  };
  client.start(
    (f) => {
      latest = f.state;
      if (f.ticked) began = true;
      let squeaked = false;
      for (const e of f.events) {
        // (Every critter hears a squeak: once is enough.)
        if (e.type === 'squeak' && !squeaked) {
          squeaked = true;
          sound.squeak();
        }
        // (The bread box pressed with a loaf already out: it clunks, and its shape jolts.)
        if (e.type === 'pressed' && !e.gave) clunk.at = performance.now() / 1000;
        // (A tap on a thing the selected critter can't see from where it is does no pointing. A crossed-out eye over the
        // thing said so, and is switched off: Rob, 11/27, "a strange crossed out eye icon that appears over some objects.
        // Odd." To come back, in a form that explains itself, when the buttons and bars are redone.)
        if (SHOW_UNSEEN && e.type === 'unseen' && (typeof e.who !== 'number' || e.who === f.state.selected)) unseen = { kind: e.kind, until: performance.now() + 2500 };
      }
      // The jambox's tune: while it plays, someone is alive to hear it, the room is the page showing, and it is in view.
      sound.tune(mode === 'room' && !document.hidden && living(f.state).length > 0 && f.state.objects.some((o) => o.kind === 'jambox' && o.state === 'playing'));
      // The bars are the selected critter's, as in the flat game.
      if (f.ticked && f.state.critters.length) {
        feelings.track(f.state);
        feelings.update(selectedOf(f.state), f.thinking);
        showWho(f.state);
      }
      if (performance.now() - savedAt > 5000) saveGame();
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
    if (document.hidden) {
      sound.tune(false);
      saveGame();
    }
  });
  window.addEventListener('pagehide', saveGame);

  // The camera: no perspective, looking down at 30 degrees (requirement B1). `yaw` is which way round it stands.
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 260);
  const TILT = (30 * Math.PI) / 180;
  const DISTANCE = 80;
  // (`?turn=` opens it that many quarter turns round, for checking.)
  let yaw = Math.PI / 7 + (Number(asked.get('turn')) || 0) * (Math.PI / 2);
  let yawGoal = yaw;
  // (RR: far enough out to see the whole roaming room on a phone.)
  const ZOOM_OUT = 0.32;
  // (`?zoom=` opens it that much closer, for checking a thing.)
  let zoom = Math.min(3, Math.max(ZOOM_OUT, Number(asked.get('zoom')) || 1));
  /** How much of the world has to fit: across, and up and down. One critter close up, the row of five, or the room. */
  const SPANS = { one: { w: 4.4, h: 4.6, y: 1.25 }, five: { w: 13.5, h: 6, y: 1.1 }, room: { w: 8.4, h: 10.2, y: 3.4 } };
  let span = SPANS.one;
  const shown = { ...span };
  /** What the camera looks at, along the room and front to back. The lab's critter stands at the middle of the world. */
  const target = { x: 0, z: 0 };

  function aim(): void {
    const flat = Math.cos(TILT) * DISTANCE;
    camera.position.set(target.x + Math.sin(yaw) * flat, shown.y + Math.sin(TILT) * DISTANCE, target.z + Math.cos(yaw) * flat);
    camera.lookAt(target.x, shown.y, target.z);
    // The light and its shadows go where the camera looks, so a long room is lit wherever you are in it.
    sun.position.set(target.x - 7, 12, target.z + 6);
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

  // Turning and zooming: one finger turns, two pinch. The arrows turn a quarter.
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  // A press that lifts where it landed, soon, is a tap (E1); one that moves is a slide or a turn.
  let press: { x: number; y: number; at: number; slid: boolean; grab: Grab | null; piece: PieceGrab | null; touch: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
    if (touches.size !== 1 && press?.grab) letGo(true);
    press = touches.size === 1 ? { x: e.clientX, y: e.clientY, at: performance.now(), slid: false, grab: mode === 'room' ? grabAt(e.clientX, e.clientY) : null, piece: null, touch: e.pointerType !== 'mouse' } : null;
    if (press && !press.grab && mode === 'room') press.piece = pieceAt(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    if (press && !press.slid && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.slid = true;
    if (press?.piece && press.slid && touches.size === 1) {
      // A quick swipe over the stoop, a shelf or the ladder slides the room, as on the empty floor; hold first to move it.
      if (!press.piece.moving && press.touch && performance.now() - press.at < 300) press.piece = null;
      else {
        pieceTo(press.piece, e.clientX, e.clientY, false);
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        return;
      }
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
      } else {
        // In the room a drag slides over the floor both ways (RR), the way the picture moves under the finger,
        // whichever way the camera stands: across the screen is across the view, up and down is nearer and further.
        const perPixel = (camera.right - camera.left) / (wrap.clientWidth || 1);
        const dy = (e.clientY - was.y) / Math.sin(TILT);
        pan.x -= perPixel * (dx * Math.cos(yaw) + dy * Math.sin(yaw));
        pan.z -= perPixel * (dy * Math.cos(yaw) - dx * Math.sin(yaw));
        draggedAt = performance.now();
      }
    }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoom = Math.min(3, Math.max(ZOOM_OUT, (zoom * apart) / pinch));
      pinch = apart;
    }
  });
  const lift = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
    pinch = 0;
  };
  canvas.addEventListener('pointerup', (e) => {
    const tapped = press && !press.slid && performance.now() - press.at < 600 && touches.size === 1;
    const carried = press?.grab && press.slid ? press.grab : null;
    if (press?.piece?.moving) pieceTo(press.piece, e.clientX, e.clientY, true);
    lift(e);
    press = null;
    dropping = carried;
    if (carried) letGo(false);
    else if (tapped && mode === 'room') tapAt(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', (e) => {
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
  const doCanvas = document.createElement('canvas');
  doCanvas.width = doCanvas.height = 92;
  bDo.append(doCanvas);
  let doIcon = '';
  const DO_SAYS: Record<string, string> = { light: 'Light it', blow: 'Blow it out', shut: 'Shut it', squeak: 'Squeeze it', refill: 'Refill it', water: 'Fill it', play: 'Play', stop: 'Stop', power: 'Switch it', bread: 'Press it', fly: 'Fly' };
  const stay = (): void => {
    if (open) open.until = performance.now() + BADGE_MS;
  };
  const thingOpen = (): SimState['objects'][number] | undefined => (open?.kind === 'thing' ? latest?.objects.find((o) => o.id === open!.id) : undefined);
  bPat.addEventListener('click', () => {
    if (open?.kind === 'critter') client.send({ type: 'pat', who: open.id });
    stay();
  });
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

  // Dragging (E2): press on a thing and move, and it is in your hand, going where the finger goes over the floor (RR:
  // both ways); let go and it is put down there. With the finger on a shelf, the platform or a wall spot it goes up on
  // that; on the ice box, into it; food on a critter, to its mouth. Which of those the finger is on is judged on the
  // picture, as a tap is.
  interface Grab {
    id: number;
    /** How far above its foot the finger took hold, so it doesn't jump. */
    off: number;
    /** Where its foot is on the floor now: along the room, and from the back wall. */
    x: number;
    z: number;
    /** Where the finger is on the picture. */
    px: number;
    py: number;
    sentAt: number;
    sentX: number;
    sentZ: number;
  }
  /** How high a carried thing's foot hangs over the floor. */
  const HOVER = 0.35;
  function grabAt(clientX: number, clientY: number): Grab | null {
    const pick = pickAt(clientX, clientY);
    // (Squarely on a thing: a press beside it is a tap, or the start of a slide over the floor.)
    if (!pick || pick.hit.kind !== 'thing' || pick.score > 0.8) return null;
    const t = pick.hit;
    return { id: t.id, off: t.y - t.foot, x: t.x, z: t.z, px: 0, py: 0, sentAt: 0, sentX: NaN, sentZ: NaN };
  }
  const ray = { from: new Vector3(), way: new Vector3() };
  /** Where the finger's line meets the level `y` units up: a spot over the floor. */
  function floorAt(clientX: number, clientY: number, y: number): { x: number; z: number } {
    const box = wrap.getBoundingClientRect();
    ray.from.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2, -1).unproject(camera);
    camera.getWorldDirection(ray.way);
    const k = (y - ray.from.y) / ray.way.y;
    return { x: ray.from.x + ray.way.x * k, z: ray.from.z + ray.way.z * k };
  }
  function carryTo(g: Grab, clientX: number, clientY: number): void {
    if (!room || !latest) return;
    const box = wrap.getBoundingClientRect();
    g.px = clientX - box.left;
    g.py = clientY - box.top;
    // The point it was taken by stays under the finger, a little off the floor.
    const at = floorAt(clientX, clientY, HOVER + g.off);
    g.x = Math.min(room.width - 0.3, Math.max(0.3, at.x));
    g.z = Math.min(room.depth - 0.3, Math.max(0.3, at.z));
    open = null;
    room.carry = { id: g.id, x: g.x, y: HOVER, z: g.z };
    draggedAt = performance.now();
    // Only news is sent: a hand at rest needs none.
    const x = pxToRoom(g.x * 50);
    const z = room.roomZ(g.z);
    const now = performance.now();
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
    if (room) room.carry = null;
    if (!g || !latest || !held || cancelled) {
      client.send({ type: 'hold', id: -1 });
      return;
    }
    const o = latest.objects.find((t) => t.id === g.id);
    if (!o) return void client.send({ type: 'hold', id: -1 });
    const x = pxToRoom(g.x * 50);
    const z = held.roomZ(g.z);
    /** Is the finger on this critter or thing, on the picture? */
    const on = (t: Target): boolean => {
      const at = onScreen(t.x, t.y, t.z);
      return Math.hypot(g.px - at.x, g.py - at.y) <= Math.max(26, t.r * perUnit());
    };
    const spots = held.targets();
    // Food held to a critter: to its mouth.
    const food = o.kind === 'food' || o.kind === 'bread';
    const fed = food ? spots.find((t) => t.kind === 'critter' && on(t) && !latest!.critters.find((c) => c.id === t.id)?.pet.dead) : undefined;
    // On the ice box: into it, if it fits.
    const holds = latest.critters[0]?.genome.world.iceboxHolds ?? 0;
    const fits = canGoInIcebox(o.kind) && !(o.kind === 'candle' && o.state === 'lit') && !inIcebox(latest, o.id) && (latest.icebox?.length ?? 0) < holds;
    const box = latest.objects.find((t) => t.kind === 'icebox' && t.present);
    const inBox = fits && !!box && spots.some((t) => t.kind === 'thing' && t.id === box.id && on(t));
    // On a shelf, the platform or a wall spot (the torch alone goes on one): up on it. The nearest, if two are close.
    let onto: number | null = null;
    if (o.kind !== 'platform' && canGoUp(o.kind)) {
      let best = Math.max(22, 0.42 * perUnit());
      for (const sf of held.surfaces()) {
        if (wallSpotIndex(sf.on) >= 0 && !canGoOnWall(o.kind)) continue;
        const d = nearLine(g.px, g.py, sf.a, sf.b);
        if (d < best) {
          best = d;
          onto = sf.on;
        }
      }
    }
    if (fed) client.send({ type: 'feed', who: fed.id });
    else if (inBox) client.send({ type: 'icebox', id: o.id, put: true });
    else if (onto !== null) client.send({ type: 'move', id: o.id, x, z, onto });
    else client.send({ type: 'move', id: o.id, x, z });
  }
  // The room's pieces (E2): the stoop, the ladder and the two shelves slide along the room under the finger, from where
  // they were when the press began. Only news is sent, as for a thing held up.
  interface PieceGrab {
    piece: 'stoop' | 'ladder' | 'lowShelf' | 'highShelf';
    /** Where it was, and where the finger was (room units along the room), when the press began. */
    from: number;
    start: number;
    y: number;
    z: number;
    moving: boolean;
    sentAt: number;
    sentX: number;
  }
  /** Where along the room (units here) the finger is, on the upright sheet at depth z, or, seen from an end, at height y. */
  function alongAt(clientX: number, clientY: number, y: number, z: number): number {
    const box = wrap.getBoundingClientRect();
    ray.from.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2, -1).unproject(camera);
    camera.getWorldDirection(ray.way);
    const k = Math.abs(Math.cos(yaw)) >= 0.5 ? (z - ray.from.z) / ray.way.z : (y - ray.from.y) / ray.way.y;
    return ray.from.x + ray.way.x * k;
  }
  function pieceAt(clientX: number, clientY: number): PieceGrab | null {
    if (!room || !latest?.structure) return null;
    const box = wrap.getBoundingClientRect();
    const px = clientX - box.left;
    const py = clientY - box.top;
    let best: PieceGrab | null = null;
    let bestD = 1;
    for (const h of room.handles()) {
      // How far the finger is from the piece's line, on the screen, against how near counts.
      const d = nearLine(px, py, h.a, h.b) / Math.max(24, h.near * perUnit());
      if (d < bestD) {
        bestD = d;
        const y = (h.a.y + h.b.y) / 2;
        const z = (h.a.z + h.b.z) / 2;
        best = { piece: h.piece, from: latest.structure[h.piece], start: pxToRoom(alongAt(clientX, clientY, y, z) * 50), y, z, moving: false, sentAt: 0, sentX: NaN };
      }
    }
    return best;
  }
  function pieceTo(g: PieceGrab, clientX: number, clientY: number, final: boolean): void {
    g.moving = true;
    open = null;
    draggedAt = performance.now();
    const x = g.from + pxToRoom(alongAt(clientX, clientY, g.y, g.z) * 50) - g.start;
    const now = performance.now();
    if (!final && Math.abs(x - g.sentX) < 0.5 && now - g.sentAt < 250) return;
    g.sentAt = now;
    g.sentX = x;
    client.send({ type: 'piece', piece: g.piece, x });
  }

  /** The grab being let go of, kept for `letGo` once the press itself is cleared. */
  let dropping: Grab | null = null;

  function tapAt(clientX: number, clientY: number): void {
    if (!room || !latest) return;
    const hit = pickAt(clientX, clientY)?.hit ?? null;
    if (!hit) {
      open = null;
      return;
    }
    if (hit.kind === 'critter') client.send({ type: 'select', who: hit.id });
    else {
      const o = latest.objects.find((t) => t.id === hit!.id);
      if (o) client.send({ type: 'point', cls: o.cls });
      // (What it gives off shows stronger for a moment, as in the flat game.)
      noteTap(hit.id);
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
  function placeTaps(now: number): void {
    for (const b of [bPat, bScold, bSnap, bWag, bDo]) b.hidden = true;
    if (mode !== 'room' || !room || !latest || !open) return;
    const t = now < open.until ? room.targets().find((x) => x.kind === open!.kind && x.id === open!.id) : undefined;
    if (!t) {
      open = null;
      return;
    }
    const at = onScreen(t.x, t.y, t.z);
    const half = t.r * perUnit();
    if (t.kind === 'critter') {
      const me = latest.critters.find((c) => c.id === t.id);
      if (!me || me.pet.dead) return;
      beside(bPat, bScold, at.x, at.y, half);
      return;
    }
    const o = latest.objects.find((x) => x.id === t.id);
    if (!o) return;
    const alive = latest.critters.some((c) => !c.pet.dead);
    if (alive) beside(bSnap, bWag, at.x, at.y + half * 0.5, Math.min(half, 60));
    // Its own button, over it, if it has one right now and no critter is holding it.
    const badge = alive && !latest.critters.some((c) => c.pet.holding === o.id) ? badgeSpot(latest, o, roomToPx(o.x)) : null;
    if (!badge) return;
    if (badge.icon !== doIcon) {
      doIcon = badge.icon;
      const ctx = doCanvas.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 92, 92);
      ctx.setTransform(2.3, 0, 0, 2.3, 0, 0);
      drawBadge(ctx, 20, 20, badge.icon, false);
      bDo.setAttribute('aria-label', DO_SAYS[badge.icon] ?? 'Use it');
    }
    const top = onScreen(t.x, t.top, t.z);
    put(bDo, Math.min(wrap.clientWidth - 28, Math.max(28, at.x)), Math.max(30, top.y - 32));
  }

  // Words (the flat game's own way): the first key tells the critter you are about to speak, so it notes what it is
  // looking at and doing right then; Enter says the word. What you said shows for a moment over the picture.
  const sayBox = el<HTMLInputElement>('say');
  const narrow = window.matchMedia('(max-width: 880px)');
  let typing = false;
  let lastKeyAt = 0;
  let youSaidAt = -Infinity;
  const youSaid = el('yousaid');
  const RECENT = 'critters.recent';
  let lastWord = '';
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]');
    if (Array.isArray(saved) && typeof saved[0] === 'string') lastWord = saved[0].slice(0, 40);
  } catch {
    /* no list kept here */
  }
  const again = el<HTMLButtonElement>('again');
  const showAgain = (): void => {
    again.hidden = !lastWord || sayBox.value.length > 0;
    el('againword').textContent = lastWord;
    again.setAttribute('aria-label', `Say "${lastWord}" again`);
  };
  showAgain();
  function sayToPet(text: string): void {
    client.send({ type: 'say', text });
    youSaid.textContent = `You: ${text}`;
    youSaid.hidden = false;
    youSaidAt = performance.now();
    lastWord = text;
    // (The same list the flat game keeps, so a word said here can be said again there.)
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]');
      const list = Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [];
      localStorage.setItem(RECENT, JSON.stringify([text, ...list.filter((x) => x.toLowerCase() !== text.toLowerCase())].slice(0, 6)));
    } catch {
      /* not kept */
    }
    showAgain();
  }
  sayBox.addEventListener('input', () => {
    const hasText = sayBox.value.trim().length > 0;
    if (hasText && !typing) client.send({ type: 'listen' });
    typing = hasText;
    lastKeyAt = performance.now();
    showAgain();
  });
  el<HTMLFormElement>('talk').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = sayBox.value.trim();
    if (!text) return;
    // (A word typed ahead and held back for the right moment: that moment is now.)
    if (performance.now() - lastKeyAt > 1200) client.send({ type: 'listen' });
    sayToPet(text);
    sayBox.value = '';
    typing = false;
    showAgain();
  });
  again.addEventListener('click', () => {
    if (!lastWord) return;
    client.send({ type: 'listen' });
    sayToPet(lastWord);
  });
  // On a phone the keyboard takes the lower half. While the box has the cursor the picture is kept as tall as what the
  // keyboard leaves (three.css has a guess for where the browser won't say), and the page is held at its top.
  const fitTyping = (): void => {
    const vv = window.visualViewport;
    const on = document.activeElement === sayBox && narrow.matches;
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
  // (A tap on the box: the cursor goes in without the phone scrolling the page to it, as in the flat game.)
  let boxTouch: { x: number; y: number } | null = null;
  sayBox.addEventListener('touchstart', (e) => {
    const p = e.touches[0];
    boxTouch = document.activeElement !== sayBox && p ? { x: p.clientX, y: p.clientY } : null;
  });
  sayBox.addEventListener('touchend', (e) => {
    const p = e.changedTouches[0];
    const tapped = boxTouch && p && Math.hypot(p.clientX - boxTouch.x, p.clientY - boxTouch.y) < 10;
    boxTouch = null;
    if (!tapped || !narrow.matches) return;
    e.preventDefault();
    sayBox.focus({ preventScroll: true });
  });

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
  el('newpair').addEventListener('click', () => {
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
  });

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
    // (No one left to pat or scold.)
    const none = !s || living(s).length === 0;
    if (rowPat.disabled !== none) rowPat.disabled = rowScold.disabled = none;
  }

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom = Math.min(3, Math.max(ZOOM_OUT, zoom * Math.exp(-e.deltaY * 0.0015)));
    },
    { passive: false },
  );
  el('turnleft').addEventListener('click', () => (yawGoal -= Math.PI / 2));
  el('turnright').addEventListener('click', () => (yawGoal += Math.PI / 2));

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
    for (const c of [canvas, flat, el('says'), el('taps'), el('feelings'), el('pat'), el('scold'), el('yousaid'), el('gone')]) {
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
    el('mode').textContent = inLab ? 'Room' : 'Lab';
    el('mode').setAttribute('aria-label', inLab ? 'Go to the room' : 'Go to the lab');
    span = inLab ? (grouped ? SPANS.five : SPANS.one) : SPANS.room;
    if (inLab) target.x = target.z = 0;
    canvas.setAttribute('aria-label', inLab ? 'A critter drawn in 3D. Drag to turn it.' : 'The room and its critters drawn in 3D. Drag to slide over the floor.');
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

    // A smooth swing toward the quarter asked for, and toward the close-up or the wide view.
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
        Object.assign(pan, room.focus());
        // `?at=` (room units along the room) and `?deep=` (room units from the back wall) hold the camera there, for
        // checking a place.
        const at = Number(asked.get('at') ?? NaN);
        const deep = Number(asked.get('deep') ?? NaN);
        if (Number.isFinite(at) || Number.isFinite(deep)) {
          if (Number.isFinite(at)) pan.x = roomToPx(at) / 50;
          pan.z = Number.isFinite(deep) ? room.floorZ(deep) : room.depth / 2;
          draggedAt = Infinity;
        }
      }
      if (room && latest) {
        const shownNow = tried(latest);
        const sel = shownNow.critters.length ? selectedOf(shownNow) : null;
        room.listening = typing || (!!sel && sel.lang.listening.tick >= 0 && shownNow.tick - sel.lang.listening.tick < TICK_HZ);
        room.update(shownNow, t, dt, yaw);
        // It follows the first critter over the floor, both ways (RR), unless you slid it yourself in the last few seconds.
        if (now - draggedAt > 6000) {
          const to = room.focus();
          pan.x += (to.x - pan.x) * Math.min(1, dt * 1.5);
          pan.z += (to.z - pan.z) * Math.min(1, dt * 1.5);
        }
        pan.x = Math.min(room.width - 2, Math.max(2, pan.x));
        pan.z = Math.min(room.depth - 1, Math.max(1, pan.z));
        target.x = pan.x;
        target.z = pan.z;
      }
    } else if (grouped) five.forEach((c, i) => c.update(pose(t + i * 0.9)));
    else one.update(pose(t));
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
      if (now > settledAt) {
        lowest = Math.min(lowest, fps);
        el('low').textContent = String(Math.round(lowest));
      }
    }
  });
}

start();
