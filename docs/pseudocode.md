# Kestrel Hook GP — pseudocode

Not final code. Units: px, s, rad. `DT = 1/120`. World y points down. Sim modules never touch the DOM.

## main.ts (repo root)
```
out = env.MAKEFUN_OUTPUT_DIR ?? '/output'
mkdir out; copy repo/game -> out/game; copy repo/screenshots -> out/screenshots
caps = { text_max_bytes:163840, screenshots:{max:4,max_bytes:262144}, game_max_files:993,
         game_max_bytes:50331648, game_path_max_bytes:1000 }
try write out/dossier.json = buildDossier(out, caps)      // from ./vendor/makefun-game.ts
catch DossierError -> print each refusal (our own short checker), exitCode 1
```
`serve.ts`: tiny `node:http` static server over `game/` on :8080 with MIME types and a 404 for anything else.

## rng.js
```
makeRng(seed): a = seed>>>0; return next() -> mulberry32 step, float in [0,1)
range(rng, lo, hi) = lo + rng()*(hi-lo)
```

## track.js
```
CONTROL = [(600,1700),(1500,1700),(2300,1690),(2700,1550),(2800,1200),(2600,950),(2750,650),
           (2550,350),(2000,300),(1300,320),(700,330),(380,500),(420,800),(800,850),
           (1000,1000),(700,1150),(400,1300),(380,1550)]        // tune so the separation test passes
HALF_W=70  KERB=12  GRASS=60  WALL = HALF_W+KERB+GRASS
buildTrack():
  pts = closed Catmull-Rom through CONTROL, dense; resample at 8 px arc spacing
  for i: tangent = norm(p[i+1]-p[i-1]); normal = (-t.y, t.x); s[i]; k[i] = signed turn angle / 16
  smooth k (window 5)
  line[i] = clamp(-k_smoothed(i+10 ahead) * 2600, -45, 45)   // inside on corners; box-blur 3 passes
  kerb[i] = |k| > 0.004
  return { samples, length:L, finishIndex:0, checkpointS:L/2, gridSlots: 4 poses behind s=0 }
nearest(track, x, y, hintIndex): search hint±40 samples (full scan if hint<0); return {i, offset: dot(pos-p[i], normal[i])}
surfaceAt(offset): |o|<=HALF_W ->ROAD; <=HALF_W+KERB ->KERB; <=WALL ->GRASS; else WALL
pointAt(track, s, lateral): sample at s mod L, plus normal*lateral
```

## cars.js
```
CARS = {
 bulldog: {top:560, accel:300, brake:620, grip:900,  rearGrip:0.85, steerRate:2.4, mass:1.4, grassKeep:0.55, len:46, wid:24, outline:[...boxy]},
 wasp:    {top:480, accel:400, brake:700, grip:1250, rearGrip:1.0,  steerRate:3.0, mass:0.8, grassKeep:0.50, len:40, wid:20, outline:[...needle+wing]},
 moth:    {top:520, accel:330, brake:640, grip:1000, rearGrip:0.70, steerRate:2.8, mass:1.0, grassKeep:0.70, len:34, wid:22, outline:[...round+scoop]} }
LIVERIES: player per car; rivals red, violet, white
makeCar(model, livery, pose) -> {model, x,y,heading, vx,vy, yaw:0, lap:0, s, idx, armed:false,
                                 progress, finished:false, finishTime, bestLap, lapStart, drifting, surface}
```

## physics.js
```
stepCar(car, ctl{steer∈[-1,1], throttle, brake, handbrake}, track, dt, fx):
  f = (cos h, sin h); r = (-f.y, f.x); vF = dot(v,f); vL = dot(v,r)
  surf grip g = {ROAD:1, KERB:0.95, GRASS:0.55}[car.surface]
  if throttle: vF += spec.accel*(1 - vF/spec.top)*dt
  if brake: vF > 20 ? vF -= spec.brake*dt : vF -= 120*dt (reverse, floor -80)
  vF -= (0.15*vF + 0.0006*vF*|vF|)*dt
  if GRASS: vF -= (vF - spec.top*spec.grassKeep) * 1.8*dt when above that
  speedFactor = min(1, |vF|/120) / (1 + |vF|/700)
  yaw = ctl.steer * spec.steerRate * speedFactor * sign(vF)
  demand = |vF*yaw|; limit = spec.grip*g*(handbrake ? 0.55 : 1)
  if demand > limit: excess = (demand-limit)/max(demand,1); yaw *= (1 - 0.6*excess); vL += -sign(yaw)*sign(vF)*excess*|vF|*0.9*dt*8
  lateralGrip = 9 * g * spec.rearGrip * (handbrake ? 0.3 : 1)
  vL *= exp(-lateralGrip*dt); vF -= |vL|*0.35*dt*sign(vF)   // slip scrubs speed
  h += yaw*dt; v = f'*vF + r'*vL (with the new heading); pos += v*dt
  n = nearest(track, pos, car.idx); car.idx = n.i; car.surface = surfaceAt(n.offset)
  if WALL: push pos back to offset = sign*WALL; split v into normal/tangent of the track normal;
           vn = -vn*0.3; vt *= 0.85; fx.spark(pos, |vn|), fx.shake(min(6, |vn|/60)); car.surface = GRASS
  car.drifting = |vL| > 40 and |vF| > 80
  if car.drifting or (ctl.brake and |vF|>200): fx.skid(car)
  if GRASS and |vF|>60: fx.dust(car)
```

## collisions.js
```
circles(car): two circles of radius wid*0.6 at ±len*0.25 along heading
resolveCarContacts(cars, fx): repeat 3:
  for each pair a,b, each circle pair: d = cb - ca; pen = ra+rb-|d|
    if pen>0: n = d/|d|; move a by -n*pen*mb/(ma+mb), b by +n*pen*ma/(ma+mb)
      vrel = dot(vb-va, n); if vrel<0: j = -(1+0.4)*vrel/(1/ma+1/mb); va -= n*j/ma; vb += n*j/mb
      fx.spark(contact point, -vrel)
```

## rivals.js
```
makeRivals(rng, playerModel): 3 drivers, models = all three cars (in seeded order), each:
  {skill: range(0.94,0.99), bias: range(-15,15), mistakeChance:0.03, lateBrakeTimer:0}
driveRival(car, drv, track, playerProgress, isFinalHalfLap, rng) -> ctl:
  v = speed; look = 60 + 0.35*v
  target = pointAt(track, car.s + look, track.line[at s+look] + drv.bias)
  angle = wrapPi(atan2(target-pos) - heading); steer = clamp(angle*2.2, -1, 1)
  gap = car.progress - playerProgress
  band = isFinalHalfLap ? 1 : 1 - clamp(gap/1500, -1, 1)*0.07
  brakeDist = v*v / (2*spec.brake) + 40
  kMax = max |k| over samples in [s, s+brakeDist+60]
  vTarget = sqrt(spec.grip / max(kMax, 1e-4)) * drv.skill * band
  on entering a new corner (kMax crosses 0.004): if rng() < mistakeChance: lateBrakeTimer = 0.35
  if lateBrakeTimer>0: lateBrakeTimer -= dt; return {steer, throttle:1}
  return v > vTarget+8 ? {steer, brake:1} : {steer, throttle: v < vTarget ? 1 : 0}
```

## race.js
```
newRace(seed, playerModel, track) -> {phase:'countdown', t:0, lights:0, goAt, cars[4], drivers[3],
                                      rng, paused:false, results:null, tick:0, laps:3}
  rng = makeRng(seed); player at grid slot 2 (2nd row), rivals fill the rest
  goAt = 5*0.6 + range(0.3,0.9)
stepRace(race, playerCtl, track, fx, dt):
  if race.paused or phase in {menu, results}: return
  race.t += dt; race.tick++
  countdown: lights = min(5, floor(t/0.6)+1)... hold until t >= goAt -> phase 'racing', raceStart = t, fx.go()
             cars do not move (throttle shows wheelspin smoke only)
  racing/finished: for each car: ctl = player ? playerCtl (or AI when finished) : driveRival(...)
                   stepCar; updateLap(car); resolveCarContacts(cars)
  positions = sort cars by (finished ? -1e9 + finishTime : -progress)
  if player.finished and phase=='racing': phase='finished'; finishedAt = t
  if phase=='finished' and (all finished or t - finishedAt > 3): settleRemaining(); phase='results'
updateLap(car):
  newS = track s at car.idx
  if !car.armed and |newS - L/2| < 60: car.armed = true
  if prevS > 0.75L and newS < 0.25L and car.armed: car.lap++; car.armed=false; record lap time/best
       if car.lap == laps: car.finished = true; car.finishTime = t - raceStart
  if prevS < 0.25L and newS > 0.75L: car.lap = max(0, car.lap-1); car.armed = true   // backward over the line
  car.progress = car.lap*L + newS; wrongWay timer if dot(heading, tangent) < -0.3
settleRemaining(): silently stepRace with AI-only up to 30 s sim; still unfinished cars:
  finishTime = now + (laps*L - progress)/max(avgSpeed, 100)
togglePause(race): only in countdown/racing/finished
restart(race): newRace(same seed, same model); input.clear()
```

## input.js
```
keys = Set; keydown/keyup listeners (preventDefault on arrows/space); blur -> keys.clear(), onBlur()
readControls(): steer = (right|D) - (left|A); throttle = up|W; brake = down|S; handbrake = Space
edges: wasPressed(code) for P/Esc/R/M/Enter
mouse: click -> canvas coords via letterbox transform -> queue for menus
```

## camera.js
```
camera {x,y,zoom,shake}
updateCamera(cam, car, dt): ahead = car.v*0.45; target = car.pos + ahead
  cam.pos lerps toward target (rate 6/s); zoom lerps to 1.15 - 0.35*min(1, speed/top)
  shake decays ×exp(-8dt); offset = seeded jitter * shake
apply(ctx, cam, view): translate(view center) scale(zoom) translate(-cam.pos + shakeOffset)
```

## effects.js
```
skid layer = offscreen canvas the size of the world bbox; skid(car): draw 2 short dark segments from the
  last rear-wheel positions to the current ones (alpha 0.35); persistent until restart
particles ring buffer (max 300): spark(pos,power) orange streaks life 0.3; dust(car) tan puffs life 0.8
stepEffects(dt); drawEffects(ctx)
speedStreaks(ctx, view, speedRatio): if > 0.7: draw 24 thin white lines at screen edges, length ∝ ratio
go(): flash "GO!" scale-in banner for 0.8 s; launch smoke behind every car
```

## draw-track.js
```
prerenderTrack(track, rng): offscreen canvas: grass base + seeded noise dots; sand on the outside of the hairpin;
  barrier ribbon (red/white blocks) at offset ±WALL; road polygon (left/right edges) dark grey;
  kerbs where kerb[i] (alternating red/white every 2 samples) both edges; white edge lines;
  chequered finish band at s=0 across the road; grid boxes; "KESTREL" text on the main straight;
  corner name boards outside: "STOOP", "THE HOOK", "TALON"
drawTrack(ctx): drawImage(prerendered); drawImage(skidLayer)
drawGantry(ctx, lights): post + bar over the finish line with 5 lamps (lit red, or all dark after GO)
```

## draw-cars.js
```
drawCar(ctx, car, isPlayer): save; translate, rotate(heading)
  shadow (offset 4,4 alpha .3); outline path from spec.outline filled with livery;
  model details: bulldog stripes, wasp exposed wheels + wing, moth roof scoop
  brake lights red-bright when braking; player gets a small white arrow marker above
```

## hud.js
```
plate(ctx, x,y,w,h): rounded rect, rgba(10,12,18,.65)
drawHud(ctx, race, view):
  top-left plate: "LAP 2/3" (40px bold), "P2/4" (40px), last/best lap (20px)
  bottom-right: speed gauge arc 0..top, needle, number = round(speed*0.42) "KM/H" (48px)
  top-right: minimap = track polyline scaled into 260×170, chequered tick at s=0, dots per car (player ringed)
  centre-top banners only: countdown digits / "GO!" / "FINAL LAP" / "WRONG WAY" / "PAUSED"
drawStartLights(ctx, lights): 5 big circles top-centre during countdown
```

## menus.js
```
drawCarSelect(ctx, sel, t): title "KESTREL HOOK GP"; 3 cards with big rotated silhouette, name, stat bars
  (speed, accel, grip, drift); track thumbnail; hit-boxes [card0..2, startButton]
handleSelect(input): left/right or click a card -> sel; Enter or click START -> newRace
drawResults(ctx, race): panel at the right: rows place, silhouette, name, total time, best lap; player highlighted;
  "R restart · M menu" + clickable buttons
```

## shots.js
```
stageShot(name, params) -> {screen, race}:
  select: screen = SELECT, sel = 'moth'
  start:  race = newRace(seed, car); step until t = 4*0.6+0.1 (4 lights lit), cars still; camera zoom 0.8 on grid
  play:   race; player driven by driveRival(own driver, skill .99); step until lap==1 and s is
          40 px into the hairpin entry; add handbrake for the last 0.4 s; snap camera (no lerp lag)
  end:    race; AI-drive until the player's finish tick; stop with the car 30 px past the line; phase results overlay
  all: freeze (paused flag without the PAUSED banner); render once; document.documentElement.dataset.shotReady = '1'
```

## main.js (game)
```
params = URLSearchParams: shot, seed (default 7), car (default moth)
track = buildTrack(); view = fitCanvas(1280×800 logical, letterbox, DPR)
if shot: state = stageShot(...) else state = {screen: SELECT}
loop(now): acc += min(0.25, (now-last)/1000)
  while acc >= DT: handle edges (P/Esc pause, R restart, M menu); stepRace/stepEffects/updateCamera; acc -= DT
  render: clear; if race: apply camera; drawTrack; drawGantry; cars; effects; restore; speedStreaks; drawHud
          SELECT -> drawCarSelect; RESULTS -> drawResults over the frozen race
  update #status text (lap/position) for screen readers when it changes
requestAnimationFrame(loop)
```

## tools/ (dev only, not shipped)
```
shoot.mjs: start serve.ts; Playwright chromium viewport 1280×800; for each shots.json entry: goto query,
  wait for shotReady, screenshot jpeg q82 -> screenshots/<name>; assert bytes ≤ 262144
check.mjs: collect console 'error' + pageerror + requests not to localhost:8080; load / and every query; fail if any
test/*.test.mjs: node --test cases listed in design.md "Test plan"
```
