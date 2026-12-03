// Rival drivers: each follows the racing line, brakes for corners ahead,
// avoids the player, and rubber-bands gently so the field stays close.

import { SEG_LEN, findSegment, clamp } from './tracks.js';
import { MAX_SPEED } from './race.js';

function curveAhead(track, z, lookaheadSegs) {
  let sum = 0;
  for (let i = 2; i < lookaheadSegs; i++) {
    sum += findSegment(track, z + i * SEG_LEN).curve;
  }
  return sum / Math.max(1, lookaheadSegs - 2);
}

export function stepRivals(race, dt) {
  const track = race.track;
  const p = race.player;
  for (const r of race.rivals) {
    if (r.finished && race.phase === 'finished') continue;
    const z = r.progress % track.trackLength;
    const ahead = curveAhead(track, z, 9);
    let target = MAX_SPEED * r.def.pace * (1 - Math.min(0.4, Math.abs(ahead) * 0.058));

    // rubber band: keep the pack honest but close
    const gap = r.progress - p.progress;
    if (gap > 7000) target *= 0.965;
    else if (gap < -7000) target *= 1.03;
    else if (gap > 2500) target *= 0.985;
    else if (gap < -2500) target *= 1.015;

    const accel = r.speed < target ? MAX_SPEED * 0.2 : MAX_SPEED * 0.9;
    r.speed += clamp(target - r.speed, -accel * dt, accel * dt);

    // racing line: lean into the curve, plus a personal wobble
    r.wobble += dt * 0.7;
    let line = clamp(-ahead * 0.24, -0.72, 0.72) + Math.sin(r.wobble) * 0.08;

    // avoid the player when running close behind
    const dz = p.progress - r.progress;
    if (dz > 0 && dz < SEG_LEN * 4 && Math.abs(r.x - p.x) < 0.62) {
      line = clamp(p.x + (r.x >= p.x ? 0.75 : -0.75), -0.85, 0.85);
      if (dz < SEG_LEN * 1.1) r.speed = Math.min(r.speed, p.speed * 0.99 + 40);
    }
    // keep a little air from the rival ahead
    for (const other of race.rivals) {
      if (other === r) continue;
      const od = other.progress - r.progress;
      if (od > 0 && od < SEG_LEN * 1.6 && Math.abs(other.x - r.x) < 0.5) {
        line = clamp(r.x + (r.x >= other.x ? 0.4 : -0.4), -0.85, 0.85);
      }
    }

    r.x += clamp(line - r.x, -dt * 0.9, dt * 0.9);
    r.x = clamp(r.x, -0.88, 0.88);
    r.progress += r.speed * dt;
  }
}
