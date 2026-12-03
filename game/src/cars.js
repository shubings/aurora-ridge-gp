// Car catalogue and the procedural rear-view car painter.
// Every car is drawn from a small parameter set (body colour, cabin shape,
// spoiler, stripe) so the field reads as distinct silhouettes at speed.

export const PLAYER_CARS = [
  {
    id: 'falcon',
    name: 'Falcon S',
    blurb: 'Balanced all-rounder. Friendly everywhere.',
    topSpeed: 1.0, accel: 1.0, grip: 1.0,
    paint: '#d93b3b', paintDark: '#a32424', stripe: '#f5f0e6',
    cabin: 0.52, spoiler: 0.5, fin: false,
  },
  {
    id: 'comet',
    name: 'Comet GT',
    blurb: 'Long-legged top speed. Needs early braking.',
    topSpeed: 1.07, accel: 0.94, grip: 0.92,
    paint: '#2e6fd8', paintDark: '#1d4c99', stripe: '#ffd94d',
    cabin: 0.46, spoiler: 0.85, fin: true,
  },
  {
    id: 'viper',
    name: 'Viper R',
    blurb: 'Sticky tyres, punchy exits. Loves hairpins.',
    topSpeed: 0.97, accel: 1.08, grip: 1.12,
    paint: '#37b24d', paintDark: '#237a35', stripe: '#14181f',
    cabin: 0.58, spoiler: 0.35, fin: false,
  },
];

export const RIVAL_FIELD = [
  { name: 'Mara', paint: '#f2a03d', paintDark: '#b06f1e', stripe: '#20242e', cabin: 0.5, spoiler: 0.6, fin: false, pace: 0.875 },
  { name: 'Jun', paint: '#9b5de5', paintDark: '#6d3bb0', stripe: '#f5f0e6', cabin: 0.55, spoiler: 0.4, fin: true, pace: 0.895 },
  { name: 'Petra', paint: '#e8e8ec', paintDark: '#a9a9b4', stripe: '#d93b3b', cabin: 0.48, spoiler: 0.7, fin: false, pace: 0.885 },
  { name: 'Silas', paint: '#23272f', paintDark: '#101216', stripe: '#37b24d', cabin: 0.52, spoiler: 0.55, fin: true, pace: 0.915 },
  { name: 'Ines', paint: '#ef6aa5', paintDark: '#b83d74', stripe: '#ffffff', cabin: 0.5, spoiler: 0.45, fin: false, pace: 0.905 },
  { name: 'Omar', paint: '#4dd0c4', paintDark: '#2b8f86', stripe: '#20242e', cabin: 0.57, spoiler: 0.3, fin: false, pace: 0.935 },
  { name: 'Ruth', paint: '#f5d13d', paintDark: '#bd9c1e', stripe: '#2e6fd8', cabin: 0.49, spoiler: 0.65, fin: true, pace: 0.925 },
];

// Draw one car from behind. (x, y) is the ground contact centre, w the body
// width in pixels. steer tilts the body, brake lights the lamps, nitro adds
// exhaust flames. Returns the drawn height so callers can clip cleanly.
export function drawCar(ctx, x, y, w, car, opts = {}) {
  const steer = opts.steer || 0;
  const h = w * 0.52;
  const bodyH = h * 0.62;
  const wheelW = w * 0.13;
  const wheelH = h * 0.34;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steer * 0.045);

  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.02, w * 0.54, h * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  // wheels
  ctx.fillStyle = '#14161a';
  const wy = -wheelH;
  ctx.fillRect(-w / 2, wy, wheelW, wheelH);
  ctx.fillRect(w / 2 - wheelW, wy, wheelW, wheelH);
  ctx.fillStyle = '#2c3038';
  ctx.fillRect(-w / 2 + wheelW * 0.2, wy + wheelH * 0.15, wheelW * 0.6, wheelH * 0.7);
  ctx.fillRect(w / 2 - wheelW * 0.8, wy + wheelH * 0.15, wheelW * 0.6, wheelH * 0.7);

  // body
  const bodyY = -bodyH - wheelH * 0.35;
  ctx.fillStyle = car.paint;
  roundRect(ctx, -w / 2, bodyY, w, bodyH, w * 0.08);
  ctx.fill();
  ctx.fillStyle = car.paintDark;
  roundRect(ctx, -w / 2, bodyY + bodyH * 0.62, w, bodyH * 0.38, w * 0.06);
  ctx.fill();

  // cabin / glasshouse
  const cabinW = w * car.cabin;
  const cabinH = h * 0.34;
  const cabinY = bodyY - cabinH * 0.72;
  ctx.fillStyle = car.paintDark;
  roundRect(ctx, -cabinW / 2, cabinY, cabinW, cabinH, w * 0.09);
  ctx.fill();
  ctx.fillStyle = '#101826';
  roundRect(ctx, -cabinW / 2 + w * 0.03, cabinY + cabinH * 0.12, cabinW - w * 0.06, cabinH * 0.52, w * 0.06);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,200,255,0.35)';
  ctx.fillRect(-cabinW / 2 + w * 0.05, cabinY + cabinH * 0.16, cabinW * 0.3, cabinH * 0.4);

  // centre stripe
  ctx.fillStyle = car.stripe;
  ctx.fillRect(-w * 0.07, cabinY - h * 0.02, w * 0.14, cabinH * 0.3);
  ctx.fillRect(-w * 0.07, bodyY + bodyH * 0.08, w * 0.14, bodyH * 0.5);

  // rear wing
  const wingY = bodyY - h * (0.1 + car.spoiler * 0.16);
  ctx.fillStyle = '#191c22';
  ctx.fillRect(-w * 0.52, wingY, w * 1.04, h * 0.07);
  ctx.fillRect(-w * 0.3, wingY + h * 0.07, w * 0.05, h * 0.1);
  ctx.fillRect(w * 0.25, wingY + h * 0.07, w * 0.05, h * 0.1);
  if (car.fin) {
    ctx.fillStyle = car.paintDark;
    ctx.beginPath();
    ctx.moveTo(-w * 0.02, cabinY);
    ctx.lineTo(w * 0.02, cabinY);
    ctx.lineTo(w * 0.02, wingY + h * 0.06);
    ctx.lineTo(-w * 0.02, wingY + h * 0.06);
    ctx.closePath();
    ctx.fill();
  }

  // tail lights
  const lampY = bodyY + bodyH * 0.3;
  ctx.fillStyle = opts.brake ? '#ff5a4d' : '#c22e2e';
  ctx.fillRect(-w * 0.44, lampY, w * 0.2, h * 0.09);
  ctx.fillRect(w * 0.24, lampY, w * 0.2, h * 0.09);
  if (opts.brake) {
    ctx.fillStyle = 'rgba(255,90,77,0.35)';
    ctx.fillRect(-w * 0.46, lampY - h * 0.03, w * 0.24, h * 0.15);
    ctx.fillRect(w * 0.22, lampY - h * 0.03, w * 0.24, h * 0.15);
  }

  // exhausts + nitro flame
  ctx.fillStyle = '#3a3f48';
  ctx.fillRect(-w * 0.2, bodyY + bodyH * 0.86, w * 0.09, h * 0.06);
  ctx.fillRect(w * 0.11, bodyY + bodyH * 0.86, w * 0.09, h * 0.06);
  if (opts.nitro) {
    const fl = h * (0.22 + Math.random() * 0.14);
    ctx.fillStyle = '#57b6ff';
    flame(ctx, -w * 0.155, bodyY + bodyH * 0.92, w * 0.05, fl);
    flame(ctx, w * 0.155, bodyY + bodyH * 0.92, w * 0.05, fl);
    ctx.fillStyle = '#cfeaff';
    flame(ctx, -w * 0.155, bodyY + bodyH * 0.92, w * 0.025, fl * 0.6);
    flame(ctx, w * 0.155, bodyY + bodyH * 0.92, w * 0.025, fl * 0.6);
  }
  ctx.restore();
  return h + cabinH;
}

function flame(ctx, x, y, w, len) {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + len);
  ctx.closePath();
  ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
