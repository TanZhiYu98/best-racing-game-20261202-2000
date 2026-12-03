// Unit tests for the simulation modules (no DOM). Run: node --test tools/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, nearest, surfaceAt, SURFACE, WALL } from '../../game/src/track.js';
import { makeCar, CARS } from '../../game/src/cars.js';
import { stepCar, speedOf } from '../../game/src/physics.js';
import { resolveCarContacts } from '../../game/src/collisions.js';
import { newRace, stepRace, updateLap, positions, togglePause, restartRace, DT } from '../../game/src/race.js';
import { driveRival } from '../../game/src/rivals.js';
import { makeRng } from '../../game/src/rng.js';
import { TRACKS } from '../../game/src/tracks.js';
import { timingRows } from '../../game/src/timing.js';

const NOFX = null;

import { poseAt } from '../../game/src/track.js';

// Place a car at arc position s, facing along the track.
function placeCar(track, model, s, lateral = 0) {
  const pose = poseAt(track, s, lateral);
  const car = makeCar(model, '#fff', pose);
  car.idx = pose.index;
  car.s = pose.s;
  car.prevS = pose.s;
  car.preStart = false;
  return car;
}

function stateHash(race) {
  let h = 2166136261;
  for (const car of race.cars) {
    for (const v of [car.x, car.y, car.heading, car.vx, car.vy, car.lap, car.s]) {
      const bits = new DataView(new ArrayBuffer(8));
      bits.setFloat64(0, v);
      h ^= bits.getUint32(0) ^ bits.getUint32(4);
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

for (const definition of Object.values(TRACKS)) {
test(`${definition.name} is closed and does not overlap itself`, () => {
  const track = buildTrack(definition);
  const { samples, length } = track;
  assert.ok(length > 5000, `track length ${length} should be over 5000 px`);
  // Sections that are far apart along the track must stay further apart than
  // the road + kerb + grass on both sides. "Far apart" means over 1200 px
  // of arc (150 samples) the short way round the loop: the two legs of one
  // corner are one corner, not two sections, so they are exempt — the
  // road-overlap rule below is what binds there.
  const minGap = 2 * (70 + 12 + 60);
  const n = samples.length;
  for (let i = 0; i < n; i += 7) {
    for (let j = 0; j < n; j += 7) {
      const arc = Math.min(Math.abs(j - i), n - Math.abs(j - i));
      if (arc < 150) continue;
      const a = samples[i];
      const b = samples[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(d > minGap, `samples ${i} and ${j} only ${d.toFixed(0)} px apart (min ${minGap})`);
    }
  }
  // No two parts of the road itself overlap, even inside one corner.
  const roadGap = 2 * 70;
  for (let i = 0; i < n; i += 5) {
    for (let j = 0; j < n; j += 5) {
      const arc = Math.min(Math.abs(j - i), n - Math.abs(j - i));
      if (arc < 60) continue;
      const a = samples[i];
      const b = samples[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(d > roadGap, `road samples ${i} and ${j} only ${d.toFixed(0)} px apart (min ${roadGap})`);
    }
  }
  // Length is stable across builds.
  assert.equal(buildTrack(definition).length, length);
});
}

test('grass terminal speed is well under road speed', () => {
  const track = buildTrack({ ...TRACKS.hook, pads: [] });
  // Steer along a line at a fixed lateral offset so each car stays on its
  // surface while the track curves beneath it.
  function followLine(car, lateral) {
    const target = poseAt(track, car.s + 200, lateral);
    const want = Math.atan2(target.y - car.y, target.x - car.x);
    let diff = want - car.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return Math.max(-1, Math.min(1, diff * 2.5));
  }
  const road = placeCar(track, 'bulldog', 100);
  const grass = placeCar(track, 'bulldog', 100, 110); // 110 px off centre: grass
  assert.equal(surfaceAt(110), SURFACE.GRASS);
  for (let i = 0; i < 120 * 8; i++) {
    stepCar(road, { steer: followLine(road, 0), throttle: 1, brake: 0, handbrake: 0 }, track, DT, NOFX);
    stepCar(grass, { steer: followLine(grass, 110), throttle: 1, brake: 0, handbrake: 0 }, track, DT, NOFX);
  }
  const roadSpeed = speedOf(road);
  const grassSpeed = speedOf(grass);
  assert.ok(roadSpeed > 350, `road terminal ${roadSpeed.toFixed(0)} should be over 350 px/s`);
  assert.ok(grassSpeed < roadSpeed * 0.6, `grass ${grassSpeed.toFixed(0)} should be under 60% of road ${roadSpeed.toFixed(0)}`);
});

test('a wall scrape never tunnels through and costs speed', () => {
  const track = buildTrack();
  const car = placeCar(track, 'moth', 100);
  // Point the car at the wall and drive into it.
  const s = track.samples[car.idx];
  car.heading = Math.atan2(s.ny, s.nx);
  car.vx = Math.cos(car.heading) * 400;
  car.vy = Math.sin(car.heading) * 400;
  const before = speedOf(car);
  for (let i = 0; i < 120; i++) {
    stepCar(car, { steer: 0, throttle: 1, brake: 0, handbrake: 0 }, track, DT, NOFX);
  }
  const near = nearest(track, car.x, car.y, -1);
  assert.ok(Math.abs(near.offset) <= WALL + 1, `car is ${near.offset.toFixed(0)} px off centre, past the wall at ${WALL}`);
  assert.ok(speedOf(car) < before, `speed ${speedOf(car).toFixed(0)} should be under ${before.toFixed(0)} after the scrape`);
});

test('overlapping cars separate and conserve momentum', () => {
  const track = buildTrack();
  const a = placeCar(track, 'bulldog', 100);
  const b = placeCar(track, 'wasp', 100);
  b.x = a.x + 10;
  b.y = a.y;
  a.vx = 100; a.vy = 0;
  b.vx = -50; b.vy = 0;
  const pxBefore = a.spec.mass * a.vx + b.spec.mass * b.vx;
  resolveCarContacts([a, b], NOFX);
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(d >= a.spec.wid * 0.6 + b.spec.wid * 0.6 - 1, `cars still overlap at ${d.toFixed(1)} px`);
  const pxAfter = a.spec.mass * a.vx + b.spec.mass * b.vx;
  assert.ok(Math.abs(pxAfter - pxBefore) < Math.abs(pxBefore) * 0.05 + 1, `momentum ${pxBefore.toFixed(1)} -> ${pxAfter.toFixed(1)}`);
});

test('laps count once forward, undo backwards, need the checkpoint', () => {
  const track = buildTrack();
  const race = newRace(7, 'moth', track);
  const car = race.player;
  car.preStart = false;
  const L = track.length;
  car.armed = true;
  car.prevS = 0.8 * L; car.s = 0.05 * L;
  updateLap(car, race);
  assert.equal(car.lap, 1);
  // Crossing back and forth does not double count.
  car.prevS = 0.05 * L; car.s = 0.8 * L;
  updateLap(car, race);
  assert.equal(car.lap, 0);
  // Without the checkpoint, no lap counts.
  car.armed = false;
  car.prevS = 0.8 * L; car.s = 0.05 * L;
  updateLap(car, race);
  assert.equal(car.lap, 0);
});

for (const definition of Object.values(TRACKS)) {
test(`a full AI race on ${definition.name} ends after 3 laps and restarts`, () => {
  const track = buildTrack(definition);
  const race = newRace(7, 'moth', track);
  const driver = { model: 'moth', skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
  let ticks = 0;
  while (race.phase !== 'results' && ticks < 120 * 300) {
    const ctl = driveRival(race.player, driver, track, race.player.progress, false, race.rng, DT);
    stepRace(race, ctl, NOFX);
    ticks++;
  }
  assert.equal(race.phase, 'results', `race did not finish in 300 s (phase ${race.phase}, lap ${race.player.lap})`);
  assert.equal(race.results.length, 4);
  assert.ok(race.cars.every((car) => car.lap === 3), 'every driver must cross the finish');
  for (let i = 1; i < race.results.length; i++) {
    assert.ok(race.results[i].total >= race.results[i - 1].total, 'results out of order');
  }
  restartRace(race, NOFX);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.player.lap, 0);
  assert.equal(race.tick, 0);
});
}

test('pause gives 0 ticks', () => {
  const track = buildTrack();
  const race = newRace(7, 'moth', track);
  const ctl = { steer: 0, throttle: 1, brake: 0, handbrake: 0 };
  stepRace(race, ctl, NOFX);
  const ticks = race.tick;
  togglePause(race);
  assert.equal(race.paused, true);
  stepRace(race, ctl, NOFX);
  stepRace(race, ctl, NOFX);
  assert.equal(race.tick, ticks);
});

test('the same seed gives the same state after 6000 ticks', () => {
  const track = buildTrack();
  function run() {
    const race = newRace(11, 'wasp', track);
    const driver = { model: 'wasp', skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
    for (let i = 0; i < 6000; i++) {
      const ctl = driveRival(race.player, driver, track, race.player.progress, false, race.rng, DT);
      stepRace(race, ctl, NOFX);
    }
    return stateHash(race);
  }
  assert.equal(run(), run());
});

for (const definition of Object.values(TRACKS)) {
test(`${definition.name} AI seeds 1–20 finish within 4 s of each other`, () => {
  const track = buildTrack(definition);
  for (let seed = 1; seed <= 20; seed++) {
    const race = newRace(seed, 'moth', track);
    const driver = { model: 'moth', skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
    let ticks = 0;
    while (race.phase !== 'results' && ticks < 120 * 300) {
      const ctl = driveRival(race.player, driver, track, race.player.progress, false, race.rng, DT);
      stepRace(race, ctl, NOFX);
      ticks++;
    }
    assert.equal(race.phase, 'results', `seed ${seed} did not finish`);
    assert.ok(race.cars.every((car) => car.lap === 3), `seed ${seed}: a rival failed to finish`);
    const times = race.results.map((r) => r.total);
    const spread = Math.max(...times) - Math.min(...times);
    assert.ok(spread < 4, `seed ${seed}: spread ${spread.toFixed(2)} s over 4 s`);
  }
});
}

for (const definition of Object.values(TRACKS)) {
test(`early braking into the tightest corner at ${definition.name} beats late braking`, () => {
  const track = buildTrack(definition);
  // The hairpin is the tightest corner: find its sample index.
  let hairpin = 0;
  let maxK = 0;
  for (let i = 0; i < track.samples.length; i++) {
    if (Math.abs(track.samples[i].k) > maxK) { maxK = Math.abs(track.samples[i].k); hairpin = i; }
  }
  const entryS = track.samples[hairpin].s;
  const L = track.length;
  // Start 1200 px before the hairpin at top speed, race to 200 px past it.
  // The AI drives the car; the "late" run forces full throttle until 200 px
  // before the hairpin, so it arrives too fast and slides wide.
  const rng = makeRng(5);
  function run(forceLate) {
    const startS = (entryS - 1200 + L) % L;
    const car = placeCar(track, 'moth', startS);
    car.vx = Math.cos(car.heading) * 420;
    car.vy = Math.sin(car.heading) * 420;
    const driver = { model: 'moth', skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
    let t = 0;
    let guard = 0;
    while (guard < 120 * 30) {
      const distToHairpin = (entryS - car.s + L) % L;
      const ctl = driveRival(car, driver, track, car.progress, false, rng, DT);
      if (forceLate && distToHairpin < 600 && distToHairpin > 10) {
        ctl.throttle = 1;
        ctl.brake = 0;
      }
      stepCar(car, ctl, track, DT, NOFX);
      t += DT;
      guard++;
      const past = (car.s - entryS + L) % L;
      if (past > 200 && past < L / 2) break;
    }
    return t;
  }
  const early = run(false);
  const late = run(true);
  assert.ok(early < late, `braking early (${early.toFixed(2)} s) should beat braking late (${late.toFixed(2)} s)`);
});
}

test('a boost pad beats driving beside it and expires', () => {
  const track = buildTrack();
  const pad = track.pads[0];
  function drive(lateral) {
    const car = placeCar(track, 'moth', pad.s - 300, lateral);
    car.vx = 300 * Math.cos(car.heading);
    car.vy = 300 * Math.sin(car.heading);
    for (let i = 0; i < 240; i++) advance(car, lateral);
    return car;
  }
  function advance(car, lateral) {
    const target = poseAt(track, car.s + 160, lateral);
    const diff = Math.atan2(target.y - car.y, target.x - car.x) - car.heading;
    const steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(diff), Math.cos(diff)) * 2.5));
    stepCar(car, { steer, throttle: 1 }, track, DT, null);
  }
  const boosted = drive(pad.lateral);
  const control = drive(pad.lateral + 60);
  assert.ok(boosted.s - control.s > 40, `boost gained ${boosted.s - control.s} px`);
  for (let i = 0; i < 120; i++) advance(boosted, pad.lateral);
  assert.equal(boosted.boost, 0);
});

test('start-line progress stays continuous and the live tower reports valid gaps', () => {
  const track = buildTrack();
  const race = newRace(7, 'moth', track);
  const driver = { skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0 };
  for (let i = 0; i < Math.ceil((race.goAt + 30) / DT); i++) {
    const before = race.cars.map((car) => car.progress);
    stepRace(race, driveRival(race.player, driver, track, race.player.progress, false, race.rng, DT), null);
    for (let j = 0; j < before.length; j++) assert.ok(race.cars[j].progress - before[j] > -track.length / 2);
  }
  const rows = timingRows(race, positions(race));
  assert.equal(rows[0].gapText, 'LEAD');
  const gaps = rows.map((row) => row.place === 1 ? 0 : Number(row.gapText));
  assert.ok(gaps.every((gap, i) => gap >= 0 && (!i || gap + 0.05 >= gaps[i - 1])), gaps.join(', '));
});

test('every car has a real livery', () => {
  for (const model of Object.keys(CARS)) {
    for (const car of newRace(7, model, buildTrack()).cars) assert.match(car.livery, /^#[0-9a-f]{6}$/i);
  }
});
