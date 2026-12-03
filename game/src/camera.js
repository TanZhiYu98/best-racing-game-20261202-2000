// camera.js — follow camera with look-ahead, speed zoom and shake.
import { speedOf } from './physics.js';

export function makeCamera() {
  return { x: 0, y: 0, zoom: 1, shake: 0 };
}

export function updateCamera(cam, car, dt, rng) {
  const speed = speedOf(car);
  const ahead = 0.45;
  const tx = car.x + car.vx * ahead;
  const ty = car.y + car.vy * ahead;
  const rate = 1 - Math.exp(-6 * dt);
  cam.x += (tx - cam.x) * rate;
  cam.y += (ty - cam.y) * rate;
  const targetZoom = Math.max(0.62, 1.15 - 0.35 * Math.min(1, speed / car.spec.top) - (car.boost > 0 ? 0.08 : 0));
  cam.zoom += (targetZoom - cam.zoom) * (1 - Math.exp(-3 * dt));
  cam.shake *= Math.exp(-8 * dt);
}

export function snapCamera(cam, car) {
  cam.x = car.x + car.vx * 0.45;
  cam.y = car.y + car.vy * 0.45;
  cam.zoom = 1.15 - 0.35 * Math.min(1, speedOf(car) / car.spec.top);
  cam.shake = 0;
}

export function applyCamera(ctx, cam, viewW, viewH, rng) {
  const jx = cam.shake > 0.01 ? (rng() - 0.5) * cam.shake * 2 : 0;
  const jy = cam.shake > 0.01 ? (rng() - 0.5) * cam.shake * 2 : 0;
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + jx, -cam.y + jy);
}
