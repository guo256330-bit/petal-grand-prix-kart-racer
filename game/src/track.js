// Petal Grand Prix — the circuit: a closed Catmull-Rom loop sampled into a
// centerline with tangents, normals and arc length. Pure geometry, no DOM,
// so the Node tests drive the exact track the browser renders.

export const ROAD_HALF = 96; // half the asphalt width, world px
export const SAMPLES = 900;

// Control points of the "Blossom Loop": a long start straight along the top,
// a hairpin in the south-east, a sweeping west bowl and a fast north return.
const CONTROL = [
  [-900, -760], [-150, -830], [620, -800], [1180, -560], [1330, -60],
  [1020, 330], [1180, 800], [640, 1090], [-60, 920], [-640, 1100],
  [-1240, 800], [-1120, 170], [-1420, -330], [-1280, -680],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  const per = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, s: 0 };
  });
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.s = total;
    total += a.seg;
  }
  // Start/finish sits on the top straight, a little before control point 1.
  let startIndex = 0, best = Infinity;
  samples.forEach((p, i) => {
    const d = Math.hypot(p.x + 420, p.y + 815);
    if (d < best) { best = d; startIndex = i; }
  });
  return { samples, length: total, startIndex, half: ROAD_HALF };
}

export const wrapIndex = (track, i) =>
  ((Math.round(i) % track.samples.length) + track.samples.length) % track.samples.length;

// World point at a centerline index plus a lateral offset (px, + = left of travel).
export function pointAt(track, index, lateral = 0) {
  const p = track.samples[wrapIndex(track, index)];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: Math.atan2(p.ty, p.tx) };
}

// Nearest centerline sample to (x, y), searching a window around a hint index
// so a kart on a parallel straight never snaps to the wrong leg of the loop.
export function nearestOnTrack(track, x, y, hint) {
  const n = track.samples.length;
  let bestI = wrapIndex(track, hint), bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = wrapIndex(track, hint + k);
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  const p = track.samples[bestI];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: bestI, lateral, dist: Math.sqrt(bestD) };
}

// Deterministic scenery anchors: trees, flower beds and tire stacks placed
// clear of the asphalt by a seeded scatter, identical every load.
export function buildScenery(track, rng) {
  const trees = [], flowers = [], tires = [];
  let guard = 0;
  while (trees.length < 150 && guard++ < 6000) {
    const x = -1750 + rng() * 3500, y = -1150 + rng() * 2650;
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 6) {
      const p = track.samples[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 230 ** 2) { clear = false; break; }
    }
    if (clear) trees.push({ x, y, r: 34 + rng() * 46, hue: rng() });
  }
  guard = 0;
  while (flowers.length < 260 && guard++ < 6000) {
    const x = -1700 + rng() * 3400, y = -1100 + rng() * 2550;
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 6) {
      const p = track.samples[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 150 ** 2) { clear = false; break; }
    }
    if (clear) flowers.push({ x, y, c: Math.floor(rng() * 4), r: 3 + rng() * 4 });
  }
  // Tire stacks hug the outside of the sharpest corners.
  for (let i = 0; i < track.samples.length; i += 3) {
    const a = track.samples[i];
    const b = track.samples[wrapIndex(track, i + 26)];
    const turn = a.tx * b.ty - a.ty * b.tx;
    if (Math.abs(turn) > 0.42 && rng() < 0.5) {
      const side = turn > 0 ? -1 : 1;
      tires.push({ x: a.x + a.nx * side * (ROAD_HALF + 42), y: a.y + a.ny * side * (ROAD_HALF + 42) });
    }
  }
  return { trees, flowers, tires };
}

// Small seeded PRNG (mulberry32) so item rolls and scenery are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
