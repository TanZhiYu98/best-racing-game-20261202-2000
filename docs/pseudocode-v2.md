# Kestrel Hook GP v2 — pseudocode

This is pseudocode, not final code. Each section changes one module. "UNCHANGED" means leave that part of the file alone.
Names in `code font` are the identifiers to use. Units are px, s and rad. World y points down. Plan: `docs/design-v2.md`.
Work order (P0 → P2): §3, §6, §9, §10 bug fixes → §1, §2 tracks → §4, §5 boost → §7 timing → §12, §13 HUD/menus →
§14 main → §15 shots → §11 cars, §10b scenery → §16 tests/tools.

---

## 1. `game/src/tracks.js` (NEW, data only, no DOM)

```
export TRACK_ORDER = ['hook', 'saltfin']

export TRACKS = {
  hook: {
    id: 'hook', name: 'THE KESTREL HOOK', short: 'Kestrel Hook',
    blurb: 'Hairpin and esses — brake early',
    points: <the v1 CONTROL list, all 20 points, copied unchanged>,
    surface: { road: 1.0, kerb: 0.95, offGrip: 0.55, offKeep: 0.7 },   // equals v1 constants
    theme: {
      ground: '#3f7a34', groundNoise: [63,122,52],    // v1 grass
      runoff: '#c9b078',                               // sand trap colour (v1)
      asphalt: '#33363b', edge: 'rgba(240,240,235,0.85)',
      kerbA: '#d23b2e', kerbB: '#f2ede2',
      barrierA: '#d23b2e', barrierB: '#f2ede2',
      word: 'KESTREL', scenery: 'trees',
    },
    boards: [ {f:0.12, text:'STOOP'}, {f:0.48, text:'THE HOOK'}, {f:0.72, text:'TALON'} ],  // v1
    pads: [ {s: 520, lateral: +28}, {s: 4700, lateral: -28} ],
  },
  saltfin: {
    id: 'saltfin', name: 'THE SALTFIN', short: 'Saltfin',
    blurb: 'Flat-out fin, slick salt — mind the Gill',
    points: [[700,1750],[1500,1765],[2400,1745],[2950,1650],[3150,1400],[3050,1080],[2750,780],
             [2350,500],[2000,280],[1780,230],[1600,330],[1380,560],[1180,800],[1000,880],
             [1080,1040],[900,1140],[650,1300],[430,1500],[450,1680]],
    surface: { road: 0.93, kerb: 0.9, offGrip: 0.45, offKeep: 0.85 },
    theme: {
      ground: '#e7e1d1', groundNoise: [214,206,188],
      runoff: '#d39a52',
      asphalt: '#2c3038', edge: 'rgba(250,250,245,0.9)',
      kerbA: '#2f6fd6', kerbB: '#f4f4f0',
      barrierA: '#1b1b1b', barrierB: '#f2c230',
      word: 'SALTFIN', scenery: 'mesas',
    },
    boards: [ {f:0.35, text:'PECTORAL'}, {f:0.65, text:'DORSAL'}, {f:0.80, text:'GILL'}, {f:0.94, text:'TAILSWEEP'} ],
    pads: [ {s: 700, lateral: +28}, {s: 3500, lateral: -28} ],
  },
}

export PAD = { len: 96, halfW: 34, boostTime: 0.9, topMul: 1.22, push: 360 }
```

Notes: a pad's `s` is arc length from the finish line. The lateral sign follows the sample normal `(nx, ny) = (-ty, tx)`.
Whichever side that turns out to be on screen is fine, as long as the pad is on the road: |lateral| + halfW = 62 < HALF_W 70.

## 2. `game/src/track.js`

```
import { TRACKS } from './tracks.js'
export CONTROL = TRACKS.hook.points            // back-compat export; nothing in game/ needs it

densePoints(points)                             // was densePoints(): use `points` instead of CONTROL
  same body, with CONTROL replaced by points

export buildTrack(def = TRACKS.hook)
  pts = resample(densePoints(def.points), 8)    // resample, smooth, curvature, racing line: UNCHANGED
  ... v1 body unchanged up to and including gridSlots ...
  pads = def.pads.map(p => ({ s: p.s, lateral: p.lateral, len: PAD.len, halfW: PAD.halfW }))
  return { samples, length, checkpointS: length/2, gridSlots, finishIndex: 0,
           id: def.id, name: def.name, def, theme: def.theme, surface: def.surface, pads }

export padAt(track, s, offset)                  // → the pad under (s, offset), or null
  for pad of track.pads:
    ds = wrapSigned(s - pad.s, track.length)    // into (-L/2, L/2]
    if |ds| <= pad.len/2 and |offset - pad.lateral| <= pad.halfW: return pad
  return null

wrapSigned(d, L): d = ((d % L) + L) % L; if d > L/2: d -= L; return d
```

`poseAt`, `nearest`, `surfaceAt`, `SURFACE`, `HALF_W/KERB/GRASS/WALL` and `grassRng` stay UNCHANGED.

## 3. `game/src/cars.js`

```
makeCar(model, livery, pose)                    // add fields:
  ... v1 fields ...
  boost: 0,             // seconds of boost left
  preStart: true,       // on the grid, before the first crossing of the line (B7)
  splits: [], nextSplit: 0,   // timing (§7)
  name: '', tag: '',    // set by race.js

export PLAYER_TAG = 'YOU'
export RIVAL_NAMES = [ {name:'Ines Corra', tag:'COR'}, {name:'Tomas Bell', tag:'BEL'}, {name:'Kit Haldane', tag:'HAL'} ]
```

Invented names, not real drivers. Car specs, `PLAYER_LIVERY`, `RIVAL_LIVERIES`, `MODEL_ORDER` and `kmh` stay UNCHANGED.

## 4. `game/src/physics.js` — `stepCar(car, ctl, track, dt, fx)`

Changes are marked with ★. Everything else is v1.

```
spec = car.spec; surf = car.surface
★ S = track.surface ?? { road:1, kerb:0.95, offGrip:0.55, offKeep:0.7 }
★ gripMul = surf==ROAD ? S.road : surf==KERB ? S.kerb : S.offGrip
★ boosting = car.boost > 0
★ top = spec.top * (boosting ? PAD.topMul : 1)

if ctl.throttle: vF += spec.accel * (1 - vF/top) * dt        // ★ top instead of spec.top
★ if boosting and vF < top: vF += PAD.push * dt
brake, drag: UNCHANGED
if surf == GRASS:
  ★ grassTarget = spec.top * spec.grassKeep * S.offKeep        // v1 used the constant 0.7
  if vF > grassTarget: vF -= (vF - grassTarget) * 5 * dt
steering / grip / slide / integration / nearest / wall: UNCHANGED

★ after car.surface is set (and after the wall push-back):
  if car.boost > 0: car.boost = max(0, car.boost - dt)
  if car.surface == ROAD and padAt(track, car.s, near.offset):
     if car.boost < PAD.boostTime - 0.05 and fx: fx.boostKick(car)  // one-shot burst only on a fresh pickup
     car.boost = PAD.boostTime
  if fx and car.boost > 0: fx.flame(car)

drifting, skid, dust: UNCHANGED
```

The decay order matters for the test in §16: the decay happens once per tick, so after leaving the pad, boost reaches 0
in about 0.9 s. In the wall branch, `near.offset` is the pre-push offset, which is fine because a pad never sits at the
wall.

## 5. `game/src/rivals.js`

```
driveRival(car, drv, track, playerProgress, isFinalHalfLap, rng, dt)
  ... look / targetS as v1 ...
  lateral = trackLineAt(track, targetS) + drv.bias
  ★ if drv.bias > -5:                                   // "pad hunters", derived from bias: no new rng draw
      for pad of track.pads:
        ahead = wrap0L(pad.s - car.s, track.length)     // in [0, L)
        if ahead < 450: w = 1 - ahead/450 * 0.5; lateral = lateral*(1-w) + pad.lateral*w; break
  target = poseAt(track, targetS, lateral)
  steer: UNCHANGED
  band, brakeDist, kMax, mistakes: UNCHANGED
  ★ grip = spec.grip * (track.surface?.road ?? 1)
  vTarget = sqrt(grip / max(kMax*0.7, 1e-4)) * drv.skill * band
  ★ if car.boost > 0: (no change: braking is decided from the actual speed, so a boosted car brakes earlier by itself)
  rest UNCHANGED
```

`makeRivals` stays UNCHANGED. Don't add rng draws, because that would shift every seed's personalities in a way nobody
looked at.

## 6. `game/src/race.js`

```
import { PLAYER_LIVERY, RIVAL_NAMES, PLAYER_TAG } from './cars.js'
import { recordSplits } from './timing.js'

newRace(seed, playerModel, track)
  ...
  ★ player = makeCar(playerModel, PLAYER_LIVERY[playerModel], slots[2])     // B1: was 'player'
  ★ player.name = 'You'; player.tag = PLAYER_TAG
  for i in 0..2: car = makeCar(rivalModels[i], liveries[i], slot); ★ car.name = RIVAL_NAMES[i].name; car.tag = RIVAL_NAMES[i].tag
  ★ for car of cars: car.progress = car.s - track.length        // just behind 0: the grid is before the line (B7)
  rest UNCHANGED (playerDriver, goAt, ...)

updateLap(car, race)
  L = track.length; newS = car.s; prevS = car.prevS
  if !car.armed and |newS - L/2| < 60: car.armed = true
  forward = prevS > 0.75L and newS < 0.25L
  backward = prevS < 0.25L and newS > 0.75L
  ★ if car.preStart:
      if forward: car.preStart = false                 // first crossing: the race distance starts here, no lap counted
      car.prevS = newS
      car.progress = car.preStart ? newS - L : newS
      return
  v1 lap / undo / finish logic UNCHANGED (forward && armed → lap++ ...; backward → undo)
  car.prevS = newS
  car.progress = car.lap * L + newS

stepRaceTick(race, playerCtl, fx, silent)
  for each car: ... stepCar; updateLap(car, race); ★ recordSplits(car, race)
  resolveCarContacts: UNCHANGED

stepRace(race, playerCtl, fx)
  if race.phase == 'countdown':
    ★ if fx and race.tick % 9 == 0: for car of race.cars: fx.exhaust(car)
    ... v1 GO logic UNCHANGED ...

settleRemaining: results rows ★ add name: car.name, tag: car.tag
```

Check: the lap test in `race.test.mjs` builds cars with `placeCar` (makeCar gives `preStart: true`). The v1 test
"laps count once forward…" expects a forward crossing **with** the checkpoint armed to count a lap. With `preStart`, the
first crossing is swallowed. **Fix in the test helper, not the game:** `placeCar` sets `car.preStart = false`. The car is
then mid-race, which is what that helper means. Record this change in the commit message.

`positions` is UNCHANGED (it sorts by progress, which is now monotonic from the grid).

## 7. `game/src/timing.js` (NEW, no DOM)

```
export SPLITS_PER_LAP = 16

export recordSplits(car, race)
  if race.phase not in ('racing','finished') or car.preStart: return
  step = race.track.length / SPLITS_PER_LAP
  t = race.t - race.raceStart
  while car.progress >= car.nextSplit * step and car.nextSplit <= race.laps * SPLITS_PER_LAP:
    car.splits[car.nextSplit] = t
    car.nextSplit += 1

export timingRows(race, order)   // order = positions(race), passed in by hud.js
                                 // → [{car, place, tag, livery, gapText, isPlayer}]
  leader = order[0]
  rows = []
  for (i, car) of order:
    if i == 0: gap = 0
    else if car.finished and leader.finished: gap = car.finishTime - leader.finishTime
    else:
      k = car.nextSplit - 1
      gap = (k >= 0 and leader.splits[k] != undefined) ? car.splits[k] - leader.splits[k] : 0
      gap = max(0, gap)
    gapText = i == 0 ? 'LEAD' : '+' + gap.toFixed(2)
    rows.push({ car, place: i+1, tag: car.tag, livery: car.livery, gapText, isPlayer: car === race.player })
  return rows
```

There is no circular import: `race.js` imports `recordSplits` from `timing.js`, `timing.js` imports nothing from
`race.js`, and `hud.js` imports both.

## 8. `game/src/camera.js`

```
updateCamera(cam, car, dt, rng)
  targetZoom = 1.15 - 0.35*min(1, speed/car.spec.top)
  ★ if car.boost > 0: targetZoom -= 0.08
  ★ targetZoom = max(0.62, targetZoom)
  rest UNCHANGED
```

`snapCamera` and `applyCamera` stay UNCHANGED. Shots set `cam.zoom` explicitly after the snap (§15).

## 9. `game/src/effects.js`

```
makeEffects(worldW, worldH, ox, oy)   // signature UNCHANGED
  state adds: skidTick: new Map(), tick: 0

  step(dt): this.tick += 1; v1 particle update UNCHANGED       // tick advances once per sim step
  reset(): v1 + skidTick.clear(); tick = 0

  ★ skid(car)                                                  // B2: break the stroke when skidding stopped
      last = skidTick.get(car)
      continuous = last !== undefined and this.tick - last <= 2
      compute the rear wheel points as v1
      if continuous and prev: draw the two segments as v1
      lastWheel.set(car, points); skidTick.set(car, this.tick)
      // also: if continuous but the jump > 40 px (wall push), skip drawing that segment

  ★ flame(car)                       // called every tick while boosting
      back = car.spec.len*0.5 + 2; rear = car pos - heading*back
      push { kind:'flame', x, y, vx: -heading*120 + jitter(±30), vy: likewise, life:0.22, max:0.22 }

  ★ boostKick(car): 8 flame particles with a wider spread + shake(1.5)

  ★ exhaust(car)                     // countdown puffs
      push { kind:'puff', x,y at the rear, vx/vy small backwards + jitter, life:0.9, max:0.9 }

  draw(ctx)
    spark / dust: UNCHANGED
    ★ flame: a = life/max; ctx.globalCompositeOperation = 'lighter'
             colour lerp from '#ffd36b' (a=1) through '#ff7a1a' to '#5aa8ff' (a→0), radius 3 + 5*a
             restore the composite to 'source-over' after the loop
    ★ puff:  rgba(200,200,200, 0.35*a), radius 4 + (1-a)*12

  ★ drawStreaks(ctx, viewW, viewH, ratio, heading, boosting, tick)   // B3, replaces v1
      if ratio <= 0.7 and !boosting: return
      strength = boosting ? 1 : (ratio-0.7)/0.3
      dir = (cos(heading), sin(heading))                     // screen space = world space (camera does not rotate)
      n = boosting ? 34 : 22
      for i in 0..n-1:
        h = hash32(i*7919 + tick*104729)                      // integer hash, deterministic
        edge band: pick x,y within 150 px of a random edge from h (never the centre 60% box)
        len = 40 + 140*strength * ((h>>8 & 255)/255)
        alpha = 0.10 + 0.25*strength; colour white, or pale blue when boosting
        line from (x,y) to (x - dir.x*len, y - dir.y*len), width 2
```

`hash32` is a small local integer mixer (xorshift/imul). It's used for streak placement only, never in the sim.

## 10. `game/src/draw-track.js`

```
import { drawScenery } from './draw-scenery.js'
import { HALF_W, KERB, WALL, grassRng, nearest, poseAt } from './track.js'

prerenderTrack(track)
  T = track.theme
  bounds/canvas: UNCHANGED
  rng = grassRng(7)
  ground: fill T.ground; 2600 noise squares using T.groundNoise * shade (v1 loop, colour from theme)
  ★ drawScenery(ctx (translated), track, rng)             // before the asphalt, so the road is always on top
  sand trap at the tightest corner: v1 code with T.runoff

  ★ barrier (B5): for side in [-1,1], i += 2:
      p = sample point + n*side*WALL
      q = nearest(track, p.x, p.y, -1)
      arcGap = min(|q.i - i|, n - |q.i - i|)
      if arcGap > 30 and |q.offset| < WALL - 4: skip this block   // it lies inside another section's run-off
      else draw the block as v1, with colours T.barrierA / T.barrierB
  road polygon: T.asphalt; kerbs: T.kerbA / T.kerbB; edge lines: T.edge          // geometry UNCHANGED
  finish chequer, grid boxes: UNCHANGED
  ★ pads: for pad of track.pads:
      at poseAt(track, pad.s, pad.lateral): rotate to the heading
      rounded rect len×(2*halfW), fill 'rgba(20,30,60,0.9)', 2 px stroke '#5aa8ff'
      3 chevrons '>' along +x (forward), fill '#ffb347'
  painted word: T.word (v1 position/font)
  boards: for b of track.def.boards: idx = floor(b.f*n); v1 board drawing
  return { canvas, minX, minY, width, height }

★ export drawPadGlow(ctx, track, t)            // runtime, after drawTrack, before the cars
    pulse = 0.35 + 0.25*sin(t*6)
    for pad: same transform; fillStyle rgba(90,168,255,pulse*0.5); rounded rect inflated 4 px

drawTrack, drawGantry: UNCHANGED
```

Barrier culling cost: about 1064 samples × 2 sides / 2 = ~1064 full `nearest` scans of ~1000 samples each ≈ 1M distance
checks, done once per track. That's fine.

### 10b. `game/src/draw-scenery.js` (NEW)

```
export drawScenery(ctx, track, rng)        // ctx is already translated into world coordinates
  clear(x,y) = nearest(track, x, y, -1).dist > WALL + 70
  bounds = sample min/max expanded by WALL+60
  grandstand(): s = 0.04*L .. 0.16*L on the side of the main straight AWAY from the loop centre
      (centroid = mean of the samples; side = sign(dot(n, sample - centroid)), take the outward side)
      for 10 segments along s: base = sample + n*side*(WALL+30); a 26×60 dark-grey block rotated to the heading
      crowd: 40 seeded dots per block in a palette ['#e53238','#ffd21a','#3ef0a1','#f2f2f2','#5aa8ff']
  if track.theme.scenery == 'trees':
      140 tries: (x,y) = random in bounds; if clear(x,y): 3 overlapping circles r 18–30,
      '#2c5e27' over a shadow 'rgba(0,0,0,0.25)' offset (+6,+6)
  if 'mesas':
      40 tries: clear → irregular 6-gon r 40–90, '#b5653a', top highlight '#cf8455'
      120 crack polylines: 3–5 segments of 30–70 px in 'rgba(150,140,120,0.35)', width 1.5, anywhere clear
```

Use only `rng`, never `Math.random`, so each track's art is the same every load.

## 11. `game/src/draw-cars.js`

```
export drawCarBody(ctx, spec, livery)       // in car-local space, nose +x; no translate/rotate here
  tyres: '#15171a'
    if spec.details == 'wing' (Wasp): 4 tyres 9×6 at (±12, ±(spec.wid/2+3))   // out on arms
         + arms: 2 px lines from the body to each tyre
    else: 4 tyres 9×5 at (±spec.len*0.3, ±(spec.wid/2-1)), drawn before the body so they peek out
  body: v1 outline path, fill livery, stroke 'rgba(0,0,0,0.75)' width 2
  highlight: a centre stripe from -len*0.35 to len*0.3, 'rgba(255,255,255,0.18)', width wid*0.25
  details stripes/wing/scoop: v1 code
  windshield: v1 ellipse; for the Wasp, a helmet circle r4 '#f2f2f2' instead

drawCar(ctx, car, isPlayer)
  shadow: UNCHANGED
  drawCarBody(ctx, car.spec, car.livery)
  brake lights: UNCHANGED
  ★ the player marker: a bigger chevron (14 px) plus the tag 'YOU' in 11 px bold above it
```

`menus.js drawSilhouette` is replaced by `translate/rotate/scale` followed by `drawCarBody`, so the cards and the results
rows match the race.

## 12. `game/src/hud.js`

```
import { positions } from './race.js'; import { timingRows } from './timing.js'

drawHud(ctx, race, viewW, viewH)
  top-left LAP/P plate: UNCHANGED
  ★ timing tower: rows = timingRows(race, positions(race))
      plate(16, 132, 210, 4*30 + 12)
      for each row r at y = 150 + i*30:
        if r.isPlayer: fill 'rgba(62,240,161,0.22)' row band
        text bold 18 px: `${r.place}`; swatch 12×12 in r.livery; tag (bold 18 px); gapText right-aligned at x=214
  minimap: v1, ★ plus track.name in 13 px bold at the plate's bottom-left
  ★ speed gauge: arc colour = player.boost > 0 ? '#ff9b2e' : '#3ef0a1'
      ratio = min(1, speed / player.spec.top)    // can sit at 1 while boosting, that's fine
      if boosting: 'BOOST' in bold 16 px '#ff9b2e' in place of 'KM/H'
  banners / wrong way / paused: UNCHANGED
```

`drawStartLights` is UNCHANGED.

## 13. `game/src/menus.js`

```
export setupBoxes(viewW, viewH)
  cars: 3 cards w=280 h=250 gap=30, y=150, centred
  tracks: 2 cards w=420 h=200 gap=40, y=430, centred
  startBtn: w=260 h=60, x centred, y=660               // bottom 720 < 800 (B4)
  return { carBoxes, trackBoxes, startBtn }

export drawRaceSetup(ctx, sel, selTrack, trackKits, viewW, viewH)
  background '#10160f'; title 'KESTREL HOOK GP' bold 52 at y=70; subtitle 'Pick your car and circuit — 3 laps, three rivals' at y=108
  car cards: selected styling as v1; drawCarBody at scale 2.6, rotation -0.35, centred at card y+80;
             name bold 26 at y+150; 4 stat bars (v1 formulas) from y+180, 18 px apart, bar width 150
  track cards: each card: theme ground colour as a 160×150 inset (left), track outline stroked in theme asphalt
             6 px + kerbA 2 px over it, fitted to the inset; a white square at sample 0 (finish)
             right side: name bold 22; 'CORNERS ' + cornerCount (count of runs of |k| > 0.004) in 16 px;
             blurb in 16 px '#cfd6dd' (wrap at 230 px)
             selected track: '#3ef0a1' 4 px border
  start button: v1 style at startBtn
  hints at y=760, 16 px: '←/→ car   ↑/↓ circuit   Enter race'

export handleSetupClick(x, y, sel, selTrack, viewW, viewH) → { sel, selTrack, start }

drawResults(ctx, race, viewW, viewH)
  v1 layout; ★ a header line under RESULTS: race.track.name in 16 px '#cfd6dd'
  ★ row text: `${row.name}` (bold 22) and the model name in 16 px grey after it; the player row reads 'You'
  ★ the silhouette uses drawCarBody
```

`trackKits` gives each card `{ id, name, blurb, samples, theme, cornerCount }`. `main.js` passes these from the track
data. A full `buildTrack` per track is cheap (a few ms), so building both tracks at boot is fine. Only the **prerender**
and the fx layers are lazy.

## 14. `game/src/main.js`

```
import { TRACKS, TRACK_ORDER } from './tracks.js'

params: shot, seed, car (v1), ★ trackId = TRACK_ORDER includes params.get('track') ? that : 'hook'

★ tracks = map TRACK_ORDER → buildTrack(TRACKS[id])            // cheap, at boot
★ kits = {}                                                     // lazy heavy parts
★ getTrackKit(id):
    if !kits[id]: track = tracks[id]; pre = prerenderTrack(track)
                  fx = makeEffects(pre.width, pre.height, -pre.minX, -pre.minY)
                  kits[id] = { track, prerendered: pre, fx }
    return kits[id]
state: screen, sel = carModel, ★ selTrack = trackId, race, ★ kit (the current kit)

startRace(model, id): kit = getTrackKit(id); race = newRace(seed, model, kit.track); fx = kit.fx; fx.reset(); snap; clearEdges

render()
  select → drawRaceSetup(ctx, sel, selTrack, trackCards, VIEW_W, VIEW_H)
  race:
    applyCamera; drawTrack(ctx, kit.prerendered, kit.fx.skidCanvas)
    ★ drawPadGlow(ctx, race.track, race.t)
    drawGantry; cars; kit.fx.draw(ctx); restore
    ★ kit.fx.drawStreaks(ctx, W, H, ratio, heading of the player's velocity (atan2(vy,vx)), player.boost>0, race.tick)
    HUD / start lights / GO / results: v1 (status line adds the track short name)

frame(): every `fx` becomes `kit.fx`
  select screen keys: ←/→ (A/D) cycle the car as v1; ★ ↑/↓ (W/S) cycle selTrack over TRACK_ORDER; Enter → startRace(sel, selTrack)
  clicks → handleSetupClick
  KeyM → back to select (keep sel/selTrack)

shot mode:
  kit = getTrackKit(trackId)
  staged = stageShot(shotName, params, kit.track, kit.fx)
  camera: snap; if staged.cameraZoom: cam.zoom = staged.cameraZoom
  render(); markShotReady()

window.__kestrel: v1 getters + ★ get trackId() { return race ? race.track.id : selTrack }
```

## 15. `game/src/shots.js`

```
playerDriver(race) = { model: race.player.model, skill:0.99, bias:0, mistakeChance:0, lateBrakeTimer:0, inCorner:false }

stepAI(race, fx, extra) : one tick, AI-driving the player with playerDriver; extra(ctl) may edit the controls
     (keep ONE driver object per race; v1 created a new one in the end loop, keep that behaviour only for 'end')

★ findBestTick(seed, car, track, fx, window, score, maxTicks)
    race = newRace(seed, car, track); best = -1; bestScore = -Inf
    for tick in 1..maxTicks: stepAI(race, null); if window(race): sc = score(race); if sc > bestScore: best = tick, bestScore = sc
       stop early once the window has been entered and left again
    return best
    // pass 1 runs with fx = null, so no particles: the sim is identical with or without fx (fx only draws)
★ replayTo(seed, car, track, fx, tick): fx.reset(); race = newRace(...); repeat tick times stepAI(race, fx); return race

stageShot(name, params, track, fx)
  seed, car as v1
  'select' → { screen:'select', sel: car, race:null }
  'start'  → v1 loop (4 lights), ★ cameraZoom 0.95
  ★ 'cover' →
      window(r) = r.player.lap == r.laps-1 and r.player.s >= 60 and r.player.s <= 620 and r.phase == 'racing'
      score(r)  = -min over rivals of dist(player, rival) + (r.player.boost > 0 ? 150 : 0)
      T = findBestTick(seed, car, track, fx, window, score, 120*240)
      if T < 0: fall back to v1 'play' staging (and log console.warn — NOT console.error, check.mjs fails on errors)
      race = replayTo(seed, car, track, fx, T); frozen; cameraZoom 0.70
  'play' →
      entry = (s of the tightest sample) - 260, wrapped  (v1 hairpinEntryS with 260 instead of 300)
      pass 1: T = first tick with r.player.lap >= 1 and r.player.s >= entry (and s < entry + 200)
      race = replayTo(..., T); then 0.4 s of AI ticks with ctl.handbrake = 1 (v1); frozen; no zoom override
  'end'    → v1 UNCHANGED
```

Important determinism point: `stepRace` must give identical simulation results whether `fx` is null or not. In v1, `fx`
only receives calls and never feeds back into the sim. Check that this still holds after §4: `fx.boostKick`,
`fx.flame` and `fx.exhaust` only push particles, and `shake` feeds the camera only. `fx.rng` is consumed only for particle
jitter. If anything breaks this, run pass 1 with the real fx followed by `fx.reset()` instead.

## 16. Tests and tools

### `shots.json`
```
[{"name":"1-race.jpg","query":"?shot=cover&seed=7&car=moth&track=hook"},
 {"name":"2-saltfin.jpg","query":"?shot=play&seed=7&car=bulldog&track=saltfin"},
 {"name":"3-start.jpg","query":"?shot=start&seed=7&car=moth&track=saltfin"},
 {"name":"4-finish.jpg","query":"?shot=end&seed=7&car=moth&track=hook"}]
```
Delete the old `2-start.jpg`, `3-finish.jpg` and `4-select.jpg` (`1-race.jpg` is overwritten). The screenshots/ folder
must end with exactly these 4 files.

### `tools/test/race.test.mjs`
```
placeCar helper: ★ car.preStart = false (see §6)
existing 10 tests: UNCHANGED (they use buildTrack() = the Hook)
★ 'saltfin is closed and does not overlap itself' — the v1 test-1 body run on buildTrack(TRACKS.saltfin); the length
   assert becomes > 5000 (it is 6986)
★ 'a boost pad beats driving beside it'
    track = hook; pad = track.pads[0]
    a = placeCar(track,'moth', pad.s-300, pad.lateral); b = placeCar(track,'moth', pad.s-300, pad.lateral+60)
    both at 300 px/s along the heading; drive 2 s of straight-line control: steer to hold the lateral (use the
    v1 followLine helper idea), throttle 1
    assert a.s - b.s (wrapped) > 40 ; assert a.boost == 0 after another 1.0 s
★ 'a full AI race on the saltfin reaches results' — the v1 full-race test with the Saltfin
★ 'saltfin AI-only seeds 1..20 spread under 4 s'
★ 'braking early into the gill beats braking late' — the v1 braking test with the Saltfin (tightest sample)
★ 'timing gaps are ordered and non-negative'
    run an AI race 30 s past GO; rows = timingRows(race, positions(race))
    rows[0].gapText == 'LEAD'; parse the others, all >= 0; non-decreasing down the list (allow 0.05 s slack:
    adjacent cars can swap order between splits)
★ 'no car loses progress when crossing the line after GO' (B7)
    newRace on the Hook; step to GO + 3 s with the AI; track each car's minimum progress delta per tick; assert > -L/2
★ 'every car has a real livery' (B1): newRace → each car.livery matches /^#[0-9a-f]{6}$/i
```

### `tools/check.mjs`
- The stage loop covers `['cover','play','start','end','select']` × `['hook','saltfin']`, with the query
  `?shot=X&seed=7&car=moth&track=T`.
- The key drive stays on the Hook as in v1. Add a second drive: load `/`, press ArrowDown, then Enter, assert
  `__kestrel.trackId === 'saltfin'` and that a lap advances.
- The external-request and console-error rules stay UNCHANGED.

### `tools/shoot.mjs`
Unchanged logic. It only reads `shots.json`. Add one line that deletes any `screenshots/*.jpg` not named in `shots.json`
before shooting, so stale files can't ship.

### Hand-in
`main.ts` and `serve.ts` stay UNCHANGED. `index.html` stays UNCHANGED; you may add "Two circuits" to the status
paragraph text. Update the README's game description in one paragraph for the two tracks, boost pads and timing tower.
