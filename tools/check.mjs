// Headless browser check for Kestrel Hook GP (Playwright + the cached
// Chromium). Serves the game itself on :8080, then:
//  - loads the plain page and every ?shot, failing on any console error,
//    pageerror, or request outside the local server;
//  - checks data-shot-ready for every staged shot;
//  - drives 60 s of scripted keys on the plain page and checks that the lap
//    counter advances.
// Usage: node tools/check.mjs   (exit 0 = pass)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const PORT = 8080;
const BASE = `http://localhost:${PORT}`;

const failures = [];
function fail(msg) {
  failures.push(msg);
  console.error('FAIL:', msg);
}

const server = spawn('node', ['serve.ts'], { cwd: repo, env: { ...process.env, PORT: String(PORT) } });
server.stdout.on('data', () => {});
server.stderr.on('data', (d) => fail(`server stderr: ${d}`));
const stopServer = () => { try { server.kill(); } catch { /* already gone */ } };
process.on('exit', stopServer);

// Wait for the server to answer.
for (let i = 0; i < 50; i++) {
  try {
    const res = await fetch(`${BASE}/`);
    if (res.ok) break;
  } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 100));
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
const badRequests = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));
page.on('requestfailed', (req) => badRequests.push(`${req.url()} ${req.failure()?.errorText ?? ''}`));
page.on('request', (req) => {
  if (!req.url().startsWith(`${BASE}/`)) badRequests.push(`external request: ${req.url()}`);
});

try {
  // Plain page: car select screen, no errors.
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const screen = await page.evaluate(() => window.__kestrel?.screen);
  if (screen !== 'select') fail(`plain page screen is ${screen}, expected select`);

  // Every staged shot: loads, marks ready, no errors.
  for (const track of ['hook', 'saltfin']) {
    for (const shot of ['cover', 'start', 'play', 'end', 'select']) {
      const url = `${BASE}/?shot=${shot}&seed=7&car=moth&track=${track}`;
      async function capture() {
        await page.goto(url, { waitUntil: 'load' });
        await page.waitForSelector('html[data-shot-ready="1"]', { timeout: 15000 });
        const state = await page.evaluate(() => {
          const { trackId, screen, phase } = window.__kestrel;
          return { trackId, screen, phase };
        });
        const expectedPhase = { cover: 'racing', play: 'racing', start: 'countdown', end: 'results', select: '' };
        if (state.trackId !== track || state.phase !== expectedPhase[shot]
          || state.screen !== (shot === 'select' ? 'select' : 'race')) {
          fail(`wrong state for ${url}: ${JSON.stringify(state)}`);
        }
        return page.screenshot({ type: 'jpeg', quality: 82 });
      }
      const first = await capture();
      const second = await capture();
      if (!first.equals(second)) fail(`shot ${track}/${shot} is not byte-identical on reload`);
      else console.log(`${track}/${shot}: ready, repeat byte-identical`);
    }
  }

  // Drive with scripted keys and watch the lap advance. The driver is a
  // small autopilot in this script: it reads the player and the racing line
  // from the page and presses the arrow keys, so the lap is genuinely won
  // through input rather than by calling the game's own AI.
  await page.clock.install();
  for (const track of ['hook', 'saltfin']) await driveTrack(track);
} finally {
  await browser.close();
  stopServer();
}

async function driveTrack(track) {
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.clock.runFor(64);
  if (track === 'saltfin') await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter'); // select the Moth and start
  await page.clock.runFor(64);
  if (await page.evaluate(() => window.__kestrel.trackId) !== track) fail(`could not select ${track}`);
  const lap0 = await page.evaluate(() => window.__kestrel?.lap);
  let lap1 = lap0;
  let phase = '';
  await page.keyboard.down('ArrowUp');
  for (let i = 0; i < 1000; i++) {
    const state = await page.evaluate(() => {
      const race = window.__kestrel?.race;
      if (!race) return null;
      const p = race.player;
      const n = race.track.samples.length;
      const ahead = race.track.samples[(p.idx + 25) % n];
      let kMax = 0;
      for (let i = 0; i < 30; i++) {
        kMax = Math.max(kMax, Math.abs(race.track.samples[(p.idx + i) % n].k));
      }
      return {
        x: p.x, y: p.y, heading: p.heading,
        vx: p.vx, vy: p.vy, lap: p.lap, phase: race.phase,
        tx: ahead.x + ahead.nx * ahead.line, ty: ahead.y + ahead.ny * ahead.line,
        kMax,
      };
    });
    if (!state) break;
    lap1 = state.lap;
    phase = state.phase;
    if (phase === 'results' || lap1 > lap0) break;
    const speed = Math.hypot(state.vx, state.vy);
    let angle = Math.atan2(state.ty - state.y, state.tx - state.x) - state.heading;
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    // Steer toward the racing line point ahead.
    if (angle > 0.12) { await page.keyboard.down('ArrowRight'); await page.keyboard.up('ArrowLeft'); }
    else if (angle < -0.12) { await page.keyboard.down('ArrowLeft'); await page.keyboard.up('ArrowRight'); }
    else { await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight'); }
    // Brake for a sharp corner ahead; otherwise stay on the throttle.
    if (state.kMax > 0.008 && speed > 260) {
      await page.keyboard.down('ArrowDown');
    } else {
      await page.keyboard.up('ArrowDown');
    }
    await page.clock.runFor(120);
  }
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowDown');
  console.log(`${track} drive: lap ${lap0} -> ${lap1}, phase ${phase}`);
  if (!(lap1 > lap0)) fail(`lap counter did not advance during the drive (lap ${lap0} -> ${lap1}, phase ${phase})`);
}

if (errors.length) fail(`console/page errors: ${JSON.stringify(errors)}`);
if (badRequests.length) fail(`failed/external requests: ${JSON.stringify(badRequests)}`);
if (failures.length) {
  console.error(`\ncheck FAILED (${failures.length} failure${failures.length > 1 ? 's' : ''})`);
  process.exit(1);
}
console.log('check PASSED: no console errors, no external requests, all shots ready, lap advanced');
