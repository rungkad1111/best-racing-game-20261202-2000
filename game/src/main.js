// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what
// is there. The game moves between four screens: title, race, paused and results.
//
// ?seed=N fixes the island and the rivals. ?shot=cover|boost|results|title (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { EVENT_CHECKPOINT, EVENT_COUNTDOWN, EVENT_FINISH, EVENT_GO, EVENT_LAP, createRace, resetRace, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack();
const race = createRace(track, CARS);
const renderer = createRenderer(canvas, createRandom(7));
const audio = createAudio();

function readBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let wasBoosting = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetRace(race);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.resume();
    announce('Racing. Three laps around the Ember Ring.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const events = stepRace(race, {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
      boost: input.boost(),
    });
    const player = race.cars[0];
    if (events & EVENT_COUNTDOWN) audio.beep(false);
    if (events & EVENT_GO) audio.go();
    if (events & EVENT_LAP) audio.chime();
    if (events & EVENT_CHECKPOINT) audio.chime();
    if (events & EVENT_FINISH) {
      audio.fanfare();
      screen = SCREEN_RESULTS;
      if (race.bestLap !== null && (best === null || race.bestLap < best)) {
        best = race.bestLap;
        saveBest(best);
      }
      announce(`Race complete. You finished ${['first', 'second', 'third', 'fourth'][race.positions[0] - 1]}.`);
    }
    if (player.boosting && !wasBoosting) audio.whoosh();
    wasBoosting = player.boosting;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = race.cars[0];
    audio.engine(player.speedKmh / 235, player.boosting, screen === SCREEN_PLAY && race.phase === 'race');
    audio.skid(player.skid && screen === SCREEN_PLAY);
    renderer.draw(race, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cinder Circuit. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
