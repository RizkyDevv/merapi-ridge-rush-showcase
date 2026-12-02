// Merapi Ridge Rush — the AI drivers.
// One job: decide throttle, brake and steering for one rival (or the
// autopilot). Each rival chases a point ahead on the centreline, brakes for
// corners, and rubber-bands gently toward the player so the field stays close.

import { curvatureAhead, brakeZoneAhead } from './track.js';
import { RUBBER_BAND } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Returns { throttle, brake, steer } for this car this step.
export function driveAI(car, track, player, time, skill) {
  const n = track.samples.length;
  const look = Math.round(10 + car.speed * 0.045);
  const target = track.samples[(car.sample + look) % n];
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleDiff(desired, car.angle);

  // Wobble: less skilled drivers wander a little more.
  const wobble = Math.sin(time * 1.7 + car._phase) * 0.06 * (1 - skill);
  const steer = Math.max(-1, Math.min(1, diff * 2.4 + wobble));

  // Corner speed: slow down for the bend ahead, harder for tight bends.
  const curv = Math.abs(curvatureAhead(track, car.sample, 320));
  let targetSpeed = car.top * Math.max(0.42, 1 - curv * 150) * (0.94 + 0.06 * skill);

  // Rubber-banding: a rival far behind the player speeds up a touch, one far
  // ahead eases off, so the pack never strings out into a procession.
  if (player && player !== car) {
    const gap = player.progress - car.progress;
    targetSpeed += Math.max(-RUBBER_BAND, Math.min(RUBBER_BAND, gap * 0.02));
  }

  let throttle = 0, brake = 0;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed * 1.1 && curv > 0.0012) brake = 1;
  else if (car.speed > targetSpeed * 1.25) brake = 0.6;

  // Brake zones (A.11): a signed corner is coming up soon — brake early
  // for it instead of arriving too hot, the way the signs tell the player to.
  const zoneGap = brakeZoneAhead(track, track.samples[car.sample].dist, 320);
  if (zoneGap < 320 && car.speed > targetSpeed) brake = 1;

  return { throttle, brake, steer };
}
