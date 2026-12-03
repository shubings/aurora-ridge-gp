// Track definitions and the segment-road builder.
// A track is a loop of road segments; each segment carries a curve, a height
// (hill), roadside sprites and a colour band. The renderer projects these
// segments into a pseudo-3D view.

export const SEG_LEN = 200;      // world units per segment
export const RUMBLE = 3;         // segments per rumble-strip colour band
export const ROAD_W = 2100;      // half-width of the road in world units
export const LANES = 3;

// Deterministic RNG so a track always grows the same roadside dressing.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    cars: [],
    color: Math.floor(n / RUMBLE) % 2,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
  });
}

// enter: segments easing into the curve/hill, hold: steady, leave: easing out.
function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + (y || 0) * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

const S = { short: 25, medium: 50, long: 100 };
const C = { easy: 2, medium: 4, hard: 6 };
const H = { low: 20, medium: 40, high: 60 };

function dressRoadside(segments, theme, rng) {
  const deco = theme.deco;
  const farTypes = new Set(['building', 'mesa', 'crane']);
  for (let n = 10; n < segments.length; n++) {
    const seg = segments[n];
    if (rng() < 0.62) {
      const side = rng() < 0.5 ? -1 : 1;
      const type = deco[Math.floor(rng() * deco.length)];
      const base = farTypes.has(type) ? 4.6 + rng() * 2.4 : 2.1 + rng() * 2.6;
      seg.sprites.push({ type, offset: side * base });
    }
    if (rng() < 0.3) {
      seg.sprites.push({ type: deco[Math.floor(rng() * deco.length)], offset: (rng() < 0.5 ? -1 : 1) * (5 + rng() * 5) });
    }
    if (n % 12 === 0) {
      seg.sprites.push({ type: 'sign', offset: seg.curve > 1.5 ? 1.55 : seg.curve < -1.5 ? -1.55 : (n % 24 === 0 ? 1.55 : -1.55) });
    }
  }
}

function buildTrack(def, seed) {
  const segments = [];
  for (const [enter, hold, leave, curve, y] of def.roads) addRoad(segments, enter, hold, leave, curve, y);
  // close the loop back to height 0 over the final stretch
  const tail = Math.min(segments.length, S.long);
  const startY = lastY(segments);
  for (let n = 0; n < tail; n++) {
    const i = segments.length - tail + n;
    segments[i].p2.world.y = easeInOut(startY, 0, (n + 1) / tail);
    if (n + 1 < tail) segments[i + 1].p1.world.y = segments[i].p2.world.y;
  }
  segments[0].p1.world.y = 0;
  dressRoadside(segments, def.theme, makeRng(seed));
  const trackLength = segments.length * SEG_LEN;
  return { ...def, segments, trackLength, outline: buildOutline(segments) };
}

// A top-down outline of the loop for the HUD minimap: integrate the curve
// into a heading and walk the loop, distribute the closure error so the
// loop joins up, smooth it, then normalise into a unit box.
function buildOutline(segments) {
  const n = segments.length;
  const K = 0.0072;
  let total = 0;
  for (const seg of segments) total += seg.curve * K;
  // a constant bias turn so the walk closes after one full loop
  const bias = (Math.PI * 2 - total) / n;
  const pts = [];
  let x = 0, y = 0, heading = 0;
  for (const seg of segments) {
    heading += seg.curve * K + bias;
    x += Math.sin(heading);
    y -= Math.cos(heading);
    pts.push([x, y]);
  }
  const [ex, ey] = pts[n - 1];
  for (let i = 0; i < n; i++) {
    pts[i][0] -= (ex * (i + 1)) / n;
    pts[i][1] -= (ey * (i + 1)) / n;
  }
  const smooth = pts.map((_, i) => {
    let sx = 0, sy = 0;
    for (let k = -10; k <= 10; k++) {
      const [px, py] = pts[(i + k + n) % n];
      sx += px; sy += py;
    }
    return [sx / 21, sy / 21];
  });
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [px, py] of smooth) {
    minX = Math.min(minX, px); maxX = Math.max(maxX, px);
    minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  }
  const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
  const scale = Math.min(1 / w, 1 / h);
  const ox = (1 - w * scale) / 2, oy = (1 - h * scale) / 2;
  return smooth.map(([px, py]) => [ox + (px - minX) * scale, oy + (py - minY) * scale]);
}

export const TRACK_DEFS = [
  {
    id: 'aurora-coast',
    name: 'Aurora Coast',
    blurb: 'Sunset sweepers along the bay. Fast, flowing, forgiving.',
    laps: 3,
    theme: {
      sky: ['#2b4a7a', '#e8836b', '#ffd9a0'],
      sun: '#fff3c4',
      far: '#5d4a7a',
      near: '#3d5a4a',
      fog: '#e8a07a',
      road: ['#4a4a52', '#45454e'],
      rumble: ['#e8e4da', '#c33d3d'],
      lane: '#f5f2e8',
      ground: ['#7fae5c', '#7aa855'],
      deco: ['palm', 'palm', 'rock', 'bush', 'lamp'],
      night: false,
    },
    roads: [
      [S.medium, S.medium, S.medium, C.easy, H.low],
      [S.medium, S.medium, S.medium, -C.easy, H.medium],
      [S.long, S.medium, S.medium, C.medium, -H.low],
      [S.medium, S.long, S.medium, -C.medium, H.high],
      [S.medium, S.medium, S.medium, C.easy, -H.medium],
      [S.long, S.long, S.medium, -C.hard, H.low],
      [S.medium, S.medium, S.long, C.medium, H.medium],
      [S.medium, S.medium, S.medium, -C.easy, -H.high],
      [S.long, S.medium, S.medium, C.hard, H.low],
      [S.medium, S.long, S.medium, -C.medium, -H.low],
    ],
  },
  {
    id: 'canyon-switchback',
    name: 'Canyon Switchback',
    blurb: 'Hairpins and blind crests in red rock country. Brake early.',
    laps: 3,
    theme: {
      sky: ['#3a6ea8', '#a8d4f0', '#f6e3b8'],
      sun: '#fff8d8',
      far: '#b0703f',
      near: '#8a542f',
      fog: '#e6c491',
      road: ['#55504c', '#4f4a46'],
      rumble: ['#f0e6d2', '#b84a2e'],
      lane: '#f7efdc',
      ground: ['#d9a05f', '#cf9450'],
      deco: ['cactus', 'mesa', 'rock', 'cactus', 'bush'],
      night: false,
    },
    roads: [
      [S.short, S.short, S.short, C.hard, H.medium],
      [S.short, S.medium, S.short, -C.hard, H.high],
      [S.medium, S.short, S.medium, C.medium, -H.medium],
      [S.short, S.short, S.short, -C.hard, H.high],
      [S.medium, S.medium, S.short, C.hard, -H.high],
      [S.short, S.medium, S.short, -C.medium, H.low],
      [S.medium, S.short, S.medium, C.hard, H.medium],
      [S.short, S.short, S.medium, -C.hard, -H.low],
      [S.medium, S.medium, S.medium, C.medium, H.high],
      [S.short, S.medium, S.short, -C.hard, -H.medium],
      [S.medium, S.short, S.long, C.easy, -H.low],
    ],
  },
  {
    id: 'neon-harbor',
    name: 'Neon Harbor Night',
    blurb: 'Dockside straights under neon. Watch the wet shine.',
    laps: 3,
    theme: {
      sky: ['#070b24', '#14204d', '#2b3a6e'],
      sun: '#dfe9ff',
      far: '#1c2a52',
      near: '#121c3a',
      fog: '#1a2650',
      road: ['#33333d', '#2e2e38'],
      rumble: ['#d8d8e8', '#3d6ec3'],
      lane: '#cfe0ff',
      ground: ['#232338', '#1f1f30'],
      deco: ['building', 'lamp', 'building', 'signpost', 'crane'],
      night: true,
    },
    roads: [
      [S.long, S.long, S.medium, C.easy, H.low],
      [S.medium, S.medium, S.medium, C.medium, H.low],
      [S.long, S.medium, S.long, -C.easy, H.medium],
      [S.medium, S.long, S.medium, -C.medium, -H.low],
      [S.medium, S.medium, S.medium, C.hard, H.low],
      [S.long, S.long, S.medium, -C.easy, H.medium],
      [S.medium, S.medium, S.long, C.medium, -H.medium],
      [S.long, S.medium, S.medium, -C.hard, H.low],
      [S.medium, S.long, S.long, C.easy, -H.low],
    ],
  },
];

export function loadTrack(id, seed = 7) {
  const def = TRACK_DEFS.find((t) => t.id === id) || TRACK_DEFS[0];
  return buildTrack(def, seed);
}

export function findSegment(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

export { clamp, lerp };
