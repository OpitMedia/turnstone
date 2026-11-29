// The rules of a run: the hollow, the lamplighter, the lantern's fuel, the eight Cinders, the
// Heart, and how a run ends. One step advances the turn clock, the body, the gravel, the mining
// and the fuel, and returns the handful of events the view and the sound should answer.
import { CINDERS, FUEL, HOTBAR, PLAYER } from './config.js';
import { AIR, BLOCKS, CINDER, GRAVEL, HEART, HEART_LIT, SOIL } from './blocks.js';
import { generateHollow } from './worldgen.js';
import { createPlayer } from './player.js';
import { createSpin } from './spin.js';
import { createAvalanches } from './avalanche.js';
import { createLight } from './light.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

/** What the run is worth: cinders first, then the light still burning, then the work done. */
export function scoreOf(state) {
  return (
    state.cinders * 250 +
    state.mined * 3 +
    state.turns * 60 +
    Math.floor(state.fuel) * 4 +
    (state.mode === MODE_WON ? 1200 : 0)
  );
}

export function createRun(world, random) {
  const player = createPlayer(world);
  const spin = createSpin();
  const avalanches = createAvalanches(world);
  const light = createLight(world);

  const state = {
    mode: MODE_TITLE,
    time: 0,
    fuel: FUEL.start,
    cinders: 0,
    mined: 0,
    placed: 0,
    turns: 0,
    slot: 0,
    satchel: {},
    banner: '',
    bannerLeft: 0,
    message: '',
    messageLeft: 0,
    heartLit: false,
    shake: 0,
    hurt: 0,
    grace: 0,
    score: 0,
    best: 0,
    cinderSpots: [],
    heart: { x: 40, y: 40, z: 40 },
  };

  let target = null;
  let breakProgress = 0;
  let breakCell = null;

  function reset() {
    const generated = generateHollow(world, random);
    state.cinderSpots = generated.cinders.map((c) => ({ ...c, taken: false }));
    state.heart = generated.heart;
    state.mode = MODE_TITLE;
    state.time = 0;
    state.fuel = FUEL.start;
    state.cinders = 0;
    state.mined = 0;
    state.placed = 0;
    state.turns = 0;
    state.slot = 0;
    state.satchel = { 7: 26, 2: 10 };
    state.banner = '';
    state.bannerLeft = 0;
    state.message = '';
    state.messageLeft = 0;
    state.heartLit = false;
    state.shake = 0;
    state.hurt = 0;
    state.grace = 0;
    state.score = 0;
    breakProgress = 0;
    breakCell = null;
    target = null;
    spin.reset();
    avalanches.refresh();
    light.bakeAll();
    player.setView([0, 0, -1], spin.up());
    player.spawn(generated.spawn);
    return generated;
  }

  function start() {
    reset();
    state.mode = MODE_PLAY;
    state.banner = 'FIND THE EIGHT CINDERS';
    state.bannerLeft = 3.6;
  }

  function say(text, seconds = 2.4) {
    state.message = text;
    state.messageLeft = seconds;
  }

  function announce(text, seconds = 3) {
    state.banner = text;
    state.bannerLeft = seconds;
  }

  function carried(id) {
    return state.satchel[id] ?? 0;
  }

  function addCarried(id, amount = 1) {
    if (id === AIR) return;
    state.satchel[id] = carried(id) + amount;
  }

  function lose() {
    if (state.mode !== MODE_PLAY) return;
    state.mode = MODE_LOST;
    state.fuel = 0;
    state.score = scoreOf(state);
    state.best = Math.max(state.best, state.score);
    state.banner = 'THE LANTERN DIED';
    state.bannerLeft = 999;
  }

  function hurt(amount, reason) {
    state.fuel -= amount;
    state.hurt = 0.5;
    state.shake = Math.min(1.3, state.shake + 0.55);
    if (reason) say(reason, 1.6);
    if (state.fuel <= 0) lose();
  }

  function collectCinder(cell) {
    state.cinders += 1;
    state.fuel = Math.min(FUEL.max, state.fuel + FUEL.cinder);
    const spot = state.cinderSpots.find((c) => c.x === cell.x && c.y === cell.y && c.z === cell.z);
    if (spot) spot.taken = true;
    light.bakeAll();
    world.markAllDirty();
    if (state.cinders >= CINDERS) {
      state.heartLit = true;
      world.set(state.heart.x, state.heart.y, state.heart.z, HEART_LIT);
      light.bakeAll();
      announce('THE HEART IS AWAKE — REACH IT', 4.4);
      say('A golden column opens at the centre of the hollow', 4);
    } else {
      announce(`CINDER ${state.cinders} OF ${CINDERS}`, 2.2);
      say(`The lantern drinks it: +${FUEL.cinder} light`, 2.2);
    }
  }

  function finishBreak(cell) {
    const block = BLOCKS[world.get(cell.x, cell.y, cell.z)];
    if (!block.solid || block.hard) return null;
    world.set(cell.x, cell.y, cell.z, AIR);
    avalanches.track(cell.x, cell.y, cell.z, AIR);
    state.mined += 1;
    if (block.id === CINDER) collectCinder(cell);
    else addCarried(block.id === SOIL ? SOIL : block.drop, 1);
    return { x: cell.x, y: cell.y, z: cell.z, id: block.id };
  }

  function placeBlock(cell) {
    const id = HOTBAR[state.slot];
    if (carried(id) <= 0) {
      say('None carried: mine some first', 1.8);
      return null;
    }
    const { x, y, z } = cell.place;
    if (!world.inside(x, y, z) || world.get(x, y, z) !== AIR) return null;
    if (player.occupies(x, y, z)) return null;
    world.set(x, y, z, id);
    avalanches.track(x, y, z, id);
    state.satchel[id] = carried(id) - 1;
    state.placed += 1;
    return { x, y, z, id };
  }

  function heartDistance() {
    const p = player.pos;
    return Math.hypot(p[0] - state.heart.x - 0.5, p[1] - state.heart.y - 0.5, p[2] - state.heart.z - 0.5);
  }

  function touchHeart() {
    if (state.mode !== MODE_PLAY) return false;
    if (!state.heartLit) {
      say('The Heart is cold: it wants all eight cinders', 2.6);
      return false;
    }
    if (heartDistance() > 4.5) {
      say('Too far from the Heart', 1.8);
      return false;
    }
    state.mode = MODE_WON;
    state.score = scoreOf(state);
    state.best = Math.max(state.best, state.score);
    return true;
  }

  function nearestCinder() {
    let best = null;
    let bestDist = Infinity;
    for (const spot of state.cinderSpots) {
      if (spot.taken) continue;
      const d = Math.hypot(spot.x + 0.5 - player.pos[0], spot.y + 0.5 - player.pos[1], spot.z + 0.5 - player.pos[2]);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    return best ? { ...best, distance: bestDist } : null;
  }

  /**
   * One step of play. `input` holds the held direction, the held mine button, the one-shot place
   * and interact presses, the mouse delta and the hotbar pick.
   */
  function step(dt, input) {
    const ev = {};
    if (state.mode !== MODE_PLAY) return ev;
    if (state.bannerLeft > 0) state.bannerLeft -= dt;
    if (state.messageLeft > 0) state.messageLeft -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
    if (state.hurt > 0) state.hurt = Math.max(0, state.hurt - dt * 2.8);
    if (state.grace > 0) state.grace = Math.max(0, state.grace - dt);

    state.time += dt;
    if (input.look && (input.look.dx !== 0 || input.look.dy !== 0)) player.look(input.look.dx, input.look.dy);
    if (input.slot >= 0) state.slot = input.slot;

    const turn = spin.step(dt, { fwd: player.fwd, up: player.up }, true);
    if (turn.warn) {
      announce('THE HOLLOW IS ABOUT TO TURN', 2.4);
      ev.warn = true;
    }
    if (turn.turned) {
      state.turns = spin.turns;
      player.unstick(spin.up());
      avalanches.kick();
      state.shake = 1.15;
      // A quarter turn can drop you thirty blocks: the landing from the turn itself is free.
      state.grace = 4.5;
      announce('THE WORLD TURNS', 2.2);
      ev.turn = true;
    }

    // Walk: the camera's forward flattened onto the plane of the current floor.
    const up = spin.up();
    const dot = player.fwd[0] * up[0] + player.fwd[1] * up[1] + player.fwd[2] * up[2];
    const flat = [player.fwd[0] - up[0] * dot, player.fwd[1] - up[1] * dot, player.fwd[2] - up[2] * dot];
    const flen = Math.hypot(flat[0], flat[1], flat[2]) || 1;
    flat[0] /= flen;
    flat[1] /= flen;
    flat[2] /= flen;
    const right = [
      player.fwd[1] * up[2] - player.fwd[2] * up[1],
      player.fwd[2] * up[0] - player.fwd[0] * up[2],
      player.fwd[0] * up[1] - player.fwd[1] * up[0],
    ];
    const rlen = Math.hypot(right[0], right[1], right[2]) || 1;
    right[0] /= rlen;
    right[1] /= rlen;
    right[2] /= rlen;
    const wish = [
      flat[0] * input.forward + right[0] * input.strafe,
      flat[1] * input.forward + right[1] * input.strafe,
      flat[2] * input.forward + right[2] * input.strafe,
    ];
    const wlen = Math.hypot(wish[0], wish[1], wish[2]);
    if (wlen > 1) {
      wish[0] /= wlen;
      wish[1] /= wlen;
      wish[2] /= wlen;
    }

    const eye = player.eye();
    const impact = player.step(dt, wish, input.jump, up);
    if (impact > PLAYER.fallSafe && state.grace <= 0) {
      hurt(Math.min(26, (impact - PLAYER.fallSafe) * 1.6), 'A hard landing');
    }

    avalanches.step(dt, up, (x, y, z) => {
      if (!player.occupies(x, y, z)) return false;
      addCarried(GRAVEL, 1);
      hurt(FUEL.crunch, 'Crushed by gravel');
      ev.crush = true;
      return true;
    });

    state.fuel -= FUEL.drain * dt;
    if (state.fuel <= 0) {
      lose();
      ev.lost = true;
      return ev;
    }

    // Aiming and mining.
    target = world.raycast(eye, player.fwd, PLAYER.reach);
    if (input.mine && target) {
      const block = BLOCKS[target.id];
      if (block.hard) {
        say('Voidstone: nothing bites it', 1.2);
      } else if (block.solid) {
        if (!breakCell || breakCell.x !== target.x || breakCell.y !== target.y || breakCell.z !== target.z) {
          breakCell = { x: target.x, y: target.y, z: target.z };
          breakProgress = 0;
        }
        breakProgress += dt / Math.max(0.06, block.breakTime);
        if (breakProgress >= 1) {
          const broke = finishBreak(target);
          breakProgress = 0;
          breakCell = null;
          if (broke) ev.broke = broke;
        }
      }
    } else if (!input.mine) {
      breakProgress = 0;
      breakCell = null;
    }

    if (input.place && target && target.place) {
      const placed = placeBlock(target);
      if (placed) ev.placed = placed;
    }
    if (input.interact && state.heartLit && heartDistance() < 5) {
      if (touchHeart()) ev.won = true;
    }
    if (state.heartLit && heartDistance() < 2.6) {
      if (touchHeart()) ev.won = true;
    }
    if (ev.crush) ev.crushed = true;
    return ev;
  }

  function refreshFromState() {
    if (state.heartLit) world.set(state.heart.x, state.heart.y, state.heart.z, HEART_LIT);
  }

  return {
    world,
    player,
    spin,
    avalanches,
    light,
    state,
    reset,
    start,
    step,
    touchHeart,
    carried,
    nearestCinder,
    heartDistance,
    refreshFromState,
    get target() {
      return target;
    },
    get breakProgress() {
      return breakProgress;
    },
    /** Used by the screenshot scenes to stage a scene with the game's own rules. */
    dig(cell) {
      return finishBreak(cell);
    },
    put(x, y, z, id) {
      world.set(x, y, z, id);
      avalanches.track(x, y, z, id);
    },
    setFuel(value) {
      state.fuel = value;
    },
  };
}
