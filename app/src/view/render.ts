// Draws the room from simulation state. Shapes only: no sprites, no art pipeline.
// Nothing in here changes the simulation. Swap this file and the game looks different;
// the pet behaves the same.
//
// This file is the door: the drawing itself is in render/ (stage, room, things, furniture, garden, critter, overlays, hit,
// structure, draw). Everything that used to be exported from here still is.

export { STAGE_W, STAGE_W_NARROW, STAGE_H, FLOOR_Y, roomToPx, pxToRoom, worldWidthPx, snapshotPositions } from './render/stage.ts';
export type { Previous } from './render/stage.ts';
export { drawRoom, drawMinimap } from './render/room.ts';
export { drawPlate, drawLampLight, drawCandleLight, drawThing } from './render/things.ts';
export { poseFor, drawPet, stateOf, wordOf } from './render/critter.ts';
export { badgeSpot, controlAt, gestureAt, iceboxItemAt, patBadgeAt, hasControl } from './render/overlays.ts';
export { badgeRules, badgeScale } from './render/overlays.ts';
export { platformAt, surfaceAt, pieceAt, canGoUp, hitTest, nearPet, onPet, onFood } from './render/hit.ts';
export { drawStructure } from './render/structure.ts';
export { draw, shownCards } from './render/draw.ts';
// (H2a: the bread box's clunk, the debug switch for the urn's button, and the ice box as a place to drop things.)
export { clunk } from './render/sources.ts';
export { badgeOptions } from './render/overlays.ts';
export { iceboxAt } from './render/hit.ts';
export type { DrawOptions } from './render/draw.ts';
