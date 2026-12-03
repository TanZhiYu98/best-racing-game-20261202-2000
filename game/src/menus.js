// menus.js — car select and results screens, with mouse hit-boxes.
import { CARS, MODEL_ORDER, PLAYER_LIVERY } from './cars.js';
import { drawCarBody } from './draw-cars.js';
import { TRACK_ORDER } from './tracks.js';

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
  drawCarBody(ctx, spec, livery);
  ctx.restore();
}

function setupBoxes(viewW) {
  const cardW = 280;
  const cardH = 250;
  const gap = 30;
  const total = 3 * cardW + 2 * gap;
  const x0 = (viewW - total) / 2;
  const y = 150;
  const boxes = MODEL_ORDER.map((model, i) => ({
    model, x: x0 + i * (cardW + gap), y, w: cardW, h: cardH,
  }));
  const tracks = TRACK_ORDER.map((id, i) => ({ id, x: viewW / 2 - 440 + i * 460, y: 430, w: 420, h: 200 }));
  const startBtn = { x: viewW / 2 - 130, y: 660, w: 260, h: 60 };
  return { boxes, tracks, startBtn };
}

export function drawRaceSetup(ctx, sel, selTrack, circuits, viewW, viewH) {
  ctx.fillStyle = '#10160f';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('KESTREL HOOK GP', viewW / 2, 70);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#cfd6dd';
  ctx.fillText('Pick your car and circuit · 3 laps against three rivals', viewW / 2, 108);

  const { boxes, tracks, startBtn } = setupBoxes(viewW);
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
    drawSilhouette(ctx, box.model, box.x + box.w / 2, box.y + 64, 2.6, PLAYER_LIVERY[box.model]);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(spec.name.toUpperCase(), box.x + box.w / 2, box.y + 142);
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
      const by = box.y + 175 + i * 19;
      ctx.fillStyle = '#cfd6dd';
      ctx.fillText(label, box.x + 24, by);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(box.x + 100, by - 12, 170, 10);
      ctx.fillStyle = '#3ef0a1';
      ctx.fillRect(box.x + 100, by - 12, 170 * Math.max(0.05, v), 10);
    }
    ctx.textAlign = 'center';
  }
  for (const box of tracks) drawCircuitCard(ctx, box, circuits[box.id], selTrack === box.id);

  // Start button.
  ctx.fillStyle = '#3ef0a1';
  ctx.beginPath();
  ctx.roundRect(startBtn.x, startBtn.y, startBtn.w, startBtn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#08130d';
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('START RACE', viewW / 2, startBtn.y + 42);
  ctx.font = '16px system-ui';
  ctx.fillStyle = '#cfd6dd';
  ctx.fillText('← / → Car     ↑ / ↓ Circuit     Enter Race', viewW / 2, 760);
}

function drawCircuitCard(ctx, box, track, selected) {
  const { x, y, w, h } = box;
  ctx.fillStyle = '#1f281e';
  ctx.strokeStyle = selected ? '#3ef0a1' : '#526253';
  ctx.lineWidth = selected ? 4 : 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = track.theme.ground;
  ctx.fillRect(x + 16, y + 25, 160, 150);
  const xs = track.samples.map((p) => p.x);
  const ys = track.samples.map((p) => p.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const scale = Math.min(136 / width, 126 / height);
  const ox = x + 96 - width * scale / 2;
  const oy = y + 100 - height * scale / 2;
  ctx.beginPath();
  for (const p of track.samples) ctx.lineTo(ox + (p.x - left) * scale, oy + (p.y - top) * scale);
  ctx.closePath();
  ctx.strokeStyle = track.theme.asphalt;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = track.theme.kerbs[0];
  ctx.lineWidth = 2;
  ctx.stroke();
  const finish = track.samples[0];
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + (finish.x - left) * scale - 3, oy + (finish.y - top) * scale - 3, 6, 6);
  ctx.textAlign = 'left';
  ctx.font = 'bold 24px system-ui';
  ctx.fillText(track.name, x + 194, y + 58);
  ctx.fillStyle = '#cfd6dd';
  ctx.font = '16px system-ui';
  ctx.fillText(`${(track.length / 1000).toFixed(1)} km  ·  ${track.cornerCount} corners`, x + 194, y + 88);
  const [character, advice] = track.blurb.split('. ');
  ctx.fillText(character, x + 194, y + 126);
  ctx.fillText(advice, x + 194, y + 150);
}

export function handleSetupClick(x, y, sel, selTrack, viewW) {
  const { boxes, tracks, startBtn } = setupBoxes(viewW);
  const hit = (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  return {
    sel: boxes.find(hit)?.model ?? sel,
    selTrack: tracks.find(hit)?.id ?? selTrack,
    start: hit(startBtn),
  };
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
  ctx.fillStyle = '#cfd6dd';
  ctx.font = '16px system-ui';
  ctx.fillText(race.track.name, x + 28, y + 77);
  ctx.font = '20px system-ui, sans-serif';
  const rows = race.results || [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const ry = y + 116 + i * 53;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(62,240,161,0.18)';
      ctx.fillRect(x + 12, ry - 30, panelW - 24, 48);
    }
    ctx.fillStyle = row.isPlayer ? '#3ef0a1' : '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`P${row.place}`, x + 28, ry);
    drawSilhouette(ctx, row.model, x + 110, ry - 6, 0.9, row.livery);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(row.name, x + 150, ry);
    ctx.fillStyle = '#cfd6dd';
    ctx.font = '16px system-ui';
    ctx.fillText(CARS[row.model].name, x + 230, ry);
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
