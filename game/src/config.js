// Cinder Circuit — every tuning number, colour, name and track point in one place.
// The world is a fixed 3200x2100 volcanic island; the renderer scales a 1280x720
// view of it to the window, so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Pixels per km/h: a car at 235 km/h moves 470 px/s. */
export const PX_PER_KMH = 2;

export const WORLD = { width: 3200, height: 2100 };
export const VIEW = { width: 1280, height: 720 };

export const LAPS = 3;

/** Checkpoint gates a lap must pass, in order, as arc fractions of the track. */
export const CHECKPOINTS = [0.25, 0.5, 0.75];

/** Boost pads on the straights, as arc fractions of the track. */
export const BOOST_PADS = [0.06, 0.3, 0.86];

/** Lateral acceleration budget (px/s^2) behind every corner speed limit. */
export const LAT_ACCEL = 230;

/**
 * Ember Ring: 20 control points of a closed Catmull-Rom loop around Ember Isle.
 * Point 0 is the start/finish line on the Ash Straight; the grid faces east.
 * The Cinder Hairpin (points 13-16) is the tightest turn on the island.
 */
export const TRACK_POINTS = [
  [1700, 1620], [1900, 1600], [2100, 1560], [2450, 1400], [2700, 1160],
  [2800, 880], [2680, 620], [2400, 460], [2000, 400], [1780, 405],
  [1550, 410], [1120, 480], [760, 620], [520, 800], [560, 1000],
  [820, 1120], [1150, 1180], [1340, 1290], [1420, 1470], [1560, 1590],
];

export const ROAD_HALF_WIDTH = 58;
export const WALL_MARGIN = 18;
export const TRACK_SAMPLES = 720;

/** Named corners, as arc fractions, with the tip the announcer shows on approach. */
export const CORNERS = [
  { from: 0.0, to: 0.09, name: 'ASH STRAIGHT', tip: 'FLAT OUT — HOLD THE LINE' },
  { from: 0.11, to: 0.26, name: 'VOLCANO ESSES', tip: 'SWING LEFT–RIGHT — LIFT OFF' },
  { from: 0.33, to: 0.46, name: 'EMBER SWEEP', tip: 'HOLD 185 — WIDE ARC' },
  { from: 0.5, to: 0.62, name: 'LAVA FLATS', tip: 'FLAT OUT — MIND THE KERB' },
  { from: 0.63, to: 0.78, name: 'CINDER HAIRPIN', tip: 'BRAKE TO 90 — DRIFT IT' },
];

/** The four cars of the Ember Ring, each with its own personality. */
export const CARS = [
  {
    id: 'reya', driver: 'REYA', car: 'Emberline', color: '#ff7a1a', dark: '#c24e00',
    topKmh: 235, accel: 430, grip: 5.2, steer: 3.2, player: true,
    blurb: 'Comet-orange Emberline — balanced, best drift',
  },
  {
    id: 'volt', driver: 'VOLT', car: 'Dart', color: '#ffd21f', dark: '#b89100',
    topKmh: 242, accel: 380, grip: 4.4, steer: 2.9, player: false,
    blurb: 'Volt-yellow Dart — top speed, slow off the line',
  },
  {
    id: 'mira', driver: 'MIRA', car: 'Comet', color: '#2dd4bf', dark: '#0f766e',
    topKmh: 228, accel: 410, grip: 6.4, steer: 3.4, player: false,
    blurb: 'Teal Comet — best grip, cleanest line',
  },
  {
    id: 'juno', driver: 'JUNO', car: 'Brute', color: '#e879f9', dark: '#a21caf',
    topKmh: 230, accel: 500, grip: 4.9, steer: 3.0, player: false,
    blurb: 'Magenta Brute — best acceleration, wild in corners',
  },
];

export const PLAYER = {
  topKmh: 235,
  engineAccel: 430,
  brakeDecel: 950,
  drag: 0.55,
  steerBase: 3.2,
  steerSpeed: 180,
  /** Full lock above this speed steps the tail out into a drift. */
  driftSpeed: 260,
  /** Lateral slip above this (px/s) counts as drifting: skid, smoke, boost fill. */
  driftSlip: 55,
  /** Boost meter filled per second while drifting. */
  driftBoostFill: 12,
  boostMult: 1.35,
  boostDrain: 40,
  /** Boost meter refilled by one boost pad. */
  padBoost: 50,
  offRoadDrag: 3.2,
  /** Off-road speed cap, as a share of top speed. */
  offRoadCap: 0.55,
  /** Speed kept after a wall scrape. */
  scrapeKeep: 0.82,
  scrapeCooldown: 0.4,
};

/** Rubber-band: rivals' target speed scales with their gap to the player. */
export const RUBBER_BAND = { max: 0.08, lap3Max: 0.1, rangePx: 600 };

export const PALETTE = {
  skyTop: '#2a1445',
  skyBottom: '#12081f',
  island: '#3d2b52',
  infield: '#274d33',
  infieldDark: '#1d3a26',
  asphalt: '#33333a',
  asphaltEdge: '#232328',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2ede2',
  centreLine: '#e8d44d',
  runoff: '#c2571b',
  lava: '#ff5a1f',
  ember: '#ffb347',
  panel: '#17121f',
  panelEdge: '#3a2d4d',
  text: '#f5efe6',
  muted: '#b9a8c9',
  gold: '#ffd21f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'cinder-circuit.best-lap';
