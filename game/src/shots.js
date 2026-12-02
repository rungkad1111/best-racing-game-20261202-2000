// The staged screenshot scenes behind ?shot=cover|boost|results|title. Each one sets
// the real race to a fixed state and plays it forward a fixed number of steps with
// scripted inputs, so the frame is what a real race looks like at that moment and
// the same seed always gives the same frame. Times are aligned to the live pace:
// ~21 s laps, a ~63 s race.

import { CARS, STEP } from './config.js';
import { placeOnTrack } from './car.js';
import { stepRace } from './race.js';
import { SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

/** The arc fraction of the hairpin's tightest sample, from the track's own curvature. */
function hairpinArc(track) {
  let best = 0.76;
  let bestK = 0;
  for (let i = 0; i < track.count; i += 1) {
    const s = i / track.count;
    if (s < 0.63 || s > 0.78) continue;
    const k = track.samples[i].curvature;
    if (k > bestK) { bestK = k; best = s; }
  }
  return best;
}

/** Park a car at a lap and arc fraction with a speed, and keep its race distance honest. */
function stageCar(race, index, lap, s, lateral, speedKmh, boost) {
  const car = race.cars[index];
  placeOnTrack(car, race.track, s, lateral, speedKmh);
  car.raceDistance = (lap - 1) * race.track.length + s * race.track.length;
  car.boost = boost;
  const st = race.perCar[index];
  st.lap = lap;
  st.nextGate = 3;
  st.finished = false;
  st.finishTime = null;
}

function runSteps(race, steps, input) {
  for (let i = 0; i < steps; i += 1) stepRace(race, input, STEP);
}

export function stageShot(name, race) {
  const track = race.track;
  const L = track.length;
  if (name === 'boost') {
    // Lap 3, FINAL LAP: REYA boosting down the Ash Straight at 242 km/h, JUNO
    // alongside, VOLT just ahead, MIRA just behind.
    race.phase = 'race';
    race.raceTime = 58.0;
    race.perCar[0].lapTimes = [21.14, 21.3];
    race.perCar[0].lapStart = 42.44;
    race.bestLap = 21.14;
    stageCar(race, 0, 3, 0.08, -18, 242, 78);
    stageCar(race, 1, 3, 0.095, 20, 238, 60);
    stageCar(race, 2, 3, 0.065, -30, 226, 55);
    stageCar(race, 3, 3, 0.078, 26, 230, 70);
    race.playerLap = 3;
    race.announcer = { text: 'FINAL LAP', sub: 'LAST CHANCE — SEND IT', until: 63 };
    runSteps(race, 8, { steer: 0, throttle: true, brake: false, boost: true });
    race.announcer = { text: 'FINAL LAP', sub: 'LAST CHANCE — SEND IT', until: 63 };
    return { screen: SCREEN_PLAY, best: 21.14 };
  }
  if (name === 'results') {
    // The race is over: REYA takes the Ember Ring, 1st, with the full standings.
    race.phase = 'done';
    race.raceTime = 63.42;
    race.bestLap = 21.14;
    race.perCar[0].lapTimes = [21.14, 21.3, 20.98];
    race.perCar[0].lap = 4;
    race.perCar[0].finished = true;
    race.perCar[0].finishTime = 63.42;
    race.results = {
      standings: [
        { driver: 'REYA', color: CARS[0].color, time: 63.42, gap: 0, car: 0 },
        { driver: 'VOLT', color: CARS[1].color, time: 64.26, gap: 0.84, car: 1 },
        { driver: 'MIRA', color: CARS[2].color, time: 65.59, gap: 2.17, car: 2 },
        { driver: 'JUNO', color: CARS[3].color, time: 67.44, gap: 4.02, car: 3 },
      ],
      playerTime: 63.42,
      winner: 'REYA',
    };
    race.positions = [1, 2, 3, 4];
    race.gaps = [0, 0.84, 2.17, 4.02];
    race.playerLap = 3;
    return { screen: SCREEN_RESULTS, best: 21.14 };
  }
  if (name === 'title') {
    // The title screen over the grid: four cars on the start line, camera pulled
    // north so the grid lines up along the bottom of the frame.
    race.phase = 'countdown';
    race.countdownT = 0;
    race.countdownShown = 0;
    race.raceTime = 0;
    race.bestLap = 21.14;
    const start = track.samples[0];
    race.camera = { x: start.x, y: start.y - 260 };
    race.cameraZoom = 0.92;
    return { screen: SCREEN_TITLE, best: 21.14 };
  }
  // Default: cover. Lap 2, POS 2/4, REYA mid-drift through the Cinder Hairpin at
  // 140 km/h with the boost meter at 62%, VOLT just ahead, the field behind.
  const hairpin = hairpinArc(track);
  race.phase = 'race';
  race.raceTime = 42.0;
  race.perCar[0].lapTimes = [21.14];
  race.perCar[0].lapStart = 21.14;
  race.bestLap = 21.14;
  stageCar(race, 0, 2, hairpin, -14, 132, 62);
  stageCar(race, 1, 2, hairpin + 0.015, 18, 143, 58);
  stageCar(race, 2, 2, hairpin - 0.03, -30, 136, 50);
  stageCar(race, 3, 2, hairpin - 0.045, 28, 138, 44);
  race.playerLap = 2;
  runSteps(race, 12, { steer: 1, throttle: true, brake: false, boost: false });
  race.announcer = { text: 'CINDER HAIRPIN', sub: 'BRAKE TO 90 — DRIFT IT', until: 47 };
  return { screen: SCREEN_PLAY, best: 21.14 };
}
