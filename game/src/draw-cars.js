// draw-cars.js — car silhouettes, shadows and brake lights.
export function drawCarBody(ctx, spec, livery) {
  const open = spec.details === 'wing';
  ctx.fillStyle = '#15171a';
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const axle = x * (open ? 12 : spec.len * 0.3);
      const tread = y * (spec.wid / 2 + (open ? 3 : -1));
      if (open) ctx.fillRect(axle - 1, Math.min(0, tread), 2, Math.abs(tread));
      ctx.fillRect(axle - 4.5, tread - 3, 9, 6);
    }
  }
  // Body from the spec outline.
  ctx.fillStyle = livery;
  ctx.beginPath();
  const outline = spec.outline;
  ctx.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i][0], outline[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(-spec.len * 0.35, -spec.wid / 8, spec.len * 0.65, spec.wid / 4);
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
  ctx.fillStyle = open ? '#f2f2f2' : 'rgba(20,30,40,0.85)';
  ctx.beginPath();
  ctx.ellipse(4, 0, open ? 4 : 7, open ? 4 : spec.wid * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCar(ctx, car, isPlayer) {
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(4, 5, spec.len / 2, spec.wid / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  drawCarBody(ctx, spec, car.livery);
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
    ctx.moveTo(0, 13); ctx.lineTo(-9, 0); ctx.lineTo(9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px system-ui';
    ctx.fillText('YOU', 0, -4);
    ctx.restore();
  }
}
