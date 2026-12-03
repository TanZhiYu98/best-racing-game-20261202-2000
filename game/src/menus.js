// menus.js — car select and results screens, with mouse hit-boxes.
import { CARS, MODEL_ORDER, PLAYER_LIVERY } from './cars.js';

function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function drawSilhouette(ctx, model, x, y, scale, livery) {
  const spec = CARS[model];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.scale(scale, scale);
  ctx.fillStyle = livery;
  ctx.beginPath();
  const o = spec.outline;
  ctx.moveTo(o[0][0], o[0][1]);
  for (let i = 1; i < o.length; i++) ctx.lineTo(o[i][0], o[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function carSelectBoxes(viewW, viewH) {
  const cardW = 300;
  const cardH = 420;
  const gap = 40;
  const total = 3 * cardW + 2 * gap;
  const x0 = (viewW - total) / 2;
  const y = (viewH - cardH) / 2 + 20;
  const boxes = MODEL_ORDER.map((model, i) => ({
    model, x: x0 + i * (cardW + gap), y, w: cardW, h: cardH,
  }));
  const startBtn = { x: viewW / 2 - 130, y: y + cardH + 30, w: 260, h: 64 };
  return { boxes, startBtn };
}

export function drawCarSelect(ctx, sel, viewW, viewH, track) {
  ctx.fillStyle = '#10160f';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('KESTREL HOOK GP', viewW / 2, 90);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#cfd6dd';
  ctx.fillText('Pick your car — 3 laps of the Kestrel Hook against three rivals', viewW / 2, 126);

  const { boxes, startBtn } = carSelectBoxes(viewW, viewH);
  for (const box of boxes) {
    const spec = CARS[box.model];
    const selected = sel === box.model;
    ctx.fillStyle = selected ? 'rgba(62,240,161,0.16)' : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = selected ? '#3ef0a1' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 14);
    ctx.fill();
    ctx.stroke();
    drawSilhouette(ctx, box.model, box.x + box.w / 2, box.y + 120, 3.2, PLAYER_LIVERY[box.model]);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(spec.name.toUpperCase(), box.x + box.w / 2, box.y + 210);
    const bars = [
      ['SPEED', spec.top / 560],
      ['ACCEL', spec.accel / 400],
      ['GRIP', spec.grip / 1250],
      ['DRIFT', 1 - spec.rearGrip],
    ];
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    for (let i = 0; i < bars.length; i++) {
      const [label, v] = bars[i];
      const by = box.y + 250 + i * 30;
      ctx.fillStyle = '#cfd6dd';
      ctx.fillText(label, box.x + 24, by);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(box.x + 100, by - 12, 170, 10);
      ctx.fillStyle = '#3ef0a1';
      ctx.fillRect(box.x + 100, by - 12, 170 * Math.max(0.05, v), 10);
    }
    ctx.textAlign = 'center';
  }
  // Track thumbnail.
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.roundRect(viewW / 2 - 190, startBtn.y + 90, 380, 110, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const xs = track.samples.map((s) => s.x);
  const ys = track.samples.map((s) => s.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const scale = Math.min(340 / spanX, 80 / spanY);
  for (let i = 0; i <= track.samples.length; i++) {
    const s = track.samples[i % track.samples.length];
    const x = viewW / 2 - 170 + (s.x - minX) * scale;
    const y = startBtn.y + 100 + (s.y - minY) * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('THE KESTREL HOOK', viewW / 2, startBtn.y + 228);

  // Start button.
  ctx.fillStyle = '#3ef0a1';
  ctx.beginPath();
  ctx.roundRect(startBtn.x, startBtn.y, startBtn.w, startBtn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#08130d';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('START RACE', viewW / 2, startBtn.y + 42);
}

export function handleSelectClick(x, y, sel, viewW, viewH) {
  const { boxes, startBtn } = carSelectBoxes(viewW, viewH);
  for (const box of boxes) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      return { sel: box.model, start: false };
    }
  }
  if (x >= startBtn.x && x <= startBtn.x + startBtn.w && y >= startBtn.y && y <= startBtn.y + startBtn.h) {
    return { sel, start: true };
  }
  return { sel, start: false };
}

export function drawResults(ctx, race, viewW, viewH) {
  const panelW = 520;
  const panelH = 380;
  const x = viewW - panelW - 24;
  const y = (viewH - panelH) / 2;
  ctx.fillStyle = 'rgba(10,12,18,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('RESULTS', x + 28, y + 52);
  ctx.font = '20px system-ui, sans-serif';
  const rows = race.results || [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const ry = y + 92 + i * 56;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(62,240,161,0.18)';
      ctx.fillRect(x + 12, ry - 30, panelW - 24, 48);
    }
    ctx.fillStyle = row.isPlayer ? '#3ef0a1' : '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`P${row.place}`, x + 28, ry);
    drawSilhouette(ctx, row.model, x + 110, ry - 6, 0.9, row.livery);
    ctx.fillStyle = '#fff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(CARS[row.model].name + (row.isPlayer ? '  (YOU)' : ''), x + 150, ry);
    ctx.textAlign = 'right';
    ctx.fillText(fmtTime(row.total), x + panelW - 28, ry);
    ctx.textAlign = 'left';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6dd';
    ctx.fillText(`BEST ${fmtTime(row.bestLap)}`, x + 150, ry + 20);
  }
  ctx.fillStyle = '#cfd6dd';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('R restart  ·  M menu', x + 28, y + panelH - 24);
}
