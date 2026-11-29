// Public surface of the simulation core.
// The view (and later a Web Worker or a desktop wrapper) imports only from here.

export { TICK_HZ, DRIVES, CLASSES, VERBS, WHO, YELPS, FEELINGS, KINDS, STATES } from './types.ts';
export type {
  ActionPhase,
  ClassName,
  Critter,
  KindName,
  RoomName,
  Command,
  DriveName,
  HeardWord,
  MeaningKind,
  PetState,
  SimEvent,
  SimState,
  Tract,
  VerbName,
  WordEntry,
  YelpName,
  WorldObject,
} from './types.ts';
export { defaultGenome } from './genome.ts';
export type { Genome, InstinctGene, DriveGene } from './genome.ts';
export { createSim, step, run, serialize, deserialize, deserializeWithNotes, letDownBy, objectOfClass, roomWidth, visibility, addCritter, living, critterById, selectedCritter, MAX_CRITTERS } from './sim.ts';
export { otherOf, closeTo } from './others.ts';
export { inSight } from './sight.ts';
export type { LoadNotes } from './sim.ts';
export { inspect, describeInput, strongestFeeling } from './inspect.ts';
export type { Thinking, ThinkingWord } from './inspect.ts';
// (11/22: how well it is taught.)
export { teachingReport, NORMS, OBEY_NORM } from './teaching.ts';
export type { TeachingReport, TaughtWord, UnsureWord, Pace } from './teaching.ts';
export { tokenize, unitsOf, meaningOf, wordFor } from './language.ts';
export { MAT_LEFT, MAT_RIGHT, ROOMS, KIND_DEFS, PLANT_STAGES, PLATFORM_HALF_WIDTH, canGoOnPlatform } from './world.ts';
// (R1: places are a spot and a level; the room's structure.)
export { FLOOR, HIGH_SHELF, LOW_SHELF, LADDER, PIECES, PIECE_DEFS, WALL_SPOT_HEIGHT, PLATFORM_HEIGHT } from './world.ts';
export type { PieceName, Structure } from './world.ts';
export { groundAt, heightOf, ladderReaches, ladderTopX, surfaceOf } from './room.ts';
export type { Surface } from './room.ts';
// HH: the Hearth's shape, its ramp, its solid pieces and its place seams, for the pages.
export { ladderFoot, ladderTop, onHighFloor } from './room.ts';
export * as hearthShape from './hearth.ts';
export { rampDistance, rampLength, rampSpot } from './ramp.ts';
export type { RampDef } from './ramp.ts';
export { asCircles, insideSolid } from './solids.ts';
export type { Solid } from './solids.ts';
export { underOpenSky, zoneAt } from './zones.ts';
export type { Exit, PlaceDef, Zone, ZoneLevel } from './zones.ts';
export { thingCard, bodyCard, wordsCard, cardForClass, THING_NAMES } from './describe.ts';
// (H2a: what can go in the ice box.)
export { canGoInIcebox, inIcebox } from './things/icebox.ts';
export type { ThingCard } from './describe.ts';
// (H1: hot and cold.)
export { TRAITS } from './types.ts';
export type { TraitName } from './types.ts';
export { WALL_SPOT, wallSpotIndex, canGoOnWall } from './world.ts';
export { HOT, COLD, airFor, bodyTrait, bodyStrength, traitOf, cauldronWarmth, potHeat } from './heat.ts';
export { feverish, feverPace, sickStrength, SICK } from './fever.ts';
export { BODY_FEELS } from './types.ts';
export { inFlower, fruitOnPlant } from './world.ts';
// (TE: what can be pulled off the plant, and tea.)
export { pullable, leavesOff, brewable, TEA_PARTS } from './things/tea.ts';
// (FD: stale bread.)
export { staleLoaf } from './things/bread.ts';
export { cautionNow } from './caution.ts';
export { FACES, CONTENT, READINGS, SHOW_FEELING_ABOVE, FEELING_FACE, LOW_FACE, faceOf, facesKnown, readFace, seesFace } from './faces.ts';
export { urgeOf } from './talk.ts';
export type { Face, FaceTable } from './faces.ts';
export { COMMANDS, TOGGLES, NOTHING_TO_DO, notYet } from './your-actions.ts';
export type { CritterWay } from './your-actions.ts';
