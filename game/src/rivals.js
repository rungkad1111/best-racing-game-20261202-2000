// The three rivals: each follows the racing line with its own personality — top
// speed, acceleration and grip — and a corner speed limit computed for a clean line
// (at most 60% lock, because full lock at speed drifts the car wide). Rubber-band
// keeps the field close: a rival behind the player runs up to 8% faster (10% on
// the final lap), one ahead eases off by the same.

import { PX_PER_KMH, RUBBER_BAND } from './config.js';
import { cornerSpeedLimit, sampleAt } from './track.js';
import { carSpeedKmh } from './car.js';

/** Per-rival AI state, created alongside its car. */
export function createRival(car, lateral) {
  return { car, lateral, targetSpeed: 0, steer: 0, throttle: true, brake: false, boost: false };
}

/** Steer toward a point ahead of the car; returns -1..1. */
function steerToward(car, tx, ty, maxSteer) {
  const want = Math.atan2(ty - car.y, tx - car.x);
  let d = want - car.angle;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const steer = Math.max(-maxSteer, Math.min(maxSteer, d * 2.2));
  return steer;
}

/**
 * One AI decision for a rival. `playerDistance` is the player's race distance, so
 * the rubber-band knows the gap. Returns the input the rival drives with this step.
 */
export function rivalInput(rival, track, playerDistance, lap) {
  const car = rival.car;
  const speed = Math.hypot(car.vx, car.vy);
  const speedKmh = speed / PX_PER_KMH;

  // Look ahead: a short look when a tight corner is near, a long one on the straight.
  // The speed limit is the slowest corner in the next ~340 px, so the car brakes
  // early enough to actually make the turn.
  let limitAhead = Infinity;
  for (let f = 0; f <= 0.06; f += 0.01) limitAhead = Math.min(limitAhead, cornerSpeedLimit(track, (car.s + f) % 1));
  const look = limitAhead < 150 ? 12 : 26;
  const targetIndex = (car.trackIndex + look) % track.count;
  const point = track.samples[targetIndex];
  // The racing line: hug the inside of the corner ahead, drift back to the centreline.
  const cornerNow = cornerSpeedLimit(track, car.s);
  const lineOffset = cornerNow < 150 ? rival.lateral * 0.6 : rival.lateral;
  const tx = point.x + -point.ty * lineOffset;
  const ty = point.y + point.tx * lineOffset;
  const maxSteer = speed > 300 ? 0.6 : 1;
  const steer = steerToward(car, tx, ty, maxSteer);

  // Target speed: the corner limit ahead (clean line, 92% of it), capped by the car.
  let target = Math.min(limitAhead * 0.92, car.def.topKmh);
  // Rubber-band by the gap to the player: behind = faster, ahead = slower.
  const gap = playerDistance - car.raceDistance;
  const band = lap >= 3 ? RUBBER_BAND.lap3Max : RUBBER_BAND.max;
  const scale = 1 + Math.max(-band, Math.min(band, (gap / RUBBER_BAND.rangePx) * band));
  target *= scale;
  rival.targetSpeed = target;

  const throttle = speedKmh < target;
  const brake = speedKmh > target * 1.08;
  // Rivals save their boost for the straights and only when the meter is half full.
  const boost = car.boost > 50 && cornerSpeedLimit(track, car.s) > 200 && speedKmh > 150;
  return { steer, throttle, brake, boost };
}

/** The gap between two cars, in seconds, at the leader's pace. */
export function gapSeconds(behind, ahead) {
  const dist = ahead.raceDistance - behind.raceDistance;
  const pace = Math.max(120, carSpeedKmh(ahead) * PX_PER_KMH);
  return Math.max(0, dist / pace);
}
