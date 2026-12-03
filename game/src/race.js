// race.js — race state machine: countdown, laps, positions, results.
// Phases: menu -> countdown -> racing -> finished -> results.
import { makeRng, range } from './rng.js';
import { makeCar, MODEL_ORDER, PLAYER_LIVERY, RIVAL_LIVERIES } from './cars.js';
import { stepCar } from './physics.js';
import { resolveCarContacts } from './collisions.js';
import { driveRival, makeRivals } from './rivals.js';
import { recordSplits } from './timing.js';

export const DT = 1 / 120;
export const LAPS = 3;

export function newRace(seed, playerModel, track) {
  const rng = makeRng(seed);
  const models = [...MODEL_ORDER];
  // Seeded rival order: the other two models plus one repeat in a rival livery.
  const rivalModels = [models[(seed + 1) % 3], models[(seed + 2) % 3], models[seed % 3]];
  const cars = [];
  const slots = track.gridSlots;
  const player = makeCar(playerModel, PLAYER_LIVERY[playerModel], slots[2]);
  cars.push(player);
  const drivers = makeRivals(rng, rivalModels);
  for (let i = 0; i < 3; i++) {
    const slot = slots[i === 0 ? 0 : i === 1 ? 1 : 3];
    const car = makeCar(rivalModels[i], RIVAL_LIVERIES[i], slot);
    cars.push(car);
  }
  const names = ['You', 'Rook', 'Iris', 'Vale'];
  cars.forEach((car, index) => {
    Object.assign(car, {
      name: names[index], tag: names[index].slice(0, 3).toUpperCase(),
      progress: car.s - track.length, preStart: true, nextSplit: 0, splits: [],
    });
  });
  return {
    phase: 'countdown', t: 0, tick: 0, seed,
    goAt: 5 * 0.6 + range(rng, 0.3, 0.9),
    raceStart: 0, finishedAt: 0,
    cars, drivers, player, rng,
    // A separate AI driver for the player once it has finished, so it does
    // not share state with any rival's driver.
    playerDriver: { model: playerModel, skill: 0.97, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false },
    paused: false, results: null, laps: LAPS,
    wrongWaySince: 0, track,
  };
}

export function lightsOn(race) {
  if (race.phase !== 'countdown') return 0;
  return Math.min(5, Math.floor(race.t / 0.6) + 1);
}

export function updateLap(car, race) {
  if (car.finished) return;
  const track = race.track;
  const L = track.length;
  const newS = car.s;
  const prevS = car.prevS;
  if (!car.armed && Math.abs(newS - L / 2) < 60) car.armed = true;
  const crossesForward = prevS > 0.75 * L && newS < 0.25 * L;
  const crossesBack = prevS < 0.25 * L && newS > 0.75 * L;
  if (car.preStart && crossesForward) {
    car.preStart = false;
    car.armed = false;
  } else if (crossesForward && car.armed) {
    car.lap++;
    car.armed = false;
    const lapTime = race.t - race.raceStart - car.lapStart;
    car.lapStart = race.t - race.raceStart;
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    if (car.lap >= race.laps) {
      car.finished = true;
      car.finishTime = race.t - race.raceStart;
    }
  } else if (crossesBack && !car.preStart) {
    // Crossed the line backwards: undo the lap.
    if (car.lap === 0) car.preStart = true;
    else car.lap--;
    car.armed = !car.preStart;
  }
  car.prevS = newS;
  car.progress = (car.preStart ? -1 : car.lap) * L + newS;
}

export function positions(race) {
  const cars = [...race.cars];
  cars.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  return cars;
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

function settleRemaining(race) {
  // Finish timing offscreen while keeping the last visible positions.
  const poses = race.cars.map(({ x, y, heading, s, idx, vx, vy }) => ({ x, y, heading, s, idx, vx, vy }));
  const maxTicks = 30 * 120;
  let ticks = 0;
  while (race.cars.some((c) => !c.finished) && ticks < maxTicks) {
    race.t += DT;
    race.tick++;
    stepRaceTick(race, {}, null);
    ticks++;
  }
  race.cars.forEach((car, index) => Object.assign(car, poses[index]));
  for (const car of race.cars) {
    if (!car.finished) {
      const remaining = race.laps * race.track.length - car.progress;
      const avg = Math.max(100, Math.hypot(car.vx, car.vy));
      car.finishTime = (race.t - race.raceStart) + remaining / avg;
      car.finished = true;
    }
  }
  race.results = positions(race).map((car, i) => ({
    place: i + 1, name: car.name, model: car.model, livery: car.livery,
    total: car.finishTime, bestLap: car.bestLap, isPlayer: car === race.player,
  }));
}

function stepRaceTick(race, playerCtl, fx) {
  const track = race.track;
  const isFinalHalfLap = race.player.progress > (race.laps - 0.5) * track.length;
  for (let i = 0; i < race.cars.length; i++) {
    const car = race.cars[i];
    let ctl;
    if (i === 0) {
      ctl = car.finished ? driveRival(car, race.playerDriver, track, race.player.progress, true, race.rng, DT) : playerCtl;
    } else {
      ctl = driveRival(car, race.drivers[i - 1], track, race.player.progress, isFinalHalfLap, race.rng, DT);
    }
    stepCar(car, ctl, track, DT, fx);
    updateLap(car, race);
    recordSplits(car, race);
  }
  resolveCarContacts(race.cars, fx);
}

export function stepRace(race, playerCtl, fx) {
  if (race.paused || race.phase === 'menu' || race.phase === 'results') return;
  race.t += DT;
  race.tick++;
  if (race.phase === 'countdown') {
    if (race.tick % 14 === 0) for (const car of race.cars) fx?.exhaust(car);
    if (race.t >= race.goAt) {
      race.phase = 'racing';
      race.raceStart = race.t;
      for (const car of race.cars) car.lapStart = 0;
      if (fx) fx.go(race.t);
    }
    return;
  }
  stepRaceTick(race, playerCtl, fx);
  // Wrong-way detection for the player.
  const player = race.player;
  const sample = race.track.samples[player.idx];
  const facing = Math.cos(player.heading) * sample.tx + Math.sin(player.heading) * sample.ty;
  if (facing < -0.3) {
    if (!race.wrongWaySince) race.wrongWaySince = race.t;
  } else {
    race.wrongWaySince = 0;
  }
  if (race.phase === 'racing' && player.finished) {
    race.phase = 'finished';
    race.finishedAt = race.t;
  }
  if (race.phase === 'finished' && (race.cars.every((c) => c.finished) || race.t - race.finishedAt > 3)) {
    settleRemaining(race);
    race.phase = 'results';
  }
}

export function forceResults(race) {
  // Settle the unfinished rivals now and show the results (used by the
  // staged end screenshot, which wants the car just past the line).
  if (race.phase !== 'results') {
    settleRemaining(race);
    race.phase = 'results';
  }
}

export function togglePause(race) {
  if (race.phase === 'countdown' || race.phase === 'racing' || race.phase === 'finished') {
    race.paused = !race.paused;
  }
}

export function restartRace(race, fx) {
  const fresh = newRace(race.seed ?? 7, race.player.model, race.track);
  Object.assign(race, fresh);
  if (fx) fx.reset();
}
