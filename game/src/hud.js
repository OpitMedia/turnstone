// The HUD: the lantern's fuel, the cinder count, the score, the turn clock, the compass to the
// nearest cinder (and to the Heart once it wakes), the hotbar drawn with the game's own atlas
// tiles, the aim reticle and its break ring, and the title, pause, win and lost cards.
import { CINDERS, HOTBAR, TURN_SECONDS } from './config.js';
import { BLOCKS } from './blocks.js';
import { scoreOf } from './game.js';

const $ = (id) => document.getElementById(id);

export function createHud(atlasCanvas) {
  const el = {
    hud: $('hud'),
    fuelFill: $('fuel-fill'),
    fuelNum: $('fuel-num'),
    cinderPips: $('cinder-pips'),
    cinderNum: $('cinder-num'),
    score: $('score'),
    turnFill: $('turn-fill'),
    turnNum: $('turn-num'),
    turnLabel: $('turn-label'),
    turns: $('turns'),
    compassArrow: $('compass-arrow'),
    compassDist: $('compass-dist'),
    compassLabel: $('compass-label'),
    compass: $('compass'),
    reticle: $('reticle'),
    breakRing: $('break-ring'),
    banner: $('banner'),
    prompt: $('prompt'),
    hotbar: $('hotbar'),
    title: $('title'),
    end: $('end'),
    endTitle: $('end-title'),
    endBody: $('end-body'),
    endScore: $('end-score'),
    endBest: $('end-best'),
    startBtn: $('start-btn'),
    againBtn: $('again-btn'),
    lookHint: $('look-hint'),
  };

  const atlasUrl = atlasCanvas.toDataURL('image/png');
  const slots = [];
  for (let i = 0; i < HOTBAR.length; i += 1) {
    const id = HOTBAR[i];
    const slot = document.createElement('div');
    slot.className = 'slot';
    const icon = document.createElement('div');
    icon.className = 'icon';
    const tile = BLOCKS[id].tile;
    const col = tile % 8;
    const row = Math.floor(tile / 8);
    icon.style.backgroundImage = `url(${atlasUrl})`;
    icon.style.backgroundPosition = `${(-col * 100) / 7}% ${(-row * 100) / 7}%`;
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(i + 1);
    const count = document.createElement('span');
    count.className = 'count';
    slot.append(icon, key, count);
    el.hotbar.append(slot);
    slots.push({ slot, count });
  }

  const pips = [];
  for (let i = 0; i < CINDERS; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    el.cinderPips.append(pip);
    pips.push(pip);
  }

  const cache = { fuel: -1, cinders: -1, score: -1, turn: -1, slot: -1, prompt: '', banner: '', compass: '' };

  function show(screen) {
    el.hud.classList.toggle('hidden', screen !== 'play' && screen !== 'locked');
    el.title.classList.toggle('shown', screen === 'title');
    el.end.classList.toggle('shown', screen === 'won' || screen === 'lost');
    el.lookHint.classList.toggle('hidden', screen !== 'locked');
  }

  /** Paint one frame of HUD state from the run. */
  function update(run) {
    const { state, player, spin } = run;
    const fuelPct = Math.max(0, Math.min(100, (state.fuel / 100) * 100));
    if (Math.abs(fuelPct - cache.fuel) > 0.4) {
      el.fuelFill.style.width = `${fuelPct.toFixed(1)}%`;
      el.fuelFill.classList.toggle('low', state.fuel < 26);
      el.fuelNum.textContent = String(Math.max(0, Math.ceil(state.fuel)));
      cache.fuel = fuelPct;
    }
    if (state.cinders !== cache.cinders) {
      pips.forEach((pip, i) => pip.classList.toggle('lit', i < state.cinders));
      el.cinderNum.textContent = `${state.cinders}/${CINDERS}`;
      cache.cinders = state.cinders;
    }
    const score = scoreOf(state);
    if (score !== cache.score) {
      el.score.textContent = score.toLocaleString('en-US');
      cache.score = score;
    }
    const left = spin.remaining();
    const turnPct = Math.max(0, Math.min(1, left / TURN_SECONDS));
    el.turnFill.style.width = `${(turnPct * 100).toFixed(1)}%`;
    el.turnFill.classList.toggle('soon', left < 6);
    const turnText = left < 0.5 ? 'TURNING' : `${Math.ceil(left)}s`;
    if (turnText !== cache.turn) {
      el.turnNum.textContent = turnText;
      el.turnLabel.textContent = left < 6 ? 'TURN IN' : 'NEXT TURN';
      cache.turn = turnText;
    }
    if (spin.turns !== Number(el.turns.textContent)) el.turns.textContent = String(spin.turns);

    // Slot selection and counts.
    const sel = state.slot;
    if (sel !== cache.slot) {
      slots.forEach((s, i) => s.slot.classList.toggle('active', i === sel));
      cache.slot = sel;
    }
    slots.forEach((s, i) => {
      const n = run.carried(HOTBAR[i]);
      s.count.textContent = n > 0 ? String(n) : '—';
      s.slot.classList.toggle('empty', n <= 0);
    });

    // Compass: nearest cinder, then the Heart once it is awake.
    let bearing = null;
    let label = '';
    let dist = 0;
    if (state.heartLit) {
      const dx = state.heart.x + 0.5 - player.pos[0];
      const dy = state.heart.y + 0.5 - player.pos[1];
      const dz = state.heart.z + 0.5 - player.pos[2];
      bearing = [dx, dy, dz];
      label = 'HEART';
      dist = Math.hypot(dx, dy, dz);
    } else {
      const spot = run.nearestCinder();
      if (spot) {
        bearing = [spot.x + 0.5 - player.pos[0], spot.y + 0.5 - player.pos[1], spot.z + 0.5 - player.pos[2]];
        label = 'CINDER';
        dist = spot.distance;
      }
    }
    if (bearing) {
      const up = player.gUp;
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
      const angle = Math.atan2(
        bearing[0] * right[0] + bearing[1] * right[1] + bearing[2] * right[2],
        bearing[0] * flat[0] + bearing[1] * flat[1] + bearing[2] * flat[2],
      );
      el.compassArrow.style.transform = `rotate(${angle}rad)`;
      const text = `${label} ${Math.round(dist)}m`;
      if (text !== cache.compass) {
        el.compassDist.textContent = `${Math.round(dist)}m`;
        el.compassLabel.textContent = label;
        cache.compass = text;
      }
      el.compass.classList.remove('hidden');
    } else {
      el.compass.classList.add('hidden');
    }

    // Break progress under the reticle.
    const progress = run.breakProgress;
    el.breakRing.style.transform = `scaleX(${Math.max(0, Math.min(1, progress))})`;
    el.reticle.classList.toggle('breaking', progress > 0);

    // One-shot prompts.
    let prompt = '';
    if (state.heartLit && run.heartDistance() < 4.5) prompt = 'E — WAKE THE HEART';
    else if (run.target && BLOCKS[run.target.id] && !BLOCKS[run.target.id].hard) prompt = 'HOLD LEFT CLICK — MINE';
    if (prompt !== cache.prompt) {
      el.prompt.textContent = prompt;
      el.prompt.classList.toggle('shown', prompt !== '');
      cache.prompt = prompt;
    }
    const banner = state.bannerLeft > 0 ? state.banner : '';
    if (banner !== cache.banner) {
      el.banner.textContent = banner;
      el.banner.classList.toggle('shown', banner !== '');
      cache.banner = banner;
    }
  }

  function showEnd(won, state, best) {
    el.end.classList.toggle('won', won);
    el.endTitle.textContent = won ? 'THE HEART IS AWAKE' : 'THE LANTERN DIED';
    el.endBody.textContent = won
      ? `${state.cinders} cinders carried, ${state.mined} blocks mined, ${state.placed} placed, ${state.turns} turns survived.`
      : `The dark closed in after ${state.turns} turns, with ${state.cinders} of ${CINDERS} cinders found.`;
    el.endScore.textContent = state.score.toLocaleString('en-US');
    el.endBest.textContent = best > 0 ? `best ${best.toLocaleString('en-US')}` : '';
  }

  return { el, update, show, showEnd };
}
