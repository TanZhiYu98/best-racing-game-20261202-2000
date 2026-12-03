# Kestrel Hook GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/TanZhiYu98/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/TanZhiYu98/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Kestrel Hook GP is an original top-down 2D circuit racer: three laps of the
Kestrel Hook against three AI rivals, on a closed loop with a hairpin that
curls back inside itself, a fast Stoop and the Talon esses. Brake early into
the hairpin or slide wide onto the grass and lose the time; the rivals
rubber-band to keep the field close until the last half-lap, so the finish
is earned.

Three cars, each with its own character: the Bulldog (orange muscle coupe,
fastest on the straights, weakest on grass), the Wasp (yellow open-wheeler,
best grip and braking, slowest top speed) and the Moth (teal rally hatch,
best on grass, drift-happy tail). Pick one on the car-select screen, then
race 3 laps with a countdown start, lap counter, speed readout, minimap and
a results screen.

Play it: `node serve.ts`, then open http://localhost:8080. No build step, no
network — every file the game loads sits under `game/`. `?shot=start|play|end|select`
with `?seed=` and `?car=` stages a deterministic frame for screenshots.

Controls: Arrow keys / WASD to drive, Space handbrake, P or Esc pauses,
R restarts, M returns to the menu. Enter starts from car select.

## Development

- `game/src/` — the game, one file per job: `track` (the circuit),
  `cars` (the three cars), `physics` (braking, drift, walls), `collisions`
  (car-vs-car), `rivals` (AI drivers), `race` (phases, laps, results),
  `input`, `camera`, `effects`, `draw-track`, `draw-cars`, `hud`,
  `menus`, `shots`, `main`.
- `tools/test/` — unit tests (`node --test tools/test/race.test.mjs`).
- `tools/check.mjs` — headless Chromium check: no console errors, no
  external requests, every `?shot` ready, a scripted drive that advances
  the lap counter.
- `tools/shoot.mjs` — renders `shots.json` to `screenshots/`.

Design and pseudocode: `docs/design.md`, `docs/pseudocode.md`.
