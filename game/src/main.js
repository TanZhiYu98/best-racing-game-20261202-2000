// main.js — boot, fixed-step loop, rendering. The game runs from static
// files with no network. URL params: ?shot=start|play|end|select,
// ?seed= (default 7), ?car=bulldog|wasp|moth (default moth).
import { buildTrack } from './track.js';
import { TRACKS, TRACK_ORDER } from './tracks.js';
import { newRace, stepRace, togglePause, restartRace, lightsOn, playerPosition, DT } from './race.js';
import { makeInput } from './input.js';
import { makeCamera, updateCamera, snapCamera, applyCamera } from './camera.js';
import { makeEffects } from './effects.js';
import { prerenderTrack, drawTrack, drawGantry, drawPadGlow } from './draw-track.js';
import { drawCar } from './draw-cars.js';
import { drawHud, drawStartLights } from './hud.js';
import { drawRaceSetup, drawResults, handleSetupClick } from './menus.js';
import { stageShot, markShotReady } from './shots.js';
import { makeRng } from './rng.js';
import { kmh, MODEL_ORDER } from './cars.js';
import { speedOf } from './physics.js';

const VIEW_W = 1280;
const VIEW_H = 800;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7);
const carModel = MODEL_ORDER.includes(params.get('car')) ? params.get('car') : 'moth';
const trackId = TRACK_ORDER.includes(params.get('track')) ? params.get('track') : 'hook';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const tracks = Object.fromEntries(TRACK_ORDER.map((id) => [id, buildTrack(TRACKS[id])]));
const kits = new Map();
function trackKit(id) {
  if (!kits.has(id)) {
    const track = tracks[id];
    const backdrop = prerenderTrack(track);
    const fx = makeEffects(backdrop.width, backdrop.height, -backdrop.minX, -backdrop.minY);
    kits.set(id, { track, backdrop, fx });
  }
  return kits.get(id);
}
const cam = makeCamera();
const camRng = makeRng(99);
const input = makeInput(canvas);

let screen = 'select'; // select | race
let sel = carModel;
let selTrack = trackId;
let race = null;
let kit;

function startRace() {
  kit = trackKit(selTrack);
  race = newRace(seed, sel, kit.track);
  screen = 'race';
  kit.fx.reset();
  frame.acc = 0;
  snapCamera(cam, race.player);
  input.clearEdges();
}

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${VIEW_W * scale}px`;
  canvas.style.height = `${VIEW_H * scale}px`;
  return dpr;
}
let dpr = fitCanvas();
window.addEventListener('resize', () => { dpr = fitCanvas(); });
input.setOnBlur(() => {
  if (race && (race.phase === 'countdown' || race.phase === 'racing') && !race.paused) {
    race.paused = true;
  }
});

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (screen === 'select') {
    drawRaceSetup(ctx, sel, selTrack, tracks, VIEW_W, VIEW_H);
    return;
  }
  const { track, backdrop, fx } = kit;
  ctx.fillStyle = track.theme.ground;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Race screen.
  ctx.save();
  applyCamera(ctx, cam, VIEW_W, VIEW_H, camRng);
  drawTrack(ctx, backdrop, fx.skidCanvas);
  drawPadGlow(ctx, track, race.t);
  drawGantry(ctx, track, lightsOn(race));
  for (const car of race.cars) drawCar(ctx, car, car === race.player);
  fx.draw(ctx);
  ctx.restore();
  // Speed streaks and HUD in screen space.
  const player = race.player;
  fx.drawStreaks(ctx, VIEW_W, VIEW_H, Math.min(1, speedOf(player) / player.spec.top),
    Math.atan2(player.vy, player.vx), player.boost > 0, race.tick);
  drawHud(ctx, race, VIEW_W, VIEW_H);
  drawStartLights(ctx, race, VIEW_W);
  if (race.t < fx.goUntil) {
    const p = 1 - (fx.goUntil - race.t) / 0.8;
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2 - 60);
    ctx.scale(1 + 0.6 * (1 - p), 1 + 0.6 * (1 - p));
    ctx.fillStyle = '#3ef0a1';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', 0, 0);
    ctx.restore();
  }
  if (race.phase === 'results') {
    const pos = playerPosition(race);
    ctx.fillStyle = pos === 1 ? '#ffd21a' : '#fff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pos === 1 ? 'FINISH — P1' : `FINISH — P${pos}`, VIEW_W / 2, 165);
    drawResults(ctx, race, VIEW_W, VIEW_H);
  }
  const status = `${track.name} · Lap ${Math.min(player.lap + 1, race.laps)} of ${race.laps}, position ${playerPosition(race)} of 4, ${kmh(speedOf(player))} km/h`;
  if (statusEl.textContent !== status) statusEl.textContent = status;
}

function frame(now) {
  const dtMs = now - (frame.last ?? now);
  frame.last = now;
  const dt = Math.min(0.25, dtMs / 1000);
  if (screen === 'race' && race && !race.frozen) {
    const { fx } = kit;
    frame.acc = (frame.acc ?? 0) + dt;
    while (frame.acc >= DT) {
      frame.acc -= DT;
      if (input.wasPressed('KeyP') || input.wasPressed('Escape')) togglePause(race);
      if (input.wasPressed('KeyR')) restartRace(race, fx);
      if (input.wasPressed('KeyM')) { screen = 'select'; race = null; break; }
      const ctl = input.readControls();
      for (const car of race.cars) car.braking = ctl.brake && car === race.player;
      stepRace(race, ctl, fx);
      if (fx.shakeAmount) { cam.shake = Math.max(cam.shake, fx.shakeAmount); fx.shakeAmount = 0; }
      fx.step(DT);
      updateCamera(cam, race.player, DT, camRng);
    }
    input.clearEdges();
  } else if (screen === 'select') {
    for (const click of input.takeClicks()) {
      const view = canvas.getBoundingClientRect();
      const x = (click.x / view.width) * VIEW_W;
      const y = (click.y / view.height) * VIEW_H;
      const res = handleSetupClick(x, y, sel, selTrack, VIEW_W);
      sel = res.sel;
      selTrack = res.selTrack;
      if (res.start) startRace();
    }
    if (input.wasPressed('ArrowLeft') || input.wasPressed('KeyA')) {
      const order = ['bulldog', 'wasp', 'moth'];
      sel = order[(order.indexOf(sel) + 2) % 3];
    }
    if (input.wasPressed('ArrowRight') || input.wasPressed('KeyD')) {
      const order = ['bulldog', 'wasp', 'moth'];
      sel = order[(order.indexOf(sel) + 1) % 3];
    }
    if (['ArrowDown', 'ArrowUp', 'KeyW', 'KeyS'].some((key) => input.wasPressed(key))) {
      selTrack = TRACK_ORDER[1 - TRACK_ORDER.indexOf(selTrack)];
    }
    if (input.wasPressed('Enter')) startRace();
    input.clearEdges();
  }
  render();
  if (!race || !race.frozen) requestAnimationFrame(frame);
}

if (shotName) {
  if (shotName !== 'select') kit = trackKit(trackId);
  const staged = stageShot(shotName, seed, carModel, tracks[trackId], kit?.fx);
  sel = staged.sel;
  race = staged.race;
  screen = staged.screen === 'select' ? 'select' : 'race';
  if (race) {
    if (staged.cameraZoom) {
      snapCamera(cam, race.player);
      cam.zoom = staged.cameraZoom;
    } else {
      snapCamera(cam, race.player);
    }
  }
  render();
  markShotReady();
} else {
  requestAnimationFrame(frame);
}

// Read-only hook for automated checks (tools/check.mjs): the lap counter
// and race state, so a headless drive can prove a lap advances.
window.__kestrel = {
  get screen() { return screen; },
  get race() { return race; },
  get lap() { return race ? race.player.lap : -1; },
  get phase() { return race ? race.phase : ''; },
  get trackId() { return race?.track.id ?? selTrack; },
};
