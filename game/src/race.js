// Petal Grand Prix — race simulation: kart physics, rival AI, items, laps
// and positions. Pure logic with no DOM or canvas, stepped at a fixed rate
// by the browser shell and directly by the Node tests.

import { buildTrack, buildScenery, makeRng, nearestOnTrack, pointAt, wrapIndex, ROAD_HALF } from './track.js';

export const TOTAL_LAPS = 3;
export const KART_RADIUS = 25;

export const RACERS = [
  { name: 'YOU', color: '#ffcf3f', suit: '#e8490f', helmet: '#fff3d6' },
  { name: 'MIO', color: '#ff5d8f', suit: '#8e2a5c', helmet: '#ffe3ee' },
  { name: 'JUN', color: '#37b6ff', suit: '#14509e', helmet: '#dff3ff' },
  { name: 'PIP', color: '#7ee06b', suit: '#2c7a2e', helmet: '#eaffdf' },
  { name: 'SORA', color: '#b78bff', suit: '#5b3a9e', helmet: '#efe6ff' },
  { name: 'REX', color: '#ff7a45', suit: '#9e3a14', helmet: '#ffe9dd' },
  { name: 'LULU', color: '#2ee6c8', suit: '#0f7a6a', helmet: '#dcfff6' },
  { name: 'BRAM', color: '#f2f2f2', suit: '#444c5c', helmet: '#ffffff' },
];

const ITEM_KINDS = ['turbo', 'peel', 'shield'];
export const ITEM_LABEL = { turbo: 'TURBO', peel: 'PEEL', shield: 'SHIELD' };

export function createRace(seed = 7) {
  const rng = makeRng(seed);
  const track = buildTrack();
  const state = {
    seed, rng, track,
    scenery: buildScenery(track, makeRng(seed * 31 + 5)),
    phase: 'title', // title | countdown | racing | finished
    countdown: 0, time: 0, banner: '', bannerTimer: 0,
    karts: [], boxes: [], pads: [], peels: [], events: [],
    playerIndex: 0,
  };
  placeItemBoxes(state);
  placeBoostPads(state);
  resetGrid(state);
  return state;
}

function placeItemBoxes(state) {
  const { track } = state;
  const rowsAt = [0.06, 0.22, 0.38, 0.55, 0.72, 0.88];
  state.boxes = [];
  for (const f of rowsAt) {
    const idx = track.startIndex + Math.floor(track.samples.length * f);
    for (const lateral of [-52, 0, 52]) {
      const p = pointAt(track, idx, lateral);
      state.boxes.push({ x: p.x, y: p.y, index: wrapIndex(track, idx), lateral, timer: 0, spin: state.rng() * 6.28 });
    }
  }
}

function placeBoostPads(state) {
  const { track } = state;
  state.pads = [0.14, 0.46, 0.64, 0.80].map((f) => {
    const idx = track.startIndex + Math.floor(track.samples.length * f);
    const p = pointAt(track, idx, 0);
    return { x: p.x, y: p.y, angle: p.angle, index: wrapIndex(track, idx) };
  });
}

// Eight karts in two columns behind the start line; the player starts sixth
// so there is a pack to chase and a race to win.
export function resetGrid(state) {
  const { track } = state;
  const gridOrder = [1, 2, 3, 4, 5, 0, 6, 7]; // racer index per grid slot
  state.karts = gridOrder.map((racer, slot) => {
    const row = Math.floor(slot / 2), col = slot % 2;
    const idx = track.startIndex - 16 - row * 17;
    const lateral = col === 0 ? -44 : 44;
    const p = pointAt(track, idx, lateral);
    const isPlayer = racer === 0;
    return {
      racer, ...RACERS[racer], isPlayer,
      x: p.x, y: p.y, angle: p.angle, speed: 0, steerVis: 0,
      index: wrapIndex(track, idx), lateral, lap: 1, progress: -row * 17 - 16,
      checkpoint: false, finished: false, finishTime: 0, place: slot + 1,
      item: null, itemTimer: 0, boost: 0, spin: 0, shield: 0, offroad: false,
      skill: isPlayer ? 1 : 0.9 + state.rng() * 0.085,
      aiOffset: lateral, aiOffsetTarget: lateral, aiThink: state.rng() * 2,
      bestLap: 0, lapStart: 0, lastLap: 0,
    };
  });
  state.playerIndex = state.karts.findIndex((k) => k.isPlayer);
  state.peels = [];
  for (const b of state.boxes) b.timer = 0;
  state.time = 0;
  updatePlaces(state);
}

export function startCountdown(state) {
  resetGrid(state);
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.banner = '';
  state.events.push({ type: 'countdown' });
}

const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

// Steering input a rival (or the test autopilot) would give: aim at a point
// up the racing line, brake for sharp heading errors.
export function aiInput(state, kart) {
  const { track } = state;
  const look = 26 + Math.abs(kart.speed) * 0.11;
  const target = pointAt(track, kart.index + look, kart.aiOffset);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleDiff(want, kart.angle);
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle: Math.abs(diff) > 1.15 && kart.speed > 240 ? 0 : 1,
    brake: Math.abs(diff) > 1.35 && kart.speed > 300 ? 1 : 0,
    useItem: false,
  };
}

function thinkAi(state, kart, dt) {
  kart.aiThink -= dt;
  if (kart.aiThink <= 0) {
    kart.aiThink = 1.2 + state.rng() * 2.2;
    kart.aiOffsetTarget = (state.rng() * 2 - 1) * (ROAD_HALF - 34);
    if (kart.item && state.rng() < 0.85) useItem(state, kart);
  }
  kart.aiOffset += (kart.aiOffsetTarget - kart.aiOffset) * Math.min(1, dt * 0.7);
}

export function grantItem(state, kart) {
  // Racers further back draw stronger help: turbo is likelier in last place.
  const back = (kart.place - 1) / Math.max(1, state.karts.length - 1);
  const roll = state.rng();
  kart.item = roll < 0.34 + back * 0.3 ? 'turbo' : roll < 0.72 ? 'shield' : 'peel';
  kart.itemTimer = 0;
  if (kart.isPlayer) state.events.push({ type: 'item', kind: kart.item });
}

export function useItem(state, kart) {
  if (!kart.item || kart.spin > 0) return;
  const kind = kart.item;
  kart.item = null;
  if (kind === 'turbo') kart.boost = Math.max(kart.boost, 1.7);
  if (kind === 'shield') kart.shield = 5;
  if (kind === 'peel') {
    state.peels.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      owner: kart.racer, age: 0,
    });
  }
  if (kart.isPlayer) state.events.push({ type: 'use', kind });
}

function stepKart(state, kart, input, dt) {
  const player = state.karts[state.playerIndex];
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 9;
    kart.speed *= Math.max(0, 1 - dt * 3.2);
  } else {
    const baseTop = kart.isPlayer ? 452 : 438 * kart.skill;
    let top = baseTop;
    if (!kart.isPlayer && state.phase === 'racing') {
      const gap = (player.progress - kart.progress) / state.track.samples.length;
      top *= 1 + Math.max(-0.035, Math.min(0.055, gap * 0.09)); // gentle rubber-band
    }
    if (kart.boost > 0) top += 185;
    if (kart.offroad && kart.boost <= 0) top *= 0.46;
    const accel = kart.boost > 0 ? 430 : 300;
    if (input.throttle) kart.speed += accel * dt * (kart.speed < top ? 1 : 0.25);
    if (input.brake) kart.speed -= (kart.speed > 8 ? 460 : 190) * dt;
    kart.speed -= kart.speed * dt * (input.throttle ? 0.32 : 0.85);
    kart.speed = Math.max(-120, Math.min(top + 60, kart.speed));
    if (!input.throttle && !input.brake && Math.abs(kart.speed) < 4) kart.speed = 0;
    const grip = Math.min(1, Math.abs(kart.speed) / 130);
    kart.angle += input.steer * dt * 2.55 * grip * (kart.speed < 0 ? -1 : 1);
    kart.steerVis = input.steer;
  }
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;

  const near = nearestOnTrack(state.track, kart.x, kart.y, kart.index);
  const n = state.track.samples.length;
  let delta = near.index - kart.index;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  kart.progress += delta;
  kart.index = near.index;
  kart.lateral = near.lateral;
  kart.offroad = Math.abs(near.lateral) > ROAD_HALF + 6;

  // Lap counting: halfway checkpoint first, then crossing the start line.
  const rel = ((kart.index - state.track.startIndex) % n + n) % n;
  if (rel > n * 0.42 && rel < n * 0.62) kart.checkpoint = true;
  if (kart.checkpoint && rel < n * 0.08 && state.phase === 'racing' && !kart.finished) {
    kart.checkpoint = false;
    kart.lastLap = state.time - kart.lapStart;
    if (!kart.bestLap || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
    kart.lapStart = state.time;
    if (kart.lap >= TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.time;
      state.events.push({ type: 'finish', racer: kart.racer });
    } else {
      kart.lap += 1;
      if (kart.isPlayer) {
        state.banner = kart.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${kart.lap}`;
        state.bannerTimer = 2.2;
        state.events.push({ type: 'lap', lap: kart.lap });
      }
    }
  }
}

function collideKarts(state) {
  const ks = state.karts;
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = KART_RADIUS * 2;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2), push = (min - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed += (avg - a.speed) * 0.35;
        b.speed += (avg - b.speed) * 0.35;
      }
    }
  }
}

function pickups(state, dt) {
  for (const box of state.boxes) {
    box.spin += dt * 2.4;
    if (box.timer > 0) { box.timer -= dt; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if ((kart.x - box.x) ** 2 + (kart.y - box.y) ** 2 < 38 ** 2) {
        box.timer = 6;
        grantItem(state, kart);
        break;
      }
    }
  }
  for (const pad of state.pads) {
    for (const kart of state.karts) {
      if ((kart.x - pad.x) ** 2 + (kart.y - pad.y) ** 2 < 52 ** 2 && kart.speed > 60) {
        if (kart.boost < 0.9) {
          kart.boost = 1.15;
          if (kart.isPlayer) state.events.push({ type: 'pad' });
        }
      }
    }
  }
  for (const peel of state.peels) peel.age += dt;
  state.peels = state.peels.filter((peel) => {
    if (peel.age > 25) return false;
    for (const kart of state.karts) {
      if (peel.age < 0.6 && kart.racer === peel.owner) continue;
      if ((kart.x - peel.x) ** 2 + (kart.y - peel.y) ** 2 < 30 ** 2) {
        if (kart.shield > 0) {
          kart.shield = 0;
          if (kart.isPlayer) state.events.push({ type: 'shieldblock' });
        } else if (kart.spin <= 0) {
          kart.spin = 1.15;
          if (kart.isPlayer) state.events.push({ type: 'spin' });
        }
        return false;
      }
    }
    return true;
  });
}

export function updatePlaces(state) {
  const order = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.place = i + 1; });
  return order;
}

// One fixed step. playerInput: {steer, throttle, brake, useItem}.
export function stepRace(state, playerInput, dt) {
  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after >= 0) state.events.push({ type: 'beep', n: after });
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.time = 0;
      for (const k of state.karts) k.lapStart = 0;
      state.banner = 'GO!';
      state.bannerTimer = 1.1;
      state.events.push({ type: 'go' });
    }
    return;
  }
  if (state.phase !== 'racing') return;
  state.time += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  for (const kart of state.karts) {
    let input;
    if (kart.finished) {
      input = aiInput(state, kart); // victory lap cruise
      input.throttle = kart.speed > 260 ? 0 : 1;
    } else if (kart.isPlayer) {
      input = playerInput;
      if (input.useItem) useItem(state, kart);
    } else {
      thinkAi(state, kart, dt);
      input = aiInput(state, kart);
    }
    stepKart(state, kart, input, dt);
  }
  collideKarts(state);
  pickups(state, dt);
  updatePlaces(state);

  const player = state.karts[state.playerIndex];
  if (player.finished && state.phase === 'racing') {
    // Let the rest of the field come home (fast-forward, capped) so the
    // results table shows real finish times.
    let guard = 0;
    while (state.karts.some((k) => !k.finished) && guard++ < 60 * 45) {
      state.time += 1 / 30;
      for (const kart of state.karts) {
        if (!kart.isPlayer && !kart.finished) thinkAi(state, kart, 1 / 30);
        stepKart(state, kart, aiInput(state, kart), 1 / 30);
      }
      collideKarts(state);
      pickups(state, 1 / 30);
    }
    for (const kart of state.karts) {
      if (!kart.finished) { kart.finished = true; kart.finishTime = state.time; }
    }
    updatePlaces(state);
    state.phase = 'finished';
    state.events.push({ type: 'results', place: player.place });
  }
}

export function formatTime(seconds) {
  if (!seconds && seconds !== 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export const ordinal = (n) => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
