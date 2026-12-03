# Kestrel Hook GP — design

An original top-down 2D canvas racer. You pick one of three cars and race three seeded rivals over 3 laps of
**the Kestrel Hook**, a closed circuit shaped like a falcon's hooked beak. Plain static files under `game/`, ES modules,
no library, no network, no sound files. Keyboard (arrows/WASD, Space handbrake, P/Esc pause, R restart) and mouse for
menus.

## The game
Car select → grid → 5 red lights come on one by one, then go out → 3 laps → results → R restart / M menu.
The Hook is quick, but its hairpin and the "Talon" esses punish arriving too fast. Overspeed turns into a slide, the
slide carries you wide onto grass or into the barrier, and both cost time. Brake early, turn in, power out. Rubber-banded
rivals keep the field within a few car lengths, so places keep changing until the flag.

## How each judge criterion is met
1. **Complete racing game in one screenshot.** Every race frame shows asphalt with red/white kerbs and the car on it.
   A minimap in the top-right corner shows the whole Hook outline with a chequered tick at the line. The top-left reads
   `LAP 2/3` and `P2/4`, the bottom-right has a speed gauge with big km/h digits, and the finish line is chequered with a
   gantry. Crossing the line advances the lap, flashes the lap time and, on lap 3, ends the race with a results table.
2. **Fun and depth.** Grip is limited by speed² × curvature, so braking early is faster (we test this). The three cars
   trade top speed, grip and drift. Rivals use the same physics and the rubber band keeps the field close.
3. **Feel and polish.** The camera looks ahead and zooms out with speed. Above 70% of top speed, streaks run along the
   screen edges. Drifting leaves persistent skid marks; grass throws dust; walls throw sparks and give a small shake. The
   start has lights and a "GO!" burst, with wheelspin smoke at launch.
4. **Look and originality.** The layout is named and memorable: main straight, the sweeping "Stoop" right-hander, the
   back straight, the Hook hairpin curling back inside itself, the Talon esses, the final bend. The three silhouettes and
   liveries are very different. The HUD stays in the corners on dark translucent plates and never covers the road ahead.
5. **Structure.** 16 small ES modules in `game/src/`, each named for its one job (see file split). Function names say
   what they do.

## Track: the Kestrel Hook
- The world is about 3200×2000 px: 18 control points on a closed Catmull-Rom spline, resampled every 8 px (about 1100
  samples). Each sample holds its position, tangent, normal, arc length `s`, signed curvature `k` and a racing-line
  offset.
- Road half-width 70, kerb band 12 where |k| is high, grass 60, then a tyre-barrier wall.
- The finish line is at `s = 0` on the main straight, with 4 grid slots staggered behind it and a halfway checkpoint at
  `s ≈ L/2`.
- The track is prerendered once to an offscreen canvas: seeded grass noise, sand run-off outside the hairpin, "KESTREL"
  painted on the straight, and the start gantry.

## Cars (silhouette + handling)
| Car | Silhouette | Top speed | Accel | Grip | Plays like |
|---|---|---|---|---|---|
| **Bulldog** (orange muscle coupe) | long, wide, boxy, twin stripes | highest | mid | low | wins straights, understeers, brake earliest |
| **Wasp** (yellow open-wheeler) | needle nose, 4 exposed wheels, rear wing | lowest | highest | highest | corners flat, loses on straights |
| **Moth** (teal rally hatch) | short, round, roof scoop | mid | mid | low rear | easy drifts, smallest grass penalty |

The rivals drive all three models in their own liveries (red, violet, white), so each silhouette appears at least once.

## Physics (fixed step 1/120 s, same code for player and rivals)
- Velocity is split into forward `vF` and lateral `vL`. Throttle adds `accel·(1 − vF/top)`. Brake removes `brake`, then
  reverses slowly below 20 px/s. Drag and rolling resistance always apply.
- Steering targets a yaw rate of `steer·steerRate·speedFactor`. If the lateral demand `|vF·yaw|` is over
  `grip·surfaceGrip`, yaw is clamped and the excess pushes `vL` outward: the car slides wide.
- The handbrake cuts rear grip, which starts a drift. `vL` decays by `exp(−lateralGrip·dt)`, slip scrubs speed, and
  `drifting = |vL| > 40` drives the skid marks.
- Surfaces:
  - **Road:** grip 1.
  - **Kerb:** grip 0.95, with judder.
  - **Grass:** grip 0.55, heavy drag, terminal speed about 55% (the Moth gets 70%).
  - **Wall:** the car is pushed back inside; normal velocity is reflected ×0.3, tangential kept ×0.85; sparks and shake.
- Car vs car: each car is two circles (nose and tail). Overlaps are separated with an impulse at restitution 0.4,
  3 iterations, with sparks.

## Rivals
- Each rival steers at a look-ahead point on the racing line, `60 + 0.35·speed` px ahead. It brakes when its speed is
  over `sqrt(grip / maxCurvatureAhead)·skill`, checked over its braking distance.
- A seeded personality per rival: skill 0.94–0.99, line bias ±15 px, and a 3% chance per corner of braking late.
- Rubber band: skill is multiplied by `1 − clamp(gap/1500, −1, 1)·0.07`, where gap is the rival's progress minus the
  player's. It is switched off for the last half-lap so the finish is earned. `?seed=` fixes all of this.

## Race rules
- Phases: `menu → countdown → racing → finished → results`; P/Esc or window blur pauses (from countdown and racing).
- Progress is `lap·L + s`. A lap counts only on a forward crossing of `s=0` with the halfway checkpoint armed. A
  backward crossing undoes it. "WRONG WAY" shows after 1 s facing backwards.
- Positions sort by progress, or by finish time once a car has finished.
- When the player finishes, the remaining rivals are simulated silently for up to 30 s. Any still running get
  `now + remaining / their average speed`.

## File split
Repo root (written by us, the starter's shape only): `main.ts` (copy `game/` + `screenshots/` to the output dir, write
`dossier.json` via `buildDossier`), `serve.ts` (local static server for play/screens), `shots.json`,
`vendor/makefun-game.ts` (unchanged), `LICENSE`, `tools/` (dev-only screenshot + check scripts; never in `game/`).
```
game/index.html          canvas + status line + <script type="module" src="./src/main.js">
game/src/main.js         boot: read URL params, build world, fixed-step loop, dispatch to screens
game/src/rng.js          seeded mulberry32 RNG
game/src/track.js        Kestrel Hook points, spline sampling, nearest-sample lookup, surfaceAt
game/src/cars.js         the three car specs: stats, silhouette outlines, liveries
game/src/physics.js      stepCar: integration, grip/slide, surfaces, wall scrape
game/src/collisions.js   resolveCarContacts: car-vs-car separation and impulse
game/src/rivals.js       driveRival: racing-line AI and rubber band
game/src/race.js         phases, countdown, laps, positions, results, pause, restart
game/src/input.js        keyboard state + mouse clicks → controls
game/src/camera.js       follow, look-ahead, speed zoom, shake
game/src/effects.js      skid marks, sparks, dust, speed streaks
game/src/draw-track.js   prerender track to an offscreen canvas, blit it
game/src/draw-cars.js    car silhouettes, shadows, brake lights
game/src/hud.js          lap, position, speed gauge, lap times, minimap, start lights, banners
game/src/menus.js        car-select and results screens with mouse hit-boxes
game/src/shots.js        stageShot: ?shot=start|play|end|select staging
```
The simulation modules (`rng, track, cars, physics, collisions, rivals, race`) never touch the DOM, so `node --test` can
import them.

## Screenshot plan
Canvas 1280×800 (16:10 fills the 768×480 cover cell exactly) saved as JPEG at q≈82, each under 200 KiB. HUD text at
least 28 px so it reads at thumbnail size. `shots.json` lists them in this order (the first by name is the cover):
| File | Query | Shows |
|---|---|---|
| `1-race.jpg` | `?shot=play&seed=7&car=moth` | Lap 2: the teal Moth drifting through the Hook hairpin with skid marks and dust. The red rival Bulldog is half a length ahead on the inside and the white Wasp is right behind. `LAP 2/3`, `P2/4`, ~120 km/h, minimap with 4 close dots. |
| `2-start.jpg` | `?shot=start&seed=7&car=moth` | Wider zoom on the grid: 4 cars behind the chequered line, gantry with 4 of 5 red lights lit, "KESTREL" on the asphalt, `LAP 1/3`, `0 km/h`. |
| `3-finish.jpg` | `?shot=end&seed=7&car=moth` | The Moth crossing the chequered line under a "FINISH — P1" banner, with the results panel at the side: 4 rows with car silhouettes, total times and best laps. |
| `4-select.jpg` | `?shot=select` | Car select: three big silhouettes on cards with stat bars and a track thumbnail labelled "THE KESTREL HOOK". |

`stageShot` resets the world, drives the player with the rival AI (with a scripted handbrake at the hairpin for `play`)
for a fixed number of ticks, freezes the world and sets `data-shot-ready="1"` on `<html>`. Fixed dt, the seeded RNG and
no `Math.random`/`Date` in the simulation make each frame reproducible.

## Edge cases
- **Grass:** slows the car down.
- **Walls:** a scrape never tunnels through, since top speed·dt is less than the wall band.
- **Contacts:** grid spacing is wider than 2 car radii, so no car overlaps at spawn; stacked contacts get 3 iterations.
- **Lap line:** crossed back and forth, it counts only once. A lap without the checkpoint is not counted, even though the
  walls make cutting impossible.
- **Finish:** a rival can be mid-contact when the player finishes.
- **Pause:** during the countdown the lights freeze. Window blur pauses, and focus does not auto-unpause.
- **Resize:** the canvas letterboxes at 16:10 and handles DPR.
- **Restart:** input is cleared, so a held key doesn't carry over.
- **Hidden tab:** the frame accumulator is capped at 0.25 s, so time doesn't pile up.

## Test plan
- **Node unit tests** (`tools/test/*.test.mjs`, `node --test`):
  - the track is closed; non-adjacent samples are more than 2·(70+12+60) px apart; L is stable;
  - grass terminal speed is under 60% of road speed;
  - driving into a wall never puts the car past it, and its speed drops;
  - overlapping cars get separated and momentum is conserved within 5%;
  - laps: a forward crossing counts once, back-and-forth doesn't double count, no checkpoint means no lap;
  - the race ends after 3 laps with results in order, and restart resets everything;
  - pause gives 0 ticks;
  - the same seed gives the same state hash after 6000 ticks;
  - AI-only races on seeds 1..20 finish with a spread under 4 s;
  - braking early into the hairpin beats braking late to a point 200 px after it.
- **Headless browser** (`tools/check.mjs`, Playwright's Chromium against `serve.ts`): load the plain page and every
  `?shot`. Fail on any console error, pageerror, or request outside the local server. Drive 60 s of scripted keys and
  check that the lap counter advances. Check `data-shot-ready` for every stage.
- **Screenshots** (`tools/shoot.mjs`): render each `shots.json` entry and assert ≤256 KiB, long side ≤1280 and short
  side ≥480. Look at all four shrunk to contact-sheet size.
- **Hand-in:** run `MAKEFUN_OUTPUT_DIR=out node main.ts` twice and check that both runs write identical bytes, that
  index.html is ≤1 MiB, and the file count.
