// Petal Grand Prix — automated tests over the pure simulation (race.js):
// grid, countdown, driving, items, peels, laps and a full autopilot race
// from the grid to the results table. Run: node tests/kart.test.mjs
import assert from 'node:assert/strict';
import { createRace, startCountdown, stepRace, aiInput, useItem, TOTAL_LAPS } from '../game/src/race.js';
import { pointAt } from '../game/src/track.js';

let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); console.log(`ok - ${name}`); passed++; };
const idle = { steer: 0, throttle: 0, brake: 0, useItem: false };

// Grid: eight karts, player sixth, everyone behind the line.
{
  const s = createRace(7);
  ok('eight karts on the grid', s.karts.length === 8);
  const player = s.karts[s.playerIndex];
  ok('player starts sixth', player.place === 6);
  ok('item crates and boost pads placed', s.boxes.length === 18 && s.pads.length === 4);
  ok('title phase first', s.phase === 'title');
}

// Countdown hands over to racing and the field launches.
{
  const s = createRace(7);
  startCountdown(s);
  for (let i = 0; i < 60 * 5 && s.phase === 'countdown'; i++) stepRace(s, idle, 1 / 60);
  ok('countdown reaches racing', s.phase === 'racing');
  for (let i = 0; i < 60 * 4; i++) stepRace(s, { ...idle, throttle: 1 }, 1 / 60);
  const player = s.karts[s.playerIndex];
  ok('player accelerates from the grid', player.speed > 200);
  ok('rivals are racing too', s.karts.every((k) => k.speed > 120));
}

// Steering turns the kart; grass slows it; brake reverses.
{
  const s = createRace(3);
  startCountdown(s);
  for (let i = 0; i < 60 * 5 && s.phase === 'countdown'; i++) stepRace(s, idle, 1 / 60);
  const player = s.karts[s.playerIndex];
  const a0 = player.angle;
  for (let i = 0; i < 60; i++) stepRace(s, { steer: 1, throttle: 1, brake: 0, useItem: false }, 1 / 60);
  ok('steering changes heading', Math.abs(player.angle - a0) > 0.4);
  const grass = pointAt(s.track, player.index, 260);
  player.x = grass.x; player.y = grass.y; player.speed = 440;
  for (let i = 0; i < 60 * 2; i++) stepRace(s, { ...idle, throttle: 1 }, 1 / 60);
  ok('grass caps speed well below road pace', player.offroad && player.speed < 280);
  player.speed = 0;
  for (let i = 0; i < 60; i++) stepRace(s, { ...idle, brake: 1 }, 1 / 60);
  ok('brake reverses from a standstill', player.speed < -30);
}

// Items: crate grants, turbo boosts, peel spins, shield blocks.
{
  const s = createRace(11);
  startCountdown(s);
  for (let i = 0; i < 60 * 5 && s.phase === 'countdown'; i++) stepRace(s, idle, 1 / 60);
  const player = s.karts[s.playerIndex];
  const box = s.boxes[0];
  player.x = box.x; player.y = box.y; player.index = box.index; player.item = null;
  stepRace(s, idle, 1 / 60);
  ok('driving over a crate grants an item', !!player.item);
  player.item = 'turbo';
  useItem(s, player);
  ok('turbo item boosts', player.boost > 0 && !player.item);
  const rival = s.karts.find((k) => !k.isPlayer);
  player.item = 'peel';
  useItem(s, player);
  ok('peel drops behind the kart', s.peels.length === 1);
  const peel = s.peels[0];
  peel.age = 2;
  rival.x = peel.x; rival.y = peel.y; rival.shield = 0; rival.spin = 0;
  stepRace(s, idle, 1 / 60);
  ok('peel spins a rival', rival.spin > 0);
  player.item = 'shield';
  useItem(s, player);
  ok('shield item raises the bubble', player.shield > 0);
  s.peels.push({ x: player.x, y: player.y, owner: rival.racer, age: 2 });
  player.spin = 0;
  stepRace(s, idle, 1 / 60);
  ok('shield blocks a peel instead of spinning', player.spin === 0 && player.shield === 0);
}

// Full race: autopilot player, items used on straights, to the results.
function autopilotRace(seed) {
  const s = createRace(seed);
  startCountdown(s);
  let sawItem = false, maxLap = 1;
  for (let i = 0; i < 60 * 420 && s.phase !== 'finished'; i++) {
    const player = s.karts[s.playerIndex];
    player.aiOffset = Math.sin(s.time * 0.35) * 40;
    const input = aiInput(s, player);
    if (player.item) {
      sawItem = true;
      if (player.item !== 'peel' || s.karts.some((k) => !k.isPlayer && k.progress < player.progress && player.progress - k.progress < 30)) {
        input.useItem = true;
      }
    }
    stepRace(s, input, 1 / 60);
    maxLap = Math.max(maxLap, player.lap);
  }
  return { s, sawItem, maxLap };
}
{
  const { s, sawItem, maxLap } = autopilotRace(7);
  const player = s.karts[s.playerIndex];
  ok('autopilot race reaches the results', s.phase === 'finished');
  ok('player completed all laps', maxLap === TOTAL_LAPS && player.finished);
  ok('every kart has a finish time', s.karts.every((k) => k.finished && k.finishTime > 0));
  ok('items were picked up during the race', sawItem);
  ok('race time is a plausible three laps', player.finishTime > 45 && player.finishTime < 150);
  const places = s.karts.map((k) => k.place).sort((a, b) => a - b);
  ok('places are a clean 1..8', places.join(',') === '1,2,3,4,5,6,7,8');
  console.log(`   autopilot finished ${player.place} of 8 in ${player.finishTime.toFixed(1)}s, best lap ${player.bestLap.toFixed(1)}s`);
}

// Determinism: same seed, same race.
{
  const a = autopilotRace(21).s.karts.map((k) => k.finishTime.toFixed(3)).join(',');
  const b = autopilotRace(21).s.karts.map((k) => k.finishTime.toFixed(3)).join(',');
  ok('same seed reproduces the same race', a === b);
}

console.log(`\n${passed} tests passed`);
