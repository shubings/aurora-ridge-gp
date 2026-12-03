// Player car physics: throttle, braking, steering with centrifugal pull,
// drifting, nitro, offroad drag, and collisions with rivals and roadside.

import { SEG_LEN, findSegment, clamp } from './tracks.js';
import { MAX_SPEED, playerZ } from './race.js';

const CENTRIFUGAL = 0.27;

export function stepPlayer(race, dt, input, events) {
  const p = race.player;
  const car = race.car;
  const track = race.track;
  const seg = findSegment(track, playerZ(race));
  const maxSpeed = MAX_SPEED * car.topSpeed;
  const speedPercent = p.speed / MAX_SPEED;

  const startX = p.x;
  const dx = dt * 2.1 * speedPercent;

  // --- steering -----------------------------------------------------------
  p.drifting = input.drift && speedPercent > 0.32 && Math.abs(input.steer) > 0.15;
  const steerPower = (p.drifting ? 1.85 : 1) * car.grip;
  p.x += dx * input.steer * steerPower;
  p.x -= dx * speedPercent * seg.curve * (CENTRIFUGAL / car.grip);
  p.steerVis += (input.steer - p.steerVis) * Math.min(1, dt * 10);

  // --- drift scoring --------------------------------------------------------
  if (p.drifting) {
    p.driftIdle = 0;
    p.driftScore += dt * speedPercent * 160 * (1 + Math.min(2, p.driftScore / 600));
    p.nitro = clamp(p.nitro + dt * 0.16, 0, 1);
    if (Math.random() < 0.75) {
      race.smoke.push({ x: (Math.random() - 0.5) * 60, y: 0, vx: -input.steer * 30, r: 8, life: 0.55 });
    }
  } else {
    p.driftIdle += dt;
    if (p.driftIdle > 1 && p.driftScore > 0) {
      p.driftBanked += Math.round(p.driftScore);
      p.driftScore = 0;
    }
  }

  // --- longitudinal ---------------------------------------------------------
  p.brake = input.throttle < 0;
  p.nitroActive = input.nitro && p.nitro > 0.02 && input.throttle >= 0;
  if (p.nitroActive) {
    p.nitro = clamp(p.nitro - dt * 0.34, 0, 1);
    p.speed += MAX_SPEED * 0.55 * dt;
    if (Math.random() < 0.2) events.push('whoosh');
  }
  if (input.throttle > 0) p.speed += MAX_SPEED * 0.3 * car.accel * dt * (1 - speedPercent * 0.55);
  else if (input.throttle < 0) p.speed -= MAX_SPEED * 0.85 * dt;
  else p.speed -= MAX_SPEED * 0.07 * dt;
  if (p.drifting) p.speed -= p.speed * 0.16 * dt;

  p.offroad = Math.abs(p.x) > 1;
  if (p.offroad) {
    race.shake = Math.min(1, race.shake + dt * 6);
    if (p.speed > MAX_SPEED * 0.24) p.speed -= MAX_SPEED * 0.5 * dt;
    if (Math.random() < 0.5) race.smoke.push({ x: (Math.random() - 0.5) * 90, y: 0, vx: 0, r: 6, life: 0.4, dust: true });
  }

  const cap = maxSpeed * (p.nitroActive ? 1.16 : 1);
  p.speed = clamp(p.speed, 0, cap);
  p.x = clamp(p.x, -2.6, 2.6);

  // --- collisions -------------------------------------------------------------
  collideRivals(race, seg, events);
  collideRoadside(race, seg, startX, events);

  p.progress += p.speed * dt;
}

function collideRivals(race, seg, events) {
  const p = race.player;
  for (const r of race.rivals) {
    const dz = r.progress - p.progress;
    if (dz < -SEG_LEN * 0.6 || dz > SEG_LEN * 1.2) continue;
    const dx = r.x - p.x;
    if (Math.abs(dx) < 0.52) {
      if (dz > 0 && p.speed > r.speed) {
        p.speed = r.speed * 0.94;
        p.x -= Math.sign(dx || 1) * 0.06;
        race.shake = Math.min(1, race.shake + 0.4);
        spawnSparks(race, dx);
        events.push('scrape');
      } else if (dz <= 0) {
        r.x += Math.sign(dx || 1) * 0.05;
      }
    }
  }
}

function collideRoadside(race, seg, startX, events) {
  const p = race.player;
  if (Math.abs(p.x) < 1.15) return;
  for (const spr of seg.sprites) {
    if (spr.type === 'sign') continue;
    if (Math.abs(spr.offset - p.x) < 0.42) {
      p.speed *= 0.42;
      p.x = startX;
      race.shake = 1;
      spawnSparks(race, spr.offset - p.x);
      events.push('thud');
      return;
    }
  }
}

function spawnSparks(race, dx) {
  for (let i = 0; i < 8; i++) {
    race.sparks.push({
      x: dx * 90, y: -14,
      vx: (Math.random() - 0.5) * 260,
      vy: -Math.random() * 160,
      life: 0.35 + Math.random() * 0.2,
    });
  }
}
