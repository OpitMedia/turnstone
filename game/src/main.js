// Boot and the one loop. The world is generated, meshed and uploaded once; from then on the loop
// reads the keyboard and mouse, advances the run in fixed 1/60 s steps, rebuilds only the chunks a
// block change touched, and paints the world, the sparks and the HUD.
//
// ?seed=N fixes the hollow. ?shot=title|play|turn|heart|lose stages that screenshot scene instead
// of running the loop, paints it twice and sets window.__shotReady for the capture.
import { CHUNK, FOV, STEP, WORLD } from './config.js';
import { buildAtlas } from './atlas.js';
import { createWorld } from './world.js';
import { meshChunk, meshAll } from './mesher.js';
import { createRenderer } from './renderer.js';
import { createRandom } from './rng.js';
import { createRun, MODE_LOST, MODE_PLAY, MODE_PAUSED, MODE_TITLE, MODE_WON } from './game.js';
import { createHud } from './hud.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'turnstone-best';
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const shotView = Number.parseInt(params.get('view') ?? '0', 10) || 0;
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('world');
const fxCanvas = document.getElementById('fx');
const atlas = buildAtlas();
const renderer = createRenderer(canvas, atlas, FOV);
const world = createWorld();
const run = createRun(world, createRandom(seed));
run.reset();
const fx = createFx(fxCanvas);
const hud = createHud(atlas);
const audio = createAudio();

const keys = new Set();
const mouse = { dx: 0, dy: 0, mine: false, place: false, interact: false };
let pendingSlot = -1;
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}
run.state.best = best;
document.getElementById('best-score').textContent = best.toLocaleString('en-US');

const chunkKey = (c) => c.x + 5 * (c.y + 5 * c.z);

function uploadAll() {
  for (const { chunk, mesh } of meshAll(world, run.light)) renderer.upload(chunkKey(chunk), mesh);
  world.dirty.clear();
}

/** Re-mesh and re-upload the chunks a block change touched. */
function flushDirty(limit = 12) {
  if (world.dirty.size === 0) return;
  let done = 0;
  for (const key of Array.from(world.dirty)) {
    world.dirty.delete(key);
    const cx = key % 5;
    const cy = Math.floor(key / 5) % 5;
    const cz = Math.floor(key / 25);
    renderer.upload(key, meshChunk(world, { x: cx, y: cy, z: cz }, run.light));
    done += 1;
    if (done >= limit) break;
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(window.innerWidth * dpr));
  const h = Math.max(1, Math.floor(window.innerHeight * dpr));
  renderer.resize(w, h);
  renderer.setProjection(w, h);
  fx.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// ---- input ----

function pointerLocked() {
  return document.pointerLockElement === canvas;
}

function enterPlay() {
  audio.unlock();
  run.start();
  hud.show('play');
  if (!pointerLocked()) canvas.requestPointerLock?.();
}

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

canvas.addEventListener('mousedown', (event) => {
  audio.unlock();
  const mode = run.state.mode;
  if (mode === MODE_TITLE || mode === MODE_WON || mode === MODE_LOST) {
    enterPlay();
    return;
  }
  if (mode === MODE_PAUSED) {
    run.state.mode = MODE_PLAY;
    hud.show('play');
    canvas.requestPointerLock?.();
    return;
  }
  if (!pointerLocked()) {
    canvas.requestPointerLock?.();
    return;
  }
  if (event.button === 0) mouse.mine = true;
  if (event.button === 2) mouse.place = true;
});

window.addEventListener('mouseup', (event) => {
  if (event.button === 0) mouse.mine = false;
});

window.addEventListener('mousemove', (event) => {
  if (!pointerLocked()) return;
  mouse.dx += event.movementX || 0;
  mouse.dy += event.movementY || 0;
});

document.addEventListener('pointerlockchange', () => {
  if (!pointerLocked() && run.state.mode === MODE_PLAY) {
    run.state.mode = MODE_PAUSED;
    mouse.mine = false;
    const hint = document.getElementById('look-hint');
    hint.textContent = 'PAUSED — CLICK TO GO ON';
    hud.show('locked');
  } else if (pointerLocked() && run.state.mode === MODE_PAUSED) {
    run.state.mode = MODE_PLAY;
    hud.show('play');
  }
});

window.addEventListener('keydown', (event) => {
  audio.unlock();
  const code = event.code;
  if (code === 'Space') event.preventDefault();
  if (code.startsWith('Digit')) {
    const slot = Number(code.slice(5)) - 1;
    if (slot >= 0 && slot < 5) pendingSlot = slot;
  }
  if (code === 'KeyE') mouse.interact = true;
  if (code === 'KeyR') {
    if (run.state.mode === MODE_PLAY) enterPlay();
  }
  if (code === 'Escape' && run.state.mode === MODE_PLAY) {
    run.state.mode = MODE_PAUSED;
    const hint = document.getElementById('look-hint');
    hint.textContent = 'PAUSED — CLICK TO GO ON';
    hud.show('locked');
  }
  keys.add(code);
});

window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  mouse.mine = false;
});

document.getElementById('start-btn').addEventListener('click', enterPlay);
document.getElementById('again-btn').addEventListener('click', enterPlay);

// ---- the loop ----

const ZERO_INPUT = { forward: 0, strafe: 0, jump: false, mine: false, place: false, interact: false, slot: -1, look: { dx: 0, dy: 0 } };

function handleEvents(ev) {
  const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  if (ev.broke) {
    const block = ev.broke;
    const color = block.id === 6 ? '255,200,90' : block.id === 5 ? '120,105,80' : '150,150,160';
    fx.burst(center.x, center.y, color);
    audio.breakBlock(0.4);
    if (block.id === 6) {
      fx.sparks(center.x, center.y);
      audio.cinder();
    }
  }
  if (ev.placed) audio.place();
  if (ev.warn) audio.warn();
  if (ev.turn) audio.turn();
  if (ev.crush) {
    fx.hit();
    audio.hurt();
  }
  if (ev.won) {
    if (pointerLocked()) document.exitPointerLock();
    audio.win();
    hud.showEnd(true, run.state, run.state.best);
    try {
      window.localStorage.setItem(BEST_KEY, String(run.state.best));
    } catch {
      /* storage may be off; the best then lasts this visit */
    }
    document.getElementById('best-score').textContent = run.state.best.toLocaleString('en-US');
  }
  if (ev.lost) {
    if (pointerLocked()) document.exitPointerLock();
    audio.lose();
    hud.showEnd(false, run.state, run.state.best);
    try {
      window.localStorage.setItem(BEST_KEY, String(run.state.best));
    } catch {
      /* the same */
    }
  }
}

let forward = 0;
let strafe = 0;

function readInput() {
  forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
}

/** The title card's slow orbit above the floor of the hollow, the sleeping Heart off to one side. */
function titleCamera(time) {
  const mid = WORLD / 2;
  const angle = time * 0.07;
  const radius = 26;
  const eye = [mid + Math.cos(angle) * radius, mid - 12 + Math.sin(time * 0.23) * 2, mid + Math.sin(angle) * radius];
  const dx = mid + 6 - eye[0];
  const dy = mid - 22 - eye[1];
  const dz = mid + 6 - eye[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return { eye, fwd: [dx / len, dy / len, dz / len], up: [0, 1, 0] };
}

let last = performance.now();
let accumulator = 0;
let clock = 0;
let previousMode = run.state.mode;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  clock += elapsed;
  readInput();

  const mode = run.state.mode;
  if (mode !== previousMode) {
    if (mode === MODE_TITLE) hud.show('title');
    else if (mode === MODE_PLAY || mode === MODE_PAUSED) hud.show('play');
    else hud.show(mode === MODE_WON ? 'won' : 'lost');
    previousMode = mode;
  }

  if (mode === MODE_PLAY) {
    accumulator += elapsed;
    let steps = 0;
    const look = { dx: mouse.dx, dy: mouse.dy };
    mouse.dx = 0;
    mouse.dy = 0;
    while (accumulator >= STEP && steps < 5) {
      const input = {
        forward,
        strafe,
        jump: keys.has('Space'),
        mine: mouse.mine,
        place: mouse.place,
        interact: mouse.interact,
        slot: pendingSlot,
        look,
      };
      const ev = run.step(STEP, input);
      pendingSlot = -1;
      mouse.place = false;
      mouse.interact = false;
      look.dx = 0;
      look.dy = 0;
      handleEvents(ev);
      accumulator -= STEP;
      steps += 1;
      if (run.state.mode !== MODE_PLAY) {
        accumulator = 0;
        break;
      }
    }
    if (steps >= 5) accumulator = 0;
    flushDirty();
    fx.update(elapsed);
  } else {
    mouse.dx = 0;
    mouse.dy = 0;
    fx.update(elapsed);
  }

  hud.update(run);

  let eye = run.player.eye();
  let fwd = run.player.fwd;
  let up = run.player.up;
  if (mode === MODE_TITLE) {
    const cam = titleCamera(clock);
    eye = cam.eye;
    fwd = cam.fwd;
    up = cam.up;
  }
  if (run.state.shake > 0.01) {
    const amount = run.state.shake * 0.06;
    eye = [eye[0] + (Math.random() - 0.5) * amount, eye[1] + (Math.random() - 0.5) * amount, eye[2] + (Math.random() - 0.5) * amount];
  }
  renderer.draw(eye, fwd, up, mode === MODE_PLAY ? run.target : null, 0.4 + Math.sin(clock * 5) * 0.15);
  fx.draw();
}

// ---- start ----

if (shot) {
  stageShot(shot, run, shotView);
  uploadAll();
  hud.show(run.state.mode === MODE_TITLE ? 'title' : run.state.mode === MODE_PLAY ? 'play' : run.state.mode === MODE_WON ? 'won' : 'lost');
  if (run.state.mode === MODE_WON || run.state.mode === MODE_LOST) hud.showEnd(run.state.mode === MODE_WON, run.state, best);
  hud.update(run);
  let painted = 0;
  function paintShot() {
    const cam = run.state.mode === MODE_TITLE ? titleCamera(2.2) : null;
    const eye = cam ? cam.eye : run.player.eye();
    const fwd = cam ? cam.fwd : run.player.fwd;
    const up = cam ? cam.up : run.player.up;
    renderer.draw(eye, fwd, up, run.state.mode === MODE_PLAY ? run.target : null, 0.5);
    fx.draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
} else {
  uploadAll();
  hud.show('title');
  requestAnimationFrame(frame);
}

window.__turnstone = { run, world, renderer, seed };
