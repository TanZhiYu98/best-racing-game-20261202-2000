// draw-cars.js — car silhouettes, shadows and brake lights.
export function drawCar(ctx, car, isPlayer) {
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(4, 5, spec.len / 2, spec.wid / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body from the spec outline.
  ctx.fillStyle = car.livery;
  ctx.beginPath();
  const outline = spec.outline;
  ctx.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i][0], outline[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Model details.
  if (spec.details === 'stripes') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-20, -5); ctx.lineTo(20, -5);
    ctx.moveTo(-20, 5); ctx.lineTo(20, 5);
    ctx.stroke();
  } else if (spec.details === 'wing') {
    ctx.fillStyle = '#1c1e22';
    ctx.fillRect(-22, -11, 5, 22);
    ctx.fillStyle = '#22252a';
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.details === 'scoop') {
    ctx.fillStyle = '#22252a';
    ctx.beginPath();
    ctx.arc(-2, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(-2, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Windshield.
  ctx.fillStyle = 'rgba(20,30,40,0.85)';
  ctx.beginPath();
  ctx.ellipse(4, 0, 7, spec.wid * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  // Brake lights.
  if (car.braking) {
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-spec.len / 2 - 1, -spec.wid / 2 + 2, 3, 5);
    ctx.fillRect(-spec.len / 2 - 1, spec.wid / 2 - 7, 3, 5);
  }
  ctx.restore();
  // Player marker: a small white arrow above the car.
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - spec.wid);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, 10); ctx.lineTo(-7, 0); ctx.lineTo(7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
