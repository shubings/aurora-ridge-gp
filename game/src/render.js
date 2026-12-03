// The pseudo-3D renderer: projects road segments, draws the sky and
// parallax backdrop, roadside sprites, rival cars, the player's car and
// particles. All artwork is painted with canvas paths at run time.

import { SEG_LEN, ROAD_W, LANES, findSegment, clamp } from './tracks.js';
import { drawCar } from './cars.js';
import { playerZ } from './race.js';

const DRAW_DISTANCE = 170;
const CAMERA_HEIGHT = 1150;
const CAMERA_DEPTH = 0.84;
const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
const FOG_DENSITY = 5;

export class Renderer {
  constructor(ctx, width, height) {
    this.ctx = ctx;
    this.w = width;
    this.h = height;
    this.skyOffset = 0;
    this.hillOffset = 0;
    this.time = 0;
  }

  project(p, cameraX, cameraY, cameraZ) {
    p.camera.x = (p.world.x || 0) - cameraX;
    p.camera.y = (p.world.y || 0) - cameraY;
    p.camera.z = (p.world.z || 0) - cameraZ;
    p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
    p.screen.x = Math.round(this.w / 2 + (p.screen.scale * p.camera.x * this.w) / 2);
    p.screen.y = Math.round(this.h / 2 - (p.screen.scale * p.camera.y * this.h) / 2);
    p.screen.w = Math.round((p.screen.scale * ROAD_W * this.w) / 2);
  }

  render(race, dt) {
    const { ctx, w, h } = this;
    this.time += dt;
    const track = race.track;
    const theme = track.theme;
    const p = race.player;
    const position = playerZ(race);
    const playerSegment = findSegment(track, position);
    const playerPercent = (position % SEG_LEN) / SEG_LEN;
    const speedPercent = p.speed / (SEG_LEN * 60);
    const cameraY = CAMERA_HEIGHT + playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;
    const playerX = p.x * ROAD_W;
    const fovKick = p.nitroActive ? 0.12 : 0;
    const shakeX = race.shake > 0 ? (Math.random() - 0.5) * 10 * race.shake : 0;
    const shakeY = race.shake > 0 ? (Math.random() - 0.5) * 7 * race.shake : 0;

    this.skyOffset += playerSegment.curve * speedPercent * dt * 0.6;
    this.hillOffset += playerSegment.curve * speedPercent * dt * 1.4;

    this.drawSky(theme, speedPercent);
    this.drawBackdrop(theme);

    const baseSegment = playerSegment;
    const basePercent = playerPercent;
    let maxy = h;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const segments = track.segments;
    const N = segments.length;

    // place rivals into segments for this frame
    for (const seg of segments) seg.cars.length = 0;
    for (const r of race.rivals) {
      const seg = findSegment(track, r.progress % track.trackLength);
      seg.cars.push(r);
    }

    const drawn = [];
    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const segment = segments[(baseSegment.index + n) % N];
      const looped = segment.index < baseSegment.index;
      const fog = Math.min(0.92, (n / DRAW_DISTANCE) ** 2.2 * FOG_DENSITY * 0.16);
      const camZ = position - (looped ? track.trackLength : 0);
      this.project(segment.p1, playerX - x, cameraY, camZ);
      this.project(segment.p2, playerX - x - dx, cameraY, camZ);
      x += dx;
      dx += segment.curve;
      segment.clip = maxy;
      if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxy) continue;
      this.renderSegment(segment, theme, fog);
      drawn.push(segment);
      maxy = segment.p1.screen.y;
    }

    // sprites and cars, far to near
    for (let n = drawn.length - 1; n >= 0; n--) {
      const segment = drawn[n];
      for (const spr of segment.sprites) this.renderSprite(segment, spr, theme);
      for (const r of segment.cars) this.renderRival(segment, r, race);
      if (segment.index === 0) this.renderGantry(segment, theme);
    }

    this.renderPlayer(race, speedPercent, shakeX, shakeY, fovKick);
    this.renderParticles(race);
    if (speedPercent > 0.68) this.renderSpeedStreaks(speedPercent);
    if (theme.night) this.renderHeadlights();
  }

  drawSky(theme, speedPercent) {
    const { ctx, w, h } = this;
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    g.addColorStop(0, theme.sky[0]);
    g.addColorStop(0.55, theme.sky[1]);
    g.addColorStop(1, theme.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h * 0.62);
    // sun / moon
    const sx = w * 0.72 - (this.skyOffset * 12) % (w * 0.4);
    const sy = h * (theme.night ? 0.14 : 0.3);
    ctx.fillStyle = theme.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, theme.night ? 26 : 44, 0, Math.PI * 2);
    ctx.fill();
    if (!theme.night) {
      ctx.fillStyle = 'rgba(255,240,200,0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, 78, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 60; i++) {
        const px = ((i * 137.5 + this.skyOffset * 30) % w + w) % w;
        const py = (i * 53.7) % (h * 0.3);
        ctx.fillRect(px, py, 2, 2);
      }
    }
    void speedPercent;
  }

  drawBackdrop(theme) {
    const { ctx, w, h } = this;
    const horizon = h * 0.52;
    // ground base so dips in the road never show sky through the gap
    ctx.fillStyle = theme.ground[1];
    ctx.fillRect(0, horizon - 30, w, h - horizon + 30);
    // far silhouette ridge
    ctx.fillStyle = theme.far;
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let x = 0; x <= w; x += 32) {
      const t = (x + this.hillOffset * 22) * 0.008;
      const y = horizon - 46 - Math.abs(Math.sin(t * 1.7)) * 74 - Math.sin(t * 4.3) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, horizon);
    ctx.closePath();
    ctx.fill();
    // near ridge
    ctx.fillStyle = theme.near;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 6);
    for (let x = 0; x <= w; x += 32) {
      const t = (x + this.hillOffset * 60) * 0.011;
      const y = horizon + 4 - Math.abs(Math.sin(t * 2.3 + 2)) * 40;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, horizon + 6);
    ctx.closePath();
    ctx.fill();
    if (theme.night) this.drawCityLights(horizon);
  }

  drawCityLights(horizon) {
    const { ctx, w } = this;
    ctx.fillStyle = '#ffd98a';
    for (let i = 0; i < 90; i++) {
      const px = ((i * 89.3 + this.hillOffset * 60) % w + w) % w;
      const py = horizon - 8 - ((i * 29.7) % 52);
      if ((i * 7) % 3 !== 0) ctx.fillRect(px, py, 3, 2);
    }
  }

  polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  renderSegment(segment, theme, fog) {
    const { ctx, w } = this;
    const p1 = segment.p1.screen;
    const p2 = segment.p2.screen;
    const c = segment.color;
    // ground
    ctx.fillStyle = theme.ground[c];
    ctx.fillRect(0, p2.y, w, p1.y - p2.y);
    const r1 = p1.w / 6;
    const r2 = p2.w / 6;
    // rumble strips
    this.polygon(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, theme.rumble[c]);
    this.polygon(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, theme.rumble[c]);
    // road
    this.polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, theme.road[c]);
    if (theme.night) {
      this.polygon(p1.x - p1.w * 0.5, p1.y, p1.x + p1.w * 0.5, p1.y, p2.x + p2.w * 0.5, p2.y, p2.x - p2.w * 0.5, p2.y, 'rgba(140,170,255,0.07)');
    }
    // lane markers
    if (c === 1) {
      const lw1 = p1.w * 0.035;
      const lw2 = p2.w * 0.035;
      for (let lane = 1; lane < LANES; lane++) {
        const lx1 = p1.x - p1.w + (2 * p1.w * lane) / LANES;
        const lx2 = p2.x - p2.w + (2 * p2.w * lane) / LANES;
        this.polygon(lx1 - lw1, p1.y, lx1 + lw1, p1.y, lx2 + lw2, p2.y, lx2 - lw2, p2.y, theme.lane);
      }
    }
    // start/finish checker strip on segment 0
    if (segment.index === 0) this.renderCheckerStrip(p1, p2);
    if (fog > 0.02) {
      ctx.fillStyle = theme.fog;
      ctx.globalAlpha = fog * 0.55;
      ctx.fillRect(0, p2.y, w, p1.y - p2.y);
      ctx.globalAlpha = 1;
    }
  }

  renderCheckerStrip(p1, p2) {
    const cells = 12;
    for (let i = 0; i < cells; i++) {
      const t1 = i / cells;
      const t2 = (i + 1) / cells;
      const x1a = p1.x - p1.w + 2 * p1.w * t1;
      const x1b = p1.x - p1.w + 2 * p1.w * t2;
      const x2a = p2.x - p2.w + 2 * p2.w * t1;
      const x2b = p2.x - p2.w + 2 * p2.w * t2;
      this.polygon(x1a, p1.y, x1b, p1.y, x2b, p2.y, x2a, p2.y, i % 2 === 0 ? '#f2f2f2' : '#15161a');
    }
  }

  renderGantry(segment, theme) {
    const { ctx } = this;
    const p1 = segment.p1.screen;
    const w = p1.w;
    if (w < 40) return;
    const postH = w * 0.6;
    const yBase = p1.y;
    ctx.fillStyle = '#22252e';
    ctx.fillRect(p1.x - w - w * 0.09, yBase - postH, w * 0.07, postH);
    ctx.fillRect(p1.x + w + w * 0.02, yBase - postH, w * 0.07, postH);
    // banner with checker trim
    const bw = w * 2.24;
    const bh = postH * 0.3;
    const bx = p1.x - bw / 2;
    const by = yBase - postH;
    ctx.fillStyle = '#15161d';
    ctx.fillRect(bx, by, bw, bh);
    const cell = bw / 16;
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f2f2f2' : '#15161a';
      ctx.fillRect(bx + i * cell, by, cell, bh * 0.22);
      ctx.fillRect(bx + i * cell, by + bh * 0.78, cell, bh * 0.22);
    }
    ctx.fillStyle = theme.night ? '#9fd8ff' : '#ffd94d';
    ctx.font = `bold ${Math.max(10, bh * 0.52)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', p1.x, by + bh * 0.52);
  }

  renderSprite(segment, spr, theme) {
    const p1 = segment.p1.screen;
    const scale = segment.p1.screen.scale;
    const destX = p1.x + (scale * spr.offset * ROAD_W * this.w) / 2;
    const destY = p1.y;
    if (destY > segment.clip + 4) return;
    const size = SPRITE_SIZE[spr.type] || 800;
    const destW = (size * scale * this.w) / 2;
    if (destW < 3) return;
    drawSprite(this.ctx, spr.type, destX, destY, destW, theme, segment.index);
  }

  renderRival(segment, rival, race) {
    const track = race.track;
    const z = rival.progress % track.trackLength;
    const percent = (z % SEG_LEN) / SEG_LEN;
    const p1 = segment.p1.screen;
    const p2 = segment.p2.screen;
    const scale = segment.p1.screen.scale + (segment.p2.screen.scale - segment.p1.screen.scale) * percent;
    const sx = p1.x + (p2.x - p1.x) * percent + (scale * rival.x * ROAD_W * this.w) / 2;
    const sy = p1.y + (p2.y - p1.y) * percent;
    const carW = (1150 * scale * this.w) / 2;
    if (carW < 4 || sy > segment.clip + 6) return;
    const brake = rival.speed > 0 && Math.abs(segment.curve) > 3.4;
    drawCar(this.ctx, sx, sy, carW, rival.def, { brake });
  }

  renderPlayer(race, speedPercent, shakeX, shakeY, fovKick) {
    const { ctx, w, h } = this;
    const p = race.player;
    const bounce = Math.sin(this.time * 22) * speedPercent * 2.2 + (p.offroad ? Math.sin(this.time * 40) * 3 : 0);
    const carW = w * (0.295 + fovKick * 0.4);
    const x = w / 2 + p.steerVis * w * 0.012 + shakeX;
    const y = h - 6 + bounce + shakeY;
    // drift smoke behind the car
    for (const s of race.smoke) {
      ctx.fillStyle = s.dust ? 'rgba(196,164,110,0.4)' : 'rgba(220,224,232,0.4)';
      ctx.beginPath();
      ctx.arc(x + s.x * (carW / 300), y - carW * 0.1 + s.y, s.r * (carW / 300), 0, Math.PI * 2);
      ctx.fill();
    }
    drawCar(ctx, x, y, carW, race.car, {
      steer: p.steerVis * (p.drifting ? 1.6 : 1),
      brake: p.brake,
      nitro: p.nitroActive,
    });
    if (p.drifting) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 6;
      ctx.fillText(`DRIFT +${Math.round(p.driftScore)}`, x, y - carW * 0.8);
      ctx.shadowBlur = 0;
    }
  }

  renderParticles(race) {
    const { ctx, w, h } = this;
    const x = w / 2;
    const y = h - 40;
    for (const s of race.sparks) {
      ctx.fillStyle = '#ffd94d';
      ctx.fillRect(x + s.x, y + s.y, 4, 4);
    }
  }

  renderSpeedStreaks(speedPercent) {
    const { ctx, w, h } = this;
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    const n = 8;
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? 0 : 1;
      const band = h * 0.62;
      const yy = h * 0.34 + (((i * 173 + this.time * 1400 * speedPercent) % band) + band) % band;
      const len = 34 + speedPercent * 70;
      const xx = side === 0 ? 10 + (i * 23) % 46 : w - 10 - ((i * 29) % 46) - len;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + len, yy + len * 0.1);
      ctx.stroke();
    }
  }

  renderHeadlights() {
    const { ctx, w, h } = this;
    const g = ctx.createRadialGradient(w / 2, h * 0.98, 40, w / 2, h * 0.98, w * 0.55);
    g.addColorStop(0, 'rgba(255,240,190,0.20)');
    g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}

const SPRITE_SIZE = {
  palm: 1500, rock: 700, bush: 800, lamp: 900, sign: 650,
  cactus: 900, mesa: 2600, building: 2400, signpost: 800, crane: 2200,
};

function drawSprite(ctx, type, x, y, w, theme, seedIdx) {
  const h = w * 1.15;
  ctx.save();
  ctx.translate(x, y);
  switch (type) {
    case 'palm': {
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = w * 0.09;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(w * 0.12, -h * 0.55, w * 0.22, -h * 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#3f8f4f';
      ctx.lineWidth = w * 0.06;
      for (let i = 0; i < 6; i++) {
        const a = -0.4 - i * 0.42;
        ctx.beginPath();
        ctx.moveTo(w * 0.22, -h * 0.85);
        ctx.quadraticCurveTo(w * 0.22 + Math.cos(a) * w * 0.4, -h * 0.85 + Math.sin(a) * h * 0.22, w * 0.22 + Math.cos(a) * w * 0.62, -h * 0.78 + Math.sin(a) * h * 0.3);
        ctx.stroke();
      }
      break;
    }
    case 'rock': {
      ctx.fillStyle = theme.night ? '#3a3f52' : '#8d8578';
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 0);
      ctx.lineTo(-w * 0.28, -h * 0.42);
      ctx.lineTo(w * 0.1, -h * 0.55);
      ctx.lineTo(w * 0.42, -h * 0.2);
      ctx.lineTo(w * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bush': {
      ctx.fillStyle = theme.night ? '#1f3a2c' : '#4d8f43';
      for (const [bx, by, br] of [[-0.25, -0.18, 0.3], [0.05, -0.3, 0.36], [0.3, -0.16, 0.26]]) {
        ctx.beginPath();
        ctx.arc(bx * w, by * h, br * w, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'lamp': {
      ctx.fillStyle = '#2b2f38';
      ctx.fillRect(-w * 0.03, -h * 0.9, w * 0.06, h * 0.9);
      ctx.fillRect(-w * 0.03, -h * 0.95, w * 0.3, w * 0.05);
      ctx.fillStyle = theme.night ? '#ffe9a8' : '#e8e4d2';
      ctx.beginPath();
      ctx.arc(w * 0.27, -h * 0.9, w * 0.09, 0, Math.PI * 2);
      ctx.fill();
      if (theme.night) {
        ctx.fillStyle = 'rgba(255,233,168,0.22)';
        ctx.beginPath();
        ctx.arc(w * 0.27, -h * 0.9, w * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'sign': {
      ctx.fillStyle = '#3a3f48';
      ctx.fillRect(-w * 0.03, -h * 0.55, w * 0.06, h * 0.55);
      ctx.fillStyle = '#f5b83d';
      ctx.fillRect(-w * 0.32, -h * 0.95, w * 0.64, h * 0.42);
      ctx.fillStyle = '#20242e';
      ctx.beginPath();
      const dir = seedIdx % 2 === 0 ? 1 : -1;
      ctx.moveTo(-dir * w * 0.16, -h * 0.85);
      ctx.lineTo(dir * w * 0.12, -h * 0.74);
      ctx.lineTo(-dir * w * 0.16, -h * 0.63);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'cactus': {
      ctx.fillStyle = '#3e7d46';
      ctx.fillRect(-w * 0.09, -h * 0.85, w * 0.18, h * 0.85);
      ctx.fillRect(-w * 0.34, -h * 0.6, w * 0.12, h * 0.3);
      ctx.fillRect(-w * 0.34, -h * 0.34, w * 0.25, w * 0.1);
      ctx.fillRect(w * 0.22, -h * 0.72, w * 0.12, h * 0.36);
      ctx.fillRect(w * 0.09, -h * 0.42, w * 0.25, w * 0.1);
      break;
    }
    case 'mesa': {
      ctx.fillStyle = '#a86436';
      ctx.beginPath();
      ctx.moveTo(-w * 0.55, 0);
      ctx.lineTo(-w * 0.34, -h * 0.5);
      ctx.lineTo(w * 0.34, -h * 0.5);
      ctx.lineTo(w * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c07a44';
      ctx.fillRect(-w * 0.34, -h * 0.5, w * 0.68, h * 0.09);
      break;
    }
    case 'building': {
      const bh = h * (0.9 + (seedIdx % 3) * 0.25);
      ctx.fillStyle = '#1b2440';
      ctx.fillRect(-w * 0.4, -bh, w * 0.8, bh);
      ctx.fillStyle = '#ffd98a';
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 4; c++) {
          if ((r * 4 + c + seedIdx) % 3 !== 0) ctx.fillRect(-w * 0.3 + c * w * 0.17, -bh + bh * 0.1 + r * bh * 0.14, w * 0.09, bh * 0.07);
        }
      }
      ctx.fillStyle = seedIdx % 2 === 0 ? '#ff5da2' : '#57d8ff';
      ctx.fillRect(-w * 0.42, -bh - h * 0.05, w * 0.84, h * 0.045);
      break;
    }
    case 'signpost': {
      ctx.fillStyle = '#2b2f38';
      ctx.fillRect(-w * 0.03, -h * 0.8, w * 0.06, h * 0.8);
      ctx.fillStyle = seedIdx % 2 === 0 ? '#57d8ff' : '#ff5da2';
      ctx.fillRect(-w * 0.36, -h * 0.98, w * 0.72, h * 0.3);
      ctx.fillStyle = '#0d1226';
      ctx.font = `bold ${Math.max(8, w * 0.16)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(seedIdx % 2 === 0 ? 'GP' : '24H', 0, -h * 0.78);
      break;
    }
    case 'crane': {
      ctx.strokeStyle = '#31405e';
      ctx.lineWidth = w * 0.05;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -h * 0.95);
      ctx.lineTo(w * 0.55, -h * 0.95);
      ctx.moveTo(w * 0.4, -h * 0.95);
      ctx.lineTo(w * 0.4, -h * 0.6);
      ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(w * 0.34, -h * 0.62, w * 0.12, h * 0.08);
      break;
    }
    default: break;
  }
  ctx.restore();
}
