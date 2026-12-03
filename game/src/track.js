// track.js — the Kestrel Hook: a closed circuit as a Catmull-Rom spline,
// resampled by arc length. Every sample carries position, tangent, normal,
// arc length s, smoothed signed curvature k, a racing-line offset and a
// kerb flag. World y points down.
import { makeRng } from './rng.js';
import { TRACKS } from './tracks.js';

// The Kestrel Hook: 20 control points, Catmull-Rom, resampled every 8 px.
// The hairpin (points 13-17) is a genuine U-turn spread over five points,
// so its radius is one the cars can actually follow at the AI's corner
// speed instead of a fold the road cannot draw.
export const CONTROL = [
  [600, 1700], [1500, 1700], [2300, 1690], [2700, 1550], [2800, 1200],
  [2600, 950], [2750, 650], [2550, 350], [2000, 300], [1300, 320],
  [700, 330], [380, 500], [420, 800], [850, 900], [1150, 950],
  [1280, 1050], [1150, 1150], [850, 1200], [500, 1250], [350, 1480],
];

export const HALF_W = 70; // road half width (px)
export const KERB = 12; // kerb band outside the road
export const GRASS = 60; // grass band outside the kerb
export const WALL = HALF_W + KERB + GRASS; // barrier line offset

export const SURFACE = { ROAD: 0, KERB: 1, GRASS: 2, WALL: 3 };

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function densePoints(control) {
  const n = control.length;
  const pts = [];
  const SUB = 24;
  for (let i = 0; i < n; i++) {
    const p0 = control[(i - 1 + n) % n];
    const p1 = control[i];
    const p2 = control[(i + 1) % n];
    const p3 = control[(i + 2) % n];
    for (let j = 0; j < SUB; j++) {
      const t = j / SUB;
      pts.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  return pts;
}

function resample(pts, step) {
  // Walk the dense polyline and emit points every `step` px of arc length.
  // The first point and the per-segment start are copies: the walk advances
  // `a` toward `b` as it emits, and must never mutate the dense points
  // (aliasing pts[0] into out[0] used to fold the track back on itself at
  // the start/finish line, spiking the curvature there).
  const out = [[pts[0][0], pts[0][1]]];
  let acc = 0;
  for (let i = 1; i <= pts.length; i++) {
    const a = [pts[i - 1][0], pts[i - 1][1]];
    const b = pts[i % pts.length];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc + d >= step) {
      const need = step - acc;
      const f = d === 0 ? 0 : need / d;
      const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      out.push(p);
      d -= need;
      acc = 0;
      // continue from the emitted point toward b
      a[0] = p[0]; a[1] = p[1];
    }
    acc += d;
  }
  return out;
}

function smooth(values, window) {
  const n = values.length;
  const half = Math.floor(window / 2);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = -half; j <= half; j++) sum += values[(i + j + n) % n];
    out[i] = sum / window;
  }
  return out;
}

export function buildTrack(def = TRACKS.hook) {
  const pts = resample(densePoints(def.points ?? CONTROL), 8);
  const n = pts.length;
  const samples = new Array(n);
  let length = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const seg = Math.hypot(dx, dy);
    const tx = dx / (seg || 1);
    const ty = dy / (seg || 1);
    samples[i] = {
      x: p[0], y: p[1], tx, ty, nx: -ty, ny: tx,
      s: length, k: 0, line: 0, kerb: false,
    };
    length += seg;
  }
  // Signed curvature: turn angle between neighbouring tangents over 16 px.
  const rawK = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 1 + n) % n];
    const b = samples[(i + 1) % n];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    rawK[i] = Math.atan2(cross, dot) / 16;
  }
  const k = smooth(rawK, 5);
  for (let i = 0; i < n; i++) {
    samples[i].k = k[i];
    samples[i].kerb = Math.abs(k[i]) > 0.004;
  }
  // Racing line: aim inside on corners, looking 10 samples ahead, then blur.
  let line = new Array(n);
  for (let i = 0; i < n; i++) {
    const ahead = k[(i + 10) % n];
    line[i] = Math.max(-45, Math.min(45, -ahead * 2600));
  }
  for (let pass = 0; pass < 3; pass++) line = smooth(line, 3);
  for (let i = 0; i < n; i++) samples[i].line = line[i];

  // Grid slots: 2 rows of 2, staggered behind the finish line (s = 0).
  const gridSlots = [];
  for (let row = 0; row < 2; row++) {
    for (let side = 0; side < 2; side++) {
      const s = length - 60 - row * 70;
      const lateral = side === 0 ? -45 : 45;
      gridSlots.push(poseAt({ samples, length }, s, lateral));
    }
  }
  return {
    def, id: def.id, name: def.name, blurb: def.blurb, theme: def.theme,
    pads: def.pads.map(([s, lateral]) => ({ s, lateral, len: 96, halfW: 34 })),
    cornerCount: samples.filter((p, i) => p.kerb && !samples[(i + n - 1) % n].kerb).length,
    samples, length, checkpointS: length / 2, gridSlots,
    finishIndex: 0,
  };
}

export function poseAt(track, s, lateral) {
  const { samples, length } = track;
  const n = samples.length;
  const wrapped = ((s % length) + length) % length;
  let lo = 0;
  let hi = n - 1;
  // Binary search on the increasing s values (samples are arc-ordered).
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % n];
  const segLen = (b.s - a.s + length) % length || 8;
  const f = Math.min(1, Math.max(0, (wrapped - a.s) / segLen));
  const x = a.x + (b.x - a.x) * f + a.nx * lateral;
  const y = a.y + (b.y - a.y) * f + a.ny * lateral;
  const heading = Math.atan2(a.ty, a.tx);
  return { x, y, heading, index: lo, s: wrapped };
}

export function nearest(track, x, y, hintIndex) {
  const { samples } = track;
  const n = samples.length;
  let best = -1;
  let bestD2 = Infinity;
  const consider = (i) => {
    const s = samples[i];
    const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  };
  if (hintIndex >= 0) {
    for (let d = -40; d <= 40; d++) consider((hintIndex + d + n) % n);
    // If the window's best is far away, the hint was stale: scan everything.
    if (bestD2 > 250 * 250) {
      for (let i = 0; i < n; i++) consider(i);
    }
  } else {
    for (let i = 0; i < n; i++) consider(i);
  }
  const s = samples[best];
  const offset = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { i: best, offset, dist: Math.sqrt(bestD2) };
}

export function surfaceAt(offset) {
  const a = Math.abs(offset);
  if (a <= HALF_W) return SURFACE.ROAD;
  if (a <= HALF_W + KERB) return SURFACE.KERB;
  if (a <= WALL) return SURFACE.GRASS;
  return SURFACE.WALL;
}

// Pre-rendered grass noise seed helper for the track painter.
export function grassRng(seed) {
  return makeRng(seed ^ 0x9e3779b9);
}
