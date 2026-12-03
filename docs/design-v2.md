# Kestrel Hook GP — v2 improvement plan

v1 ("Kestrel Hook GP", commit 19c88f4) works and is complete, but it was only ever checked against the kit starter, and
the starter is not who we are up against. Our opponents are strong racing entries, and a pairwise judge
(z-ai/glm-5.3-flash) decides between us mostly from a 1,536-token view built around a contact sheet: the cover at
768×480 on top, three small cells underneath. v2 is a focused improvement pass that fits in **one implementation run
(about 2 hours)**. It is not a rebuild. Everything here builds on the v1 modules (`docs/design.md`, `docs/pseudocode.md`).

## 1. What v1 shows the judge today (looked at directly, 2026-12-03)

I opened all four v1 screenshots at full size. Ranked by how much each costs us in a pairwise comparison:

| # | Defect seen in the shipped screenshots | Cause in the code (confirmed by reading) | Criterion hit |
|---|---|---|---|
| B1 | **The player's car is drawn black** (cover and finish), not the teal Moth the select screen shows. On the cover the car we're meant to look at is the hardest one to see. | `race.js newRace` passes the string `'player'` as the livery. That's not a valid CSS colour, so `ctx.fillStyle = car.livery` is ignored and the shadow's black fill carries over. | 1, 4 |
| B2 | **Long straight black lines run across the whole frame** (cover, finish). They look like rendering glitches. | `effects.js skid()` keeps `lastWheel` for each car forever, so the next skid, seconds and hundreds of px later, draws a line from the old point to the new one. | 3, 4 |
| B3 | **Thin white lines at the screen edges** (finish shot) look like ruler ticks, not speed. | `drawStreaks` draws fixed axis-aligned ticks on the four edges, at the same positions every frame. | 3 |
| B4 | **The select screen's track thumbnail is cut off** at the bottom edge. | `menus.js` puts the thumbnail at `startBtn.y + 90`, which is y≈750, and it is 110 px tall on an 800 px canvas. | 4 |
| B5 | **Red/white barrier dashes run over the hairpin's sand and the other leg's grass** (cover). | `draw-track.js` draws the barrier at ±WALL along every sample, even where that line lies inside another section's run-off. | 4 |
| B6 | The results list shows "Moth" twice and doesn't say who is who. | Rows are labelled with the model name only. | 1 (minor) |
| B7 | For about a second after GO, the first car over the line drops to last place. | Grid cars start at `s≈L−60` with `lap 0`. Crossing the line before the checkpoint is armed sets `s→0`, so `progress` falls from ≈L to ≈0. | 2 (live positions) |

What else the judge cannot see in v1:
- **One track only.** Criterion 2 asks for "cars **and tracks** that play differently". A stronger racing entry with two
  or three tracks beats us at the second criterion.
- **The cover is a tight close-up of the hairpin.** The finish line isn't in it, and you can only recognise the track from
  the minimap. Criterion 1 asks for "a track you can recognise from one screenshot … and a finish line that means
  something".
- **Nothing on screen shows the field staying close** (criterion 2). Only "P3/4" does.
- **Speed you can see** (criterion 3): we have zoom-out and the broken streaks, but no boost moments, flame or other
  speed event.
- **Car silhouettes** (criterion 4) are flat polygons with no wheels. On the contact sheet they are about 20 px blobs.

## 2. Directions evaluated → chosen set

| Option | Impact on judged view | Cost | Decision |
|---|---|---|---|
| Fix B1–B7 | High. B1 and B2 are visible flaws on the cover itself, and a judge comparing two complete racers will punish glitches. | ~25 min | **DO (P0)** |
| (c) New cover: final-lap crossing at the finish line, zoomed out, field bunched, boost flame | High (criterion 1 on the cover) | ~25 min | **DO (P0)** |
| (b) Boost pads, 2 per track, off the ideal line (a risk/reward choice) | Medium-high (criteria 2+3, visible as chevrons + flame) | ~25 min | **DO (P1)** |
| Live timing tower (P1–P4 with gaps like `+0.42`) | Medium-high: puts criterion 2 ("a field that stays close") on screen at a glance | ~20 min | **DO (P1)** |
| (a) Second track "the Saltfin" + track select | High for criterion 2 ("tracks that play differently") and criterion 4 ("tracks with a shape you remember"). The track code is data-driven, so the cost stays bounded. | ~45 min | **DO (P1)** |
| (d) Car wheels/cockpits/outlines, trackside scenery (grandstand, trees/rocks), countdown exhaust puffs | Medium (criteria 3, 4) | ~25 min | **DO (P2)**, the first thing cut if time runs short |
| Sound, gamepad, more cars, weather, a third track | Can't be seen in screenshots, or too costly | — | **NO** |

Cut order if the implementation runs long: scenery → exhaust puffs → pad-seeking AI → the Saltfin start shot (fall
back to the Hook start). **The P0 items and the second track are not cut.**

## 3. What stays exactly as in v1

- The Kestrel Hook's 20 control points, road half-width 70, kerb 12, run-off 60, wall at 142. `buildTrack()` with no
  argument still returns the identical Hook, with the same `length` (8504) and samples.
- 3 laps, 3 AI rivals, the 3 cars (Bulldog/Wasp/Moth) and their stats, the 5-light countdown, the minimap, the results
  screen, pause/restart/menu keys, fixed 1/120 s step, seeded RNG, no network, no `Math.random`/`Date` in the sim.
- The module boundaries: the simulation modules (`rng, track, tracks, cars, physics, collisions, rivals, race,
  timing`) never touch the DOM, so `node --test` keeps importing them.
- Hook physics when no boost pad is involved. Track surface values are moved into data, and the Hook's values equal
  v1's constants (road 1.0, kerb 0.95, off-road grip 0.55, off-road keep 0.7).

Deliberate behaviour changes, each justified:
- Boost pads now sit on the Hook's straights. This changes v1 race outcomes for a given seed, which is fine: no test pins
  absolute times, and the determinism test compares a seed against itself.
- The B7 fix changes positions for the first second after GO. That is the point of the fix.
- Rivals get a fixed driver name each (results and timing tower). The models, liveries and grid stay the same.

## 4. The changes

### 4.1 Second track: "the Saltfin" (salt-flat circuit, shark-fin shaped)
- **Shape:** a big triangle (fin) with a long flat bottom straight, a fast diagonal (the "Spine") up to a rounded apex,
  a tight S-chicane on the way down (the "Gill"), and a long sweeping final bend. It reads as a different circuit from
  the Hook's rectangle-with-a-hook, even on the minimap. Control points (19, Catmull-Rom, same 8 px resampling):
  `[700,1750] [1500,1765] [2400,1745] [2950,1650] [3150,1400] [3050,1080] [2750,780] [2350,500] [2000,280] [1780,230]
  [1600,330] [1380,560] [1180,800] [1000,880] [1080,1040] [900,1140] [650,1300] [430,1500] [450,1680]`
- **Probed geometry** (`scratch/v2-track-probe.mjs`, which runs v1's own `buildTrack` with only the points swapped):
  length 6986 px (Hook 8504), bounds 410..3153 × 228..1765 (fits the Hook's world size). Closest far-apart sections are
  585 px (rule > 284, Hook 329). Closest road-to-road is 337 px (rule > 140, Hook 233). **Passes both v1 separation
  rules.** Corners: Gill chicane r≈32 then r≈38 (the slowest point on either track; the Hook hairpin is r≈40), Pectoral
  r≈227, Dorsal apex r≈209, Tailsweep r≈123.
- **Plays differently:**
  - The Hook is one big braking test (the hairpin), with corners all the way round.
  - The Saltfin has two long flat-out runs, then a hard stop into the Gill chicane. Its road is dusty (grip 0.93) and its
    salt run-off is slick but fast (grip 0.45, keep 0.85). You slide further, lose less speed off-road, and hit the wall
    more often.
  - Its lap is shorter: about 17–19 s against the Hook's 21–23 s.
- **Look:** a white salt crust (`#e7e1d1`) with faint hex crack lines, an ochre sand trap at the Gill, blue/white kerbs,
  black/yellow tyre-stack barrier, darker blue-grey asphalt, "SALTFIN" painted on the straight, and boards reading
  PECTORAL, DORSAL, GILL and TAILSWEEP. Next to the green Hook it is unmistakably a different place in the contact
  sheet.

### 4.2 Track select
The menu becomes one "race setup" screen: a car row (3 cards, smaller than v1's) above a track row of 2 cards. Each
track card shows a themed mini render of its outline, its name, length, number of corners and a one-line character
("Hairpin and esses — brake early" / "Flat-out fin, slick salt — mind the Gill"). Mouse clicks work on all cards.
Keys: ←/→ choose the car, ↑/↓ choose the track, Enter starts the race. The URL takes `?track=hook|saltfin` (default
`hook`). The B4 overflow is fixed by laying everything out inside 800 px.

### 4.3 Boost pads (both tracks, two each)
- A pad is a 96 px long, 68 px wide plate set 28 px off the centreline. Using it means leaving the ideal line.
  - Hook: s=520 on the main straight, and s=4700 on the back straight, which makes you brake earlier for the left-hander
    at 11.
  - Saltfin: s=700 on the bottom straight, and s=3500 on the Spine, which delivers you hot into the Dorsal apex and then
    the Gill chicane.
- Driving over a pad sets `car.boost = 0.9 s`. While boosting:
  - top speed is ×1.22 (the throttle term targets the raised top);
  - a forward push of +360 px/s² applies up to that cap.
  
  The boost ends naturally, because drag returns the car to its normal top speed.
- Visible as: chevrons painted on the asphalt (pre-rendered) with a pulsing glow at runtime, a blue/orange exhaust flame,
  a stronger speed-streak layer, a slight extra camera zoom-out, and an orange speed gauge marked BOOST.
- The AI uses pads too: a rival whose personality `bias > −5` steers to the pad's lateral when it lies 0–450 px ahead.
  Some rivals take the pads and some don't, so positions shuffle on the straights.

### 4.4 Live timing tower (HUD, left column under the LAP plate)
Four compact rows: place, a livery swatch, a 3-letter driver tag, and the gap to the leader (`LEAD`, `+0.42`, `+1.10`).
The player's row is highlighted. Gaps come from split times: each car records the race time at which it first reaches
each 1/16 of a lap. A car's gap is its time at its latest split minus the leader's time at that same split, the way real
timing works, deterministic, and never negative. Finished cars show their gap in finish time. The tower is about 200 px
wide and stays at the left edge, off the road ahead.

### 4.5 Cover screenshot (staged `?shot=cover`)
- The Hook, at the start of the final lap. The player has just crossed the chequered line under the gantry and is
  hitting the s=520 boost pad (flame showing). At least one rival is within a car length or two.
- The camera is fixed at zoom 0.70: the gantry, chequered line, KESTREL lettering, pad chevrons, the grandstand and the
  sweep toward the Stoop are all in frame.
- On screen: the HUD shows `LAP 3/3`, the FINAL LAP banner, P-position, the timing tower with small gaps, a boost gauge
  reading 200+ km/h, and the minimap with the whole Hook.
- The frame is chosen deterministically. Pass 1 simulates the race and scores every tick in the window
  (lap = 2, 60 ≤ s ≤ 620) by how close the nearest rival is plus a boost bonus. Pass 2 replays the same seed to the best
  tick and freezes. It is a real frame of the real simulation. Nothing is composited.

### 4.6 Polish (P2)
- **Cars:** a shared `drawCarBody` draws four dark tyres outside or under the body. The Wasp's tyres sit out on arms, an
  open-wheeler look. Each car also gets a darker 2 px outline, a light highlight stripe along the body, and its cockpit
  or helmet. The model details stay: Bulldog stripes, Wasp wing, Moth scoop. The select cards and results rows use the
  same function, so the silhouettes match everywhere.
- **Scenery** (new module `draw-scenery.js`, pre-rendered, seeded):
  - a grandstand with crowd dots along each main straight, outside the barrier;
  - Hook: dark tree clumps in the grass;
  - Saltfin: low rust-red rock mesas and salt cracks.
  
  Decorations are placed only where the nearest track sample is more than WALL+70 px away, so nothing overlaps the
  circuit.
- **Start:** during the countdown, each car puffs small grey exhaust clouds from fx, deterministically. The `start` shot
  frames the grid at zoom 0.95.
- **Speed streaks (B3):** short lines parallel to the player's velocity, scattered near the screen edges. Their
  positions are hashed from `race.tick`, so they shimmer while driving and stay deterministic in shots. They are drawn
  only above 70% of top speed, longer and brighter when boosting.

## 5. Mapping to the judge's criteria (in order)

1. **Complete racing game at a glance.** The new cover shows track (recognisable stretch + minimap), cars (with the
   player in its real colour), `LAP 3/3`, FINAL LAP, km/h, and the chequered finish line with gantry, all together. The
   finish shot shows the results with driver names. B1/B2 no longer make the cover look broken.
2. **Fun and depth.**
   - **Two tracks that play differently:** hairpin vs chicane, grass vs slick salt.
   - **Boost pads off the line:** the choice is line vs speed, and the speed costs braking distance afterwards.
   - **Close field:** the timing tower shows gaps of tenths, and B7 makes live positions honest.
   - **Braking early still wins:** the existing test is extended to the Saltfin.
3. **Feel and polish.**
   - Boost flame, zoom and orange gauge.
   - Velocity-aligned speed streaks.
   - Skid marks that start and stop properly.
   - Exhaust puffs on the grid, then lights, then GO.
4. **Look and originality.** Two memorable, named shapes (the Hook, the Saltfin) in two palettes. Cars with tyres and
   distinct silhouettes. Scenery. The HUD stays in the corners and the left column. All names, art and layouts are our
   own.
5. **Structure.** Three new one-job files: `tracks.js` (track data), `timing.js` (splits and gaps), `draw-scenery.js`
   (trackside decoration). Every file keeps a single job, and the function names say what they do.

## 6. New screenshot set (`shots.json`, the first by name is the cover)

| File | Query | Must show |
|---|---|---|
| `1-race.jpg` | `?shot=cover&seed=7&car=moth&track=hook` | Hook final lap at the line (4.5). The teal Moth is clearly teal, a rival is alongside, the flame and pad are visible, plus FINAL LAP, LAP 3/3, the tower, and a gauge in the boost colour. |
| `2-saltfin.jpg` | `?shot=play&seed=7&car=bulldog&track=saltfin` | The orange Bulldog drifting into the Gill chicane on lap 2 on white salt, with skid marks that start where the slide starts (no screen-wide lines), a rival close, the GILL board and the Saltfin minimap. |
| `3-start.jpg` | `?shot=start&seed=7&car=moth&track=saltfin` | The Saltfin grid at zoom 0.95: 4 cars in boxes, gantry with 4 of 5 lights lit, the big HUD lights, exhaust puffs, the SALTFIN lettering and the grandstand. |
| `4-finish.jpg` | `?shot=end&seed=7&car=moth&track=hook` | The player just past the line on the Hook, `FINISH — Pn`, and a results table with driver names, cars, total times and best laps. |

The four old files are deleted, so no stale image ships. Before handing in, all four are checked at contact-sheet size,
cover 768×480 and the others about 250 px wide. The car colours, LAP, km/h and FINISH must still read at that size.

## 7. Architecture

```
game/src/tracks.js       NEW  TRACKS = { hook, saltfin }: points, names, theme palette, surface grips, pads (s, lateral),
                              boards (s fraction, text), painted word, scenery kind. TRACK_ORDER = ['hook','saltfin'].
game/src/track.js        buildTrack(def = TRACKS.hook) → also returns def, id, name, theme, surface, pads (resolved);
                              padAt(track, s, offset); CONTROL kept as the Hook's points (back-compat export).
game/src/physics.js      surface grips from track.surface; boost pickup + boost integration.
game/src/cars.js         makeCar: boost 0, preStart true; RIVAL_NAMES + PLAYER_TAG.
game/src/rivals.js       vTarget × track.surface.road; pad-seeking lateral.
game/src/race.js         player livery fix (B1); preStart progress (B7); calls recordSplits; results carry name/tag;
                              countdown exhaust puffs via fx.
game/src/timing.js       NEW  recordSplits(car, race), timingRows(race).
game/src/effects.js      skid continuity fix (B2); flame + exhaust particles; velocity streaks (B3).
game/src/draw-track.js   themed prerender; barrier culling (B5); pad plates; sand trap at the tightest corner;
                              drawPadGlow at runtime; gantry unchanged.
game/src/draw-scenery.js NEW  drawScenery(ctx, track, rng): grandstand, trees/mesas, salt cracks.
game/src/draw-cars.js    drawCarBody(ctx, spec, livery, opts) shared; tyres, outline, highlight.
game/src/camera.js       boost zoom-out.
game/src/hud.js          timing tower; boost gauge; track name on the minimap plate.
game/src/menus.js        race-setup screen (cars + tracks), hit boxes, results with names; overflow fix (B4).
game/src/main.js         track registry with lazy build/prerender/fx per track; select keys; ?track=; __kestrel.trackId.
game/src/shots.js        stage 'cover'; track param on every stage; two-pass best-tick search; play stage per track.
shots.json, tools/check.mjs, tools/shoot.mjs, tools/test/race.test.mjs   updated (see 8).
```

Data flow: URL/menu picks a `trackId` → `main.getTrackKit(trackId)` builds `{track, prerendered, fx}` once and caches
it → `newRace(seed, model, track)` → `stepRace` → `stepCar` (surface + pads from `track`) → `updateLap` → `recordSplits`.
Each frame, `render` draws the prerendered canvas, then the skid layer, pad glow, gantry, cars, particles, streaks and
HUD (including `timingRows(race)`).

## 8. Verification plan (the implementer runs every step and reports real output)

1. **Unit tests** (`node --test tools/test/`). All 10 v1 tests must still pass unchanged on the Hook. Add:
   - Saltfin closed + separation (same rules as v1 test 1);
   - a boost pad gives more distance than the same run 60 px off the pad, and `boost` decays to 0 within 1 s after;
   - a full AI race on the Saltfin reaches `results`;
   - AI-only Saltfin seeds 1..20 have a spread under 4 s;
   - braking early beats braking late into the Saltfin's tightest corner (the Gill);
   - the timing gaps are ≥ 0, the leader's is 0, and they come out in position order;
   - B7: right after GO, no grid car's `progress` falls by more than L/2 when it crosses the line;
   - B1: in `newRace`, every car's `livery` is a `#rrggbb` string.
2. **Headless check** (`node tools/check.mjs`):
   - no console errors, page errors or external requests;
   - every stage (`cover, play, start, end, select`) on both tracks sets `data-shot-ready`;
   - the key drive advances a lap on the Hook, and a second drive selects the Saltfin (ArrowDown, then Enter) and
     advances a lap there.
3. **Screenshots** (`node tools/shoot.mjs`): each file ≤256 KiB at 1280×800, then **look at every image** and at a
   768×480 / 256×160 downscale. Re-check B1–B5 by eye. If a frame is weak, adjust only the staging parameters (seed,
   window, zoom) and say so.
4. **Determinism:** each `?shot` rendered twice gives byte-identical JPEGs, and `MAKEFUN_OUTPUT_DIR=out node main.ts` run
   twice gives identical bytes.
5. **Gate self-check:** files ≤993, index.html ≤1 MiB, the dossier text under 163,840 bytes (v1 is 62 KB, and v2 adds
   about 25 KB), and all JS parses.

## 9. Risks and open questions (honest)

- **Saltfin drivability is only partly verified.** I checked the geometry with v1's own `buildTrack` and v1's separation
  rules, and rendered it (`scratch/v2probe/tri1.png`). I did **not** simulate cars on it. The Gill (r≈32) is tighter than
  the Hook hairpin. If AI cars get stuck or the spread test fails, the fix is to soften the chicane by moving control
  point 13 from `[1000,880]` to `[960,860]` and/or 14 from `[1080,1040]` to `[1060,1050]`, then re-run the probe and the
  tests.
- **Boost tuning is a first guess.** ×1.22 top and +360 px/s² for 0.9 s. The risks are rivals missing the next corner,
  or the spread test (< 4 s) failing because pad-hunters gain too much. Mitigations, in order: lower the push to
  280 px/s², shorten the boost to 0.7 s, then set pad-seeking for all rivals so they gain equally.
- **Two pre-rendered worlds** (about 3.6k×2.3k px each) plus a skid layer each come to roughly 100 MB of canvas memory if
  both tracks get loaded. The build is lazy, so only the tracks actually used are created. Not measured.
- **JPEG size:** the salt texture and crack lines add high-frequency detail. Keep the noise sparse. If a shot exceeds
  220 KiB, lower the decoration count rather than the JPEG quality.
- **The cover's frame search** may pick a moment with no boost or no close rival for seed 7. In that case the
  implementer tries seeds 1..20 with the same staging and records which seed was used and why. The frame stays genuine
  either way.
- **I could not verify** how glm-5.3-flash weighs a second track against a cleaner cover. The ordering in §2 is my
  judgment from the criteria text, not measured. The v1 proxy-judge result (Gemini flash-lite, 5-0 vs the starter) says
  nothing about strong rivals, and the round-3 rate was not out when this was written.
- **The Codex path:** STATUS.md records that `gpt-6.2-sol` was rejected on the ChatGPT account in v1. If that happens
  again, it is recorded honestly and not papered over.
