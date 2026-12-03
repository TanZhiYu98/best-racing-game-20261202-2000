// draw-track.js — prerender the whole track once to an offscreen canvas,
// then blit it every frame. Grass, kerbs, barrier, finish line, grid,
// corner names and the painted KESTREL on the main straight.
import { HALF_W, KERB, WALL, grassRng } from './track.js';

export function prerenderTrack(track) {
  const xs = track.samples.map((s) => s.x);
  const ys = track.samples.map((s) => s.y);
  const minX = Math.min(...xs) - WALL - 80;
  const minY = Math.min(...ys) - WALL - 80;
  const maxX = Math.max(...xs) + WALL + 80;
  const maxY = Math.max(...ys) + WALL + 80;
  const w = Math.ceil(maxX - minX);
  const h = Math.ceil(maxY - minY);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = grassRng(7);

  // Grass base with seeded noise.
  ctx.fillStyle = '#3f7a34';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const shade = 0.85 + rng() * 0.3;
    ctx.fillStyle = `rgb(${Math.floor(63 * shade)},${Math.floor(122 * shade)},${Math.floor(52 * shade)})`;
    ctx.fillRect(rng() * w, rng() * h, 3, 3);
  }
  ctx.save();
  ctx.translate(-minX, -minY);

  // Sand run-off outside the hairpin (the tightest corner).
  let hairpin = 0;
  let maxK = 0;
  for (let i = 0; i < track.samples.length; i++) {
    if (Math.abs(track.samples[i].k) > maxK) { maxK = Math.abs(track.samples[i].k); hairpin = i; }
  }
  const hp = track.samples[hairpin];
  ctx.fillStyle = '#c9b078';
  ctx.beginPath();
  ctx.arc(hp.x + hp.nx * (WALL + 40), hp.y + hp.ny * (WALL + 40), 170, 0, Math.PI * 2);
  ctx.fill();

  // Barrier ribbon (red/white blocks) at the wall line, both sides.
  const n = track.samples.length;
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i += 2) {
      const s = track.samples[i];
      const s2 = track.samples[(i + 1) % n];
      ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? '#d23b2e' : '#f2ede2';
      ctx.beginPath();
      ctx.moveTo(s.x + s.nx * side * WALL, s.y + s.ny * side * WALL);
      ctx.lineTo(s2.x + s2.nx * side * WALL, s2.y + s2.ny * side * WALL);
      ctx.lineTo(s2.x + s2.nx * side * (WALL + 10), s2.y + s2.ny * side * (WALL + 10));
      ctx.lineTo(s.x + s.nx * side * (WALL + 10), s.y + s.ny * side * (WALL + 10));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Road polygon (left edge forward, right edge back).
  ctx.fillStyle = '#33363b';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const s = track.samples[i];
    const x = s.x + s.nx * HALF_W;
    const y = s.y + s.ny * HALF_W;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = n - 1; i >= 0; i--) {
    const s = track.samples[i];
    ctx.lineTo(s.x - s.nx * HALF_W, s.y - s.ny * HALF_W);
  }
  ctx.closePath();
  ctx.fill();

  // Kerbs where the corner is sharp (alternating red/white), both edges.
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const s = track.samples[i];
      if (!s.kerb) continue;
      const s2 = track.samples[(i + 1) % n];
      ctx.fillStyle = (i % 4 < 2) ? '#d23b2e' : '#f2ede2';
      ctx.beginPath();
      ctx.moveTo(s.x + s.nx * side * HALF_W, s.y + s.ny * side * HALF_W);
      ctx.lineTo(s2.x + s2.nx * side * HALF_W, s2.y + s2.ny * side * HALF_W);
      ctx.lineTo(s2.x + s2.nx * side * (HALF_W + KERB), s2.y + s2.ny * side * (HALF_W + KERB));
      ctx.lineTo(s.x + s.nx * side * (HALF_W + KERB), s.y + s.ny * side * (HALF_W + KERB));
      ctx.closePath();
      ctx.fill();
    }
  }

  // White edge lines.
  ctx.strokeStyle = 'rgba(240,240,235,0.85)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const s = track.samples[i % n];
      const x = s.x + s.nx * side * (HALF_W - 4);
      const y = s.y + s.ny * side * (HALF_W - 4);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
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
  ctx.fillText('KESTREL', 0, 22);
  ctx.restore();

  // Corner name boards outside the track.
  const names = [
    { s: 0.12, text: 'STOOP' },
    { s: 0.48, text: 'THE HOOK' },
    { s: 0.72, text: 'TALON' },
  ];
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const { s, text } of names) {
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

  ctx.restore();
  return { canvas, minX, minY, width: w, height: h };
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
  ctx.fillRect(-8, -HALF_W - 26, 16, 2 * HALF_W + 52);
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
