// Generation of the hollow: a cube of rock with its inside carved out and terrain grown on all
// six inner faces, so that whichever way the world has turned there is a floor to stand on.
// It also hides the eight Cinders, sets the Heart at the exact centre and clears a spawn pocket.
import { CINDERS, PLAYER, SHELL, WORLD } from './config.js';
import { AIR, CINDER, DEEPROCK, GLOWMOSS, GRAVEL, HEART, ROCK, SOIL, VOIDSTONE } from './blocks.js';
import { createNoise } from './noise.js';

const LO = SHELL;
const HI = WORLD - SHELL - 1;

/** The six inner faces of the hollow, each with the axis it faces along and which way that is. */
const FACES = [
  { axis: 1, dir: 1 },
  { axis: 1, dir: -1 },
  { axis: 0, dir: 1 },
  { axis: 0, dir: -1 },
  { axis: 2, dir: 1 },
  { axis: 2, dir: -1 },
];

/** The two axes that span a face whose normal is `axis`. */
function tangents(axis) {
  if (axis === 0) return [1, 2];
  if (axis === 1) return [0, 2];
  return [0, 1];
}

/** The grid cell at `depth` blocks inward from a face, with (t1, t2) across the face. */
function onFace(face, t1, t2, depth) {
  const [a1, a2] = tangents(face.axis);
  const p = [0, 0, 0];
  p[a1] = t1;
  p[a2] = t2;
  p[face.axis] = face.dir > 0 ? HI - depth : LO + depth;
  return p;
}

/**
 * Build a fresh hollow into `world`. Returns the cinders' cells, the Heart's cell, the spawn
 * point and its facing, all of which the run needs.
 */
export function generateHollow(world, random) {
  const noise = createNoise(random, 24);
  const detail = createNoise(random, 16);
  const { set, get, cells } = world;
  cells.fill(VOIDSTONE);

  // 1. Carve the inside of the cube: everything but the four-block shell becomes air.
  for (let y = LO; y <= HI; y += 1) {
    for (let z = LO; z <= HI; z += 1) {
      for (let x = LO; x <= HI; x += 1) set(x, y, z, AIR);
    }
  }

  // 2. Crust on all six faces: dunes of soil over rock, thicker where the noise peaks, so each
  //    face is a place to walk rather than a flat wall.
  for (const face of FACES) {
    const [a1, a2] = tangents(face.axis);
    for (let t1 = LO; t1 <= HI; t1 += 1) {
      for (let t2 = LO; t2 <= HI; t2 += 1) {
        const dune = noise.fbm(t1 * 0.09 + face.axis * 3.1, t2 * 0.09 + face.dir * 2.3, 3);
        const ridge = detail.fbm(t1 * 0.26, t2 * 0.26, 2);
        const height = 2 + Math.floor(dune * 4 + ridge * 2);
        for (let d = 0; d < height; d += 1) {
          const p = onFace(face, t1, t2, d);
          if (p[0] < LO || p[0] > HI || p[1] < LO || p[1] > HI || p[2] < LO || p[2] > HI) continue;
          const id = d === 0 || d === 1 ? SOIL : d > 3 ? DEEPROCK : ROCK;
          set(p[0], p[1], p[2], id);
        }
      }
    }
  }

  // 3. Pillars growing inward from the faces: the landmarks a player steers by after a turn.
  for (let i = 0; i < 16; i += 1) {
    const face = FACES[Math.floor(random() * FACES.length)];
    const t1 = Math.round(LO + 10 + random() * (HI - LO - 20));
    const t2 = Math.round(LO + 10 + random() * (HI - LO - 20));
    const length = 8 + Math.floor(random() * 16);
    const radius = 1 + Math.floor(random() * 2);
    for (let d = 2; d < 2 + length; d += 1) {
      for (let u = -radius; u <= radius; u += 1) {
        for (let v = -radius; v <= radius; v += 1) {
          if (u * u + v * v > radius * radius + 1) continue;
          const p = onFace(face, t1 + u, t2 + v, d);
          if (get(p[0], p[1], p[2]) !== AIR) continue;
          set(p[0], p[1], p[2], d < 4 ? SOIL : d % 7 === 0 ? DEEPROCK : ROCK);
        }
      }
    }
  }

  // 4. Floating mounds, scattered through the open middle of the hollow.
  for (let i = 0; i < 22; i += 1) {
    const cx = LO + 12 + random() * (HI - LO - 24);
    const cy = LO + 12 + random() * (HI - LO - 24);
    const cz = LO + 12 + random() * (HI - LO - 24);
    const radius = 2 + random() * 3.5;
    for (let y = Math.floor(cy - radius); y <= cy + radius; y += 1) {
      for (let z = Math.floor(cz - radius); z <= cz + radius; z += 1) {
        for (let x = Math.floor(cx - radius); x <= cx + radius; x += 1) {
          const dx = x - cx;
          const dy = y - cy;
          const dz = z - cz;
          if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
          if (get(x, y, z) !== AIR) continue;
          set(x, y, z, random() < 0.22 ? SOIL : random() < 0.2 ? DEEPROCK : ROCK);
        }
      }
    }
  }

  // 5. Gravel pockets: the loose material that avalanches every time the world turns.
  for (let i = 0; i < 30; i += 1) {
    const cx = LO + 8 + random() * (HI - LO - 16);
    const cy = LO + 8 + random() * (HI - LO - 16);
    const cz = LO + 8 + random() * (HI - LO - 16);
    const radius = 1.4 + random() * 2.2;
    for (let y = Math.floor(cy - radius); y <= cy + radius; y += 1) {
      for (let z = Math.floor(cz - radius); z <= cz + radius; z += 1) {
        for (let x = Math.floor(cx - radius); x <= cx + radius; x += 1) {
          const dx = x - cx;
          const dy = y - cy;
          const dz = z - cz;
          if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
          if (get(x, y, z) !== AIR) set(x, y, z, GRAVEL);
        }
      }
    }
  }

  // 6. Glowmoss on the crust: the hollow's own light, so it is never pitch dark.
  for (let i = 0; i < 90; i += 1) {
    const face = FACES[Math.floor(random() * FACES.length)];
    const t1 = Math.round(LO + 2 + random() * (HI - LO - 4));
    const t2 = Math.round(LO + 2 + random() * (HI - LO - 4));
    for (let d = 0; d < 3; d += 1) {
      const p = onFace(face, t1, t2, d);
      if (get(p[0], p[1], p[2]) === SOIL) {
        set(p[0], p[1], p[2], GLOWMOSS);
        break;
      }
    }
  }

  // 7. The eight Cinders, each at the end of a short burrow dug into one face: a glowing notch in
  //    the wall you can see across the hollow, and a short crawl to claim it.
  const cinders = [];
  for (let i = 0; i < CINDERS; i += 1) {
    const face = FACES[i % FACES.length];
    const t1 = Math.round(LO + 8 + random() * (HI - LO - 16));
    const t2 = Math.round(LO + 8 + random() * (HI - LO - 16));
    let placed = false;
    for (let depth = 3; depth <= 6 && !placed; depth += 1) {
      const spot = onFace(face, t1, t2, depth);
      const id = get(spot[0], spot[1], spot[2]);
      if (id === VOIDSTONE || id === AIR) continue;
      // Tunnel from the face surface in to the cinder.
      for (let d = 0; d < depth; d += 1) {
        for (let u = 0; u <= 1; u += 1) {
          for (let v = 0; v <= 1; v += 1) {
            const p = onFace(face, t1 + u, t2 + v, d);
            if (get(p[0], p[1], p[2]) !== VOIDSTONE) set(p[0], p[1], p[2], AIR);
          }
        }
      }
      // A small pocket around the cinder so its glow spills out of the burrow mouth.
      for (let u = -1; u <= 2; u += 1) {
        for (let v = -1; v <= 2; v += 1) {
          const p = onFace(face, t1 + u, t2 + v, depth);
          if (get(p[0], p[1], p[2]) !== VOIDSTONE) set(p[0], p[1], p[2], AIR);
        }
      }
      set(spot[0], spot[1], spot[2], CINDER);
      cinders.push({ x: spot[0], y: spot[1], z: spot[2] });
      placed = true;
    }
  }

  // 8. The Heart: a lit chamber at the exact centre of the hollow, and the block the run ends on.
  const mid = Math.floor(WORLD / 2);
  const heart = { x: mid, y: mid, z: mid };
  const chamber = 6;
  for (let y = mid - chamber; y <= mid + chamber; y += 1) {
    for (let z = mid - chamber; z <= mid + chamber; z += 1) {
      for (let x = mid - chamber; x <= mid + chamber; x += 1) {
        const dx = x - mid;
        const dy = y - mid;
        const dz = z - mid;
        if (dx * dx + dy * dy + dz * dz > chamber * chamber) continue;
        set(x, y, z, AIR);
      }
    }
  }
  set(heart.x, heart.y, heart.z, HEART);
  // Three rings of floating stone around the Heart, so the last climb has something to aim at.
  for (let ring = 0; ring < 3; ring += 1) {
    const radius = 4 + ring * 2;
    for (let a = 0; a < 10; a += 1) {
      const angle = (a / 10) * Math.PI * 2 + ring;
      const x = Math.round(mid + Math.cos(angle) * radius);
      const y = Math.round(mid + Math.sin(angle) * radius * 0.55);
      const z = Math.round(mid + Math.sin(angle) * radius * 0.85);
      if (Math.abs(y - mid) > 4) continue;
      if (get(x, y, z) === AIR) set(x, y, z, ROCK);
    }
  }

  // 9. Spawn: a cleared pocket on the +Y face, a few steps from the wall, looking inward.
  const spawn = { x: 0, y: 0, z: 0 };
  {
    const sx = mid + 6;
    const sz = mid - 14;
    // Stand on the -Y face (the face gravity pulls toward at the start), on the first solid
    // cell of the column; if that column is open, lay a small stone shelf to stand on.
    let floorY = null;
    for (let y = LO; y <= HI; y += 1) {
      if (get(sx, y, sz) !== AIR) {
        floorY = y;
        break;
      }
    }
    if (floorY === null) {
      floorY = LO + 8;
      for (let u = 0; u <= 1; u += 1) {
        for (let v = 0; v <= 1; v += 1) set(sx + u, floorY, sz + v, ROCK);
      }
    }
    for (let y = floorY + 1; y <= floorY + 5; y += 1) {
      for (let z = sz - 2; z <= sz + 2; z += 1) {
        for (let x = sx - 2; x <= sx + 2; x += 1) {
          if (get(x, y, z) !== VOIDSTONE) set(x, y, z, AIR);
        }
      }
    }
    spawn.x = sx + 0.5;
    spawn.y = floorY + 1 + PLAYER.height / 2 + 0.02;
    spawn.z = sz + 0.5;
    spawn.floorY = floorY;
  }

  return { cinders, heart, spawn };
}
