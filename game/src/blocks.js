// The nine materials of the hollow, and what each one does.
// `tile` names its square in the procedural atlas, `breakTime` is how long a break takes in
// seconds, `loose` marks the blocks that fall when nothing holds them up along the current down,
// `hard` marks the ones no pick can take, and `drop` is what the satchel gains when it is mined.

export const AIR = 0;
export const VOIDSTONE = 1;
export const SOIL = 2;
export const ROCK = 3;
export const DEEPROCK = 4;
export const GRAVEL = 5;
export const CINDER = 6;
export const PLINTH = 7;
export const HEART = 8;
export const HEART_LIT = 9;
export const GLOWMOSS = 10;

export const BLOCKS = [
  { id: AIR, name: 'Air', tile: 0, solid: false, breakTime: 0, loose: false, hard: false, light: 0, drop: AIR },
  { id: VOIDSTONE, name: 'Voidstone', tile: 0, solid: true, breakTime: 0, loose: false, hard: true, light: 0, drop: AIR },
  { id: SOIL, name: 'Soil', tile: 1, solid: true, breakTime: 0.22, loose: false, hard: false, light: 0, drop: SOIL },
  { id: ROCK, name: 'Rock', tile: 2, solid: true, breakTime: 0.42, loose: false, hard: false, light: 0, drop: ROCK },
  { id: DEEPROCK, name: 'Deeprock', tile: 3, solid: true, breakTime: 0.62, loose: false, hard: false, light: 0, drop: ROCK },
  { id: GRAVEL, name: 'Gravel', tile: 4, solid: true, breakTime: 0.26, loose: true, hard: false, light: 0, drop: GRAVEL },
  { id: CINDER, name: 'Cinder', tile: 5, solid: true, breakTime: 0.8, loose: false, hard: false, light: 14, drop: CINDER },
  { id: PLINTH, name: 'Plinth', tile: 6, solid: true, breakTime: 0.18, loose: false, hard: false, light: 0, drop: PLINTH },
  { id: HEART, name: 'Heart', tile: 7, solid: true, breakTime: 0, loose: false, hard: true, light: 9, drop: AIR },
  { id: HEART_LIT, name: 'Heart Awake', tile: 8, solid: true, breakTime: 0, loose: false, hard: true, light: 15, drop: AIR },
  { id: GLOWMOSS, name: 'Glowmoss', tile: 9, solid: true, breakTime: 0.16, loose: false, hard: false, light: 11, drop: GLOWMOSS },
];

/** Whether block `id` hides the face of the block behind it (air and nothing else is see-through). */
export function opaque(id) {
  return id !== AIR;
}

/** Whether a block can be walked into or stood on. */
export function solid(id) {
  return BLOCKS[id].solid;
}
