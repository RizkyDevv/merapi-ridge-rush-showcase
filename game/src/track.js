// Merapi Ridge Rush — the track.
// One job: turn a handful of ridge control points into a closed, drivable loop
// (samples with position, normal and distance) plus the gravel corners and the
// start line. Everything else asks this module where the road is.

import { KERB_CURVATURE } from './config.js';

// Control points of the ridge circuit, world coordinates (2400 x 1600 world).
// A volcano-ridge loop: fast sweeper top, tight hairpins bottom, long straight home.
const CONTROL = [
  [430, 330], [880, 230], [1420, 250], [1880, 380], [2080, 720],
  [1960, 1080], [1560, 1330], [1080, 1280], [700, 1440], [360, 1220],
  [240, 820], [300, 500],
];

const SAMPLES_PER_SEGMENT = 48;

// Gravel corners, as fractions of lap distance [start, end). The ridge road
// is loose volcanic gravel through these bends: less grip, visible drift.
const GRAVEL_ZONES = [
  [0.16, 0.23],
  [0.47, 0.55],
  [0.74, 0.80],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export function buildTrack() {
  const n = CONTROL.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const t = s / SAMPLES_PER_SEGMENT;
      raw.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  // Cumulative distance + normals.
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    samples.push({ x: a.x, y: a.y, dist: length, nx: 0, ny: 0, seg });
    length += seg;
  }
  for (let i = 0; i < samples.length; i++) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    let dx = b.x - a.x, dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    dx /= m; dy /= m;
    samples[i].nx = -dy;
    samples[i].ny = dx;
    samples[i].tx = dx;
    samples[i].ty = dy;
  }
  const gravel = GRAVEL_ZONES.map(([f0, f1]) => [f0 * length, f1 * length]);
  // Brake zones (playbook A.11): contiguous stretches where the road turns
  // sharply (curvature over KERB_CURVATURE). Computed once here so the
  // renderer can sign them and the AI can brake early for them.
  const brakeZones = [];
  let zoneStart = null;
  for (let i = 0; i < samples.length; i++) {
    const c = Math.abs(curvatureAt(samples, i));
    if (c > KERB_CURVATURE && zoneStart === null) zoneStart = samples[i].dist;
    if (c <= KERB_CURVATURE && zoneStart !== null) {
      brakeZones.push([zoneStart, samples[i].dist]);
      zoneStart = null;
    }
  }
  if (zoneStart !== null) brakeZones.push([zoneStart, length]);
  return { samples, length, gravel, control: CONTROL, brakeZones, eruption: false };
}

// Local curvature at one sample: turn rate over ~80 px of road.
function curvatureAt(samples, i) {
  const n = samples.length;
  const a = samples[(i - 4 + n) % n], b = samples[(i + 4) % n];
  const angA = Math.atan2(a.ty, a.tx), angB = Math.atan2(b.ty, b.tx);
  let d = angB - angA;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  let dist = 0;
  for (let k = -4; k < 4; k++) dist += samples[(i + k + n) % n].seg;
  return d / (dist || 1);
}

// Nearest sample index to (x, y), searched in a window around `hint` so a car
// can never teleport across the loop. Returns { index, dist, lateral } where
// lateral is signed distance from the centreline (positive = left of travel).
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint, bestD = Infinity;
  const W = 40;
  for (let k = -W; k <= W; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the window search looks lost (car far off road), fall back to a full scan.
  if (bestD > 220 * 220) {
    for (let i = 0; i < n; i++) {
      const s = track.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, dist: Math.sqrt(bestD), lateral };
}

// Is this distance-along-track inside a gravel zone?
export function isGravel(track, distAlong) {
  const d = ((distAlong % track.length) + track.length) % track.length;
  return track.gravel.some(([a, b]) => d >= a && d <= b);
}

// Signed local curvature at one sample (rad/px). The renderer uses it to
// paint kerbs only on sharp corners (A.5).
export function cornerCurvature(track, index) {
  return curvatureAt(track.samples, index);
}

// Distance along the track to the next brake zone start, or Infinity when
// none begins within `ahead` px. The AI uses it to brake early (A.11).
export function brakeZoneAhead(track, distAlong, ahead) {
  const d = ((distAlong % track.length) + track.length) % track.length;
  let best = Infinity;
  for (const [a, b] of track.brakeZones) {
    let gap = a - d;
    if (gap < 0) gap += track.length;
    if (gap <= ahead && gap < best) best = gap;
    void b;
  }
  return best;
}

// Curvature ahead: average turn rate over the next `ahead` px. Positive = left.
export function curvatureAhead(track, index, ahead) {
  const n = track.samples.length;
  const a = track.samples[index];
  let steps = 0, i = index, covered = 0;
  let turn = 0;
  let prevAngle = Math.atan2(a.ty, a.tx);
  while (covered < ahead && steps < 400) {
    const s = track.samples[i];
    const ang = Math.atan2(s.ty, s.tx);
    let d = ang - prevAngle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turn += d;
    prevAngle = ang;
    covered += s.seg;
    i = (i + 1) % n;
    steps++;
  }
  return covered > 0 ? turn / covered : 0; // rad per px
}
