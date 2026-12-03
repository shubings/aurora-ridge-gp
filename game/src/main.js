// Aurora Ridge GP — entry point. Owns the screen state machine
// (title, how-to, track select, car select, race, results), the fixed-step
// game loop, sound triggers, and the staged screenshot mode used to take
// the entry's pictures (?shot=grid|race|drift|night|finish).

import { loadTrack, findSegment, SEG_LEN, clamp } from './tracks.js';
import { PLAYER_CARS } from './cars.js';
import { createRace, stepRace, playerZ } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundKit } from './audio.js';
import { drawHud, drawTitle, drawHowTo, drawTrackSelect, drawCarSelect, drawResults, drawPause } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const renderer = new Renderer(ctx, W, H);
const input = new Input(canvas);
const sound = new SoundKit();

const state = {
  screen: 'title',
  trackId: 'aurora-coast',
  carId: 'falcon',
  race: null,
  paused: false,
  track: loadTrack('aurora-coast'),
};

function startRace() {
  state.track = loadTrack(state.trackId);
  const car = PLAYER_CARS.find((c) => c.id === state.carId) || PLAYER_CARS[0];
  state.race = createRace(state.track, car);
  state.screen = 'race';
  state.paused = false;
  sound.ensure();
  sound.startMusic();
}

function handleEvents(events) {
  for (const e of events) {
    if (e === 'beep') sound.beep(440, 0.16);
    else if (e === 'go') sound.beep(880, 0.3, 0.2);
    else if (e === 'scrape') sound.scrape();
    else if (e === 'thud') sound.thud();
    else if (e === 'whoosh') sound.whoosh();
    else if (e === 'lap') sound.beep(660, 0.14, 0.12);
    else if (e === 'finish') sound.fanfare();
  }
}

function menuStep() {
  const hover = input.hoverId();
  let buttons = [];
  if (state.screen === 'title') {
    renderer.render(demoRace(), 0.016);
    buttons = drawTitle(ctx, W, H, hover);
    const id = input.pollButtons(buttons);
    if (id === 'start') { sound.ensure(); state.screen = 'tracks'; }
    if (id === 'howto') { sound.ensure(); state.screen = 'howto'; }
    if (input.pressed('Enter')) state.screen = 'tracks';
  } else if (state.screen === 'howto') {
    renderer.render(demoRace(), 0.016);
    buttons = drawHowTo(ctx, W, H, hover);
    if (input.pollButtons(buttons) === 'back' || input.pressed('Escape')) state.screen = 'title';
  } else if (state.screen === 'tracks') {
    state.track = loadTrack(state.trackId);
    renderer.render(demoRace(), 0.016);
    buttons = drawTrackSelect(ctx, W, H, hover, state.trackId);
    const id = input.pollButtons(buttons);
    if (id === 'back') state.screen = 'title';
    if (id && id.startsWith('track:')) {
      state.trackId = id.slice(6);
      state.screen = 'cars';
    }
  } else if (state.screen === 'cars') {
    renderer.render(demoRace(), 0.016);
    buttons = drawCarSelect(ctx, W, H, hover, state.carId);
    const id = input.pollButtons(buttons);
    if (id === 'back') state.screen = 'tracks';
    if (id && id.startsWith('car:')) {
      state.carId = id.slice(4);
      startRace();
    }
  }
}

let demo = null;
function demoRace() {
  if (!demo || demo.track.id !== state.track.id) {
    demo = createRace(state.track, PLAYER_CARS[0]);
    demo.phase = 'racing';
    demo.player.progress = state.track.trackLength * 0.22;
    demo.player.speed = SEG_LEN * 38;
    demo.rivals.forEach((r, i) => { r.progress = demo.player.progress + 500 + i * 700; r.speed = SEG_LEN * 36; });
  }
  demo.time += 0.016;
  demo.player.progress += demo.player.speed * 0.016;
  demo.rivals.forEach((r) => { r.progress += r.speed * 0.016; });
  return demo;
}

function raceStep(dt) {
  const race = state.race;
  if (input.pressed('KeyP') || input.pressed('Escape')) state.paused = !state.paused;
  if (input.pressed('KeyM')) sound.toggleMute();
  if (input.pressed('KeyR')) { startRace(); return; }
  if (state.paused) {
    renderer.render(race, 0);
    drawHud(ctx, W, H, race);
    drawPause(ctx, W, H);
    return;
  }
  const axes = input.axes(race.player.x);
  const events = stepRace(race, dt, axes);
  handleEvents(events);
  sound.setEngine(race.player.speed / (SEG_LEN * 60), race.phase === 'racing');
  renderer.render(race, dt);
  drawHud(ctx, W, H, race);
  if (race.phase === 'finished') {
    state.screen = 'results';
    sound.setEngine(0, false);
  }
}

function resultsStep() {
  renderer.render(state.race, 0.016);
  drawHud(ctx, W, H, state.race);
  const buttons = drawResults(ctx, W, H, state.race, input.hoverId());
  const id = input.pollButtons(buttons);
  if (id === 'again' || input.pressed('Enter')) startRace();
  if (id === 'menu') { state.screen = 'title'; sound.stopMusic(); }
}

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 0.1);
  if (state.screen === 'race') {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 6) {
      raceStep(STEP);
      acc -= STEP;
      guard++;
      if (state.screen !== 'race') break;
    }
  } else if (state.screen === 'results') {
    resultsStep();
  } else {
    menuStep();
  }
}

// ------------------------------------------------------------ screenshot mode
// ?shot=<scene> stages a deterministic moment (autopilot drives the player
// car through fixed steps), renders one frame, and flags readiness so the
// screenshot tool can capture it.
function autopilot(race) {
  const p = race.player;
  const seg = findSegment(race.track, playerZ(race) + SEG_LEN * 10);
  let line = clamp(-seg.curve * 0.26, -0.72, 0.72);
  for (const r of race.rivals) {
    const dz = r.progress - p.progress;
    if (dz > 0 && dz < SEG_LEN * 6 && Math.abs(r.x - p.x) < 0.7) {
      line = clamp(r.x + (p.x >= r.x ? 0.85 : -0.85), -0.85, 0.85);
    }
  }
  const steer = clamp((line - p.x) * 3.4, -1, 1);
  const sharp = Math.abs(seg.curve) > 3.0;
  const fast = p.speed > SEG_LEN * 40;
  return {
    steer,
    throttle: sharp && fast ? -1 : 1,
    drift: sharp && fast && Math.abs(steer) > 0.4,
    nitro: !sharp && p.nitro > 0.5,
  };
}

// Put the player into the pack for an action picture: just behind the
// midfield rival, offset to the overtaking side, on a readable curve.
function stageIntoPack(race, wantDrift) {
  const sorted = [...race.rivals].sort((a, b) => b.progress - a.progress);
  const anchor = sorted[3];
  const p = race.player;
  anchor.x = -0.34;
  anchor.speed = SEG_LEN * 47;
  sorted[2].progress = anchor.progress + 1100;
  sorted[2].x = 0.3;
  sorted[2].speed = SEG_LEN * 46;
  sorted[1].progress = anchor.progress + 2400;
  sorted[0].progress = anchor.progress + 3600;
  for (let i = 4; i < sorted.length; i++) {
    sorted[i].progress = anchor.progress - 2200 - (i - 4) * 900;
    sorted[i].speed = SEG_LEN * 45;
  }
  p.progress = anchor.progress - 1050;
  p.x = 0.34;
  p.speed = SEG_LEN * 49;
  p.nitro = 0.62;
  p.nitroActive = !wantDrift;
  race.position = 1 + race.rivals.filter((r) => r.progress > p.progress).length;
  if (wantDrift) {
    p.drifting = true;
    p.driftScore = 240;
    p.steerVis = 0.8;
    for (let i = 0; i < 14; i++) {
      race.smoke.push({ x: (Math.random() - 0.5) * 110, y: -Math.random() * 18, vx: -20, r: 9 + Math.random() * 8, life: 0.5 });
    }
  }
}

function stageShot(scene) {
  const setups = {
    grid: { track: 'aurora-coast', car: 'falcon', seconds: 2.4, hold: true },
    race: { track: 'aurora-coast', car: 'falcon', seconds: 26 },
    drift: { track: 'canyon-switchback', car: 'viper', seconds: 30 },
    night: { track: 'neon-harbor', car: 'comet', seconds: 24 },
    finish: { track: 'aurora-coast', car: 'falcon', seconds: 0, finish: true },
  };
  const setup = setups[scene] || setups.race;
  state.trackId = setup.track;
  state.carId = setup.car;
  state.track = loadTrack(setup.track, 11);
  const car = PLAYER_CARS.find((c) => c.id === setup.car);
  const race = createRace(state.track, car);
  state.race = race;
  if (setup.finish) {
    // fast-forward near the end of the final lap, rivals close behind
    race.phase = 'racing';
    race.time = 214.4;
    race.player.lap = race.lapsTotal;
    race.player.lapTimes = [71.2, 70.5];
    race.player.lapStart = 141.7;
    race.player.progress = race.lapsTotal * race.track.trackLength - SEG_LEN * 17;
    race.player.speed = SEG_LEN * 52;
    race.player.nitro = 0.7;
    race.player.nitroActive = true;
    race.rivals.forEach((r, i) => {
      r.progress = race.player.progress - 1400 - i * 700;
      r.speed = SEG_LEN * 50;
    });
    for (let i = 0; i < 6; i++) stepRace(race, STEP, autopilot(race));
    race.phase = 'racing'; // hold the crossing moment for the picture
    race.player.finished = false;
    race.message = null;
    race.messageT = 0;
  } else {
    const steps = Math.floor(setup.seconds / STEP);
    for (let i = 0; i < steps; i++) {
      const inputNow = setup.hold
        ? { steer: 0, throttle: 0, drift: false, nitro: false }
        : autopilot(race);
      stepRace(race, STEP, inputNow);
    }
    if (setup.hold) {
      race.countdown = 0.9;
      race.countBeeped = 1;
      // spread the grid a little wider for the picture
      race.rivals.forEach((r, i) => { r.progress = 950 + i * 430; });
    } else {
      stageIntoPack(race, scene === 'drift');
      for (let i = 0; i < 10; i++) stepRace(race, STEP, autopilot(race));
      if (scene === 'drift') stageIntoPack(race, true);
    }
  }
  renderer.render(race, STEP);
  drawHud(ctx, W, H, race);
  window.__shotReady = true;
}

const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  // fill the viewport exactly so the capture is the canvas alone
  document.getElementById('hint').style.display = 'none';
  const stage = document.getElementById('stage');
  stage.style.display = 'block';
  canvas.style.width = '1280px';
  canvas.style.height = '720px';
  canvas.style.borderRadius = '0';
  stageShot(params.get('shot'));
} else {
  requestAnimationFrame(frame);
}
