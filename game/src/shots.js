// shots.js — stage a deterministic frame for each screenshot.
// ?shot=start|play|end|select with ?seed= and ?car=. The world is stepped
// with a fixed dt and a seeded RNG, then frozen, so each shot reproduces.
import { newRace, stepRace, forceResults, DT } from './race.js';
import { driveRival } from './rivals.js';

function hairpinEntryS(track) {
  let best = 0;
  let maxK = 0;
  for (let i = 0; i < track.samples.length; i++) {
    if (Math.abs(track.samples[i].k) > maxK) { maxK = Math.abs(track.samples[i].k); best = i; }
  }
  const s = track.samples[best].s;
  return (s - 260 + track.length) % track.length;
}

function aiDrive(race, ticks, fx, until, drifting = false) {
  const driver = race.shotDriver ??= { skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
  for (let i = 0; i < ticks; i++) {
    const ctl = driveRival(race.player, driver, race.track, race.player.progress, false, race.rng, DT);
    if (drifting) ctl.handbrake = 1;
    stepRace(race, ctl, fx);
    fx?.step(DT);
    if (until && until(race)) break;
  }
}

function coverTick(race) {
  let best = 0;
  let score = -Infinity;
  aiDrive(race, 120 * 240, null, (r) => {
    const p = r.player;
    if (p.lap !== r.laps - 1 || r.phase !== 'racing' || p.s < 60 || p.s > 620) return best > 0;
    const nearestRival = Math.min(...r.cars.slice(1).map((c) => Math.hypot(p.x - c.x, p.y - c.y)));
    const rating = (p.boost > 0 ? 150 : 0) - nearestRival;
    if (rating > score) {
      best = r.tick;
      score = rating;
    }
    return false;
  });
  return best;
}

export function stageShot(name, seed, car, track, fx) {
  if (name === 'select') {
    return { screen: 'select', sel: car, race: null, seed, car };
  }
  let race = newRace(seed, car, track);
  fx.reset();
  if (name === 'start') {
    // Step to 4 lights lit; the cars sit on the grid.
    for (let i = 0; i < 252; i++) {
      stepRace(race, { steer: 0, throttle: 0, brake: 0, handbrake: 0 }, fx);
      fx.step(DT);
    }
    race.frozen = true;
    return { screen: 'race', sel: car, race, cameraZoom: 0.95 };
  }
  if (name === 'cover') {
    const tick = coverTick(race);
    race = newRace(seed, car, track);
    if (tick) {
      aiDrive(race, tick, fx);
      race.frozen = true;
      return { screen: 'race', sel: car, race, cameraZoom: 0.70 };
    }
    console.warn('No final-lap cover frame found; staging the corner instead.');
  }
  if (name === 'play' || name === 'cover') {
    const entry = hairpinEntryS(track);
    aiDrive(race, 120 * 240, null, (r) => r.player.lap >= 1 && (r.player.s - entry + track.length) % track.length < 200);
    const tick = race.tick;
    race = newRace(seed, car, track);
    aiDrive(race, tick, fx);
    aiDrive(race, 48, fx, null, true);
    race.frozen = true;
    return { screen: 'race', sel: car, race, seed, car };
  }
  // end: AI-drive to the finish, stop just past the line, show results.
  aiDrive(race, 120 * 300, fx, (r) => r.player.finished);
  let guard = 0;
  while (!(race.player.s > 112 && race.player.s < 170) && guard < 240 && race.phase !== 'results') {
    const driver = { model: race.player.model, skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
    const ctl = driveRival(race.player, driver, race.track, race.player.progress, true, race.rng, DT);
    stepRace(race, ctl, fx);
    fx.step(DT);
    guard++;
  }
  forceResults(race);
  race.frozen = true;
  return { screen: 'race', sel: car, race, seed, car };
}

export function markShotReady() {
  document.documentElement.dataset.shotReady = '1';
}
