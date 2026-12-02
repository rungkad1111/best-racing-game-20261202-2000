// Ember Ring: a closed Catmull-Rom spline through the control points, resampled into
// even-arc samples so a car can be located by one arc fraction. Cars are located by a
// windowed nearest-sample search around their last index, so cutting across the infield
// can never fake a lap: the finish line only counts after the checkpoint gates.

import { CORNERS, LAT_ACCEL, PX_PER_KMH, ROAD_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the track: dense Catmull-Rom points, then 720 samples spaced evenly by arc length. */
export function buildTrack(points = TRACK_POINTS, samples = TRACK_SAMPLES) {
  const n = points.length;
  const dense = [];
  const DIV = 48;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < DIV; k += 1) dense.push(catmullRom(p0, p1, p2, p3, k / DIV));
  }
  // Cumulative chord length around the dense loop.
  const cum = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[dense.length];
  // Even-arc resampling.
  const pts = [];
  let j = 0;
  for (let s = 0; s < samples; s += 1) {
    const target = (s / samples) * length;
    while (j < dense.length - 1 && cum[j + 1] < target) j += 1;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / seg;
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // Tangents and curvature per sample (angle change per arc step).
  const stepLen = length / samples;
  const sampleList = pts.map(([x, y], i) => {
    const next = pts[(i + 1) % samples];
    const prev = pts[(i - 1 + samples) % samples];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len, curvature: 0, dist: (i / samples) * length };
  });
  for (let i = 0; i < samples; i += 1) {
    const a = sampleList[(i - 1 + samples) % samples];
    const b = sampleList[(i + 1) % samples];
    const angleA = Math.atan2(a.ty, a.tx);
    const angleB = Math.atan2(b.ty, b.tx);
    let d = angleB - angleA;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    sampleList[i].curvature = Math.abs(d) / (2 * stepLen);
  }
  return { samples: sampleList, length, roadHalfWidth: ROAD_HALF_WIDTH, count: samples, cornerDefs: CORNERS };
}

/**
 * Nearest sample to (x, y), searched in a window around `lastIndex` so a car can never
 * teleport across the infield. Returns the index.
 */
export function nearestSample(track, x, y, lastIndex) {
  const n = track.count;
  const WINDOW = 48;
  let best = lastIndex;
  let bestD = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (lastIndex + k + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Sample at arc fraction `s` (0..1, wraps). */
export function sampleAt(track, s) {
  const i = ((Math.floor(s * track.count) % track.count) + track.count) % track.count;
  return track.samples[i];
}

/** Arc fraction of a sample index. */
export function arcOf(track, index) {
  return index / track.count;
}

/** Signed distance from (x, y) to the centreline at sample `index` (+ = left of travel). */
export function lateralOffset(track, index, x, y) {
  const s = track.samples[index];
  const dx = x - s.x;
  const dy = y - s.y;
  return dx * -s.ty + dy * s.tx;
}

/** The corner at arc fraction `s`, or null on an unnamed stretch. */
export function cornerAt(s) {
  for (const c of CORNERS) {
    if (s >= c.from && s <= c.to) return c;
  }
  return null;
}

/**
 * Corner speed limit at arc fraction `s`, in km/h: the fastest speed the lateral
 * budget allows through the curvature there. Hairpin ~90, sweepers ~180, straights
 * above the cars' top speeds.
 */
export function cornerSpeedLimit(track, s) {
  const sample = sampleAt(track, s);
  const k = Math.max(sample.curvature, 1e-6);
  const pxPerSec = Math.sqrt(LAT_ACCEL / k);
  return pxPerSec / PX_PER_KMH;
}

/** Minimum turning radius (px) inside an arc-fraction window. */
export function minRadiusIn(track, from, to) {
  let min = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const s = i / track.count;
    if (s < from || s > to) continue;
    const k = track.samples[i].curvature;
    if (k > 1e-6) min = Math.min(min, 1 / k);
  }
  return min;
}

/** Maximum curvature (1/px) inside an arc-fraction window. */
export function maxCurvatureIn(track, from, to) {
  let max = 0;
  for (let i = 0; i < track.count; i += 1) {
    const s = i / track.count;
    if (s < from || s > to) continue;
    max = Math.max(max, track.samples[i].curvature);
  }
  return max;
}
