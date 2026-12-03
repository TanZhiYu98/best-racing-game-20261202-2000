// Render every shots.json entry with the cached headless Chromium and assert
// the gate's screenshot limits: <=256 KiB, long side <=1280, short side >=480.
// Serves the game itself on :8080. Expects tools/check.mjs to have passed.
// Usage: node tools/shoot.mjs   (writes repo/screenshots/)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, readdirSync, unlinkSync, statSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const PORT = Number(process.env.KESTREL_SHOT_PORT ?? 8080);
const BASE = `http://localhost:${PORT}`;
const SHOTS = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));
const OUT = process.env.KESTREL_SHOT_DIR ?? join(repo, 'screenshots');

const server = spawn('node', ['serve.ts'], { cwd: repo, env: { ...process.env, PORT: String(PORT) } });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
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
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));

let failed = false;
for (const name of readdirSync(OUT)) {
  if (name.endsWith('.jpg') && !SHOTS.some((shot) => shot.name === name)) unlinkSync(join(OUT, name));
}
for (const shot of SHOTS) {
  const path = join(OUT, shot.name);
  await page.goto(`${BASE}/${shot.query}`, { waitUntil: 'load' });
  await page.waitForSelector('html[data-shot-ready="1"]', { timeout: 20000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path, type: 'jpeg', quality: 82 });
  const { size } = statSync(path);
  // JPEG dimensions: read the SOF marker.
  const dims = jpegSize(readFileSync(path));
  const longSide = Math.max(dims.w, dims.h);
  const shortSide = Math.min(dims.w, dims.h);
  const ok = size <= 256 * 1024 && longSide === 1280 && shortSide === 800;
  console.log(`${shot.name}: ${(size / 1024).toFixed(1)} KiB, ${dims.w}x${dims.h} ${ok ? 'OK' : 'FAIL'}`);
  if (!ok) failed = true;
}
await browser.close();
try { server.kill(); } catch { /* gone */ }
if (errors.length) {
  console.error('console/page errors:', JSON.stringify(errors));
  failed = true;
}
if (failed) process.exit(1);
console.log('shoot PASSED: all screenshots within the gate limits');

function jpegSize(buf) {
  // Walk JPEG markers to the Start Of Frame for width/height.
  let i = 2;
  while (i < buf.length - 1) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  throw new Error('no JPEG SOF marker found');
}
