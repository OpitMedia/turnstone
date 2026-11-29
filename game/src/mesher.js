// Turning the block grid into triangles. Each 16-block chunk is meshed on its own with the faces
// that touch air, a per-vertex ambient occlusion term from the three blocks around each corner,
// and the face normal kept as an attribute so the shader can light the world from whichever way
// "up" currently is.
import { CHUNK, WORLD } from './config.js';
import { AIR, BLOCKS } from './blocks.js';

/** The six face directions: normal first, then the two axes that span the face. */
const FACES = [
  { n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, -1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, 0, 1], u: [0, 1, 0], v: [1, 0, 0] },
  { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0] },
];

/** How much light a corner loses for each neighbour that crowds it. */
const AO_LEVELS = [0.62, 0.78, 0.90, 1];

/**
 * Mesh one chunk. `chunk` is {x, y, z} in chunk units. Returns interleaved vertices
 * (position 3, uv 2, ao 1, normal 3 = 9 floats) and 32-bit indices.
 */
export function meshChunk(world, chunk, light) {
  const verts = [];
  const indices = [];
  const baseX = chunk.x * CHUNK;
  const baseY = chunk.y * CHUNK;
  const baseZ = chunk.z * CHUNK;
  const get = world.get;

  for (let ly = 0; ly < CHUNK; ly += 1) {
    for (let lz = 0; lz < CHUNK; lz += 1) {
      for (let lx = 0; lx < CHUNK; lx += 1) {
        const x = baseX + lx;
        const y = baseY + ly;
        const z = baseZ + lz;
        const id = get(x, y, z);
        if (id === AIR) continue;
        const tile = BLOCKS[id].tile;
        for (const face of FACES) {
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (get(nx, ny, nz) !== AIR) continue;

          const u0 = ((tile % 8) + 0.004) / 8;
          const v0 = (Math.floor(tile / 8) + 0.004) / 8;
          const u1 = ((tile % 8) + 0.996) / 8;
          const v1 = (Math.floor(tile / 8) + 0.996) / 8;
          const start = verts.length / 9;

          // Base corner of the quad: the block's own cell pushed out along a positive normal.
          const ox = face.n[0] > 0 ? 1 : 0;
          const oy = face.n[1] > 0 ? 1 : 0;
          const oz = face.n[2] > 0 ? 1 : 0;

          for (let corner = 0; corner < 4; corner += 1) {
            const cu = corner === 1 || corner === 2 ? 1 : 0;
            const cv = corner === 2 || corner === 3 ? 1 : 0;
            const px = x + ox + face.u[0] * cu + face.v[0] * cv;
            const py = y + oy + face.u[1] * cu + face.v[1] * cv;
            const pz = z + oz + face.u[2] * cu + face.v[2] * cv;

            // Ambient occlusion: the two edges and the diagonal of this corner, one step out.
            const su = cu === 1 ? 1 : -1;
            const sv = cv === 1 ? 1 : -1;
            const s1 = get(nx + face.u[0] * su, ny + face.u[1] * su, nz + face.u[2] * su) !== AIR ? 1 : 0;
            const s2 = get(nx + face.v[0] * sv, ny + face.v[1] * sv, nz + face.v[2] * sv) !== AIR ? 1 : 0;
            const dc =
              get(
                nx + face.u[0] * su + face.v[0] * sv,
                ny + face.u[1] * su + face.v[1] * sv,
                nz + face.u[2] * su + face.v[2] * sv,
              ) !== AIR
                ? 1
                : 0;
            const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + dc);
            // Brightness = how open the corner is, times how much light reaches the air cell the
            // face opens onto. Emitters make their own pools; the rest of the hollow stays dim.
            const level = light ? light.get(nx, ny, nz) : 5;
            const glow = 0.55 + 0.75 * (level / 15);
            const brightness = Math.min(1.35, AO_LEVELS[ao] * glow);

            verts.push(px, py, pz, cu === 1 ? u1 : u0, cv === 1 ? v1 : v0, brightness, face.n[0], face.n[1], face.n[2]);
          }
          // Two triangles wound counter-clockwise seen from the side the normal points to, so
          // back-face culling keeps exactly the faces that open onto air.
          indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
        }
      }
    }
  }

  return {
    vertices: new Float32Array(verts),
    indices: new Uint32Array(indices),
    count: indices.length,
  };
}

/** Mesh every chunk of the world, in the order the renderer should upload them. */
export function meshAll(world, light) {
  const per = WORLD / CHUNK;
  const meshes = [];
  for (let cz = 0; cz < per; cz += 1) {
    for (let cy = 0; cy < per; cy += 1) {
      for (let cx = 0; cx < per; cx += 1) {
        meshes.push({ chunk: { x: cx, y: cy, z: cz }, mesh: meshChunk(world, { x: cx, y: cy, z: cz }, light) });
      }
    }
  }
  return meshes;
}
