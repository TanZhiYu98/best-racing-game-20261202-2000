// rivals.js — AI drivers. Each rival steers at a look-ahead point on the
// racing line and brakes for the sharpest corner ahead. A rubber band keeps
// the field close until the last half-lap, so the finish is earned.
import { poseAt } from './track.js';
import { range } from './rng.js';

export function makeRivals(rng, models) {
  return models.map((model) => ({
    model,
    skill: range(rng, 0.94, 0.99),
    bias: range(rng, -15, 15),
    mistakeChance: 0.03,
    lateBrakeTimer: 0,
    inCorner: false,
  }));
}

function wrapPi(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function driveRival(car, drv, track, playerProgress, isFinalHalfLap, rng, dt) {
  const spec = car.spec;
  const v = Math.hypot(car.vx, car.vy);
  const look = 60 + 0.35 * v;
  const targetS = car.s + look;
  const pad = drv.bias > -5 && track.pads.find((plate) => {
    const ahead = (plate.s - car.s + track.length) % track.length;
    return ahead < 450 || ahead > track.length - plate.len / 2;
  });
  const target = poseAt(track, targetS, pad ? pad.lateral : trackLineAt(track, targetS) + drv.bias);
  const angle = wrapPi(Math.atan2(target.y - car.y, target.x - car.x) - car.heading);
  const steer = Math.max(-1, Math.min(1, angle * 2.2));

  const gap = car.progress - playerProgress;
  const band = isFinalHalfLap ? 1 : 1 - Math.max(-1, Math.min(1, gap / 1500)) * 0.07;

  // Sharpest corner inside the braking distance.
  const brakeDist = (v * v) / (2 * spec.brake) + 40;
  let kMax = 0;
  const steps = Math.max(1, Math.floor((brakeDist + 60) / 8));
  for (let i = 0; i < steps; i++) {
    const idx = (car.idx + i) % track.samples.length;
    const k = Math.abs(track.samples[idx].k);
    if (k > kMax) kMax = k;
  }
  const inCorner = kMax > 0.004;
  if (inCorner && !drv.inCorner && rng() < drv.mistakeChance) drv.lateBrakeTimer = 0.35;
  drv.inCorner = inCorner;
  if (drv.lateBrakeTimer > 0) {
    drv.lateBrakeTimer -= dt;
    return { steer, throttle: 1, brake: 0, handbrake: 0 };
  }
  // The target speed for the sharpest corner ahead. The 0.7 factor is the
  // racing line: the car drives a wider line than the centreline, so the
  // corner it actually takes is gentler than the centreline curvature.
  const vTarget = Math.sqrt(spec.grip / Math.max(kMax * 0.7, 1e-4)) * drv.skill * band;
  if (v > vTarget + 8) return { steer, throttle: 0, brake: 1, handbrake: 0 };
  return { steer, throttle: v < vTarget ? 1 : 0, brake: 0, handbrake: 0 };
}

function trackLineAt(track, s) {
  const { samples, length } = track;
  const wrapped = ((s % length) + length) % length;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  return samples[lo].line;
}
