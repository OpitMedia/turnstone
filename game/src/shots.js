// The scenes behind ?shot=title|play|turn|heart|lose. Each starts a fresh hollow from the seed
// and stages the state with the game's own functions (dig, place, the turn clock, real gravel), so
// the same seed always gives the same frame and the frame is a real render of the real rules.
// `view` picks between a few camera set-ups for the same scene.
import { MODE_TITLE, MODE_PLAY } from './game.js';
import { CINDER, GRAVEL, HEART_LIT, PLINTH, VOIDSTONE } from './blocks.js';
import { SHELL, WORLD } from './config.js';

const mid = WORLD / 2;
const LO = SHELL + 1;
const HI = WORLD - SHELL - 2;

/** Place a block unless the cell belongs to the unbreakable shell. */
function put(run, x, y, z, id) {
  if (run.world.get(x, y, z) !== VOIDSTONE) run.put(x, y, z, id);
}

/** Hollow out a box of air, leaving the shell alone: a worked-out pocket of the hollow. */
function carve(run, cx, cy, cz, rx, ry, rz) {
  for (let y = cy - ry; y <= cy + ry; y += 1) {
    for (let z = cz - rz; z <= cz + rz; z += 1) {
      for (let x = cx - rx; x <= cx + rx; x += 1) put(run, x, y, z, 0);
    }
  }
}

/** The nearest cell to (x, y, z) that has three blocks of air above it, searched in rings. */
function freeSpot(run, x, y, z) {
  const open = (px, py, pz) =>
    run.world.get(px, py, pz) === 0 && run.world.get(px, py + 1, pz) === 0 && run.world.get(px, py + 2, pz) === 0;
  for (let r = 0; r <= 14; r += 1) {
    for (let dy = -3; dy <= 6; dy += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (open(x + dx, y + dy, z + dz)) return [x + dx, y + dy, z + dz];
        }
      }
    }
  }
  return [x, y, z];
}

function lookAt(run, target) {
  const eye = run.player.eye();
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  run.player.setView([dx / len, dy / len, dz / len], run.spin.up());
}

/** Aim a little above the horizon at (x, z): the view that shows a hollow rather than a floor. */
function aimAcross(run, x, z, rise = 3) {
  const eye = run.player.eye();
  lookAt(run, [x, eye[1] + rise, z]);
}

/** Stand the body in an open cell on a small plinth platform built under it. */
function standInAir(run, x, y, z) {
  const [px, py, pz] = freeSpot(run, Math.round(x), Math.round(y), Math.round(z));
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) put(run, px + dx, py - 1, pz + dz, PLINTH);
  }
  run.player.pos[0] = px + 0.5;
  run.player.pos[1] = py + 0.4;
  run.player.pos[2] = pz + 0.5;
  run.player.settleOn(run.spin.up());
  return [px, py, pz];
}

/** Walk the run forward a few frames with no input so the staging settles. */
function settle(run, frames = 10) {
  for (let i = 0; i < frames; i += 1) {
    run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
  }
}

/** A corridor of air from `a` to `b`, three blocks across: the shape a mined shaft takes. */
function tunnel(run, a, b) {
  const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 0 : i / steps;
    carve(
      run,
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
      1, 1, 1,
    );
  }
}

/**
 * Stage a scene and then bake the light again, so the cinders, moss and Heart the scene placed
 * actually glow in the frame.
 */
export function stageShot(name, run, view = 0) {
  stage(name, run, view);
  if (run.state.mode !== MODE_TITLE) {
    run.light.bakeAll();
    run.world.markAllDirty();
  }
}

/** The scenes themselves. */
function stage(name, run, view) {
  run.reset();
  if (name === 'title' || !name) {
    run.state.mode = MODE_TITLE;
    return;
  }
  run.start();
  const spawn = run.player.pos.slice();
  const spot = run.state.cinderSpots[0];

  if (name === 'play') {
    run.state.mined = 47;
    run.state.placed = 21;
    run.state.fuel = 71;
    run.state.cinders = 3;
    run.state.satchel = { 7: 12, 2: 5, 3: 8, 5: 3, 10: 2 };
    run.state.message = 'The lantern drinks it: +30 light';
    run.state.messageLeft = 3;
    run.state.bannerLeft = 0;

    if (view === 1 && spot) {
      // At the mouth of a burrow dug into one wall, the cinder glowing at the far end.
      const off = [spot.x - mid, spot.y - mid, spot.z - mid];
      const mag = off.map(Math.abs);
      const axis = mag[0] >= mag[1] && mag[0] >= mag[2] ? 0 : mag[1] >= mag[2] ? 1 : 2;
      const sign = Math.sign(off[axis]) || 1;
      const cam = [spot.x, spot.y, spot.z];
      cam[axis] -= sign * 6;
      carve(run, cam[0], cam[1], cam[2], 2, 2, 2);
      carve(run, spot.x, spot.y, spot.z, 2, 2, 2);
      put(run, spot.x, spot.y, spot.z, CINDER);
      run.player.pos[0] = cam[0] + 0.5;
      run.player.pos[1] = cam[1];
      run.player.pos[2] = cam[2] + 0.5;
      run.player.settleOn(run.spin.up());
      lookAt(run, [spot.x + 0.5, spot.y + 0.5, spot.z + 0.5]);
      settle(run, 12);
      return;
    }

    if (view === 2) {
      // Built out over the floor, the hollow opening up below.
      standInAir(run, mid + 16, mid - 6, mid - 12);
      lookAt(run, [mid - 8, mid - 22, mid + 12]);
      put(run, mid + 20, mid - 5, mid - 12, GRAVEL);
      put(run, mid + 20, mid - 4, mid - 12, GRAVEL);
      settle(run, 8);
      return;
    }

    if (view === 3 && spot) {
      // A tunnel being driven toward a cinder, dust still falling off the face.
      const inward = Math.sign(spot.z - mid) || 1;
      const cx = spot.x;
      const cz = spot.z - inward * 7;
      carve(run, cx, spot.y, cz, 2, 2, 2);
      tunnel(run, [cx, spot.y, cz], [spot.x, spot.y, spot.z - inward * 2]);
      run.player.pos[0] = cx + 0.5;
      run.player.pos[1] = spot.y + 0.4;
      run.player.pos[2] = cz + 0.5;
      run.player.settleOn(run.spin.up());
      put(run, spot.x, spot.y, spot.z, CINDER);
      lookAt(run, [spot.x + 0.5, spot.y + 0.5, spot.z + 0.5]);
      for (let i = 0; i < 5; i += 1) put(run, cx + 1, spot.y + 2 + (i % 2), cz + inward * (2 + i), GRAVEL);
      settle(run, 8);
      return;
    }

    // Up on a built ledge, looking across the whole hollow: the twist's stage.
    const where = standInAir(run, mid + 13, mid - 4, mid - 13);
    for (let i = 0; i < 4; i += 1) put(run, where[0] + 2, where[1] - 1 + i, where[2], PLINTH);
    for (let i = 0; i < 5; i += 1) put(run, where[0] + 3, where[1] + 3, where[2] - 2 + i, GRAVEL);
    aimAcross(run, mid - 14, mid + 12, 4);
    settle(run, 10);
    aimAcross(run, mid - 14, mid + 12, 4);
    return;
  }

  if (name === 'turn') {
    run.state.cinders = 5;
    run.state.mined = 96;
    run.state.placed = 38;
    run.state.fuel = 58;
    run.state.satchel = { 7: 9, 2: 14, 3: 6, 5: 11, 10: 1 };

    if (view === 1) {
      // Mid-roll out over the floor, gravel pouring past the camera.
      const where = standInAir(run, mid + 14, mid - 2, mid - 6);
      aimAcross(run, mid - 14, mid + 12, 5);
      run.spin.forceTurn({ fwd: run.player.fwd, up: run.player.up }, 0.5);
      for (let i = 0; i < 14; i += 1) put(run, where[0] - 3 + (i % 4), where[1] + 4 + (i % 3), where[2] - 3 + Math.floor(i / 4), GRAVEL);
      settle(run, 5);
      run.state.banner = 'THE WORLD TURNS';
      run.state.bannerLeft = 2;
      return;
    }

    // Mid-roll on the floor where the run starts: the horizon has tipped and the gravel slides.
    carve(run, Math.floor(spawn[0]), Math.floor(spawn[1]) + 2, Math.floor(spawn[2]), 6, 4, 6);
    run.player.pos[0] = spawn[0];
    run.player.pos[1] = spawn[1] + 1;
    run.player.pos[2] = spawn[2];
    run.player.settleOn(run.spin.up());
    aimAcross(run, mid - 12, mid + 12, 8);
    run.spin.forceTurn({ fwd: run.player.fwd, up: run.player.up }, 0.45);
    for (let i = 0; i < 16; i += 1) {
      put(run, Math.floor(spawn[0]) - 3 + (i % 6), Math.floor(spawn[1]) + 4 + (i % 3), Math.floor(spawn[2]) + 1 + Math.floor(i / 6), GRAVEL);
    }
    settle(run, 4);
    run.state.banner = 'THE WORLD TURNS';
    run.state.bannerLeft = 2;
    return;
  }

  if (name === 'heart') {
    const heart = run.state.heart;
    run.state.cinders = 8;
    run.state.heartLit = true;
    run.state.mined = 214;
    run.state.placed = 76;
    run.state.fuel = 49;
    run.state.turns = 6;
    run.state.satchel = { 7: 3, 2: 9, 3: 4, 5: 6, 10: 0 };
    run.state.banner = 'THE HEART IS AWAKE — REACH IT';
    run.state.bannerLeft = 3;

    const dist = view === 1 ? 6 : view === 2 ? 16 : 10;
    // The last climb: a chamber opened around the Heart and a plinth walkway carried out to it.
    carve(run, heart.x, heart.y, heart.z, 7, 6, 7);
    tunnel(run, [heart.x + 1, heart.y - 2, heart.z + dist], [heart.x + 1, heart.y - 1, heart.z + 2]);
    for (let i = 0; i <= dist; i += 1) {
      put(run, heart.x + 1, heart.y - 3, heart.z + dist - i, PLINTH);
      put(run, heart.x + 2, heart.y - 3, heart.z + dist - i, PLINTH);
    }
    // The Heart goes in after the chamber is cut, or the cut takes it away again.
    put(run, heart.x, heart.y, heart.z, HEART_LIT);
    run.player.pos[0] = heart.x + 1.5;
    run.player.pos[1] = heart.y - 1.6;
    run.player.pos[2] = heart.z + dist + 0.5;
    run.player.settleOn(run.spin.up());
    lookAt(run, [heart.x + 0.5, heart.y + 0.5, heart.z + 0.5]);
    settle(run, 6);
    return;
  }

  if (name === 'lose') {
    run.state.cinders = 5;
    run.state.mined = 158;
    run.state.placed = 44;
    run.state.turns = 4;
    run.state.satchel = { 7: 2, 2: 7, 3: 3, 5: 4, 10: 0 };
    standInAir(run, spawn[0], spawn[1] + 3, spawn[2] - 4);
    aimAcross(run, mid - 10, mid + 6, 2);
    run.setFuel(0.35);
    run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
    return;
  }

  run.state.mode = MODE_PLAY;
  run.state.banner = 'FIND THE EIGHT CINDERS';
  run.state.bannerLeft = 3.6;
}
