// Value noise on a wrapping lattice, with a fractal sum on top: the shape of the hollow's
// crust, its dunes and the scattered mounds all come from here.
import { lerp, smoothstep } from './rng.js';

/** A lattice of `size` x `size` random values that wraps, so the noise tiles seamlessly. */
export function createNoise(random, size = 32) {
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i += 1) grid[i] = random();
  const at = (x, y) => grid[((y % size) + size) % size * size + (((x % size) + size) % size)];

  /** One octave of value noise at (x, y), both in lattice units. */
  function base(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smoothstep(x - x0);
    const fy = smoothstep(y - y0);
    const a = lerp(at(x0, y0), at(x0 + 1, y0), fx);
    const b = lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx);
    return lerp(a, b, fy);
  }

  /** Fractal noise in 0..1: `octaves` layers, each twice as fine and half as loud. */
  function fbm(x, y, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let total = 0;
    let freq = 1;
    for (let o = 0; o < octaves; o += 1) {
      sum += base(x * freq, y * freq) * amp;
      total += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / total;
  }

  return { fbm, base };
}
