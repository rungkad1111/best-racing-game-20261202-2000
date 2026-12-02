# Cinder Circuit — Chase the Emberline

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/rungkad1111/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/rungkad1111/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A top-down 2D circuit racer on the volcanic Ember Isle, built for make.fun's
**Make the best racing game** bounty. Drive REYA's comet-orange **Emberline**
around the **Ember Ring** — a 3.4 km closed circuit with five named corners —
and beat VOLT, MIRA and JUNO over three laps.

## How to play

- **↑ / W** — accelerate · **↓ / S** — brake / reverse · **← → / A D** — steer
- **Space** (or click) — boost · **P** — pause · **M** — mute · **R** — restart

Brake early for the corners, drift the **Cinder Hairpin** to fill your boost
meter, hit the glowing boost pads on the straights, and cross the checkered
line first. The rivals rubber-band to keep the field close all race; the
fastest line is a clean one, but the brave one is a drift.

## The game

- **Track:** Ember Ring, a Catmull-Rom closed loop (20 control points, 720
  samples) with named corners — Ash Straight, Volcano Esses, Ember Sweep,
  Lava Flats and the Cinder Hairpin (tightest, brake to 90).
- **Cars:** four original drivers with distinct personalities — REYA
  (balanced, best drift), VOLT (top speed), MIRA (best grip), JUNO
  (best acceleration).
- **Race:** 3-2-1-GO start lights, 3 laps, checkpoint gates at 25%/50%/75%,
  live standings with gaps, lap times and best lap, minimap, speed readout,
  boost meter, corner callouts and a results screen.
- **Feel:** drift smoke and skid marks, boost flames, wall-scrape sparks,
  speed lines, camera pull-back with speed, synthesised WebAudio engine,
  skid, boost, countdown and fanfare sounds.
- **Tech:** vanilla JavaScript + Canvas 2D, zero dependencies, zero network,
  fixed 60 Hz timestep, seeded RNG so every staged screenshot is repeatable.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged through the real simulation (`game/src/shots.js`):
`?shot=cover|boost|results|title&seed=1`.

## Entry

An entry for the [Make the best racing game](https://make.fun/c/best-racing-game-20261202-2000)
competition on [make.fun](https://make.fun). `main.ts` hands the game in:
it copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored make.fun library.
