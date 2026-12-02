// One car: arcade velocity-vector physics. Heading + a velocity vector; engine force
// along the heading, steering that falls off with speed, lateral grip that damps the
// sideways slide — past the drift window the tail steps out, the car skids and the
// boost meter fills. Off-road drags, walls scrape sparks. No randomness: the same
// inputs always give the same car.

import { BOOST_PADS, PLAYER, PX_PER_KMH, ROAD_HALF_WIDTH, WALL_MARGIN } from './config.js';
import { lateralOffset, nearestSample, sampleAt } from './track.js';

export const EVENT_DRIFT = 1;
export const EVENT_SCRAPE = 2;
export const EVENT_PAD = 4;
export const EVENT_OFFROAD = 8;

/** A car parked on the track at arc fraction `s`, `lateral` px left of the centreline. */
export function createCar(def, track, startS = 0, lateral = 0) {
  const sample = sampleAt(track, startS);
  const nx = -sample.ty;
  const ny = sample.tx;
  return {
    def,
    x: sample.x + nx * lateral,
    y: sample.y + ny * lateral,
    angle: Math.atan2(sample.ty, sample.tx),
    vx: 0,
    vy: 0,
    boost: 35,
    boosting: false,
    drifting: false,
    offRoad: false,
    scraping: false,
    scrapeTimer: 0,
    skid: false,
    trackIndex: Math.floor(startS * track.count) % track.count,
    s: (Math.floor(startS * track.count) % track.count) / track.count,
    raceDistance: startS * track.length,
    speedKmh: 0,
    padCooldown: 0,
    lastPad: -1,
  };
}

/** Teleport a car onto the track (staging, restarts): no physics, just placement. */
export function placeOnTrack(car, track, s, lateral, speedKmh) {
  const sample = sampleAt(track, s);
  const nx = -sample.ty;
  const ny = sample.tx;
  car.x = sample.x + nx * lateral;
  car.y = sample.y + ny * lateral;
  car.angle = Math.atan2(sample.ty, sample.tx);
  const speed = speedKmh * PX_PER_KMH;
  car.vx = Math.cos(car.angle) * speed;
  car.vy = Math.sin(car.angle) * speed;
  car.trackIndex = Math.floor(s * track.count) % track.count;
  car.s = car.trackIndex / track.count;
  car._prevS = car.s;
  car.raceDistance = s * track.length;
  car.speedKmh = speedKmh;
  car.boosting = false;
  car.drifting = false;
  car.offRoad = false;
  car.scraping = false;
  car.skid = false;
}

export function carSpeedKmh(car) {
  return Math.hypot(car.vx, car.vy) / PX_PER_KMH;
}

/**
 * Advance one car by `dt` seconds. `input` is { steer (-1..1), throttle, brake, boost }.
 * Returns an event bitmask (drift / scrape / boost pad / off-road).
 */
export function stepCar(car, input, dt, track) {
  const def = car.def;
  let events = 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fy;
  const py = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * px + car.vy * py;
  const speed = Math.hypot(car.vx, car.vy);

  // Boost: a held Space with meter left multiplies the top speed and drains the meter.
  car.boosting = Boolean(input.boost) && car.boost > 0 && vf > 20;
  if (car.boosting) car.boost = Math.max(0, car.boost - PLAYER.boostDrain * dt);
  const topSpeed = def.topKmh * PX_PER_KMH * (car.boosting ? PLAYER.boostMult : 1);

  // Engine and brakes.
  if (input.throttle) {
    car.vx += fx * def.accel * dt;
    car.vy += fy * def.accel * dt;
  }
  if (input.brake) {
    if (vf > 5) {
      const decel = Math.min(PLAYER.brakeDecel * dt, vf);
      car.vx -= fx * decel;
      car.vy -= fy * decel;
    } else {
      // Reversing, capped at 60 km/h backwards.
      car.vx -= fx * def.accel * 0.6 * dt;
      car.vy -= fy * def.accel * 0.6 * dt;
      const rev = -(car.vx * fx + car.vy * fy);
      if (rev > 60 * PX_PER_KMH) {
        const keep = 60 * PX_PER_KMH / rev;
        car.vx *= keep;
        car.vy *= keep;
      }
    }
  }

  // Drag (heavier off-road) and the top-speed cap.
  let drag = PLAYER.drag;
  car.trackIndex = nearestSample(track, car.x, car.y, car.trackIndex);
  const off = lateralOffset(track, car.trackIndex, car.x, car.y);
  car.offRoad = Math.abs(off) > ROAD_HALF_WIDTH;
  if (car.offRoad) {
    drag = PLAYER.offRoadDrag;
    events |= EVENT_OFFROAD;
  }
  const dragFactor = Math.exp(-drag * dt);
  car.vx *= dragFactor;
  car.vy *= dragFactor;
  const cap = car.offRoad ? topSpeed * PLAYER.offRoadCap : topSpeed;
  const now = Math.hypot(car.vx, car.vy);
  if (now > cap) {
    car.vx *= cap / now;
    car.vy *= cap / now;
  }

  // Steering: rate falls with speed; no steering at a standstill; reversing flips it.
  const steerRate = def.steer / (1 + Math.hypot(car.vx, car.vy) / PLAYER.steerSpeed);
  const steerAuthority = Math.min(1, Math.hypot(car.vx, car.vy) / 80);
  const forwardSign = (car.vx * fx + car.vy * fy) >= 0 ? 1 : -1;
  car.angle += input.steer * steerRate * steerAuthority * forwardSign * dt;

  // Re-split the velocity after the heading changed, then grip the lateral slide.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const npx = -nfy;
  const npy = nfx;
  vf = car.vx * nfx + car.vy * nfy;
  vl = car.vx * npx + car.vy * npy;
  const wantDrift = Math.abs(input.steer) >= 0.95 && Math.hypot(car.vx, car.vy) > PLAYER.driftSpeed;
  const gripRate = wantDrift ? 0.9 : def.grip;
  vl *= Math.exp(-gripRate * dt);
  car.vx = nfx * vf + npx * vl;
  car.vy = nfy * vf + npy * vl;

  // Drift: lateral slip past the window means skid marks, smoke and a filling boost meter.
  car.drifting = wantDrift && Math.abs(vl) > PLAYER.driftSlip;
  car.skid = car.drifting;
  if (car.drifting) {
    events |= EVENT_DRIFT;
    car.boost = Math.min(100, car.boost + PLAYER.driftBoostFill * dt);
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Wall scrape: past the road edge plus margin, clamp to the edge, kill the outward
  // velocity, lose speed, throw sparks — with a short cooldown so one scrape is one hit.
  car.trackIndex = nearestSample(track, car.x, car.y, car.trackIndex);
  const off2 = lateralOffset(track, car.trackIndex, car.x, car.y);
  car.scrapeTimer = Math.max(0, car.scrapeTimer - dt);
  car.scraping = false;
  const edge = ROAD_HALF_WIDTH + WALL_MARGIN;
  if (Math.abs(off2) > edge) {
    const s = track.samples[car.trackIndex];
    const sign = off2 > 0 ? 1 : -1;
    const nx = -s.ty * sign;
    const ny = s.tx * sign;
    car.x = s.x + nx * edge;
    car.y = s.y + ny * edge;
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward;
      car.vy -= ny * outward;
    }
    if (car.scrapeTimer <= 0) {
      car.vx *= PLAYER.scrapeKeep;
      car.vy *= PLAYER.scrapeKeep;
      car.scrapeTimer = PLAYER.scrapeCooldown;
      events |= EVENT_SCRAPE;
    }
    car.scraping = true;
  }

  // Boost pads: driving over one refills half the meter (once per pass).
  car.padCooldown = Math.max(0, car.padCooldown - dt);
  if (car.padCooldown <= 0) {
    for (let i = 0; i < BOOST_PADS.length; i += 1) {
      const padS = BOOST_PADS[i];
      const ds = Math.abs(car.s - padS);
      if (Math.min(ds, 1 - ds) < 0.008 && Math.abs(off2) < ROAD_HALF_WIDTH && car.lastPad !== i) {
        car.lastPad = i;
        car.padCooldown = 1.5;
        car.boost = Math.min(100, car.boost + PLAYER.padBoost);
        events |= EVENT_PAD;
        break;
      }
    }
  }

  car.s = car.trackIndex / track.count;
  car.speedKmh = carSpeedKmh(car);
  return events;
}
