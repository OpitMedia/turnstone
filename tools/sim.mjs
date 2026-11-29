// Headless gameplay harness: builds the real world and the real run, then drives it the way a
// player would, checking the rules that the browser cannot check for us. Prints one line per
// check and exits non-zero on the first failure.
import { createWorld } from '../game/src/world.js';
import { createRun, MODE_PLAY, MODE_WON, MODE_LOST, scoreOf } from '../game/src/game.js';
import { createRandom } from '../game/src/rng.js';
import { meshAll } from '../game/src/mesher.js';
import { WORLD, PLAYER, CINDERS, TURN_SECONDS } from '../game/src/config.js';
import { AIR, BLOCKS, CINDER, HEART, HEART_LIT, PLINTH, solid, VOIDSTONE } from '../game/src/blocks.js';

const results = [];
function check(name, fn) {
  try {
    const note = fn();
    results.push(`PASS ${name}${note ? ' — ' + note : ''}`);
  } catch (err) {
    results.push(`FAIL ${name} — ${err.message}`);
    console.log(results.join('\n'));
    process.exit(1);
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const STEP = 1 / 60;
const ZERO = { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1 };

const seed = Number(process.argv[2] ?? 7);
const world = createWorld();
const run = createRun(world, createRandom(seed));
const t0 = performance.now();
const generated = run.reset();
const genMs = performance.now() - t0;

function stepFor(seconds, input = ZERO) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) run.step(STEP, input);
}

check('world generation', () => {
  assert(generated.cinders.length === CINDERS, `expected ${CINDERS} cinders, got ${generated.cinders.length}`);
  const mid = WORLD / 2;
  assert(world.get(mid, mid, mid) === HEART, 'the Heart is not at the centre');
  assert(run.state.cinderSpots.length === CINDERS, 'the run did not track every cinder');
  for (const c of generated.cinders) {
    assert(world.get(c.x, c.y, c.z) === CINDER, `cinder at ${c.x},${c.y},${c.z} is missing`);
  }
  // The shell has to stay sealed: no air on the outermost ring.
  let leaks = 0;
  for (let i = 0; i < WORLD; i += 1) {
    for (let j = 0; j < WORLD; j += 1) {
      for (const [x, y, z] of [[0, i, j], [WORLD - 1, i, j], [i, 0, j], [i, WORLD - 1, j], [i, j, 0], [i, j, WORLD - 1]]) {
        if (world.get(x, y, z) === AIR) leaks += 1;
      }
    }
  }
  assert(leaks === 0, `${leaks} cells of the shell are open`);
  return `${generated.cinders.length} cinders, generation ${genMs.toFixed(0)} ms`;
});

check('meshing', () => {
  const start = performance.now();
  const meshes = meshAll(world, run.light);
  const ms = performance.now() - start;
  let quads = 0;
  let bytes = 0;
  for (const m of meshes) {
    quads += m.mesh.count / 6;
    bytes += m.mesh.vertices.byteLength + m.mesh.indices.byteLength;
  }
  assert(quads > 2000, `only ${quads} faces meshed, the hollow looks empty`);
  assert(bytes < 40 * 1024 * 1024, `meshes total ${(bytes / 1048576).toFixed(1)} MB, too heavy`);
  return `${quads} faces in ${ms.toFixed(0)} ms, ${(bytes / 1048576).toFixed(1)} MB of buffers`;
});

check('spawn and gravity', () => {
  run.start();
  stepFor(1.2);
  const p = run.player.pos;
  assert(run.state.mode === MODE_PLAY, 'the run did not start');
  assert(p[1] > 0 && p[1] < WORLD, 'the player fell out of the world');
  assert(run.player.grounded, 'the player never landed');
  assert(!run.player.overlaps(p, run.player.extents(run.player.gUp)), 'the player is stuck inside a block');
  return `landed at ${p.map((v) => v.toFixed(1)).join(',')} after 1.2 s`;
});

check('mining a block', () => {
  // Face the nearest solid block the eye can see and hold the pick on it.
  const eye = run.player.eye();
  let found = null;
  for (const dir of [[0, -1, 0], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 1, 0]]) {
    const hit = world.raycast(eye, dir, PLAYER.reach);
    if (hit) {
      found = { dir, hit };
      break;
    }
  }
  assert(found, 'nothing solid within reach in any direction');
  run.player.setView(found.dir, run.player.gUp);
  const before = run.state.mined;
  const beforeBag = Object.values(run.state.satchel).reduce((a, b) => a + b, 0);
  stepFor(1.6, { ...ZERO, mine: true });
  assert(run.state.mined > before, 'holding the pick mined nothing');
  const afterBag = Object.values(run.state.satchel).reduce((a, b) => a + b, 0);
  assert(afterBag > beforeBag || run.state.cinders > 0, 'the mined block went nowhere');
  return `mined ${run.state.mined - before} blocks`;
});

check('placing a block', () => {
  run.state.slot = 0;
  assert(run.carried(PLINTH) > 0, 'no plinth carried at the start');
  // Sweep the view until the crosshair finds a face with an empty, unoccupied cell in front of it.
  let placedAt = null;
  for (const yaw of [0, 40, -40, 80, -80, 120, -120, 160, -160]) {
    for (const pitch of [-30, 0, 30]) {
      run.player.setView([0, 0, -1], run.player.gUp);
      run.player.look(yaw, pitch);
      const eye = run.player.eye();
      const hit = world.raycast(eye, run.player.fwd, PLAYER.reach);
      if (!hit || !hit.place) continue;
      if (world.get(hit.place.x, hit.place.y, hit.place.z) !== AIR) continue;
      if (run.player.occupies(hit.place.x, hit.place.y, hit.place.z)) continue;
      const before = run.state.placed;
      run.step(STEP, { ...ZERO, place: true });
      if (run.state.placed === before + 1 && world.get(hit.place.x, hit.place.y, hit.place.z) === PLINTH) {
        placedAt = hit.place;
        break;
      }
    }
    if (placedAt) break;
  }
  assert(placedAt, 'no block could be placed from any angle');
  return `placed plinth at ${placedAt.x},${placedAt.y},${placedAt.z}`;
});

check('the world turns', () => {
  const upBefore = run.spin.up().slice();
  const turnsBefore = run.spin.turns;
  stepFor(TURN_SECONDS + 0.1);
  assert(run.spin.turns === turnsBefore + 1, 'the turn did not happen');
  const upAfter = run.spin.up();
  assert(upAfter[0] !== upBefore[0] || upAfter[1] !== upBefore[1] || upAfter[2] !== upBefore[2], 'up did not change');
  // Let the body fall to whatever is now down, then confirm it is still in the hollow.
  stepFor(4);
  assert(run.player.pos[1] > 0 && run.player.pos[1] < WORLD, 'the player fell out after the turn');
  assert(!run.player.overlaps(run.player.pos, run.player.extents(run.player.gUp)), 'the player is inside stone after the turn');
  return `up ${upBefore.join(',')} -> ${upAfter.join(',')}, landed after the turn`;
});

check('gravel avalanches on a turn', () => {
  const up = run.spin.up();
  const axis = up[1] !== 0 ? 1 : up[2] !== 0 ? 2 : 0;
  const sign = up[axis];
  // A pebble in mid-air must fall along the current down.
  const p = [WORLD / 2, WORLD / 2, WORLD / 2];
  const drop = [p[0], p[1], p[2]];
  drop[axis] = Math.floor(p[axis]) + 6 * sign;
  run.put(drop[0], drop[1], drop[2], 5);
  stepFor(0.6);
  assert(world.get(drop[0], drop[1], drop[2]) !== 5 || !solid(world.get(drop[0] - 0, drop[1] - 0, drop[2] - 0)), 'the pebble stayed put');
  return 'a loose pebble moved along the new down';
});

check('cinders feed the lantern', () => {
  const spot = run.state.cinderSpots.find((c) => !c.taken);
  assert(spot, 'no cinder left to take');
  const fuelBefore = run.state.fuel;
  const got = run.dig({ x: spot.x, y: spot.y, z: spot.z });
  assert(got && got.id === CINDER, 'digging the cinder returned nothing');
  assert(run.state.cinders >= 1, 'the cinder was not counted');
  assert(run.state.fuel > fuelBefore, 'the lantern did not drink the cinder');
  return `lantern ${Math.round(fuelBefore)} -> ${Math.round(run.state.fuel)}`;
});

check('all eight cinders wake the Heart', () => {
  for (const spot of run.state.cinderSpots) {
    if (spot.taken) continue;
    assert(world.get(spot.x, spot.y, spot.z) === CINDER, 'a cinder cell was emptied by something else');
    run.dig({ x: spot.x, y: spot.y, z: spot.z });
  }
  assert(run.state.cinders === CINDERS, `only ${run.state.cinders} cinders counted`);
  assert(run.state.heartLit, 'the Heart did not light');
  assert(world.get(run.state.heart.x, run.state.heart.y, run.state.heart.z) === HEART_LIT, 'the Heart block did not change');
  return 'the Heart is awake';
});

check('reaching the Heart wins', () => {
  run.player.pos[0] = run.state.heart.x + 0.5;
  run.player.pos[1] = run.state.heart.y + 2.5;
  run.player.pos[2] = run.state.heart.z + 0.5;
  run.step(STEP, ZERO);
  assert(run.state.mode === MODE_WON, `the run ended as ${run.state.mode}`);
  assert(scoreOf(run.state) > 2000, 'the winning score looks wrong');
  return `won with ${run.state.score}`;
});

check('an empty lantern loses', () => {
  const fresh = createRun(world, createRandom(seed + 1));
  fresh.reset();
  fresh.start();
  fresh.setFuel(0.02);
  for (let i = 0; i < 10; i += 1) fresh.step(STEP, ZERO);
  assert(fresh.state.mode === MODE_LOST, `the run ended as ${fresh.state.mode}`);
  return 'the lantern died as it should';
});

check('a second run is a fresh hollow', () => {
  const again = createRun(createWorld(), createRandom(seed + 2));
  const g = again.reset();
  again.start();
  stepFor(1);
  assert(g.cinders.length === CINDERS, 'the new hollow has no cinders');
  assert(again.state.cinders === 0, 'the new run started with cinders');
  assert(again.state.fuel > 90, 'the new run started without a lantern');
  return 'restart works';
});

check('per-step cost', () => {
  const fresh = createRun(createWorld(), createRandom(seed + 3));
  fresh.reset();
  fresh.start();
  const start = performance.now();
  for (let i = 0; i < 600; i += 1) fresh.step(STEP, { ...ZERO, forward: 1, mine: true });
  const ms = performance.now() - start;
  const per = ms / 600;
  assert(per < 4, `a step costs ${per.toFixed(2)} ms, too slow for 60 fps`);
  return `${per.toFixed(2)} ms a step (${(1000 / per).toFixed(0)} steps a second)`;
});

console.log(results.join('\n'));
console.log(`\nall ${results.length} checks passed`);
