// Petal Grand Prix — browser shell: keyboard and mouse input, the fixed-step
// race loop, sound cues from simulation events, and deterministic ?shot=
// scenes the screenshots are taken from. The simulation itself is race.js.

import { createRace, startCountdown, stepRace, updatePlaces, aiInput } from './race.js';
import { pointAt, wrapIndex } from './track.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');
const state = createRace(seed);
const audio = createAudio();
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
let paused = false;
let zoomOut = 1;
let camOffsetX = 0;

const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  audio.unlock();
  if (e.code === 'Enter') advance();
  if (e.code === 'KeyP' && (state.phase === 'racing' || state.phase === 'countdown')) paused = !paused;
  if (e.code === 'KeyR' && state.phase !== 'title') { paused = false; startCountdown(state); }
  if (e.code === 'KeyM') status.textContent = audio.toggleMute() ? 'Sound off' : 'Sound on';
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => { audio.unlock(); advance(); });

function advance() {
  if (state.phase === 'title' || state.phase === 'finished') {
    paused = false;
    startCountdown(state);
    status.textContent = 'Countdown: get ready to race';
  }
}

function playerInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0,
    brake: keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0,
    useItem: keys.has('KeyE') || keys.has('Space'),
  };
}

function drainEvents() {
  for (const ev of state.events.splice(0)) {
    if (ev.type === 'beep') audio.beep(false);
    else if (ev.type === 'go') { audio.beep(true); status.textContent = 'Go! Race to the finish'; }
    else if (ev.type === 'item') { audio.item(); status.textContent = `Picked up ${ev.kind}`; }
    else if (ev.type === 'use') audio.use(ev.kind);
    else if (ev.type === 'pad') audio.pad();
    else if (ev.type === 'spin') { audio.spin(); status.textContent = 'You slipped on a peel'; }
    else if (ev.type === 'shieldblock') status.textContent = 'Shield blocked the peel';
    else if (ev.type === 'lap') { audio.lap(ev.lap === 3); status.textContent = `Lap ${ev.lap}`; }
    else if (ev.type === 'results') {
      audio.finish(ev.place === 1);
      status.textContent = ev.place === 1 ? 'You won the Grand Prix' : `Finished in place ${ev.place}`;
    }
  }
}

// --- deterministic screenshot scenes -------------------------------------
function placeKart(kart, frac, lateral, lap, speed) {
  const n = state.track.samples.length;
  const idx = state.track.startIndex + Math.floor(n * frac);
  const p = pointAt(state.track, idx, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.index = wrapIndex(state.track, idx);
  kart.lateral = lateral;
  kart.lap = lap;
  kart.checkpoint = frac > 0.42 && frac < 0.95;
  kart.progress = (lap - 1) * n + Math.floor(n * frac);
  kart.speed = speed;
  kart.finished = false;
}

function setupShot(name) {
  const player = state.karts[state.playerIndex];
  const rivals = state.karts.filter((k) => !k.isPlayer);
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.35;
    zoomOut = 0.8;
    camOffsetX = 200;
  } else if (name === 'items') {
    state.phase = 'racing';
    state.time = 31.4;
    placeKart(player, 0.190, -18, 2, 430);
    player.item = 'turbo';
    player.bestLap = 20.6;
    placeKart(rivals[0], 0.200, 38, 2, 425);
    placeKart(rivals[1], 0.195, -58, 2, 418);
    placeKart(rivals[2], 0.182, 55, 2, 410);
    placeKart(rivals[3], 0.174, -30, 2, 405);
    placeKart(rivals[4], 0.207, -8, 2, 428);
    placeKart(rivals[5], 0.164, 20, 2, 398);
    placeKart(rivals[6], 0.156, -48, 2, 392);
    updatePlaces(state);
  } else if (name === 'race') {
    state.phase = 'racing';
    state.time = 52.8;
    placeKart(player, 0.536, 26, 3, 560);
    player.boost = 1.2;
    player.item = 'shield';
    player.bestLap = 19.9;
    state.banner = 'FINAL LAP!';
    state.bannerTimer = 2;
    placeKart(rivals[0], 0.544, -34, 3, 438);
    placeKart(rivals[1], 0.529, -52, 3, 430);
    placeKart(rivals[2], 0.524, 48, 3, 422);
    placeKart(rivals[3], 0.516, -12, 3, 414);
    placeKart(rivals[4], 0.508, 40, 3, 408);
    placeKart(rivals[5], 0.500, -44, 3, 400);
    placeKart(rivals[6], 0.491, 8, 3, 394);
    const peelAt = pointAt(state.track, state.track.startIndex + Math.floor(state.track.samples.length * 0.556), 18);
    state.peels = [{ x: peelAt.x, y: peelAt.y, owner: rivals[0].racer, age: 3 }];
    updatePlaces(state);
  } else if (name === 'win') {
    state.phase = 'finished';
    state.time = 66.2;
    placeKart(player, 0.004, -10, 3, 300);
    player.boost = 0.8;
    player.finished = true;
    player.finishTime = 66.2;
    player.bestLap = 19.6;
    const times = [67.9, 69.4, 70.8, 72.1, 73.9, 75.6, 77.8];
    rivals.forEach((kart, i) => {
      placeKart(kart, 0.985 - i * 0.012, i % 2 ? 40 : -42, 3, 380);
      kart.finished = true;
      kart.finishTime = times[i];
    });
    updatePlaces(state);
    zoomOut = 0.88;
    camOffsetX = 300;
  }
  state.events.length = 0;
}

if (shot) setupShot(shot);

// --- main loop ------------------------------------------------------------
let last = performance.now();
let acc = 0;
const STEP = 1 / 120;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && !shot) {
    acc += dt;
    const input = playerInput();
    while (acc >= STEP) {
      stepRace(state, input, STEP);
      acc -= STEP;
      input.useItem = false;
    }
    drainEvents();
    const player = state.karts[state.playerIndex];
    audio.engine(Math.abs(player.speed) / 640, state.phase === 'racing');
  }
  render(ctx, state, now / 1000, { paused, zoomOut, offsetX: camOffsetX });
}
requestAnimationFrame(frame);

// Hooks for the automated playtest (also handy in devtools).
window.__petal = { state, startCountdown, stepRace, aiInput, playerInput };
