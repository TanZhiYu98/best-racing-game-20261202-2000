// hud.js — lap, position, speed gauge, lap times, minimap, banners.
import { kmh } from './cars.js';
import { lightsOn, positions } from './race.js';
import { timingRows } from './timing.js';
import { speedOf } from './physics.js';

function plate(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,12,18,0.65)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function drawHud(ctx, race, viewW, viewH) {
  const player = race.player;
  const order = positions(race);
  const pos = order.indexOf(player) + 1;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  plate(ctx, 16, 16, 210, 108);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap + 1, race.laps)}/${race.laps}`, 30, 58);
  ctx.fillText(`P${pos}/4`, 30, 102);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#cfd6dd';
  const lastLap = player.bestLap ? fmtTime(player.bestLap) : '--:--.---';
  ctx.textAlign = 'right';
  ctx.fillText(`BEST ${lastLap}`, 214, 100);
  plate(ctx, 16, 132, 210, 132);
  for (const row of timingRows(race, order)) {
    const y = 140 + 30 * (row.place - 1);
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(62,240,161,0.22)';
      ctx.fillRect(22, y, 198, 28);
    }
    ctx.fillStyle = row.livery;
    ctx.fillRect(55, y + 8, 12, 12);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(row.place, 32, y + 20);
    ctx.fillText(row.tag, 79, y + 20);
    ctx.textAlign = 'right';
    ctx.fillText(row.gapText, 213, y + 20);
  }

  // Top-right: minimap of the whole track with car dots.
  const track = race.track;
  const mapW = 260;
  const mapH = 170;
  const mapX = viewW - mapW - 16;
  const mapY = 16;
  plate(ctx, mapX, mapY, mapW, mapH);
  const xs = track.samples.map((s) => s.x);
  const ys = track.samples.map((s) => s.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const scale = Math.min((mapW - 24) / spanX, (mapH - 42) / spanY);
  const ox = mapX + (mapW - spanX * scale) / 2;
  const oy = mapY + (mapH - 20 - spanY * scale) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= track.samples.length; i++) {
    const s = track.samples[i % track.samples.length];
    const x = ox + (s.x - minX) * scale;
    const y = oy + (s.y - minY) * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Chequered tick at the finish line.
  const f = track.samples[0];
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + (f.x - minX) * scale - 4, oy + (f.y - minY) * scale - 4, 8, 8);
  for (const car of race.cars) {
    const x = ox + (car.x - minX) * scale;
    const y = oy + (car.y - minY) * scale;
    ctx.fillStyle = car === player ? '#fff' : car.livery;
    ctx.beginPath();
    ctx.arc(x, y, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  ctx.textAlign = 'left';
  ctx.font = 'bold 14px system-ui';
  ctx.fillStyle = '#fff';
  ctx.fillText(track.name.toUpperCase(), mapX + 12, mapY + mapH - 11);
  // Bottom-right: speed gauge.
  const gx = viewW - 150;
  const gy = viewH - 130;
  plate(ctx, gx - 110, gy - 70, 220, 140);
  const speed = speedOf(player);
  const ratio = Math.min(1, speed / player.spec.top);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(gx, gy, 52, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.strokeStyle = player.boost > 0 ? '#ff9b2e' : '#3ef0a1';
  ctx.beginPath();
  ctx.arc(gx, gy, 52, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * ratio));
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh(speed)), gx, gy + 16);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = player.boost > 0 ? '#ff9b2e' : '#cfd6dd';
  ctx.fillText(player.boost > 0 ? 'BOOST' : 'KM/H', gx, gy + 40);

  // Centre-top banners.
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px system-ui, sans-serif';
  if (race.phase === 'countdown') {
    const lights = lightsOn(race);
    ctx.fillStyle = '#fff';
    ctx.fillText(lights >= 5 ? 'READY' : String(lights), viewW / 2, 90);
  } else if (race.phase === 'racing' && player.lap === race.laps - 1) {
    ctx.fillStyle = '#ffd21a';
    ctx.fillText('FINAL LAP', viewW / 2, 90);
  }
  if (race.wrongWaySince && race.t - race.wrongWaySince > 1) {
    ctx.fillStyle = '#ff5a4e';
    ctx.fillText('WRONG WAY', viewW / 2, 140);
  }
  if (race.paused) {
    ctx.fillStyle = '#fff';
    ctx.fillText('PAUSED', viewW / 2, viewH / 2);
  }
}

export function drawStartLights(ctx, race, viewW) {
  if (race.phase !== 'countdown') return;
  const lights = lightsOn(race);
  const cx = viewW / 2;
  const cy = 150;
  for (let i = 0; i < 5; i++) {
    const x = cx - 120 + i * 60;
    const lit = lights > i;
    ctx.fillStyle = lit ? '#ff2e2e' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(x, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,46,46,0.3)';
      ctx.beginPath();
      ctx.arc(x, cy, 30, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
