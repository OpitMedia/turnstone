// Every tuning number of TURNSTONE in one place.
// Lengths are blocks, times are seconds. The world is a hollow cube of stone floating in
// nothing; every TURN_SECONDS the whole hollow tips a quarter turn around one fixed world axis,
// so "down" moves a quarter turn too and everything loose falls somewhere new.

/** The fixed simulation step, in seconds: the loop advances the run in these slices. */
export const STEP = 1 / 60;

/** Voxels per side of the world grid. */
export const WORLD = 80;
/** Voxels per side of one mesh chunk. */
export const CHUNK = 16;
/** Chunks per side. */
export const CHUNKS = WORLD / CHUNK;
/** Thickness of the unbreakable voidstone shell on each of the six outer faces. */
export const SHELL = 4;

/** Seconds between the quarter turns of the world. */
export const TURN_SECONDS = 40;
/** Seconds the world takes to visibly roll a quarter turn. */
export const TURN_ANIM = 1.7;
/** Seconds of warning before a turn. */
export const TURN_WARN = 6;

/** The player: a box that walks, falls and mines inside the hollow. */
export const PLAYER = {
  half: 0.32,
  height: 1.74,
  eye: 1.52,
  speed: 5.6,
  accel: 46,
  friction: 12,
  jump: 8.4,
  gravity: 26,
  reach: 5.4,
  fallSafe: 19,
  lookSpeed: 0.0022,
};

/** The lantern: the run's clock. Each cinder the lamplighter finds feeds it. */
export const FUEL = {
  start: 100,
  max: 100,
  drain: 0.94,
  cinder: 30,
  crunch: 15,
  low: 25,
};

/** Cinders to wake the Heart. */
export const CINDERS = 8;

/** Blocks carried from the first step, before any mining. */
export const START_KIT = { 7: 26, 2: 10 };

/** The five blocks the hotbar offers, in order (keys 1 to 5). */
export const HOTBAR = [7, 2, 3, 5, 10];

/** How fast loose gravel settles, in blocks a second. */
export const GRAVEL_SPEED = 14;

/** Field of view of the first person camera, in radians. */
export const FOV = (74 * Math.PI) / 180;
