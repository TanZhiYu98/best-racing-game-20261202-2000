// shots.js — stage a deterministic frame for each screenshot.
// ?shot=start|play|end|select with ?seed= and ?car=. The world is stepped
// with a fixed dt and a seeded RNG, then frozen, so each shot reproduces.
import { newRace, stepRace, forceResults, DT, lightsOn } from './race.js';
import { driveRival } from './rivals.js';
import { snapCamera } from './camera.js';

function hairpinEntryS(track) {
  let best = 0;
  let maxK = 0;
  for (let i = 0; i < track.samples.length; i++) {
    if (Math.abs(track.samples[i].k) > maxK) { maxK = Math.abs(track.samples[i].k); best = i; }
  }
  const s = track.samples[best].s;
  return (s - 300 + track.length) % track.length;
}

function aiDrive(race, ticks, fx, until) {
  const driver = { model: race.player.model, skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
  for (let i = 0; i < ticks; i++) {
    const ctl = driveRival(race.player, driver, race.track, race.player.progress, false, race.rng, DT);
    stepRace(race, ctl, fx);
    if (until && until(race)) break;
  }
}

export function stageShot(name, params, track, fx) {
  const seed = Number(params.get('seed') || 7);
  const car = params.get('car') || 'moth';
  if (name === 'select') {
    return { screen: 'select', sel: car, race: null, seed, car };
  }
  const race = newRace(seed, car, track);
  if (name === 'start') {
    // Step to 4 lights lit; the cars sit on the grid.
    for (let i = 0; i < Math.floor((4 * 0.6 + 0.1) / DT); i++) {
      stepRace(race, { steer: 0, throttle: 0, brake: 0, handbrake: 0 }, fx);
    }
    race.frozen = true;
    return { screen: 'race', sel: car, race, seed, car, cameraZoom: 0.8 };
  }
  if (name === 'play') {
    // AI-drive the player through lap 1 into the hairpin on lap 2, then
    // handbrake for the last 0.4 s so the drift and skid marks show.
    const entry = hairpinEntryS(track);
    aiDrive(race, 120 * 240, fx, (r) => r.player.lap >= 1 && r.player.s >= entry);
    const driver = { model: race.player.model, skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
    for (let i = 0; i < Math.floor(0.4 / DT); i++) {
      const ctl = driveRival(race.player, driver, race.track, race.player.progress, false, race.rng, DT);
      ctl.handbrake = 1;
      stepRace(race, ctl, fx);
    }
    race.frozen = true;
    return { screen: 'race', sel: car, race, seed, car };
  }
  // end: AI-drive to the finish, stop just past the line, show results.
  aiDrive(race, 120 * 300, fx, (r) => r.player.finished);
  let guard = 0;
  while (!(race.player.s > 10 && race.player.s < 140) && guard < 240) {
    const driver = { model: race.player.model, skill: 0.99, bias: 0, mistakeChance: 0, lateBrakeTimer: 0, inCorner: false };
    const ctl = driveRival(race.player, driver, race.track, race.player.progress, true, race.rng, DT);
    stepRace(race, ctl, fx);
    guard++;
  }
  forceResults(race, fx);
  race.frozen = true;
  return { screen: 'race', sel: car, race, seed, car };
}

export function markShotReady() {
  document.documentElement.dataset.shotReady = '1';
}
