// collisions.js — car-vs-car contact. Each car is two circles (nose, tail);
// overlaps separate with an impulse, iterated 3 times.
export function circles(car) {
  const spec = car.spec;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const off = spec.len * 0.25;
  const r = spec.wid * 0.6;
  return [
    { x: car.x + fx * off, y: car.y + fy * off, r },
    { x: car.x - fx * off, y: car.y - fy * off, r },
  ];
}

export function resolveCarContacts(cars, fx) {
  for (let iter = 0; iter < 3; iter++) {
    for (let a = 0; a < cars.length; a++) {
      for (let b = a + 1; b < cars.length; b++) {
        const ca = cars[a];
        const cb = cars[b];
        const circlesA = circles(ca);
        const circlesB = circles(cb);
        for (const circleA of circlesA) {
          for (const circleB of circlesB) {
            const dx = circleB.x - circleA.x;
            const dy = circleB.y - circleA.y;
            const dist = Math.hypot(dx, dy);
            const pen = circleA.r + circleB.r - dist;
            if (pen <= 0 || dist === 0) continue;
            const nx = dx / dist;
            const ny = dy / dist;
            const ma = ca.spec.mass;
            const mb = cb.spec.mass;
            const total = ma + mb;
            ca.x -= nx * pen * (mb / total);
            ca.y -= ny * pen * (mb / total);
            cb.x += nx * pen * (ma / total);
            cb.y += ny * pen * (ma / total);
            const vrel = (cb.vx - ca.vx) * nx + (cb.vy - ca.vy) * ny;
            if (vrel < 0) {
              const j = (-(1 + 0.4) * vrel) / (1 / ma + 1 / mb);
              ca.vx -= (nx * j) / ma;
              ca.vy -= (ny * j) / ma;
              cb.vx += (nx * j) / mb;
              cb.vy += (ny * j) / mb;
              if (fx) fx.spark(circleA.x, circleA.y, Math.min(6, -vrel / 60));
            }
          }
        }
      }
    }
  }
}
