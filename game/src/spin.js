// THE TWIST, kept in one file: every TURN_SECONDS the hollow tips a quarter turn around the same
// world axis. Gravity follows the new down at once, the camera frame rolls with it over the
// animation, loose gravel starts to pour, and every landmark the player learned moves from floor
// to wall to ceiling to wall again.
import { TURN_ANIM, TURN_SECONDS, TURN_WARN } from './config.js';
import { rotateAround } from './player.js';

/** The four ups the world cycles through, tipping around the world's X axis. */
export const UPS = [
  [0, 1, 0],
  [0, 0, 1],
  [0, -1, 0],
  [0, 0, -1],
];

const AXIS = [1, 0, 0];
const QUARTER = Math.PI / 2;

export function createSpin() {
  let index = 0;
  let sinceTurn = 0;
  let rolling = 0;
  let applied = 0;
  let warned = false;
  let turns = 0;

  /** Seconds until the next quarter turn. */
  const remaining = () => Math.max(0, TURN_SECONDS - sinceTurn);

  /** The unit vector gravity currently pulls along (the opposite is down). */
  const up = () => UPS[index];

  /**
   * Advance the clock. `view` is the camera frame {fwd, up} to roll; returns an event describing
   * what happened this step so the run can start avalanches, play sounds and shake the screen.
   */
  function step(dt, view, animate) {
    const event = { turned: false, warn: false, roll: 0, gravityChanged: false };
    if (rolling > 0) {
      const goal = QUARTER;
      const before = applied;
      const rate = QUARTER / TURN_ANIM;
      applied = Math.min(goal, applied + rate * dt);
      const delta = applied - before;
      if (delta > 0) {
        rotateAround(view.fwd, AXIS, delta);
        rotateAround(view.up, AXIS, delta);
        view.fwd.length = 3;
        event.roll = delta;
      }
      if (applied >= goal) {
        // Snap exactly onto the next axis-aligned frame so neither the view nor gravity drifts.
        rolling = 0;
        applied = 0;
        view.up[0] = UPS[index][0];
        view.up[1] = UPS[index][1];
        view.up[2] = UPS[index][2];
      }
      return event;
    }

    if (!animate) return event;
    sinceTurn += dt;
    if (!warned && remaining() <= TURN_WARN) {
      warned = true;
      event.warn = true;
    }
    if (remaining() <= 0) {
      index = (index + 1) % UPS.length;
      turns += 1;
      sinceTurn = 0;
      warned = false;
      rolling = 1e-6;
      applied = 0;
      event.turned = true;
      event.gravityChanged = true;
    }
    return event;
  }

  return {
    step,
    up,
    remaining,
    get turns() { return turns; },
    get rolling() { return rolling > 0; },
    get index() { return index; },
    get progress() { return rolling > 0 ? applied / QUARTER : 0; },
    /** For the staged screenshots: freeze partway through a roll. */
    setIndex(i) {
      index = i % UPS.length;
    },
    reset() {
      index = 0;
      sinceTurn = 0;
      rolling = 0;
      applied = 0;
      warned = false;
      turns = 0;
    },
    /** Start a turn right now (used by the screenshot scenes and the restart). */
    forceTurn(view, fraction = 0) {
      index = (index + 1) % UPS.length;
      turns += 1;
      sinceTurn = 0;
      warned = false;
      applied = QUARTER * fraction;
      rolling = 1e-6;
      if (fraction > 0) {
        rotateAround(view.fwd, AXIS, applied);
        rotateAround(view.up, AXIS, applied);
      }
      view.up[0] = UPS[index][0];
      view.up[1] = UPS[index][1];
      view.up[2] = UPS[index][2];
    },
  };
}
