// draw-track.js — prerender the whole track once to an offscreen canvas,
// then blit it every frame. Grass, kerbs, barrier, finish line, grid,
// corner names and the painted KESTREL on the main straight.
import { HALF_W, KERB, WALL, grassRng, nearest, poseAt } from './track.js';
import { drawScenery } from './draw-scenery.js';

export function prerenderTrack(track) {
  const xs = track.samples.map((s) => s.x);
  const ys = track.samples.map((s) => s.y);
  const minX = Math.min(...xs) - WALL - 148;
  const minY = Math.min(...ys) - WALL - 148;
  const maxX = Math.max(...xs) + WALL + 148;
  const maxY = Math.max(...ys) + WALL + 148;
  const w = Math.ceil(maxX - minX);
  const h = Math.ceil(maxY - minY);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = grassRng(7);
  const theme = track.theme;

  // Grass base with seeded noise.
  ctx.fillStyle = theme.ground;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const shade = 0.85 + rng() * 0.3;
    ctx.fillStyle = `rgb(${theme.noise.map((channel) => Math.min(255, Math.floor(channel * shade))).join(',')})`;
    ctx.fillRect(rng() * w, rng() * h, 3, 3);
  }
  ctx.save();
  ctx.translate(-minX, -minY);
  drawScenery(ctx, track, rng, { minX, minY, w, h });

  // Sand run-off outside the hairpin (the tightest corner).
  let hairpin = 0;
  let maxK = 0;
  for (let i = 0; i < track.samples.length; i++) {
    if (Math.abs(track.samples[i].k) > maxK) { maxK = Math.abs(track.samples[i].k); hairpin = i; }
  }
  const hp = track.samples[hairpin];
  ctx.fillStyle = theme.runoff;
  ctx.beginPath();
  const outside = -Math.sign(hp.k) * (WALL + 40);
  ctx.arc(hp.x + hp.nx * outside, hp.y + hp.ny * outside, 170, 0, Math.PI * 2);
  ctx.fill();

  // Barrier ribbon (red/white blocks) at the wall line, both sides.
  const n = track.samples.length;
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i += 2) {
      const s = track.samples[i];
      const s2 = track.samples[(i + 1) % n];
      const x = s.x + s.nx * side * WALL;
      const y = s.y + s.ny * side * WALL;
      const nextX = s2.x + s2.nx * side * WALL;
      const nextY = s2.y + s2.ny * side * WALL;
      if (Math.hypot(nextX - x, nextY - y) > 27) continue;
      const other = nearest(track, x, y, -1);
      const separation = Math.abs(i - other.i);
      if (Math.min(separation, n - separation) > 8 && other.dist < WALL - 4) continue;
      ctx.fillStyle = theme.barriers[(i / 2) % 2];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nextX, nextY);
      ctx.lineTo(s2.x + s2.nx * side * (WALL + 10), s2.y + s2.ny * side * (WALL + 10));
      ctx.lineTo(s.x + s.nx * side * (WALL + 10), s.y + s.ny * side * (WALL + 10));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Round joins keep the verge continuous where the inside radius is tight.
  ctx.beginPath();
  for (const p of track.samples) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = HALF_W * 2;
  ctx.stroke();
  ctx.strokeStyle = theme.asphalt;
  ctx.lineWidth -= 5;
  ctx.stroke();

  // Kerbs where the corner is sharp (alternating red/white), both edges.
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const s = track.samples[i];
      if (!s.kerb) continue;
      const edge = nearest(track, s.x + s.nx * side * (HALF_W + 2), s.y + s.ny * side * (HALF_W + 2), -1);
      if (edge.dist < HALF_W - 3) continue;
      const s2 = track.samples[(i + 1) % n];
      ctx.fillStyle = theme.kerbs[Math.floor(i / 2) % 2];
      ctx.beginPath();
      ctx.moveTo(s.x + s.nx * side * HALF_W, s.y + s.ny * side * HALF_W);
      ctx.lineTo(s2.x + s2.nx * side * HALF_W, s2.y + s2.ny * side * HALF_W);
      ctx.lineTo(s2.x + s2.nx * side * (HALF_W + KERB), s2.y + s2.ny * side * (HALF_W + KERB));
      ctx.lineTo(s.x + s.nx * side * (HALF_W + KERB), s.y + s.ny * side * (HALF_W + KERB));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Chequered finish band at s = 0, across the road.
  const f = track.samples[0];
  const cols = 8;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < 2; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#111' : '#fff';
      const lat0 = -HALF_W + (c * 2 * HALF_W) / cols;
      const lat1 = -HALF_W + ((c + 1) * 2 * HALF_W) / cols;
      const s0 = r * 8 - 8;
      const s1 = r * 8;
      const ax = f.x + f.nx * lat0 + f.tx * s0;
      const ay = f.y + f.ny * lat0 + f.ty * s0;
      const bx = f.x + f.nx * lat1 + f.tx * s0;
      const by = f.y + f.ny * lat1 + f.ty * s0;
      const cx = f.x + f.nx * lat1 + f.tx * s1;
      const cy = f.y + f.ny * lat1 + f.ty * s1;
      const dx = f.x + f.nx * lat0 + f.tx * s1;
      const dy = f.y + f.ny * lat0 + f.ty * s1;
      ctx.beginPath();
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Grid boxes behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  for (const slot of track.gridSlots) {
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.rotate(slot.heading);
    ctx.strokeRect(-24, -13, 48, 26);
    ctx.restore();
  }

  // Painted KESTREL on the main straight.
  ctx.save();
  ctx.translate(f.x + f.tx * 260, f.y + f.ty * 260);
  ctx.rotate(Math.atan2(f.ty, f.tx));
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.textAlign = 'center';
  ctx.fillText(theme.word, 0, 22);
  ctx.restore();

  // Corner name boards outside the track.
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const [s, text] of track.def.boards) {
    const idx = Math.floor(s * n) % n;
    const sm = track.samples[idx];
    const x = sm.x + sm.nx * (WALL + 70);
    const y = sm.y + sm.ny * (WALL + 70);
    ctx.fillStyle = 'rgba(10,14,10,0.55)';
    const tw = ctx.measureText(text).width;
    ctx.fillRect(x - tw / 2 - 14, y - 28, tw + 28, 44);
    ctx.fillStyle = '#f2ede2';
    ctx.fillText(text, x, y + 4);
  }
  drawPads(ctx, track);

  ctx.restore();
  return { canvas, minX, minY, width: w, height: h };
}

function drawPads(ctx, track, time) {
  for (const pad of track.pads) {
    const { x, y, heading } = poseAt(track, pad.s, pad.lateral);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.beginPath();
    const glow = time !== undefined;
    const inset = glow ? 4 : 0;
    ctx.roundRect(-pad.len / 2 - inset, -pad.halfW - inset, pad.len + 2 * inset, 2 * (pad.halfW + inset), 8);
    ctx.fillStyle = glow ? `rgba(90,168,255,${0.15 + 0.10 * Math.sin(time * 6)})` : '#17253d';
    ctx.fill();
    if (!glow) {
      ctx.strokeStyle = '#5aa8ff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 5;
      for (let lane = -1; lane <= 1; lane++) {
        ctx.beginPath();
        ctx.moveTo(lane * 27 - 8, -18);
        ctx.lineTo(lane * 27 + 7, 0);
        ctx.lineTo(lane * 27 - 8, 18);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export function drawPadGlow(ctx, track, time) {
  drawPads(ctx, track, time);
}

export function drawTrack(ctx, prerendered, skidCanvas) {
  ctx.drawImage(prerendered.canvas, prerendered.minX, prerendered.minY);
  if (skidCanvas) ctx.drawImage(skidCanvas, prerendered.minX, prerendered.minY);
}

export function drawGantry(ctx, track, lights) {
  const f = track.samples[0];
  const px = f.x + f.tx * 0;
  const py = f.y + f.ty * 0;
  const angle = Math.atan2(f.ty, f.tx);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  // Two posts and a bar over the finish line.
  ctx.fillStyle = '#22252a';
  ctx.fillRect(-6, -HALF_W - 26, 12, 22);
  ctx.fillRect(-6, HALF_W + 4, 12, 22);
  // Five lamps: lit red until GO, then dark.
  for (let i = 0; i < 5; i++) {
    const lx = -40 + i * 20;
    const lit = lights > i;
    ctx.fillStyle = lit ? '#ff2e2e' : '#3a2020';
    ctx.beginPath();
    ctx.arc(lx, -HALF_W - 14, 8, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,46,46,0.25)';
      ctx.beginPath();
      ctx.arc(lx, -HALF_W - 14, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
