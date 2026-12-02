// Merapi Ridge Rush — car state and physics.
// One job: move one car. Engine, steering, drift and surface grip live here;
// the track, the AI brain and the drawing do not.

import { GRIP_ASPHALT, GRIP_GRAVEL, GRIP_GRASS, DRAG, OFFROAD_TOP, ROAD_HALF_WIDTH, STEER_RATE, FOLLOW_ASPHALT, FOLLOW_GRAVEL, FOLLOW_GRASS, DRIFT_SLIDE_MIN, DRIFT_SCORE_RATE, DRIFT_COMBO_MAX, DRIFT_BANK_MIN, ERUPTION_GRIP, ASH_ZONE } from './config.js';
import { nearestSample, isGravel } from './track.js';

export function createCar(spec, x, y, angle) {
  return {
    name: spec.name || 'You',
    color: spec.color, dark: spec.dark, shape: spec.shape || 'gt',
    top: spec.top, accel: spec.accel, grip: spec.grip,
    x, y, angle, vx: 0, vy: 0,
    sample: 0, lap: 0, progress: 0, finished: false, finishTime: 0,
    offroad: false, gravel: false, drifting: false, speed: 0,
    // Drift scoring (playbook A.2): points build while sliding, bank when
    // the slide ends. driftBanked is set once per bank for the HUD to read,
    // then cleared by the reader.
    driftScore: 0, driftCombo: 1, driftTime: 0, totalScore: 0, driftBanked: null,
  };
}

// Decompose velocity into forward / lateral parts relative to heading.
function split(car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  return {
    fx, fy, rx: -fy, ry: fx,
    vf: car.vx * fx + car.vy * fy,
    vl: car.vx * -fy + car.vy * fx,
  };
}

// One fixed step. input: { throttle 0..1, brake 0..1, steer -1..1 }.
// dt in seconds. Returns nothing; mutates the car.
export function stepCar(car, input, dt, track) {
  const { fx, fy, rx, ry } = split(car);
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * rx + car.vy * ry;

  // Surface under the car decides grip and top speed.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const onRoad = Math.abs(near.lateral) <= ROAD_HALF_WIDTH;
  const distAlong = track.samples[near.index].dist;
  car.gravel = onRoad && isGravel(track, distAlong);
  car.offroad = !onRoad;

  const gripBase = car.offroad ? GRIP_GRASS : car.gravel ? GRIP_GRAVEL : GRIP_ASPHALT;
  // Lap 3 eruption (playbook A.7): the ash zone turns slick while the
  // volcano blows — same rule for every car, player and AI alike.
  const lapFrac = ((distAlong % track.length) + track.length) % track.length / track.length;
  const inAsh = track.eruption && lapFrac >= ASH_ZONE[0] && lapFrac <= ASH_ZONE[1];
  const grip = gripBase * (car.grip / 9.0) * (inAsh ? ERUPTION_GRIP : 1);
  const top = car.offroad ? Math.min(car.top, OFFROAD_TOP) : car.top;

  // Engine / brake.
  if (input.throttle > 0) vf += car.accel * input.throttle * dt;
  if (input.brake > 0) {
    if (vf > 30) vf -= car.accel * 1.6 * input.brake * dt;
    else vf -= car.accel * 0.55 * input.brake * dt; // reverse, capped below
  }
  if (vf < -140) vf = -140;

  // Steering: sharper at low speed, and only bites while moving.
  const speedFactor = Math.min(1, Math.abs(vf) / 180);
  const oldAngle = car.angle;
  car.angle += input.steer * STEER_RATE * speedFactor * dt * (vf >= 0 ? 1 : -1) * (1 - 0.35 * Math.min(1, Math.abs(vf) / car.top));

  // Drag and rolling resistance.
  vf -= vf * DRAG * dt;

  // Lateral grip: slide dies fast on asphalt, lingers on gravel/grass.
  vl *= Math.exp(-grip * dt);

  // Velocity follow: the world velocity rotates only part-way with the
  // heading — the lag is the slide. High follow = planted, low follow =
  // loose. This is what makes drift possible at all.
  const follow = car.offroad ? FOLLOW_GRASS : car.gravel ? FOLLOW_GRAVEL : FOLLOW_ASPHALT;
  const headingDelta = car.angle - oldAngle;
  const turn = headingDelta * follow;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const wvx = fx * vf + rx * vl, wvy = fy * vf + ry * vl;
  let vx = cos * wvx - sin * wvy;
  let vy = sin * wvx + cos * wvy;

  // Cap total speed (off-road cap included), then move.
  const spd = Math.hypot(vx, vy);
  if (spd > top) { vx *= top / spd; vy *= top / spd; }
  car.vx = vx;
  car.vy = vy;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Drift flag: lateral slide in the NEW frame. Asphalt stays near zero,
  // gravel corners slide for real.
  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  const vlNew = car.vx * -nfy + car.vy * nfx;
  const wasDrifting = car.drifting;
  car.drifting = Math.abs(vlNew) > DRIFT_SLIDE_MIN;

  // Drift scoring (playbook A.2): points build while the slide lasts, the
  // combo climbs one step per second of slide, and the banked total is
  // reported once when the slide ends.
  if (car.drifting && car.speed > car.top * 0.5) {
    car.driftScore += car.speed * dt * DRIFT_SCORE_RATE;
    car.driftTime += dt;
    car.driftCombo = Math.min(DRIFT_COMBO_MAX, 1 + Math.floor(car.driftTime));
  } else if (wasDrifting) {
    if (car.driftScore >= DRIFT_BANK_MIN) {
      const banked = Math.round(car.driftScore * car.driftCombo);
      car.totalScore += banked;
      car.driftBanked = { amount: banked, combo: car.driftCombo };
    }
    car.driftScore = 0;
    car.driftCombo = 1;
    car.driftTime = 0;
  }

  // Progress: laps count when the start line is crossed forward.
  const prevDist = car._prevDist ?? distAlong;
  let dDist = distAlong - prevDist;
  if (dDist < -track.length / 2) dDist += track.length; // wrapped past start
  if (dDist > track.length / 2) dDist -= track.length; // wrapped backwards
  car._prevDist = distAlong;
  if (!car.finished) {
    car.progress += dDist;
    const lapNow = Math.floor(car.progress / track.length);
    if (lapNow > car.lap) car.lap = lapNow;
  }
}
