// Heads-up display and screens: speedometer, lap and position readouts,
// minimap, countdown lights, messages, menus and the results table.
// The HUD hugs the screen edges so the road stays clear.

import { formatTime, resultsTable } from './race.js';
import { drawCar, roundRect } from './cars.js';
import { TRACK_DEFS } from './tracks.js';
import { PLAYER_CARS } from './cars.js';

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

export function drawHud(ctx, w, h, race) {
  const p = race.player;
  drawTopBar(ctx, w, race);
  drawSpeedometer(ctx, w, h, race);
  drawMinimap(ctx, w, h, race);
  drawNitro(ctx, w, h, race);
  if (p.driftBanked > 0) {
    ctx.fillStyle = 'rgba(255,217,77,0.95)';
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`DRIFT BANK ${p.driftBanked}`, w - 26, h - 168);
  }
  if (race.phase === 'countdown') drawCountdown(ctx, w, h, race);
  if (race.message && race.messageT > 0) drawMessage(ctx, w, h, race);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,13,24,0.62)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawTopBar(ctx, w, race) {
  const p = race.player;
  panel(ctx, 18, 16, 210, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`POS ${race.position}/8`, 34, 52);
  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = '#bcd0f5';
  const ahead = race.rivals
    .filter((r) => r.progress > race.player.progress)
    .sort((a, b) => a.progress - b.progress)[0];
  ctx.fillText(ahead ? `chasing ${ahead.def.name}` : 'leading the field', 34, 76);

  panel(ctx, w / 2 - 150, 16, 300, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 28px ${FONT}`;
  ctx.fillText(`LAP ${Math.min(p.lap, race.lapsTotal)}/${race.lapsTotal}`, w / 2, 50);
  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = '#bcd0f5';
  const last = p.lapTimes[p.lapTimes.length - 1];
  ctx.fillText(`TIME ${formatTime(race.time)}${last ? `   LAST ${formatTime(last)}` : ''}`, w / 2, 74);

  panel(ctx, w - 228, 16, 210, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(race.track.name, w - 34, 48);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#bcd0f5';
  ctx.fillText(race.car.name, w - 34, 72);
}

function drawSpeedometer(ctx, w, h, race) {
  const p = race.player;
  const kmh = Math.round((p.speed / (200 * 60)) * 268);
  const cx = w - 118;
  const cy = h - 104;
  const r = 84;
  ctx.fillStyle = 'rgba(10,13,24,0.62)';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();
  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#2b3350';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, a0, a1);
  ctx.stroke();
  const frac = Math.min(1, kmh / 300);
  ctx.strokeStyle = p.nitroActive ? '#57b6ff' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, a0, a0 + (a1 - a0) * frac);
  ctx.stroke();
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 22), cy + Math.sin(na) * (r - 22));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(String(kmh), cx, cy + 34);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = '#bcd0f5';
  ctx.fillText('km/h', cx, cy + 54);
}

function drawNitro(ctx, w, h, race) {
  const p = race.player;
  const bw = 180;
  const x = w - 26 - bw;
  const y = h - 196;
  ctx.fillStyle = 'rgba(10,13,24,0.62)';
  roundRect(ctx, x - 8, y - 22, bw + 16, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#bcd0f5';
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('NITRO  (Shift)', x, y - 8);
  ctx.fillStyle = '#2b3350';
  ctx.fillRect(x, y, bw, 10);
  ctx.fillStyle = p.nitroActive ? '#9fdcff' : '#57b6ff';
  ctx.fillRect(x, y, bw * p.nitro, 10);
}

function drawMinimap(ctx, w, h, race) {
  const mw = 190;
  const mh = 150;
  const x = 18;
  const y = h - mh - 18;
  panel(ctx, x, y, mw, mh);
  const outline = race.track.outline;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  outline.forEach(([ox, oy], i) => {
    const px = x + 14 + ox * (mw - 28);
    const py = y + 14 + oy * (mh - 28);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  const dot = (progress, color, r) => {
    const frac = ((progress % race.track.trackLength) + race.track.trackLength) % race.track.trackLength / race.track.trackLength;
    const idx = Math.min(outline.length - 1, Math.floor(frac * outline.length));
    const [ox, oy] = outline[idx];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 14 + ox * (mw - 28), y + 14 + oy * (mh - 28), r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const r of race.rivals) dot(r.progress, r.def.paint, 3.4);
  dot(race.player.progress, '#ffffff', 5);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2;
  const frac = ((race.player.progress % race.track.trackLength) + race.track.trackLength) % race.track.trackLength / race.track.trackLength;
  const idx = Math.min(outline.length - 1, Math.floor(frac * outline.length));
  const [ox, oy] = outline[idx];
  ctx.beginPath();
  ctx.arc(x + 14 + ox * (mw - 28), y + 14 + oy * (mh - 28), 7, 0, Math.PI * 2);
  ctx.stroke();
  void w;
}

function drawCountdown(ctx, w, h, race) {
  const n = Math.ceil(race.countdown);
  const cx = w / 2;
  const cy = h * 0.3;
  panel(ctx, cx - 130, cy - 46, 260, 92);
  for (let i = 0; i < 3; i++) {
    const lit = 3 - n >= i;
    ctx.fillStyle = lit ? '#ff5147' : '#3a2b2b';
    ctx.beginPath();
    ctx.arc(cx - 62 + i * 62, cy - 8, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('GET READY', cx, cy + 34);
}

function drawMessage(ctx, w, h, race) {
  const a = Math.min(1, race.messageT);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#ffd94d';
  ctx.font = `bold 54px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 12;
  ctx.fillText(race.message, w / 2, h * 0.36);
  ctx.restore();
}

// ---------------------------------------------------------------- menus

export function drawTitle(ctx, w, h, hover) {
  ctx.fillStyle = 'rgba(6,9,20,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = `bold 76px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  ctx.fillText('AURORA RIDGE GP', w / 2, h * 0.3);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dfe9ff';
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('Three tracks. Eight cars. One finish line.', w / 2, h * 0.3 + 42);
  const buttons = [];
  const bw = 320;
  const bx = w / 2 - bw / 2;
  buttons.push({ id: 'start', x: bx, y: h * 0.52, w: bw, h: 58, label: 'START RACE' });
  buttons.push({ id: 'howto', x: bx, y: h * 0.52 + 74, w: bw, h: 50, label: 'HOW TO PLAY' });
  for (const b of buttons) drawButton(ctx, b, hover === b.id);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText('Arrows / WASD drive · Space drift · Shift nitro · mouse steers while held', w / 2, h * 0.86);
  return buttons;
}

export function drawHowTo(ctx, w, h, hover) {
  ctx.fillStyle = 'rgba(6,9,20,0.72)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 330, h * 0.16, 660, h * 0.62);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY', w / 2, h * 0.16 + 48);
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = '#dfe9ff';
  const lines = [
    'Finish 3 laps ahead of 7 rivals. Position is live in the top-left.',
    'Steer with ← → or A/D. Gas ↑/W, brake ↓/S. Hold the mouse to steer.',
    'Corners push the car outward: brake early, then power out.',
    'Hold Space in a corner to drift. Drifting fills the nitro meter.',
    'Shift fires nitro for a top-speed surge. Grass and sand slow you down.',
    'Bump a rival and you both lose speed. Clean passes win races.',
    'P pauses, R restarts, M mutes. Good luck, driver.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.16 + 96 + i * 32));
  const buttons = [{ id: 'back', x: w / 2 - 130, y: h * 0.16 + h * 0.62 - 72, w: 260, h: 50, label: 'BACK' }];
  for (const b of buttons) drawButton(ctx, b, hover === b.id);
  return buttons;
}

export function drawTrackSelect(ctx, w, h, hover, selectedTrack) {
  ctx.fillStyle = 'rgba(6,9,20,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 40px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CHOOSE YOUR TRACK', w / 2, 92);
  const buttons = [];
  const cw = 360;
  const ch = 300;
  const gap = 28;
  const x0 = w / 2 - (cw * 3 + gap * 2) / 2;
  TRACK_DEFS.forEach((t, i) => {
    const x = x0 + i * (cw + gap);
    const y = 140;
    const b = { id: `track:${t.id}`, x, y, w: cw, h: ch };
    buttons.push(b);
    panel(ctx, x, y, cw, ch);
    if (hover === b.id || selectedTrack === t.id) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      roundRect(ctx, x, y, cw, ch, 10);
      ctx.stroke();
    }
    // sky chip
    const g = ctx.createLinearGradient(0, y + 14, 0, y + 120);
    g.addColorStop(0, t.theme.sky[0]);
    g.addColorStop(1, t.theme.sky[2]);
    ctx.fillStyle = g;
    roundRect(ctx, x + 14, y + 14, cw - 28, 106, 8);
    ctx.fill();
    ctx.fillStyle = t.theme.sun;
    ctx.beginPath();
    ctx.arc(x + cw - 62, y + 52, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.theme.road[0];
    ctx.beginPath();
    ctx.moveTo(x + cw / 2 - 16, y + 120);
    ctx.lineTo(x + cw / 2 + 16, y + 120);
    ctx.lineTo(x + cw / 2 + 64, y + 66);
    ctx.lineTo(x + cw / 2 - 64, y + 66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 25px ${FONT}`;
    ctx.fillText(t.name, x + cw / 2, y + 162);
    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = '#bcd0f5';
    wrapText(ctx, t.blurb, x + cw / 2, y + 192, cw - 44, 21);
    ctx.fillStyle = '#ffd94d';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(`${t.laps} LAPS · 8 CARS`, x + cw / 2, y + ch - 22);
  });
  buttons.push({ id: 'back', x: w / 2 - 110, y: h - 92, w: 220, h: 48, label: 'BACK' });
  drawButton(ctx, buttons[buttons.length - 1], hover === 'back');
  return buttons;
}

export function drawCarSelect(ctx, w, h, hover, selectedCar) {
  ctx.fillStyle = 'rgba(6,9,20,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 40px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CHOOSE YOUR CAR', w / 2, 92);
  const buttons = [];
  const cw = 360;
  const ch = 330;
  const gap = 28;
  const x0 = w / 2 - (cw * 3 + gap * 2) / 2;
  PLAYER_CARS.forEach((car, i) => {
    const x = x0 + i * (cw + gap);
    const y = 140;
    const b = { id: `car:${car.id}`, x, y, w: cw, h: ch };
    buttons.push(b);
    panel(ctx, x, y, cw, ch);
    if (hover === b.id || selectedCar === car.id) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      roundRect(ctx, x, y, cw, ch, 10);
      ctx.stroke();
    }
    drawCar(ctx, x + cw / 2, y + 168, 250, car, {});
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 25px ${FONT}`;
    ctx.fillText(car.name, x + cw / 2, y + 216);
    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = '#bcd0f5';
    wrapText(ctx, car.blurb, x + cw / 2, y + 242, cw - 44, 20);
    statBar(ctx, x + 34, y + ch - 62, cw - 68, 'SPEED', car.topSpeed - 0.82);
    statBar(ctx, x + 34, y + ch - 40, cw - 68, 'ACCEL', car.accel - 0.82);
    statBar(ctx, x + 34, y + ch - 18, cw - 68, 'GRIP', car.grip - 0.82);
  });
  buttons.push({ id: 'back', x: w / 2 - 110, y: h - 92, w: 220, h: 48, label: 'BACK' });
  drawButton(ctx, buttons[buttons.length - 1], hover === 'back');
  return buttons;
}

function statBar(ctx, x, y, w, label, frac) {
  ctx.fillStyle = '#bcd0f5';
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = '#2b3350';
  ctx.fillRect(x + 52, y - 5, w - 52, 9);
  ctx.fillStyle = '#ffd94d';
  ctx.fillRect(x + 52, y - 5, (w - 52) * Math.max(0.06, Math.min(1, frac / 0.32)), 9);
}

export function drawResults(ctx, w, h, race, hover) {
  ctx.fillStyle = 'rgba(6,9,20,0.66)';
  ctx.fillRect(0, 0, w, h);
  const rows = resultsTable(race);
  const place = rows.findIndex((r) => r.you) + 1;
  panel(ctx, w / 2 - 330, 92, 660, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(place === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(place)}`, w / 2, 156);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = `600 18px ${FONT}`;
  const best = race.player.lapTimes.length ? Math.min(...race.player.lapTimes) : null;
  ctx.fillText(`${race.track.name} · best lap ${formatTime(best)} · drift bank ${race.player.driftBanked}`, w / 2, 188);
  rows.forEach((r, i) => {
    const y = 228 + i * 36;
    if (r.you) {
      ctx.fillStyle = 'rgba(255,217,77,0.16)';
      roundRect(ctx, w / 2 - 300, y - 24, 600, 32, 6);
      ctx.fill();
    }
    ctx.fillStyle = r.paint;
    ctx.fillRect(w / 2 - 286, y - 16, 22, 14);
    ctx.fillStyle = r.you ? '#ffd94d' : '#ffffff';
    ctx.font = `bold 19px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${r.name}`, w / 2 - 252, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(r.time), w / 2 + 286, y);
    ctx.textAlign = 'center';
  });
  const buttons = [
    { id: 'again', x: w / 2 - 300, y: 612, w: 280, h: 52, label: 'RACE AGAIN' },
    { id: 'menu', x: w / 2 + 20, y: 612, w: 280, h: 52, label: 'MAIN MENU' },
  ];
  for (const b of buttons) drawButton(ctx, b, hover === b.id);
  return buttons;
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(6,9,20,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', w / 2, h / 2 - 10);
  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = '#bcd0f5';
  ctx.fillText('P to resume · R to restart', w / 2, h / 2 + 30);
}

function drawButton(ctx, b, hovered) {
  ctx.fillStyle = hovered ? '#ffd94d' : 'rgba(16,22,42,0.88)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.strokeStyle = hovered ? '#fff3c4' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = hovered ? '#14181f' : '#ffffff';
  ctx.font = `bold 21px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function wrapText(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      line = word;
      yy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, yy);
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}
