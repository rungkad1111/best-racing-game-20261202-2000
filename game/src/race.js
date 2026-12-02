// The race itself: the 3-2-1-GO countdown, three laps with sequential checkpoint
// gates, live positions and gaps, lap times, the final-lap banner and the results.
// A lap only counts after the 25%/50%/75% gates were passed in order, and progress
// is tracked as a monotonic distance so the infield can never fake a lap.

import { CHECKPOINTS, LAPS, STEP } from './config.js';
import { cornerAt } from './track.js';
import { carSpeedKmh, placeOnTrack, stepCar } from './car.js';
import { createRival, gapSeconds, rivalInput } from './rivals.js';

export const EVENT_GO = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_CHECKPOINT = 8;
export const EVENT_COUNTDOWN = 16;

export const COUNTDOWN_STEP = 0.8;

/** "1:03.42" — minutes, seconds, hundredths. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

/** Grid: two rows behind the line, the player on pole. */
function gridSpot(index) {
  const row = index < 2 ? 0 : 1;
  const side = index % 2 === 0 ? -1 : 1;
  return { s: 0.992 - row * 0.008, lateral: side * 26 };
}

export function createRace(track, carDefs) {
  const cars = carDefs.map((def, i) => {
    const spot = gridSpot(i);
    const state = {
      def, x: 0, y: 0, angle: 0, vx: 0, vy: 0, boost: 35, boosting: false,
      drifting: false, offRoad: false, scraping: false, scrapeTimer: 0, skid: false,
      trackIndex: 0, s: spot.s, raceDistance: (spot.s - 1) * track.length,
      speedKmh: 0, padCooldown: 0, lastPad: -1,
    };
    placeOnTrack(state, track, spot.s, spot.lateral, 0);
    state.raceDistance = (spot.s - 1) * track.length;
    return state;
  });
  const rivals = cars.slice(1).map((car, i) => createRival(car, [-34, 0, 34][i] ?? 0));
  const perCar = cars.map(() => ({
    lap: 1, nextGate: 0, lapStart: 0, lapTimes: [], finished: false, finishTime: null,
  }));
  return {
    track,
    cars,
    rivals,
    perCar,
    phase: 'countdown',
    countdownT: 0,
    countdownShown: 0,
    raceTime: 0,
    bestLap: null,
    positions: [1, 2, 3, 4],
    gaps: [0, 0, 0, 0],
    announcer: { text: '3', sub: 'GET READY', until: 0 },
    lastCorner: null,
    cornerSince: 0,
    results: null,
    playerLap: 1,
    skids: [],
    camera: null,
    cameraZoom: null,
  };
}

/** Positions by race distance, highest first; returns the rank (1-4) of each car. */
function computePositions(race) {
  const order = race.cars.map((car, i) => i).sort((a, b) => race.cars[b].raceDistance - race.cars[a].raceDistance);
  const rank = [0, 0, 0, 0];
  order.forEach((carIndex, place) => { rank[carIndex] = place + 1; });
  return { order, rank };
}

function updatePositions(race) {
  const { order, rank } = computePositions(race);
  race.positions = rank;
  race.gaps = race.cars.map((car, i) => {
    const place = rank[i] - 1;
    if (place === 0) return 0;
    const ahead = race.cars[order[place - 1]];
    return gapSeconds(car, ahead);
  });
}

/**
 * Advance the race one step. `playerInput` is { steer, throttle, brake, boost }.
 * Returns an event bitmask for the audio layer.
 */
export function stepRace(race, playerInput, dt = STEP) {
  let events = 0;
  const track = race.track;

  if (race.phase === 'countdown') {
    race.countdownT += dt;
    const shown = Math.min(3, Math.floor(race.countdownT / COUNTDOWN_STEP) + 1);
    if (shown !== race.countdownShown) {
      race.countdownShown = shown;
      race.announcer = { text: String(4 - shown), sub: 'GET READY', until: race.raceTime + COUNTDOWN_STEP };
      events |= EVENT_COUNTDOWN;
    }
    if (race.countdownT >= 3 * COUNTDOWN_STEP) {
      race.phase = 'race';
      race.announcer = { text: 'GO!', sub: 'CHASE THE EMBERLINE', until: race.raceTime + 1.2 };
      events |= EVENT_GO;
    }
    return events;
  }
  if (race.phase === 'done') return events;

  race.raceTime += dt;
  const player = race.cars[0];

  // The player drives; rivals drive themselves.
  stepCar(player, playerInput, dt, track);
  for (const rival of race.rivals) {
    const input = rivalInput(rival, track, player.raceDistance, race.perCar[race.cars.indexOf(rival.car)].lap);
    stepCar(rival.car, input, dt, track);
  }

  // Skid marks persist on the asphalt while a car drifts.
  for (const car of race.cars) {
    if (car.skid) {
      race.skids.push({ x: car.x - Math.cos(car.angle) * 14, y: car.y - Math.sin(car.angle) * 14, angle: car.angle });
      if (race.skids.length > 500) race.skids.splice(0, race.skids.length - 500);
    }
  }

  // Monotonic progress per car, from the arc fraction's wrapped delta.
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    const st = race.perCar[i];
    if (st.finished) continue;
    const prevS = car._prevS ?? car.s;
    let ds = car.s - prevS;
    if (ds < -0.5) ds += 1;
    if (ds > 0.5) ds -= 1;
    car._prevS = car.s;
    car.raceDistance += ds * track.length;
    const lapStart = (st.lap - 1) * track.length;
    // Checkpoint gates, in order, inside the current lap.
    if (st.nextGate < CHECKPOINTS.length) {
      const gateAt = lapStart + CHECKPOINTS[st.nextGate] * track.length;
      if (car.raceDistance >= gateAt) {
        st.nextGate += 1;
        if (i === 0) events |= EVENT_CHECKPOINT;
      }
    }
    // The finish line only counts a lap after every gate was passed.
    const lapEnd = st.lap * track.length;
    if (car.raceDistance >= lapEnd && st.nextGate >= CHECKPOINTS.length) {
      const lapTime = race.raceTime - st.lapStart;
      st.lapTimes.push(lapTime);
      if (i === 0) {
        race.bestLap = race.bestLap === null ? lapTime : Math.min(race.bestLap, lapTime);
        race.announcer = { text: `LAP ${st.lap} — ${formatTime(lapTime)}`, sub: st.lap === LAPS ? '' : `LAP ${st.lap + 1} OF ${LAPS}`, until: race.raceTime + 2.2 };
        events |= EVENT_LAP;
      }
      st.lap += 1;
      st.nextGate = 0;
      st.lapStart = race.raceTime;
      if (st.lap === LAPS && i === 0) {
        race.announcer = { text: 'FINAL LAP', sub: 'LAST CHANCE — SEND IT', until: race.raceTime + 2.5 };
      }
      if (st.lap > LAPS) {
        st.finished = true;
        st.finishTime = race.raceTime;
        if (i === 0) finishRace(race);
      }
    }
  }

  race.playerLap = Math.min(race.perCar[0].lap, LAPS);
  updatePositions(race);

  // Corner callouts: name + tip as the player enters a named corner.
  const corner = cornerAt(player.s);
  if (corner && race.lastCorner !== corner.name) {
    race.lastCorner = corner.name;
    race.cornerSince = race.raceTime;
    race.announcer = { text: corner.name, sub: corner.tip, until: race.raceTime + 2.6 };
  } else if (!corner) {
    race.lastCorner = null;
  }
  return events;
}

/** The player crossed the line: lock the results, projecting rivals' finish times. */
export function finishRace(race) {
  race.phase = 'done';
  const playerTime = race.perCar[0].finishTime;
  const results = race.cars.map((car, i) => {
    const st = race.perCar[i];
    let time = st.finishTime;
    if (time === null) {
      const remaining = LAPS * race.track.length - car.raceDistance;
      const pace = Math.max(150, carSpeedKmh(car) * 2);
      time = race.raceTime + remaining / pace;
    }
    return { driver: car.def.driver, color: car.def.color, time, car: i };
  });
  results.sort((a, b) => a.time - b.time);
  const winner = results[0];
  results.forEach((r) => { r.gap = r.time - winner.time; });
  race.results = { standings: results, playerTime, winner: winner.driver };
  return race.results;
}

/** Reset the race to the grid for a fresh run. */
export function resetRace(race) {
  const fresh = createRace(race.track, race.cars.map((c) => c.def));
  Object.assign(race, fresh);
  return race;
}
