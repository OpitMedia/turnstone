// Loose gravel, and what it does when "down" moves. Every loose block that finds air beneath it
// falls a cell at a time along the current down; a stone that lands on the lamplighter costs
// lantern fuel and is knocked into the satchel. The set is kept as encoded cell keys so a hollow
// with a few thousand pebbles costs almost nothing per tick.
import { GRAVEL_SPEED, WORLD } from './config.js';
import { AIR, GRAVEL, solid } from './blocks.js';

const key = (x, y, z) => (y * WORLD + z) * WORLD + x;

export function createAvalanches(world) {
  const loose = new Set();
  let clock = 0;
  let onCrush = null;

  /** Rebuild the loose set from the grid (after generation, or a big edit). */
  function refresh() {
    loose.clear();
    for (let y = 0; y < WORLD; y += 1) {
      for (let z = 0; z < WORLD; z += 1) {
        for (let x = 0; x < WORLD; x += 1) {
          if (world.get(x, y, z) === GRAVEL) loose.add(key(x, y, z));
        }
      }
    }
  }

  /** Keep the loose set in step with what the player mines and places. */
  function track(x, y, z, id) {
    if (id === GRAVEL) loose.add(key(x, y, z));
    else loose.delete(key(x, y, z));
  }

  /**
   * One settle tick: bottom-most first along the current up, so a column of pebbles shifts down
   * in a single pass instead of crawling one block per frame.
   */
  function settle(upDir) {
    const axis = upDir[1] !== 0 ? 1 : upDir[2] !== 0 ? 2 : 0;
    const sign = upDir[axis];
    const positions = [];
    for (const k of loose) {
      const x = k % WORLD;
      const z = Math.floor(k / WORLD) % WORLD;
      const y = Math.floor(k / (WORLD * WORLD));
      positions.push([x, y, z]);
    }
    // Sort so the cells furthest along down are handled first.
    positions.sort((a, b) => (a[axis] - b[axis]) * sign);

    for (const [x, y, z] of positions) {
      if (world.get(x, y, z) !== GRAVEL) {
        loose.delete(key(x, y, z));
        continue;
      }
      const nx = x - (axis === 0 ? sign : 0);
      const ny = y - (axis === 1 ? sign : 0);
      const nz = z - (axis === 2 ? sign : 0);
      if (!world.inside(nx, ny, nz)) continue;
      const below = world.get(nx, ny, nz);
      if (below !== AIR) continue;
      if (onCrush && onCrush(nx, ny, nz)) {
        // It landed on the player: the pebble is pocketed instead of filling the cell.
        world.set(x, y, z, AIR);
        loose.delete(key(x, y, z));
        continue;
      }
      world.set(x, y, z, AIR);
      world.set(nx, ny, nz, GRAVEL);
      loose.delete(key(x, y, z));
      loose.add(key(nx, ny, nz));
    }
  }

  /** Advance the fall clock; `upDir` is the current up, `crush` says whether a cell holds the player. */
  function step(dt, upDir, crush) {
    onCrush = crush;
    clock += dt;
    const interval = 1 / GRAVEL_SPEED;
    let ticks = 0;
    while (clock >= interval && ticks < 3) {
      clock -= interval;
      settle(upDir);
      ticks += 1;
    }
    if (ticks === 3) clock = 0;
  }

  /** A turn just happened: let everything loose start moving at once. */
  function kick() {
    clock = 1 / GRAVEL_SPEED;
  }

  function count() {
    return loose.size;
  }

  return { refresh, track, step, kick, count, get size() { return loose.size; } };
}

export { solid };
