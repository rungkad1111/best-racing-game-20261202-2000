// Everything the eye sees: the volcanic island, the Ember Ring, the four cars, the
// skid marks and sparks, and the dense HUD — top bar, live standings, corner
// callouts, minimap, speed readout, boost bar and the controls strip. All drawing
// is a pure function of the race state and the clock, so a staged screenshot is
// exactly what a real race looks like at that moment.

import { BOOST_PADS, CARS, FONT, LAPS, PALETTE, VIEW } from './config.js';
import { cornerAt, sampleAt } from './track.js';
import { formatTime } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

/** Deterministic hash for per-frame effect jitter: same frame, same sparks. */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const decor = buildDecor(random);

  function buildDecor(rng) {
    const items = [];
    // Volcano at the island's heart, lava cracks and scattered rocks and bushes.
    items.push({ kind: 'volcano', x: 1650, y: 980, r: 210 });
    for (let i = 0; i < 7; i += 1) {
      items.push({ kind: 'crack', x: 500 + rng() * 2200, y: 500 + rng() * 1100, a: rng() * Math.PI, len: 90 + rng() * 160 });
    }
    for (let i = 0; i < 110; i += 1) {
      const x = 250 + rng() * 2700;
      const y = 200 + rng() * 1700;
      items.push({ kind: rng() < 0.5 ? 'rock' : 'bush', x, y, r: 8 + rng() * 22 });
    }
    return items;
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  function frameTransform(player, race) {
    const zoom = race.cameraZoom ?? (1.08 - Math.min(0.28, (player ? player.speedKmh : 0) / 900));
    const cx = race.camera ? race.camera.x : player ? player.x : 1600;
    const cy = race.camera ? race.camera.y : player ? player.y : 1050;
    return { zoom, cx, cy };
  }

  /** Enter world space: the view is centred on (cx, cy) at `zoom`. */
  function worldTransform(t) {
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(t.zoom, t.zoom);
    ctx.translate(-t.cx, -t.cy);
  }

  function drawWorld(t, race) {
    // Dusk sky over the whole view.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    worldTransform(t);
    // Ember Isle: a dark island in a darker sea.
    ctx.fillStyle = PALETTE.island;
    ctx.beginPath();
    ctx.ellipse(1600, 1050, 1680, 1120, 0, 0, Math.PI * 2);
    ctx.fill();
    // Infield: the green heart inside the ring.
    ctx.fillStyle = PALETTE.infield;
    ctx.beginPath();
    const samples = race.track.samples;
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
    ctx.fill();
    // Decor: volcano, lava cracks, rocks, bushes.
    for (const d of decor) {
      if (d.kind === 'volcano') {
        ctx.fillStyle = '#4a2c3d';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2e1a26';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.lava;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 90, 31, 0.25)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'crack') {
        ctx.strokeStyle = 'rgba(255, 90, 31, 0.7)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + Math.cos(d.a) * d.len, d.y + Math.sin(d.a) * d.len);
        ctx.lineTo(d.x + Math.cos(d.a + 0.6) * d.len * 1.4, d.y + Math.sin(d.a + 0.6) * d.len * 1.4);
        ctx.stroke();
      } else if (d.kind === 'rock') {
        ctx.fillStyle = '#5b5470';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = PALETTE.infieldDark;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawTrack(t, race);
    ctx.restore();
  }

  function strokePath(points, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.stroke();
  }

  function drawTrack(t, race) {
    const samples = race.track.samples;
    const half = race.track.roadHalfWidth;
    // Runoff glow, then asphalt, then edge lines.
    strokePath(samples, half * 2 + 26, PALETTE.runoff);
    strokePath(samples, half * 2 + 6, PALETTE.asphaltEdge);
    strokePath(samples, half * 2, PALETTE.asphalt);
    // Centre dashes.
    ctx.strokeStyle = PALETTE.centreLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white kerbs on the named corners, both edges.
    for (const c of cornerZones(race)) {
      for (let k = 0; k < c.indices.length; k += 1) {
        const i = c.indices[k];
        const s = samples[i];
        const nx = -s.ty;
        const ny = s.tx;
        const color = k % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
        ctx.strokeStyle = color;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(s.x + nx * (half + 2), s.y + ny * (half + 2));
        ctx.lineTo(samples[(i + 4) % samples.length].x + -samples[(i + 4) % samples.length].ty * (half + 2),
          samples[(i + 4) % samples.length].y + samples[(i + 4) % samples.length].tx * (half + 2));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(s.x - nx * (half + 2), s.y - ny * (half + 2));
        ctx.lineTo(samples[(i + 4) % samples.length].x - -samples[(i + 4) % samples.length].ty * (half + 2),
          samples[(i + 4) % samples.length].y - samples[(i + 4) % samples.length].tx * (half + 2));
        ctx.stroke();
      }
    }
    // Boost pads: cyan chevrons across the road.
    for (const pad of BOOST_PADS) {
      const s = sampleAt(race.track, pad);
      const nx = -s.ty;
      const ny = s.tx;
      ctx.fillStyle = '#22d3ee';
      for (let k = -1; k <= 1; k += 1) {
        const cx = s.x + s.tx * k * 22;
        const cy = s.y + s.ty * k * 22;
        ctx.beginPath();
        ctx.moveTo(cx + nx * 34, cy + ny * 34);
        ctx.lineTo(cx + s.tx * 16, cy + s.ty * 16);
        ctx.lineTo(cx - nx * 34, cy - ny * 34);
        ctx.lineTo(cx - nx * 20, cy - ny * 20);
        ctx.lineTo(cx + s.tx * 2, cy + s.ty * 2);
        ctx.lineTo(cx + nx * 20, cy + ny * 20);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Checkered finish line across the road at sample 0.
    const f = samples[0];
    const fnx = -f.ty;
    const fny = f.tx;
    const check = 8;
    for (let r = -2; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#111111';
        const px = f.x + f.tx * (r * 6) + fnx * (-half + c * (half * 2 / 8));
        const py = f.y + f.ty * (r * 6) + fny * (-half + c * (half * 2 / 8));
        ctx.fillRect(px - 7, py - 3, 14, 6);
      }
    }
  }

  function cornerZones(race) {
    const zones = [];
    const count = race.track.count;
    for (const c of race.track.cornerDefs ?? []) {
      const indices = [];
      for (let i = 0; i < count; i += 12) {
        const s = i / count;
        if (s >= c.from && s <= c.to) indices.push(i);
      }
      zones.push({ ...c, indices });
    }
    return zones;
  }

  function drawSkids(t, race) {
    worldTransform(t);
    ctx.strokeStyle = 'rgba(12, 12, 16, 0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of race.skids) {
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x + Math.cos(m.angle) * 26, m.y + Math.sin(m.angle) * 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCarShape(car) {
    const def = car.def;
    const body = def.color;
    const dark = def.dark;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(3, 4, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#0d0d10';
    for (const [wx, wy] of [[-14, -13], [12, -13], [-14, 13], [12, 13]]) {
      ctx.fillRect(wx - 6, wy - 4, 12, 8);
    }
    // Body by silhouette: REYA's comet fins, VOLT's dart nose, MIRA's round nose, JUNO's wide brute.
    ctx.fillStyle = body;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (def.id === 'reya') {
      ctx.moveTo(26, 0);
      ctx.lineTo(12, -11);
      ctx.lineTo(-20, -11);
      ctx.lineTo(-30, -18);
      ctx.lineTo(-26, -6);
      ctx.lineTo(-26, 6);
      ctx.lineTo(-30, 18);
      ctx.lineTo(-20, 11);
      ctx.lineTo(12, 11);
    } else if (def.id === 'volt') {
      ctx.moveTo(30, 0);
      ctx.lineTo(10, -10);
      ctx.lineTo(-18, -10);
      ctx.lineTo(-24, -6);
      ctx.lineTo(-24, 6);
      ctx.lineTo(-18, 10);
      ctx.lineTo(10, 10);
    } else if (def.id === 'mira') {
      ctx.moveTo(24, 0);
      ctx.quadraticCurveTo(20, -13, 0, -12);
      ctx.lineTo(-20, -10);
      ctx.lineTo(-20, 10);
      ctx.lineTo(0, 12);
      ctx.quadraticCurveTo(20, 13, 24, 0);
    } else {
      ctx.moveTo(24, 0);
      ctx.lineTo(14, -14);
      ctx.lineTo(-22, -14);
      ctx.lineTo(-22, 14);
      ctx.lineTo(14, 14);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Windshield + roof.
    ctx.fillStyle = 'rgba(10, 16, 28, 0.85)';
    ctx.beginPath();
    ctx.ellipse(2, 0, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-14, -8, 6, 16);
    // Rear wing.
    ctx.fillStyle = dark;
    ctx.fillRect(-26, -12, 5, 24);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(22, -8, 3, 4);
    ctx.fillRect(22, 4, 3, 4);
    // Boost flames.
    if (car.boosting) {
      ctx.fillStyle = '#ff9d00';
      ctx.beginPath();
      ctx.moveTo(-28, -6);
      ctx.lineTo(-44 - hash(car.x) * 10, 0);
      ctx.lineTo(-28, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.moveTo(-28, -3);
      ctx.lineTo(-38, 0);
      ctx.lineTo(-28, 3);
      ctx.closePath();
      ctx.fill();
    }
    // Drift smoke puffs behind the tail.
    if (car.drifting) {
      ctx.fillStyle = 'rgba(230, 225, 215, 0.5)';
      const puffFrame = Math.floor(car.raceDistance / 9);
      for (let i = 0; i < 4; i += 1) {
        const bx = -26 - i * 12 - hash(i * 7 + puffFrame) * 8;
        const by = (hash(i * 13 + 2) - 0.5) * 22;
        ctx.beginPath();
        ctx.arc(bx, by, 5 + i * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Wall-scrape sparks.
    if (car.scraping) {
      ctx.fillStyle = '#ffd21f';
      const sparkFrame = Math.floor(car.raceDistance / 6);
      for (let i = 0; i < 6; i += 1) {
        const a = hash(i * 31 + sparkFrame) * Math.PI * 2;
        const r = 14 + hash(i * 17) * 16;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawCars(t, race) {
    worldTransform(t);
    // Rivals first, player on top.
    for (let i = race.cars.length - 1; i >= 0; i -= 1) drawCarShape(race.cars[i]);
    ctx.restore();
    // Name tags in screen space, above each car.
    for (const car of race.cars) {
      const sx = (car.x - t.cx) * t.scale + VIEW.width / 2;
      const sy = (car.y - t.cy) * t.scale + VIEW.height / 2 - 34;
      if (sx < -40 || sx > VIEW.width + 40 || sy < 0 || sy > VIEW.height) continue;
      ctx.font = 'bold 13px ' + FONT;
      const w = ctx.measureText(car.def.driver).width + 12;
      ctx.fillStyle = 'rgba(10, 8, 16, 0.75)';
      ctx.beginPath();
      ctx.roundRect(sx - w / 2, sy - 10, w, 18, 4);
      ctx.fill();
      ctx.fillStyle = car.def.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(car.def.driver, sx, sy);
    }
  }

  function drawSpeedLines(t, race) {
    const player = race.cars[0];
    if (player.speedKmh < 180) return;
    const frame = Math.floor(race.raceTime * 60);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i += 1) {
      const side = i % 2 === 0 ? 0 : VIEW.width;
      const y = hash(i * 91 + frame) * VIEW.height;
      const len = 40 + hash(i * 57 + frame) * 90;
      ctx.beginPath();
      ctx.moveTo(side === 0 ? 10 : VIEW.width - 10, y);
      ctx.lineTo(side === 0 ? 10 + len : VIEW.width - 10 - len, y);
      ctx.stroke();
    }
  }

  // ---- HUD ----

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(16, 12, 24, 0.82)';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function drawTopBar(race) {
    panel(0, 0, VIEW.width, 46);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('CINDER CIRCUIT', 16, 24);
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('EMBER RING · 3 LAPS', 216, 25);
    const player = race.cars[0];
    const mid = (label, value, x) => {
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'right';
      ctx.fillText(label, x - 8, 25);
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(value, x, 24);
    };
    mid('LAP', `${race.playerLap}/${LAPS}`, 560);
    mid('POS', `${race.positions[0]}/4`, 700);
    mid('TIME', formatTime(race.raceTime), 850);
    mid('BEST', race.bestLap === null ? '--:--.--' : formatTime(race.bestLap), 1060);
  }

  function drawStandings(race) {
    const x = 16;
    const y = 62;
    const w = 216;
    const h = 172;
    panel(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 13px ' + FONT;
    ctx.fillText('LIVE STANDINGS', x + 12, y + 16);
    const order = race.cars.map((car, i) => i).sort((a, b) => race.cars[b].raceDistance - race.cars[a].raceDistance);
    order.forEach((carIndex, place) => {
      const car = race.cars[carIndex];
      const ry = y + 42 + place * 26;
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillStyle = place === 0 ? PALETTE.gold : PALETTE.text;
      ctx.fillText(`${place + 1}`, x + 12, ry);
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(x + 40, ry, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText(car.def.driver, x + 54, ry);
      ctx.font = '13px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'right';
      ctx.fillText(place === 0 ? 'LEADER' : `+${race.gaps[carIndex].toFixed(2)}s`, x + w - 12, ry);
      ctx.textAlign = 'left';
    });
    // Corner callout: name + tip on two lines, never clipped.
    const corner = cornerAt(race.cars[0].s);
    const cy = y + h + 12;
    panel(x, cy, w, 74);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 13px ' + FONT;
    ctx.fillText('NEXT CORNER', x + 12, cy + 16);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillText(corner ? corner.name : 'STRAIGHT', x + 12, cy + 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px ' + FONT;
    ctx.fillText(corner ? corner.tip : 'FLAT OUT', x + 12, cy + 58);
  }

  function drawMinimap(race) {
    const x = VIEW.width - 226;
    const y = 62;
    const w = 210;
    const h = 150;
    panel(x, y, w, h);
    const samples = race.track.samples;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of samples) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y);
      maxY = Math.max(maxY, s.y);
    }
    const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
    const ox = x + (w - (maxX - minX) * scale) / 2;
    const oy = y + (h - (maxY - minY) * scale) / 2;
    const map = (px, py) => [ox + (px - minX) * scale, oy + (py - minY) * scale];
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((s, i) => {
      const [mx, my] = map(s.x, s.y);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.centreLine;
    ctx.lineWidth = 1;
    ctx.stroke();
    // Finish line tick.
    const [fx, fy] = map(samples[0].x, samples[0].y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx - 5, fy - 5);
    ctx.lineTo(fx + 5, fy + 5);
    ctx.stroke();
    for (const car of race.cars) {
      const [mx, my] = map(car.x, car.y);
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(mx, my, car === race.cars[0] ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car === race.cars[0]) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawSpeedo(race) {
    const player = race.cars[0];
    const x = VIEW.width - 226;
    const y = VIEW.height - 148;
    const w = 210;
    const h = 92;
    panel(x, y, w, h);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = player.boosting ? PALETTE.ember : PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(String(Math.round(player.speedKmh)), x + w - 58, y + 30);
    ctx.font = 'bold 14px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', x + w - 14, y + 34);
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px ' + FONT;
    ctx.fillStyle = player.boost > 0 ? '#22d3ee' : PALETTE.muted;
    ctx.fillText(`BOOST ${Math.round(player.boost)}%`, x + 14, y + 66);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(x + 92, y + 58, w - 106, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.roundRect(x + 92, y + 58, Math.max(4, (w - 106) * player.boost / 100), 14, 7);
    ctx.fill();
  }

  function drawBottomBar() {
    panel(0, VIEW.height - 40, VIEW.width, 40);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 14px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('↑ / W  ACCEL      ↓ / S  BRAKE · REVERSE      ← →  STEER      SPACE  BOOST (CLICK TOO)      P  PAUSE      M  MUTE      R  RESTART', VIEW.width / 2, VIEW.height - 20);
  }

  function drawAnnouncer(race, screen) {
    if (screen === SCREEN_RESULTS) return;
    if (race.raceTime > race.announcer.until) return;
    const a = race.announcer;
    if (!a.text) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10, 8, 16, 0.55)';
    const w = ctx.measureText(a.text).width + 60;
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - Math.max(260, w / 2), 150, Math.max(520, w), 84, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 40px ' + FONT;
    ctx.fillText(a.text, VIEW.width / 2, 178);
    if (a.sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 17px ' + FONT;
      ctx.fillText(a.sub, VIEW.width / 2, 212);
    }
  }

  function drawCountdown(race) {
    if (race.phase !== 'countdown') return;
    const cx = VIEW.width / 2;
    const cy = 300;
    for (let i = 0; i < 3; i += 1) {
      const lit = race.countdownShown > i;
      ctx.fillStyle = lit ? '#ff2d2d' : 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(cx - 70 + i * 70, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawTitle(race, bestLap) {
    ctx.fillStyle = 'rgba(10, 6, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.ember;
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('CINDER CIRCUIT', VIEW.width / 2, 120);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('— CHASE THE EMBERLINE —', VIEW.width / 2, 168);
    panel(VIEW.width / 2 - 300, 210, 600, 210);
    const px = VIEW.width / 2 - 300;
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('3 LAPS · 4 CARS · 1 EMBER RING', VIEW.width / 2, 244);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '15px ' + FONT;
    ctx.fillText('Win the 3-lap race around the Ember Ring.', VIEW.width / 2, 276);
    ctx.fillText('Brake early, drift the hairpin, spend your boost wisely.', VIEW.width / 2, 300);
    // The field, one driver per line — never one long overflowing line.
    ctx.textAlign = 'left';
    const drivers = [
      ['REYA — Emberline', '#ff7a1a', 'you · balanced'],
      ['VOLT — Dart', '#ffd21f', 'top speed'],
      ['MIRA — Comet', '#2dd4bf', 'best grip'],
      ['JUNO — Brute', '#e879f9', 'best acceleration'],
    ];
    drivers.forEach(([name, color, note], i) => {
      const y = 326 + i * 20;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px + 24, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText(name, px + 40, y);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '13px ' + FONT;
      ctx.fillText(note, px + 210, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('PRESS SPACE OR CLICK TO RACE', VIEW.width / 2, 452);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    const best = bestLap === null ? 'NO BEST LAP YET' : `BEST LAP ${formatTime(bestLap)}`;
    ctx.fillText(`${best}   ·   ↑/W ACCEL · ↓/S BRAKE · SPACE BOOST`, VIEW.width / 2, 484);
  }

  function drawResults(race) {
    ctx.fillStyle = 'rgba(10, 6, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const r = race.results;
    const px = VIEW.width / 2 - 300;
    const py = 110;
    panel(px, py, 600, 400);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const playerPlace = r.standings.findIndex((s) => s.driver === 'REYA') + 1;
    const placeWord = ['1ST', '2ND', '3RD', '4TH'][playerPlace - 1];
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 34px ' + FONT;
    ctx.fillText(`RACE COMPLETE — ${placeWord}`, VIEW.width / 2, py + 40);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText(`REYA WINS THE EMBER RING IN ${formatTime(r.playerTime)}`, VIEW.width / 2, py + 76);
    r.standings.forEach((s, i) => {
      const y = py + 122 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = i === 0 ? PALETTE.gold : PALETTE.text;
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText(`${i + 1}`, px + 30, y);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(px + 66, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText(s.driver, px + 84, y);
      ctx.textAlign = 'right';
      ctx.font = '17px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(i === 0 ? formatTime(s.time) : `+${s.gap.toFixed(2)}s`, px + 570, y);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText(`BEST LAP ${race.bestLap === null ? '--:--.--' : formatTime(race.bestLap)}`, VIEW.width / 2, py + 312);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    ctx.fillText('PRESS R TO RACE AGAIN', VIEW.width / 2, py + 348);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 6, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px ' + FONT;
    ctx.fillText('PRESS P TO KEEP RACING', VIEW.width / 2, VIEW.height / 2 + 34);
  }

  return {
    draw(race, screen, bestLap) {
      const player = race.cars[0];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
      const ox = (canvas.width - VIEW.width * scale) / 2;
      const oy = (canvas.height - VIEW.height * scale) / 2;
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      const t = frameTransform(player, race);
      drawWorld(t, race);
      drawSkids(t, race);
      drawCars(t, race);
      drawSpeedLines(t, race);
      // HUD, in screen space.
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      if (screen === SCREEN_TITLE) {
        drawTopBar(race);
        drawTitle(race, bestLap);
        drawBottomBar();
        return;
      }
      drawTopBar(race);
      drawStandings(race);
      drawMinimap(race);
      drawSpeedo(race);
      drawBottomBar();
      drawAnnouncer(race, screen);
      drawCountdown(race);
      if (screen === SCREEN_RESULTS) drawResults(race);
      if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
