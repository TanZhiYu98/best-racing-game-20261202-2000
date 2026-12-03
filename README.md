# Kestrel Hook GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/TanZhiYu98/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/TanZhiYu98/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Kestrel Hook GP is an original top-down racer with two circuits and three AI rivals.
Brake into the Hook's tight hairpin or carry speed down the Saltfin's long salt-flat
straights before braking for the Gill. Two boost pads on each circuit reward a
detour from the racing line, and the live timing tower shows gaps to the leader.

Three cars, each with its own character: the Bulldog (orange muscle coupe,
fastest on the straights, weakest on grass), the Wasp (yellow open-wheeler,
best grip and braking, slowest top speed) and the Moth (teal rally hatch,
best on grass, drift-happy tail). Pick one on the car-select screen, then
race 3 laps with a countdown start, lap counter, speed readout, minimap and
a results screen.

Play it: `node serve.ts`, then open http://localhost:8080. No build step, no
network — every file the game loads sits under `game/`. Use the left and right
arrows to pick a car and the up and down arrows to choose a circuit. The
`?shot=cover|start|play|end|select` modes take `seed`, `car` and `track` parameters.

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
