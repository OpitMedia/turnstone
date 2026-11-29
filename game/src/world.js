// The block grid of the hollow: a flat Uint8Array of WORLD^3 cells, split into 16-block chunks
// so a mined block only re-meshes its own chunk, and a ray march for choosing the block the
// lamplighter is looking at.
import { CHUNK, CHUNKS, WORLD } from './config.js';
import { AIR, BLOCKS, solid, VOIDSTONE } from './blocks.js';

export function createWorld() {
  const cells = new Uint8Array(WORLD * WORLD * WORLD);
  cells.fill(VOIDSTONE);
  const dirty = new Set();

  const index = (x, y, z) => (y * WORLD + z) * WORLD + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WORLD && y < WORLD && z < WORLD;

  /** The block at a cell; anything outside the grid is unbreakable voidstone. */
  function get(x, y, z) {
    if (!inside(x, y, z)) return VOIDSTONE;
    return cells[index(x, y, z)];
  }

  function chunkCoord(v) {
    return Math.max(0, Math.min(CHUNKS - 1, Math.floor(v / CHUNK)));
  }

  function markDirty(x, y, z) {
    dirty.add(chunkCoord(x) + CHUNKS * (chunkCoord(y) + CHUNKS * chunkCoord(z)));
  }

  /** Write a cell and flag the chunk, plus the chunk next door when the cell sits on a seam. */
  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    const i = index(x, y, z);
    if (cells[i] === id) return;
    cells[i] = id;
    markDirty(x, y, z);
    const lx = x % CHUNK;
    const ly = y % CHUNK;
    const lz = z % CHUNK;
    if (lx === 0) markDirty(x - 1, y, z);
    if (lx === CHUNK - 1) markDirty(x + 1, y, z);
    if (ly === 0) markDirty(x, y - 1, z);
    if (ly === CHUNK - 1) markDirty(x, y + 1, z);
    if (lz === 0) markDirty(x, y, z - 1);
    if (lz === CHUNK - 1) markDirty(x, y, z + 1);
  }

  /** Mark every chunk for a rebuild (after the light grid is baked again). */
  function markAllDirty() {
    for (let i = 0; i < CHUNKS * CHUNKS * CHUNKS; i += 1) dirty.add(i);
  }

  function isSolid(x, y, z) {
    return solid(get(x, y, z));
  }

  function isBreakable(x, y, z) {
    const block = BLOCKS[get(x, y, z)];
    return block.solid && !block.hard;
  }

  /**
   * March a ray through the grid and return the first solid cell it enters, together with the
   * empty cell just before it: that is the block the crosshair is on and the cell a placed block
   * would go into.
   */
  function raycast(origin, direction, maxDistance) {
    const step = 0.025;
    const first = [Math.floor(origin[0]), Math.floor(origin[1]), Math.floor(origin[2])];
    let prev = first;
    for (let t = 0; t <= maxDistance; t += step) {
      const x = Math.floor(origin[0] + direction[0] * t);
      const y = Math.floor(origin[1] + direction[1] * t);
      const z = Math.floor(origin[2] + direction[2] * t);
      if (!inside(x, y, z)) return null;
      const id = cells[index(x, y, z)];
      if (id !== AIR) {
        const startedInside = x === prev[0] && y === prev[1] && z === prev[2];
        return {
          x,
          y,
          z,
          id,
          place: startedInside ? null : { x: prev[0], y: prev[1], z: prev[2] },
          distance: t,
        };
      }
      prev = [x, y, z];
    }
    return null;
  }

  /** The first cell along a direction that is not air (used by the generator and the spawner). */
  function scanSolid(x, y, z, axis, dir) {
    const p = [x, y, z];
    for (let i = 0; i < WORLD; i += 1) {
      if (inside(p[0], p[1], p[2]) && cells[index(p[0], p[1], p[2])] !== AIR) return p.slice();
      p[axis] += dir;
    }
    return null;
  }

  return { cells, get, set, isSolid, isBreakable, raycast, scanSolid, dirty, markAllDirty, inside, index };
}
