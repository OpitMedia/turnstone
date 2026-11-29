// The lamplighter: a box that walks, jumps and falls through the block grid along whichever way
// is down right now. Collision is an axis-separated sweep, and the camera hangs off the same body,
// so when the hollow tips the view rolls with it while gravity immediately points somewhere new.
import { PLAYER } from './config.js';
import { solid } from './blocks.js';

/** The grid axis a direction points along, and its sign. */
export function axisOf(dir) {
  const ax = Math.abs(dir[0]);
  const ay = Math.abs(dir[1]);
  const az = Math.abs(dir[2]);
  if (ax >= ay && ax >= az) return { axis: 0, sign: dir[0] >= 0 ? 1 : -1 };
  if (ay >= az) return { axis: 1, sign: dir[1] >= 0 ? 1 : -1 };
  return { axis: 2, sign: dir[2] >= 0 ? 1 : -1 };
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= len;
  v[1] /= len;
  v[2] /= len;
  return v;
}

/** Rotate `v` around a unit axis by `angle` radians (Rodrigues' formula). */
export function rotateAround(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = normalize([axis[0], axis[1], axis[2]]);
  const dot = v[0] * k[0] + v[1] * k[1] + v[2] * k[2];
  const cx = k[1] * v[2] - k[2] * v[1];
  const cy = k[2] * v[0] - k[0] * v[2];
  const cz = k[0] * v[1] - k[1] * v[0];
  v[0] = v[0] * c + cx * s + k[0] * dot * (1 - c);
  v[1] = v[1] * c + cy * s + k[1] * dot * (1 - c);
  v[2] = v[2] * c + cz * s + k[2] * dot * (1 - c);
  return v;
}

export function createPlayer(world) {
  const pos = [0, 0, 0];
  const vel = [0, 0, 0];
  const fwd = [0, 0, -1];
  const up = [0, 1, 0]; // the camera's up, rolled by the turn
  const gUp = [0, 1, 0]; // the direction gravity pulls from, always axis aligned
  let grounded = false;

  /** Half extents of the body: tall along the current up, square across it. */
  function extents(upDir) {
    const { axis } = axisOf(upDir);
    return [0, 1, 2].map((a) => (a === axis ? PLAYER.height / 2 : PLAYER.half));
  }

  /** Is any solid block overlapping a box centred at `p`? */
  function overlaps(p, ext) {
    const x0 = Math.floor(p[0] - ext[0] + 1e-6);
    const x1 = Math.floor(p[0] + ext[0] - 1e-6);
    const y0 = Math.floor(p[1] - ext[1] + 1e-6);
    const y1 = Math.floor(p[1] + ext[1] - 1e-6);
    const z0 = Math.floor(p[2] - ext[2] + 1e-6);
    const z1 = Math.floor(p[2] + ext[2] - 1e-6);
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) if (solid(world.get(x, y, z))) return true;
      }
    }
    return false;
  }

  /** Move along one axis, stopping flush against whatever is in the way. True on a hit. */
  function sweep(axis, amount, ext) {
    if (amount === 0) return false;
    pos[axis] += amount;
    if (!overlaps(pos, ext)) return false;
    if (amount > 0) pos[axis] = Math.floor(pos[axis] + ext[axis] + 1e-6) - ext[axis] - 1e-4;
    else pos[axis] = Math.floor(pos[axis] - ext[axis] - 1e-6) + 1 + ext[axis] + 1e-4;
    return true;
  }

  function spawn(point) {
    pos[0] = point.x;
    pos[1] = point.y;
    pos[2] = point.z;
    vel[0] = 0;
    vel[1] = 0;
    vel[2] = 0;
    grounded = false;
  }

  /** Turn the view by a mouse delta: yaw around the current floor's up, pitch around the right. */
  function look(dx, dy) {
    rotateAround(fwd, gUp, -dx * PLAYER.lookSpeed);
    const right = normalize(cross(fwd, gUp));
    rotateAround(fwd, right, -dy * PLAYER.lookSpeed);
    const dotUp = fwd[0] * gUp[0] + fwd[1] * gUp[1] + fwd[2] * gUp[2];
    const limit = 0.985;
    if (Math.abs(dotUp) > limit) {
      const fix = (dotUp - Math.sign(dotUp) * limit) * (Math.sign(dotUp) > 0 ? 1 : -1);
      fwd[0] += gUp[0] * fix;
      fwd[1] += gUp[1] * fix;
      fwd[2] += gUp[2] * fix;
    }
    normalize(fwd);
  }

  /** Where the eyes are: high in the body along the current up. */
  function eye() {
    const h = PLAYER.height / 2 - 0.24;
    return [pos[0] + gUp[0] * h, pos[1] + gUp[1] * h, pos[2] + gUp[2] * h];
  }

  /**
   * Push the body out of any block it now shares a cell with. A turn changes the body's shape, so
   * this searches outward in widening rings: along the new up, then the old one, then across.
   */
  function unstick(upDir) {
    const ext = extents(upDir);
    if (!overlaps(pos, ext)) return;
    const { axis, sign } = axisOf(upDir);
    const crossings = [0, 1, 2].filter((a) => a !== axis);
    const dirs = [[axis, sign], [axis, -sign]];
    for (const a of crossings) dirs.push([a, 1], [a, -1]);
    for (let r = 0.25; r <= 5; r += 0.25) {
      for (const [a, s] of dirs) {
        const test = [pos[0], pos[1], pos[2]];
        test[a] += s * r;
        if (!overlaps(test, ext)) {
          pos[0] = test[0];
          pos[1] = test[1];
          pos[2] = test[2];
          return;
        }
      }
    }
  }

  /**
   * One physics step along `upDir` (the gravity up). `wish` is the wanted walk direction in world
   * space, already flattened onto the floor. Returns the landing speed when the body lands hard.
   */
  function step(dt, wish, jump, upDir) {
    gUp[0] = upDir[0];
    gUp[1] = upDir[1];
    gUp[2] = upDir[2];
    const { axis, sign } = axisOf(upDir);
    const ext = extents(upDir);
    let impact = 0;

    let vUp = vel[axis] * sign;
    if (grounded && jump) {
      vUp = PLAYER.jump;
      grounded = false;
    }
    vUp -= PLAYER.gravity * dt;
    if (vUp < -48) vUp = -48;
    const before = vUp;
    const hit = sweep(axis, vUp * dt * sign, ext);
    if (hit) {
      if (before < 0) {
        impact = -before;
        grounded = true;
      }
      vUp = 0;
    } else {
      grounded = false;
    }
    vel[axis] = vUp * sign;

    for (const a of [0, 1, 2]) {
      if (a === axis) continue;
      const target = wish[a] * PLAYER.speed;
      const rate = wish[a] !== 0 ? Math.min(1, PLAYER.accel * dt) : Math.min(1, PLAYER.friction * dt);
      vel[a] += (target - vel[a]) * rate;
      if (Math.abs(vel[a]) < 0.02) vel[a] = 0;
      if (sweep(a, vel[a] * dt, ext)) vel[a] = 0;
    }

    // A block that fell into the body, or a turn that reshaped it: find the nearest free space.
    if (overlaps(pos, ext)) unstick(upDir);
    return impact;
  }

  /** Whether a cell would sit inside the body (no placing a block inside yourself). */
  function occupies(x, y, z) {
    const ext = extents(gUp);
    return (
      x + 1 > pos[0] - ext[0] && x < pos[0] + ext[0] &&
      y + 1 > pos[1] - ext[1] && y < pos[1] + ext[1] &&
      z + 1 > pos[2] - ext[2] && z < pos[2] + ext[2]
    );
  }

  return {
    pos,
    vel,
    fwd,
    up,
    gUp,
    extents,
    get grounded() {
      return grounded;
    },
    spawn,
    look,
    step,
    eye,
    occupies,
    unstick,
    overlaps,
    setView(forward, upDir) {
      fwd[0] = forward[0];
      fwd[1] = forward[1];
      fwd[2] = forward[2];
      up[0] = upDir[0];
      up[1] = upDir[1];
      up[2] = upDir[2];
      gUp[0] = upDir[0];
      gUp[1] = upDir[1];
      gUp[2] = upDir[2];
      normalize(fwd);
      normalize(up);
    },
    /** Snap the body onto the first surface it can stand on along `upDir` (used after staging). */
    settleOn(upDir) {
      const { axis, sign } = axisOf(upDir);
      const ext = extents(upDir);
      for (let i = 0; i < 200; i += 1) {
        if (!overlaps([pos[0], pos[1], pos[2]], ext)) {
          const probe = [pos[0], pos[1], pos[2]];
          probe[axis] -= sign * 0.3;
          if (overlaps(probe, ext)) {
            grounded = true;
            vel[axis] = 0;
            return true;
          }
        }
        pos[axis] -= sign * 0.3;
      }
      return false;
    },
  };
}
