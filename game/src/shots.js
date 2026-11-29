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

/** A floor of plinth tiles where the cells are empty. */
function slab(run, cx, cy, cz, rx, rz) {
  for (let x = cx - rx; x <= cx + rx; x += 1) {
    for (let z = cz - rz; z <= cz + rz; z += 1) {
      if (Math.abs(x - cx) + Math.abs(z - cz) > rx + 1) continue;
      if (run.world.get(x, cy, z) === 0) put(run, x, cy, z, PLINTH);
    }
  }
}

function lookAt(run, target) {
  const eye = run.player.eye();
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  run.player.setView([dx / len, dy / len, dz / len], run.spin.up());
}

/** Put the body at (x, z) and drop it onto the first surface below. */
function standOn(run, x, z, y) {
  run.player.pos[0] = x;
  run.player.pos[1] = y;
  run.player.pos[2] = z;
  run.player.settleOn(run.spin.up());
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

/** Stage the named scene. */
export function stageShot(name, run, view = 0) {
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

    if (view === 1 && spot) {
      // Standing in a burrow with a cinder glowing at the end of it.
      const inward = Math.sign(spot.x - mid) || 1;
      const cx = spot.x - inward * 5;
      carve(run, cx, spot.y, spot.z, 2, 2, 2);
      standOn(run, cx + 0.5, spot.z + 0.5, spot.y + 2);
      lookAt(run, [spot.x + 0.5, spot.y + 0.5, spot.z + 0.5]);
      put(run, spot.x, spot.y, spot.z, CINDER);
      settle(run, 20);
      return;
    }

    if (view === 2) {
      // Up on a plinth platform built out over the floor, the hollow opening up below.
      const px = mid + 14;
      const pz = mid - 10;
      const py = mid - 12;
      carve(run, px, py + 2, pz, 4, 4, 4);
      slab(run, px, py, pz, 4, 4);
      standOn(run, px + 0.5, pz + 0.5, py + 2);
      lookAt(run, [mid - 6, py + 2, mid + 8]);
      put(run, px + 4, py + 1, pz, GRAVEL);
      put(run, px + 4, py + 2, pz, GRAVEL);
      put(run, px - 3, py + 1, pz - 2, GRAVEL);
      settle(run, 6);
      return;
    }

    if (view === 3 && spot) {
      // A tunnel being driven toward a cinder, dust still falling off the face.
      const inward = Math.sign(spot.z - mid) || 1;
      const cx = spot.x;
      const cz = spot.z - inward * 7;
      carve(run, cx, spot.y, cz, 2, 2, 2);
      tunnel(run, [cx, spot.y, cz], [spot.x, spot.y, spot.z - inward * 2]);
      standOn(run, cx + 0.5, cz + 0.5, spot.y + 2);
      lookAt(run, [spot.x + 0.5, spot.y + 0.5, spot.z + 0.5]);
      put(run, spot.x, spot.y, spot.z, CINDER);
      for (let i = 0; i < 5; i += 1) put(run, cx + 1, spot.y + 2 + (i % 2), cz + inward * (2 + i), GRAVEL);
      settle(run, 8);
      return;
    }

    // Standing on the floor of the hollow where a run begins, the walls climbing away overhead.
    const fy = spawn[1];
    carve(run, Math.floor(spawn[0]), Math.floor(fy) + 1, Math.floor(spawn[2]), 3, 2, 3);
    standOn(run, spawn[0], spawn[2], fy + 2);
    lookAt(run, [mid - 6, fy + 11, mid + 12]);
    for (let i = 0; i < 3; i += 1) put(run, Math.floor(spawn[0]) + 2, Math.floor(fy) + i, Math.floor(spawn[2]) - 1, PLINTH);
    for (let i = 0; i < 3; i += 1) run.dig({ x: Math.floor(spawn[0]) - 2, y: Math.floor(fy) - 1 + i, z: Math.floor(spawn[2]) + 1 });
    put(run, Math.floor(spawn[0]) - 3, Math.floor(fy) + 1, Math.floor(spawn[2]) + 2, GRAVEL);
    settle(run, 18);
    return;
  }

  if (name === 'turn') {
    run.state.cinders = 5;
    run.state.mined = 96;
    run.state.placed = 38;
    run.state.fuel = 58;
    run.state.satchel = { 7: 9, 2: 14, 3: 6, 5: 11, 10: 1 };

    if (view === 1) {
      // Mid-roll on a built platform, gravel pouring past the camera.
      const px = mid + 12;
      const pz = mid - 8;
      const py = mid - 8;
      carve(run, px, py + 2, pz, 4, 4, 4);
      slab(run, px, py, pz, 4, 4);
      standOn(run, px + 0.5, pz + 0.5, py + 2);
      lookAt(run, [mid - 4, py, mid + 6]);
      run.spin.forceTurn({ fwd: run.player.fwd, up: run.player.up }, 0.5);
      for (let i = 0; i < 12; i += 1) put(run, px - 3 + (i % 4), py + 5 + (i % 3), pz - 3 + Math.floor(i / 4), GRAVEL);
      settle(run, 5);
      run.state.banner = 'THE WORLD TURNS';
      run.state.bannerLeft = 2;
      return;
    }

    // Mid-roll on the floor where the run started: the horizon has tipped and gravel slides.
    carve(run, Math.floor(spawn[0]), Math.floor(spawn[1]) + 1, Math.floor(spawn[2]), 4, 2, 4);
    standOn(run, spawn[0], spawn[2], spawn[1] + 2);
    lookAt(run, [mid - 4, spawn[1] + 12, mid + 10]);
    run.spin.forceTurn({ fwd: run.player.fwd, up: run.player.up }, 0.45);
    for (let i = 0; i < 12; i += 1) {
      put(run, Math.floor(spawn[0]) - 2 + (i % 4), Math.floor(spawn[1]) + 4 + (i % 3), Math.floor(spawn[2]) + 1 + Math.floor(i / 4), GRAVEL);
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
    put(run, heart.x, heart.y, heart.z, HEART_LIT);
    run.state.mined = 214;
    run.state.placed = 76;
    run.state.fuel = 49;
    run.state.turns = 6;
    run.state.satchel = { 7: 3, 2: 9, 3: 4, 5: 6, 10: 0 };
    run.state.banner = 'THE HEART IS AWAKE — REACH IT';
    run.state.bannerLeft = 3;

    const dist = view === 1 ? 6 : view === 2 ? 14 : 9;
    // The last climb: a mined corridor out to the Heart with a plinth walkway laid along it.
    carve(run, heart.x, heart.y, heart.z, 5, 5, 5);
    tunnel(run, [heart.x + 2, heart.y - 1, heart.z + dist], [heart.x + 2, heart.y, heart.z + 2]);
    for (let i = 0; i <= dist; i += 1) {
      const z = heart.z + dist - i;
      put(run, heart.x + 2, heart.y - 2, z, PLINTH);
      put(run, heart.x + 3, heart.y - 2, z, PLINTH);
      if (i > 3) put(run, heart.x + 2, heart.y - 1, z, PLINTH);
    }
    standOn(run, heart.x + 2.5, heart.z + dist + 0.5, heart.y - 1);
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
    carve(run, Math.floor(spawn[0]), Math.floor(spawn[1]) + 1, Math.floor(spawn[2]), 3, 2, 3);
    standOn(run, spawn[0], spawn[2], spawn[1] + 2);
    lookAt(run, [mid - 2, spawn[1] + 4, mid - 10]);
    run.setFuel(0.35);
    run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
    return;
  }

  run.state.mode = MODE_PLAY;
  run.state.banner = 'FIND THE EIGHT CINDERS';
  run.state.bannerLeft = 3.6;
}

export { LO, HI };
