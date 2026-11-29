// Light inside the hollow. There is no sky in here, so every photon is accounted for: a weak
// ambient fill keeps the stone readable, and each glowing block — a cinder, a patch of glowmoss,
// the Heart — pours its own light outward a block at a time. The mesher samples this grid per
// vertex, which is what makes a burrow glow at the end of a tunnel.
import { WORLD } from './config.js';
import { BLOCKS } from './blocks.js';

const SIZE = WORLD * WORLD * WORLD;
/** How bright a cell is when no emitter reaches it. */
export const AMBIENT = 5;

export function createLight(world) {
  const grid = new Uint8Array(SIZE);
  const index = (x, y, z) => (y * WORLD + z) * WORLD + x;

  /**
   * Spread light from every emitter through the whole hollow, once. Called at generation and
   * whenever an emitter is taken (a cinder mined, the Heart woken), never per block placed.
   */
  function bakeAll() {
    grid.fill(AMBIENT);
    const queue = [];
    for (let y = 0; y < WORLD; y += 1) {
      for (let z = 0; z < WORLD; z += 1) {
        for (let x = 0; x < WORLD; x += 1) {
          const level = BLOCKS[world.cells[index(x, y, z)]].light;
          if (level <= 0) continue;
          grid[index(x, y, z)] = level;
          queue.push(x, y, z, level);
        }
      }
    }
    let head = 0;
    while (head < queue.length) {
      const level = queue[head + 3];
      if (level <= AMBIENT + 1) {
        head += 4;
        continue;
      }
      const x = queue[head];
      const y = queue[head + 1];
      const z = queue[head + 2];
      head += 4;
      const next = level - 1;
      for (let d = 0; d < 6; d += 1) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        const nz = z + (d === 4 ? 1 : d === 5 ? -1 : 0);
        if (nx < 0 || ny < 0 || nz < 0 || nx >= WORLD || ny >= WORLD || nz >= WORLD) continue;
        const i = index(nx, ny, nz);
        if (grid[i] >= next) continue;
        grid[i] = next;
        queue.push(nx, ny, nz, next);
      }
    }
  }

  /** The light at a cell, 0 to 15; anything outside the grid reads as plain ambient. */
  function get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= WORLD || y >= WORLD || z >= WORLD) return AMBIENT;
    return grid[index(x, y, z)];
  }

  return { bakeAll, get, grid };
}
