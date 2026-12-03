// physics.js — fixed-step car physics, shared by the player and the rivals.
// Velocity splits into forward vF and lateral vL. Grip is limited by speed
// and curvature: arrive too fast and the car slides wide. All units px, s, rad.
import { nearest, surfaceAt, SURFACE, WALL } from './track.js';

export function stepCar(car, ctl, track, dt, fx) {
  const spec = car.spec;
  const fx0 = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx0;
  let vF = car.vx * fx0 + car.vy * fy;
  let vL = car.vx * rx + car.vy * ry;

  const surf = car.surface;
  const gripMul = surf === SURFACE.ROAD ? track.def.grip : surf === SURFACE.KERB ? 0.95 : track.def.runoffGrip;

  car.boost = Math.max(0, car.boost - dt);
  const top = spec.top * (car.boost > 0 ? 1.22 : 1);
  if (ctl.throttle) vF += spec.accel * (1 - vF / top) * dt;
  if (car.boost > 0) vF += Math.max(0, Math.min(360 * dt, top - vF));
  if (ctl.brake) {
    if (vF > 20) vF -= spec.brake * dt;
    else vF = Math.max(-80, vF - 120 * dt);
  }
  // Drag and rolling resistance. Tuned so each car reaches about 80% of its
  // top speed on the road: the top-speed stat must actually separate the cars.
  vF -= (0.05 * vF + 0.0002 * vF * Math.abs(vF)) * dt;
  // Grass drags the car down toward a grass terminal speed well below the
  // road one (the Moth keeps the most). The pull only bites above the target,
  // so the car still accelerates out of a slow grass entry.
  if (surf === SURFACE.GRASS) {
    const grassTarget = spec.top * spec.grassKeep * track.def.runoffSpeed;
    if (vF > grassTarget) vF -= (vF - grassTarget) * 5 * dt;
  }

  const speedFactor = Math.min(1, Math.abs(vF) / 120) / (1 + Math.abs(vF) / 700);
  const steerSign = vF >= 0 ? 1 : -1;
  let yaw = ctl.steer * spec.steerRate * speedFactor * steerSign;
  const demand = Math.abs(vF * yaw);
  const limit = spec.grip * gripMul * (ctl.handbrake ? 0.55 : 1);
  if (demand > limit) {
    // Grip gives out: clamp the yaw and push the excess out sideways.
    const excess = (demand - limit) / Math.max(demand, 1);
    yaw *= (1 - 0.6 * excess);
    vL += -Math.sign(yaw || 1) * steerSign * excess * Math.abs(vF) * 1.5 * dt;
  }
  const lateralGrip = 9 * gripMul * spec.rearGrip * (ctl.handbrake ? 0.3 : 1);
  vL *= Math.exp(-lateralGrip * dt);
  vF -= Math.abs(vL) * 0.35 * dt * (vF >= 0 ? 1 : -1); // slip scrubs speed

  car.heading += yaw * dt;
  const nx = Math.cos(car.heading);
  const ny = Math.sin(car.heading);
  const nrx = -ny;
  const nry = nx;
  car.vx = nx * vF + nrx * vL;
  car.vy = ny * vF + nry * vL;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const near = nearest(track, car.x, car.y, car.idx);
  car.idx = near.i;
  car.s = track.samples[near.i].s;
  car.surface = surfaceAt(near.offset);
  const pad = track.pads.find((plate) => {
    const distance = Math.abs(plate.s - car.s);
    return Math.min(distance, track.length - distance) <= plate.len / 2
      && Math.abs(plate.lateral - near.offset) <= plate.halfW;
  });
  if (pad && pad !== car.padContact && vF > 40) {
    car.boost = 0.9;
    fx?.boostKick(car);
  }
  car.padContact = pad;
  if (car.surface === SURFACE.WALL) {
    // Push back inside the barrier line, reflect the normal velocity.
    const s = track.samples[near.i];
    const push = near.offset - Math.sign(near.offset || 1) * WALL;
    car.x -= s.nx * push;
    car.y -= s.ny * push;
    const vn = car.vx * s.nx + car.vy * s.ny;
    const vtX = car.vx - vn * s.nx;
    const vtY = car.vy - vn * s.ny;
    car.vx = vtX * 0.85 - vn * 0.3 * s.nx;
    car.vy = vtY * 0.85 - vn * 0.3 * s.ny;
    if (fx) fx.spark(car.x, car.y, Math.min(6, Math.abs(vn) / 60));
    if (fx) fx.shake(Math.min(6, Math.abs(vn) / 60));
    car.surface = SURFACE.GRASS;
  }

  car.drifting = Math.abs(vL) > 40 && Math.abs(vF) > 80;
  if (fx) {
    if (car.boost > 0) fx.flame(car);
    if (car.drifting || (ctl.brake && Math.abs(vF) > 200)) fx.skid(car);
    if (car.surface === SURFACE.GRASS && Math.abs(vF) > 60) fx.dust(car);
  }
  return { vF, vL };
}

export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}
