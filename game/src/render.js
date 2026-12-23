// Petal Grand Prix — canvas rendering: the blossom circuit with red-white
// curbs, grandstand and banners, top-down karts with drivers, item crates,
// boost pads, and the race HUD (position, lap counter, item slot, minimap).

import { ROAD_HALF, pointAt, wrapIndex } from './track.js';
import { TOTAL_LAPS, ITEM_LABEL, formatTime, ordinal, updatePlaces } from './race.js';

export const VIEW_W = 1280, VIEW_H = 720;
const FLOWER_COLORS = ['#ff8fb8', '#ffd166', '#ffffff', '#c39bff'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function cameraFor(state, zoomOut = 1) {
  const player = state.karts[state.playerIndex];
  const look = Math.min(150, Math.abs(player.speed) * 0.32);
  return {
    x: player.x + Math.cos(player.angle) * look,
    y: player.y + Math.sin(player.angle) * look,
    scale: (VIEW_W / 1180) * zoomOut,
  };
}

function drawGrass(ctx, cam, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#57b24a');
  g.addColorStop(1, '#3f9c3e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mow stripes in world space.
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  const left = cam.x - VIEW_W / cam.scale, right = cam.x + VIEW_W / cam.scale;
  const top = cam.y - VIEW_H / cam.scale, bottom = cam.y + VIEW_H / cam.scale;
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  for (let x = Math.floor(left / 240) * 240; x < right; x += 480) {
    ctx.fillRect(x, top, 240, bottom - top);
  }
  ctx.restore();
}

function strokeCenterline(ctx, track, width, style, dash = null, offset = 0) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.beginPath();
  const n = track.samples.length;
  for (let i = 0; i <= n; i += 2) {
    const p = track.samples[wrapIndex(track, i)];
    const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTrack(ctx, state, cam) {
  const { track } = state;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);

  // Apron shadow, then alternating red/white curbs segment by segment.
  strokeCenterline(ctx, track, ROAD_HALF * 2 + 52, 'rgba(30,80,35,0.35)');
  const n = track.samples.length;
  ctx.lineCap = 'butt';
  for (let i = 0; i < n; i += 6) {
    const a = track.samples[i], b = track.samples[wrapIndex(track, i + 6)];
    ctx.strokeStyle = Math.floor(i / 6) % 2 ? '#e63946' : '#f7f3ea';
    ctx.lineWidth = ROAD_HALF * 2 + 34;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Asphalt with a subtle two-tone pass and painted edge lines.
  strokeCenterline(ctx, track, ROAD_HALF * 2, '#4a4f5e');
  strokeCenterline(ctx, track, ROAD_HALF * 2 - 26, '#565d6e');
  strokeCenterline(ctx, track, 5, 'rgba(255,255,255,0.85)', null, ROAD_HALF - 7);
  strokeCenterline(ctx, track, 5, 'rgba(255,255,255,0.85)', null, -(ROAD_HALF - 7));
  strokeCenterline(ctx, track, 6, 'rgba(255,225,130,0.75)', [34, 40]);

  drawStartLine(ctx, state);
  drawBoostPads(ctx, state);
  drawScenery(ctx, state, cam);
  drawGrandstand(ctx, state);
  drawItemBoxes(ctx, state);
  drawPeels(ctx, state);
  for (const kart of [...state.karts].sort((a, b) => a.y - b.y)) drawKart(ctx, kart, state.time);
  ctx.restore();
}

function drawStartLine(ctx, state) {
  const { track } = state;
  const p = track.samples[track.startIndex];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  const cols = 8, rows = 3, cw = (ROAD_HALF * 2) / cols, ch = 15;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#16181f' : '#ffffff';
      ctx.fillRect(-ch * rows / 2 + r * ch, -ROAD_HALF + c * cw, ch, cw);
    }
  }
  // Gantry posts and banner across the line.
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(-9, -ROAD_HALF - 58, 18, 46);
  ctx.fillRect(-9, ROAD_HALF + 12, 18, 46);
  const banner = ctx.createLinearGradient(0, -ROAD_HALF, 0, ROAD_HALF);
  banner.addColorStop(0, '#ff5d8f');
  banner.addColorStop(0.5, '#ff8fb8');
  banner.addColorStop(1, '#e63946');
  ctx.fillStyle = banner;
  roundRect(ctx, -26, -ROAD_HALF - 16, 52, ROAD_HALF * 2 + 32, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PETAL GRAND PRIX', 0, 1);
  ctx.restore();
  ctx.restore();
}

function drawGrandstand(ctx, state) {
  const { track } = state;
  const base = pointAt(track, track.startIndex + 30, ROAD_HALF + 150);
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(base.angle);
  // Stand block with striped roof and rows of crowd dots.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(ctx, -238, -64, 500, 150, 14); ctx.fill();
  ctx.fillStyle = '#fdf6ec';
  roundRect(ctx, -250, -78, 500, 150, 14); ctx.fill();
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#ff5d8f' : '#ffffff';
    ctx.fillRect(-250 + i * 50, -78, 50, 34);
  }
  const crowd = ['#ffcf3f', '#37b6ff', '#ff5d8f', '#7ee06b', '#b78bff', '#ffffff'];
  let seed = 42;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-236 + i * 10.4 + rnd() * 4, -26 + row * 24 + rnd() * 5, 4.4, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#2b2f3a';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BLOSSOM LOOP', 0, 64);
  ctx.restore();
}

function drawScenery(ctx, state, cam) {
  const view = VIEW_W / cam.scale + 160;
  for (const f of state.scenery.flowers) {
    if (Math.abs(f.x - cam.x) > view || Math.abs(f.y - cam.y) > view) continue;
    ctx.fillStyle = FLOWER_COLORS[f.c];
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff7ae';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.42, 0, 6.29); ctx.fill();
  }
  for (const t of state.scenery.tires) {
    if (Math.abs(t.x - cam.x) > view || Math.abs(t.y - cam.y) > view) continue;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? '#f7f3ea' : '#e63946';
      ctx.beginPath(); ctx.arc(t.x + (i - 1) * 17, t.y + (i % 2) * 8, 15, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#2b2f3a';
      ctx.beginPath(); ctx.arc(t.x + (i - 1) * 17, t.y + (i % 2) * 8, 7, 0, 6.29); ctx.fill();
    }
  }
  for (const tree of state.scenery.trees) {
    if (Math.abs(tree.x - cam.x) > view || Math.abs(tree.y - cam.y) > view) continue;
    const blossom = tree.hue > 0.55;
    ctx.fillStyle = 'rgba(20,60,25,0.30)';
    ctx.beginPath(); ctx.ellipse(tree.x + 12, tree.y + 16, tree.r, tree.r * 0.8, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#6b4632';
    ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r * 0.16, 0, 6.29); ctx.fill();
    const blobs = [[0, 0, 1], [-0.45, 0.2, 0.66], [0.45, 0.18, 0.7], [0.05, -0.42, 0.62]];
    for (const [ox, oy, s] of blobs) {
      ctx.fillStyle = blossom ? '#ffb7d1' : '#2e8b3a';
      ctx.beginPath(); ctx.arc(tree.x + ox * tree.r, tree.y + oy * tree.r, tree.r * s, 0, 6.29); ctx.fill();
      ctx.fillStyle = blossom ? 'rgba(255,230,240,0.75)' : 'rgba(140,230,130,0.55)';
      ctx.beginPath(); ctx.arc(tree.x + ox * tree.r - tree.r * 0.2, tree.y + oy * tree.r - tree.r * 0.22, tree.r * s * 0.5, 0, 6.29); ctx.fill();
    }
  }
}

function drawItemBoxes(ctx, state) {
  for (const box of state.boxes) {
    if (box.timer > 0) continue;
    const bob = Math.sin(state.time * 3 + box.spin) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 24 - bob, 24, 8, 0, 0, 6.29); ctx.fill();
    ctx.rotate(Math.sin(box.spin) * 0.35);
    const g = ctx.createLinearGradient(-24, -24, 24, 24);
    g.addColorStop(0, '#ffe259');
    g.addColorStop(0.5, '#ffa751');
    g.addColorStop(1, '#ff5d8f');
    ctx.fillStyle = g;
    roundRect(ctx, -24, -24, 48, 48, 10); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawBoostPads(ctx, state) {
  for (const pad of state.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(46,230,200,0.28)';
    roundRect(ctx, -46, -62, 92, 124, 12); ctx.fill();
    ctx.fillStyle = '#2ee6c8';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const x = -30 + i * 30;
      ctx.moveTo(x - 13, -44);
      ctx.lineTo(x + 15, 0);
      ctx.lineTo(x - 13, 44);
      ctx.lineTo(x - 26, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPeels(ctx, state) {
  for (const peel of state.peels) {
    ctx.save();
    ctx.translate(peel.x, peel.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(2, 5, 17, 7, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd83d';
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 2 + 0.4);
      ctx.beginPath();
      ctx.ellipse(11, 0, 13, 5.5, 0.5, 0, 6.29);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#e0a800';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.29); ctx.fill();
    ctx.restore();
  }
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate(kart.angle);
  // Shadow and boost flames.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(3, 7, 34, 21, 0, 0, 6.29); ctx.fill();
  if (kart.boost > 0) {
    const flick = 26 + Math.sin(time * 40 + kart.racer) * 9;
    for (const oy of [-11, 11]) {
      const flame = ctx.createLinearGradient(-30, oy, -30 - flick, oy);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.45, '#ff9f1c');
      flame.addColorStop(1, 'rgba(230,57,70,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-28, oy - 7);
      ctx.lineTo(-30 - flick, oy);
      ctx.lineTo(-28, oy + 7);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair steers).
  ctx.fillStyle = '#1c1f27';
  for (const [wx, wy, front] of [[19, -21, 1], [19, 21, 1], [-19, -22, 0], [-19, 22, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    roundRect(ctx, -10, -6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#cfd6e4';
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1c1f27';
    ctx.restore();
  }
  // Body: nose, side pods, rear wing.
  ctx.fillStyle = kart.color;
  roundRect(ctx, -30, -17, 62, 34, 13); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -12); ctx.lineTo(42, 0); ctx.lineTo(18, 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, 2, -5, 34, 10, 5); ctx.fill();
  ctx.fillStyle = kart.suit;
  roundRect(ctx, -38, -24, 11, 48, 5); ctx.fill();
  roundRect(ctx, -16, -15, 26, 30, 9); ctx.fill();
  // Driver: suit shoulders, arms to the wheel, helmet with stripe.
  ctx.strokeStyle = kart.suit;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(11, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 11); ctx.lineTo(11, 8); ctx.stroke();
  ctx.fillStyle = '#2b2f3a';
  ctx.beginPath(); ctx.arc(13, 0, 7.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 13.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.ellipse(-4, 0, 13.5, 5.2, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(30,40,60,0.85)';
  ctx.beginPath(); ctx.ellipse(4, 0, 6, 9.5, 0, -1.25, 1.25); ctx.fill();
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(120,220,255,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 42 + Math.sin(time * 6) * 3, 0, 6.29); ctx.stroke();
    ctx.fillStyle = 'rgba(120,220,255,0.14)';
    ctx.fill();
  }
  ctx.restore();
  // Name tag + player marker, upright in screen space of the world.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = kart.isPlayer ? 'YOU' : kart.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? '#ffcf3f' : 'rgba(20,24,36,0.72)';
  roundRect(ctx, -w / 2, -58, w, 22, 11); ctx.fill();
  ctx.fillStyle = kart.isPlayer ? '#5c3a00' : '#ffffff';
  ctx.fillText(label, 0, -42);
  if (kart.isPlayer) {
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath();
    ctx.moveTo(-9, -34); ctx.lineTo(9, -34); ctx.lineTo(0, -24);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------- HUD ----------
function panel(ctx, x, y, w, h, r = 16) {
  ctx.fillStyle = 'rgba(16,20,32,0.78)';
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2; ctx.stroke();
}

function drawMinimap(ctx, state) {
  const { track } = state;
  const x0 = VIEW_W - 252, y0 = VIEW_H - 212, w = 224, h = 184;
  panel(ctx, x0, y0, w, h);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const sc = Math.min((w - 28) / (maxX - minX), (h - 28) / (maxY - minY));
  const ox = x0 + w / 2 - (minX + maxX) / 2 * sc;
  const oy = y0 + h / 2 - (minY + maxY) / 2 * sc;
  ctx.strokeStyle = '#e8ecf5';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i % 4) return;
    const x = ox + p.x * sc, y = oy + p.y * sc;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  const sp = track.samples[track.startIndex];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + sp.x * sc - 5, oy + sp.y * sc - 5, 10, 10);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(ox + kart.x * sc, oy + kart.y * sc, kart.isPlayer ? 7 : 5.5, 0, 6.29);
    ctx.fill(); ctx.stroke();
  }
}

function drawItemSlot(ctx, player, time) {
  const x = 28, y = VIEW_H - 138;
  panel(ctx, x, y, 110, 110, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ITEM · E', x + 55, y + 24);
  if (!player.item) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('?', x + 55, y + 78);
    return;
  }
  const pulse = 1 + Math.sin(time * 6) * 0.05;
  ctx.save();
  ctx.translate(x + 55, y + 62);
  ctx.scale(pulse, pulse);
  if (player.item === 'turbo') {
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(4, -30); ctx.lineTo(-16, 4); ctx.lineTo(-2, 4);
    ctx.lineTo(-6, 30); ctx.lineTo(18, -6); ctx.lineTo(3, -6);
    ctx.closePath(); ctx.fill();
  } else if (player.item === 'peel') {
    ctx.fillStyle = '#ffd83d';
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.rotate(i * Math.PI / 2 + 0.4);
      ctx.beginPath(); ctx.ellipse(15, 0, 17, 7, 0.5, 0, 6.29); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#e0a800';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.29); ctx.fill();
  } else {
    ctx.strokeStyle = '#78dcff';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, 6.29); ctx.stroke();
    ctx.fillStyle = 'rgba(120,220,255,0.25)';
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText(ITEM_LABEL[player.item], x + 55, y + 102);
}

function drawHud(ctx, state) {
  const player = state.karts[state.playerIndex];
  // Position + lap, top left.
  panel(ctx, 24, 22, 252, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(ordinal(player.place), 44, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(`/ ${state.karts.length}`, 150, 84);
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 44, 118);
  // Race clock + best lap, top center.
  panel(ctx, VIEW_W / 2 - 130, 22, 260, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.fillText(formatTime(state.time), VIEW_W / 2, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(player.bestLap ? `BEST LAP ${formatTime(player.bestLap)}` : 'BLOSSOM LOOP · 3 LAPS', VIEW_W / 2, 86);
  // Speed, bottom center-right.
  const kmh = Math.round(Math.abs(player.speed) * 0.36);
  panel(ctx, VIEW_W - 252, 22, 224, 84);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boost > 0 ? '#2ee6c8' : '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(String(kmh), VIEW_W - 108, 76);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 48, 76);
  if (player.offroad) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText('OFF ROAD!', VIEW_W - 48, 100);
  }
  drawItemSlot(ctx, player, state.time);
  drawMinimap(ctx, state);
  if (state.bannerTimer > 0 && state.banner) {
    ctx.textAlign = 'center';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(20,24,36,0.85)';
    ctx.strokeText(state.banner, VIEW_W / 2, 210);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillText(state.banner, VIEW_W / 2, 210);
  }
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  const frac = state.countdown - Math.floor(state.countdown);
  ctx.textAlign = 'center';
  // Start lights.
  panel(ctx, VIEW_W / 2 - 118, 106, 236, 76, 20);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = n <= 3 - i ? '#e63946' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 64 + i * 64, 144, 24, 0, 6.29);
    ctx.fill();
  }
  if (n >= 1 && n <= 3) {
    const scale = 1 + (1 - frac) * 0.25;
    ctx.save();
    ctx.translate(VIEW_W / 2, 272);
    ctx.scale(scale, scale);
    ctx.font = '900 118px system-ui, sans-serif';
    ctx.lineWidth = 16;
    ctx.strokeStyle = 'rgba(20,24,36,0.85)';
    ctx.strokeText(String(n), 0, 52);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(n), 0, 52);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('Hold ↑ / W to launch — grab a ? crate for an item', VIEW_W / 2, VIEW_H - 44);
}

function drawTitle(ctx, state, time) {
  ctx.fillStyle = 'rgba(14,26,20,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(20,24,36,0.9)';
  ctx.strokeText('PETAL GRAND PRIX', VIEW_W / 2, 168);
  const g = ctx.createLinearGradient(0, 90, 0, 180);
  g.addColorStop(0, '#ffe259');
  g.addColorStop(0.55, '#ff8fb8');
  g.addColorStop(1, '#ff5d8f');
  ctx.fillStyle = g;
  ctx.fillText('PETAL GRAND PRIX', VIEW_W / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('Eight karts · three laps of the Blossom Loop · cross the line first', VIEW_W / 2, 222);
  panel(ctx, VIEW_W / 2 - 330, 262, 660, 218, 22);
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    'Drive   ↑ ↓ ← →  or  W A S D',
    'Use item   E / Space        Pause   P',
    'Restart   R        Sound   M',
    '? crates hold TURBO, SHIELD or a PEEL to drop',
    'Teal chevrons are boost pads — grass is slow!',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 312 + i * 38));
  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.fillStyle = `rgba(255,207,63,${pulse})`;
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO RACE', VIEW_W / 2, 560);
}

function drawResults(ctx, state, time) {
  const order = updatePlaces(state);
  const player = state.karts[state.playerIndex];
  ctx.fillStyle = 'rgba(14,20,32,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Confetti for a win.
  if (player.place === 1) {
    const colors = ['#ffcf3f', '#ff5d8f', '#37b6ff', '#7ee06b', '#b78bff'];
    let seed = 99;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 130; i++) {
      const x = rnd() * VIEW_W;
      const y = ((rnd() * VIEW_H + time * (60 + rnd() * 90)) % (VIEW_H + 30)) - 15;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rnd() * 6.28 + time * 2);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-6, -3, 12, 6);
      ctx.restore();
    }
  }
  ctx.textAlign = 'center';
  ctx.font = '900 78px system-ui, sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(20,24,36,0.9)';
  const headline = player.place === 1 ? 'YOU WIN THE GRAND PRIX!' : `FINISHED ${ordinal(player.place).toUpperCase()}`;
  ctx.strokeText(headline, VIEW_W / 2, 118);
  ctx.fillStyle = player.place === 1 ? '#ffcf3f' : '#ffffff';
  ctx.fillText(headline, VIEW_W / 2, 118);
  panel(ctx, VIEW_W / 2 - 300, 152, 600, 8 * 46 + 74, 22);
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText('RESULTS — BLOSSOM LOOP', VIEW_W / 2 - 262, 192);
  order.forEach((kart, i) => {
    const y = 238 + i * 46;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.22)';
      roundRect(ctx, VIEW_W / 2 - 278, y - 32, 556, 42, 12); ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 238, y - 11, 13, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText(ordinal(i + 1), VIEW_W / 2 - 210, y);
    ctx.fillText(kart.isPlayer ? 'YOU' : kart.name, VIEW_W / 2 - 120, y);
    ctx.textAlign = 'right';
    ctx.font = '700 25px system-ui, sans-serif';
    ctx.fillText(formatTime(kart.finishTime), VIEW_W / 2 + 262, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to race again', VIEW_W / 2, VIEW_H - 42);
}

export function render(ctx, state, time, opts = {}) {
  const cam = cameraFor(state, opts.zoomOut || 1);
  cam.x += opts.offsetX || 0;
  drawGrass(ctx, cam, time);
  drawTrack(ctx, state, cam);
  if (state.phase === 'title') drawTitle(ctx, state, time);
  else if (state.phase === 'finished') drawResults(ctx, state, time);
  else {
    drawHud(ctx, state);
    if (state.phase === 'countdown') drawCountdown(ctx, state);
  }
  if (opts.paused) {
    ctx.fillStyle = 'rgba(14,20,32,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 48);
  }
}
