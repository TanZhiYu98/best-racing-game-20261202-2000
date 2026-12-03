import { nearest, poseAt, WALL } from './track.js';

export function drawScenery(ctx, track, rng, bounds) {
  const { minX, minY, w, h } = bounds;
  const salt = track.theme.scenery === 'mesas';
  for (let i = 0; i < (salt ? 150 : 140); i++) {
    const x = minX + w * rng();
    const y = minY + h * rng();
    if (nearest(track, x, y, -1).dist < WALL + 74) continue;
    if (salt && i < 110) {
      ctx.strokeStyle = 'rgba(150,140,120,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 1; j <= 4; j++) ctx.lineTo(x + j * 16, y + rng() * 25);
      ctx.stroke();
      continue;
    }
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = salt ? (layer ? '#cf8455' : '#a45936')
        : (layer ? '#2c5e27' : 'rgba(0,0,0,0.25)');
      ctx.beginPath();
      if (salt) {
        for (let j = 0; j < 6; j++) {
          const angle = j * Math.PI / 3;
          const radius = (layer ? 36 : 48) + rng() * 12;
          ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.65 - layer * 9);
        }
      } else {
        for (let j = -1; j <= 1; j++) {
          const cx = x + j * 14 + (layer ? 0 : 6);
          ctx.moveTo(cx + 23, y + j * 7);
          ctx.arc(cx, y + j * 7, 23, 0, Math.PI * 2);
        }
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  const colors = ['#e53238', '#ffd21a', '#3ef0a1', '#f2f2f2', '#5aa8ff'];
  for (let i = 0; i < 10; i++) {
    const p = poseAt(track, track.length * (0.04 + i * 0.012), WALL + 33);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    ctx.fillStyle = '#333942';
    ctx.fillRect(-31, -15, 62, 30);
    for (let j = 0; j < 40; j++) {
      ctx.fillStyle = colors[j % colors.length];
      ctx.fillRect(-28 + rng() * 56, -12 + rng() * 24, 2.5, 2.5);
    }
    ctx.restore();
  }
}
