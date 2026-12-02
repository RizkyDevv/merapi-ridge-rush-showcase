// Merapi Ridge Rush — deterministic screenshot scenes.
// One job: given ?shot=start|play|end&seed=1, put the game into an exact,
// reproducible state by driving the player with the same AI brain as the
// rivals, in fixed 1/60s steps, then hand back a frozen frame to photograph.

import { driveAI } from './opponents.js';
import { stepCar } from './car.js';
import { LAPS } from './config.js';

// Run `seconds` of racing with every car on autopilot.
export function simulate(cars, track, seconds, timeRef) {
  const steps = Math.round(seconds * 60);
  const dt = 1 / 60;
  for (let s = 0; s < steps; s++) {
    timeRef.t += dt;
    for (const car of cars) {
      if (car.finished) continue;
      const input = driveAI(car, track, cars[0], timeRef.t, car.skill ?? 0.95);
      stepCar(car, input, dt, track);
      if (car.progress >= LAPS * track.length) {
        car.finished = true;
        car.finishTime = timeRef.t;
      }
    }
  }
}

// Prepare a shot scene. Returns { mode, raceTime } where mode is the game
// state the shot should render in ('countdown' | 'racing' | 'finished').
export function prepareShot(shot, cars, track, timeRef) {
  const player = cars[0];
  if (shot === 'start') {
    // Cars on the grid, second countdown light about to come on.
    return { mode: 'countdown', raceTime: 0, lit: 1 };
  }
  if (shot === 'play') {
    // Eleven seconds into the race: mid-pack fight on the ridge.
    simulate(cars, track, 11, timeRef);
    return { mode: 'racing', raceTime: timeRef.t, lit: 3 };
  }
  if (shot === 'cover') {
    // The cover frame (A.10): hunt for the first moment the player is
    // drifting through a gravel corner at speed with a real drift score
    // banked up — smoke, kerbs and the popup all visible in one frame.
    // The cover driver is the same AI brain, driven the way a human would
    // drive a screenshot: later braking, harder steering, full throttle
    // through the gravel — so the slide is real physics, not staged.
    // Falls back to the state at 35 seconds if no such moment happens.
    const dt = 1 / 60;
    let guard = 0;
    while (guard < 35 * 60) {
      timeRef.t += dt;
      for (const car of cars) {
        if (car.finished) continue;
        let input = driveAI(car, track, cars[0], timeRef.t, car.skill ?? 0.95);
        if (car === player) {
          input = {
            throttle: car.gravel ? 1 : input.throttle,
            brake: car.gravel ? 0 : input.brake,
            steer: Math.max(-1, Math.min(1, input.steer * 1.5)),
          };
        }
        stepCar(car, input, dt, track);
        if (car.progress >= LAPS * track.length) {
          car.finished = true;
          car.finishTime = timeRef.t;
        }
      }
      guard++;
      if (player.finished) break;
      if (player.drifting && player.gravel && player.speed > player.top * 0.5 && player.driftScore > 30) break;
    }
    return { mode: 'racing', raceTime: timeRef.t, lit: 3 };
  }
  // end: run until the player finishes (or 150s, whichever comes first).
  let guard = 0;
  while (!player.finished && guard < 150 * 60) {
    timeRef.t += 1 / 60;
    for (const car of cars) {
      if (car.finished) continue;
      const input = driveAI(car, track, cars[0], timeRef.t, car.skill ?? 0.95);
      stepCar(car, input, 1 / 60, track);
      if (car.progress >= LAPS * track.length) {
        car.finished = true;
        car.finishTime = timeRef.t;
      }
    }
    guard++;
  }
  return { mode: 'finished', raceTime: timeRef.t, lit: 3 };
}
