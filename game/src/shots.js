// The scenes behind ?shot=title|play|turn|heart|lose. Each one starts a fresh hollow from the
// seed and stages the state with the game's own functions (dig, place, the turn clock), so the
// same seed always gives the same frame and every frame is a real render of the real rules.
import { MODE_TITLE, MODE_PLAY } from './game.js';
import { CINDER, GRAVEL, HEART_LIT, PLINTH, ROCK, SOIL } from './blocks.js';
import { WORLD } from './config.js';

/** Fill a straight run of cells with a block (a real placement, not a texture trick). */
function beam(run, from, to, id) {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), Math.abs(to[2] - from[2]));
  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 0 : i / steps;
    const x = Math.round(from[0] + (to[0] - from[0]) * t);
    const y = Math.round(from[1] + (to[1] - from[1]) * t);
    const z = Math.round(from[2] + (to[2] - from[2]) * t);
    if (run.world.get(x, y, z) === 0) run.put(x, y, z, id);
  }
}

/** A square platform of plinth under the player, so a scene can stand in open air. */
function platform(run, cx, cy, cz, radius) {
  for (let x = cx - radius; x <= cx + radius; x += 1) {
    for (let z = cz - radius; z <= cz + radius; z += 1) {
      if (Math.abs(x - cx) + Math.abs(z - cz) > radius + 1) continue;
      run.put(x, cy, z, PLINTH);
    }
  }
}

/** Clear the air above a platform so the camera has room. */
function clear(run, cx, cy, cz, radius, height) {
  for (let y = cy; y < cy + height; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      for (let z = cz - radius; z <= cz + radius; z += 1) {
        if (run.world.get(x, y, z) !== 0) run.put(x, y, z, 0);
      }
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

function stand(run, x, y, z) {
  run.player.pos[0] = x;
  run.player.pos[1] = y;
  run.player.pos[2] = z;
  run.player.settleOn(run.spin.up());
}

/**
 * Stage the named scene on `run`. `title` and the four play scenes all build from a fresh hollow.
 */
export function stageShot(name, run) {
  const mid = WORLD / 2;
  run.reset();
  if (name === 'title' || !name) {
    run.state.mode = MODE_TITLE;
    return;
  }
  run.start();

  if (name === 'play') {
    // The lamplighter has been at it a while: a plinth ledge built out over the floor, a shaft
    // dug back into the wall, and the compass already pointing at the next cinder.
    const sx = Math.floor(run.player.pos[0]);
    const sy = Math.floor(run.player.pos[1]);
    const sz = Math.floor(run.player.pos[2]);
    platform(run, sx + 3, sy - 1, sz - 3, 3);
    clear(run, sx + 3, sy, sz - 3, 4, 5);
    beam(run, [sx + 3, sy, sz - 6], [sx + 3, sy, sz - 1], 0);
    beam(run, [sx + 3, sy - 1, sz - 1], [sx + 7, sy - 1, sz - 1], PLINTH);
    // A shaft with a cinder glow at the end, dug with the game's own dig.
    for (let d = 0; d < 3; d += 1) run.dig({ x: sx + 3, y: sy + d, z: sz + 2 });
    run.put(sx + 3, sy + 1, sz + 4, CINDER);
    for (let i = 0; i < 4; i += 1) run.put(sx + 5 + i, sy + 4, sz - 2 + (i % 3), GRAVEL);
    run.state.cinders = 3;
    run.state.mined = 47;
    run.state.placed = 21;
    run.state.fuel = 71;
    run.state.satchel = { 7: 12, 2: 5, 3: 8, 5: 3, 10: 2 };
    run.state.message = `The lantern drinks it: +${30} light`;
    run.state.messageLeft = 3;
    run.state.banner = '';
    stand(run, sx + 3.5, sy + 0.1, sz - 3.5);
    lookAt(run, [sx + 3.5, sy + 0.4, sz + 4.5]);
    for (let i = 0; i < 12; i += 1) run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
    return;
  }

  if (name === 'turn') {
    // Caught mid-roll: the camera is already tilted, the gravel is pouring, and the HUD is counting.
    const sx = Math.floor(run.player.pos[0]);
    const sy = Math.floor(run.player.pos[1]);
    const sz = Math.floor(run.player.pos[2]);
    platform(run, sx, sy - 1, sz, 4);
    clear(run, sx, sy, sz, 5, 6);
    run.state.cinders = 5;
    run.state.mined = 96;
    run.state.placed = 38;
    run.state.fuel = 58;
    run.state.turns = 3;
    run.state.satchel = { 7: 9, 2: 14, 3: 6, 5: 11, 10: 1 };
    stand(run, sx + 0.5, sy + 0.2, sz + 0.5);
    lookAt(run, [sx + 0.5, sy + 3, sz + 6]);
    run.spin.forceTurn({ fwd: run.player.fwd, up: run.player.up }, 0.52);
    for (let i = 0; i < 10; i += 1) {
      run.put(sx - 3 + (i % 5), sy + 5 + (i % 2), sz - 2 + Math.floor(i / 5), GRAVEL);
    }
    for (let i = 0; i < 6; i += 1) run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
    run.state.banner = 'THE WORLD TURNS';
    run.state.bannerLeft = 2;
    return;
  }

  if (name === 'heart') {
    // The last climb: a plinth bridge built out from the wall to the woken Heart.
    const heart = run.state.heart;
    const from = [heart.x + 3, heart.y - 12, heart.z + 16];
    platform(run, heart.x + 3, heart.y - 13, heart.z + 16, 3);
    clear(run, heart.x + 3, heart.y - 12, heart.z + 16, 4, 6);
    beam(run, [heart.x + 3, heart.y - 13, heart.z + 16], [heart.x + 3, heart.y - 13, heart.z + 6], PLINTH);
    beam(run, [heart.x + 3, heart.y - 13, heart.z + 6], [heart.x + 3, heart.y - 8, heart.z + 6], PLINTH);
    beam(run, [heart.x + 3, heart.y - 8, heart.z + 6], [heart.x + 3, heart.y - 8, heart.z + 2], PLINTH);
    run.state.cinders = 8;
    run.state.heartLit = true;
    run.put(heart.x, heart.y, heart.z, HEART_LIT);
    run.state.mined = 214;
    run.state.placed = 76;
    run.state.fuel = 49;
    run.state.turns = 6;
    run.state.satchel = { 7: 3, 2: 9, 3: 4, 5: 6, 10: 0 };
    for (let i = 0; i < 5; i += 1) run.put(heart.x - 4 + i, heart.y - 4, heart.z, ROCK);
    stand(run, heart.x + 3.5, heart.y - 7.6, heart.z + 3.5);
    lookAt(run, [heart.x + 0.5, heart.y + 0.5, heart.z + 0.5]);
    run.state.banner = 'THE HEART IS AWAKE — REACH IT';
    run.state.bannerLeft = 3;
    for (let i = 0; i < 6; i += 1) run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
    return;
  }

  if (name === 'lose') {
    const sx = Math.floor(run.player.pos[0]);
    const sy = Math.floor(run.player.pos[1]);
    const sz = Math.floor(run.player.pos[2]);
    run.state.cinders = 5;
    run.state.mined = 158;
    run.state.placed = 44;
    run.state.turns = 4;
    run.state.fuel = 0.4;
    run.state.satchel = { 7: 2, 2: 7, 3: 3, 5: 4, 10: 0 };
    stand(run, sx + 0.5, sy + 0.2, sz + 0.5);
    lookAt(run, [sx + 0.5, sy + 1.5, sz - 8]);
    run.setFuel(0.3);
    run.step(1 / 60, { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 });
    return;
  }

  run.state.mode = MODE_PLAY;
  run.state.banner = 'FIND THE EIGHT CINDERS';
  run.state.bannerLeft = 3.6;
}
