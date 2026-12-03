// Race state and rules: grid start, countdown, laps, timing, positions,
// the finish, and the results table. Physics and AI live in their own files
// and are stepped from here.

import { SEG_LEN, findSegment, clamp } from './tracks.js';
import { RIVAL_FIELD } from './cars.js';
import { stepPlayer } from './physics.js';
import { stepRivals } from './ai.js';

export const MAX_SPEED = SEG_LEN * 60; // world units per second at full tilt

export function createRace(track, carDef) {
  const rivals = RIVAL_FIELD.map((def, i) => ({
    def,
    progress: 720 + i * 390,
    x: (i % 2 === 0 ? -0.42 : 0.42) + (i % 3) * 0.08,
    speed: 0,
    wobble: i * 1.7,
    finished: false,
    finishTime: null,
  }));
  return {
    track,
    car: carDef,
    lapsTotal: track.laps,
    phase: 'countdown',
    countdown: 3.6,
    countBeeped: 4,
    time: 0,
    player: {
      progress: 0,
      x: 0,
      speed: 0,
      steerVis: 0,
      drifting: false,
      driftScore: 0,
      driftBanked: 0,
      driftIdle: 0,
      nitro: 0.35,
      nitroActive: false,
      offroad: false,
      brake: false,
      finished: false,
      finishTime: null,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      lastLapShown: 0,
    },
    rivals,
    position: rivals.length + 1,
    message: null,
    messageT: 0,
    sparks: [],
    smoke: [],
    shake: 0,
  };
}

export function playerZ(race) {
  return race.player.progress % race.track.trackLength;
}

export function playerSegment(race) {
  return findSegment(race.track, playerZ(race));
}

function showMessage(race, text, dur = 2.2) {
  race.message = text;
  race.messageT = dur;
}

export function stepRace(race, dt, input) {
  const events = [];
  if (race.messageT > 0) race.messageT -= dt;
  race.shake = Math.max(0, race.shake - dt * 3);

  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const n = Math.ceil(race.countdown);
    if (n < race.countBeeped && n >= 1) {
      race.countBeeped = n;
      events.push('beep');
    }
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.player.lapStart = 0;
      showMessage(race, 'GO!', 1.1);
      events.push('go');
    }
    // rev the engine on the grid
    race.player.speed = 0;
    race.player.steerVis = input.steer;
    return events;
  }

  if (race.phase !== 'racing') return events;
  race.time += dt;

  stepPlayer(race, dt, input, events);
  stepRivals(race, dt);

  const p = race.player;
  const totalDist = race.lapsTotal * race.track.trackLength;
  const newLap = Math.floor(p.progress / race.track.trackLength) + 1;
  if (newLap > p.lap && !p.finished) {
    const lapTime = race.time - p.lapStart;
    p.lapTimes.push(lapTime);
    p.lapStart = race.time;
    if (newLap > race.lapsTotal) {
      p.finished = true;
      p.finishTime = race.time;
      race.phase = 'finished';
      showMessage(race, 'FINISH!', 3);
      events.push('finish');
      finishRivals(race);
    } else {
      p.lap = newLap;
      showMessage(race, newLap === race.lapsTotal ? 'FINAL LAP' : `LAP ${newLap}`, 2);
      events.push('lap');
    }
  }

  for (const r of race.rivals) {
    if (!r.finished && r.progress >= totalDist) {
      r.finished = true;
      r.finishTime = race.time;
    }
  }

  race.position = 1 + race.rivals.filter((r) => r.progress > p.progress).length;
  updateParticles(race, dt);
  return events;
}

// When the player finishes first, project the rivals' remaining time from
// their current pace so the results table is complete.
function finishRivals(race) {
  const totalDist = race.lapsTotal * race.track.trackLength;
  for (const r of race.rivals) {
    if (r.finished) continue;
    const left = totalDist - r.progress;
    const pace = Math.max(2000, r.speed);
    r.finishTime = race.time + left / pace;
    r.finished = true;
  }
}

function updateParticles(race, dt) {
  for (const s of race.smoke) { s.life -= dt; s.y -= dt * 26; s.x += s.vx * dt; s.r += dt * 22; }
  race.smoke = race.smoke.filter((s) => s.life > 0);
  for (const s of race.sparks) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += dt * 300; }
  race.sparks = race.sparks.filter((s) => s.life > 0);
}

export function resultsTable(race) {
  const rows = race.rivals.map((r) => ({ name: r.def.name, time: r.finishTime, you: false, paint: r.def.paint }));
  rows.push({ name: 'YOU', time: race.player.finishTime, you: true, paint: race.car.paint });
  rows.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9));
  return rows;
}

export function formatTime(t) {
  if (t === null || t === undefined) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export { clamp };
