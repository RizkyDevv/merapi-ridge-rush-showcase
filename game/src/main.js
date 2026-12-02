// Merapi Ridge Rush — main loop and game states.
// MERAPI RIDGE RUSH: 3 laps around an erupting volcano — 4 named rivals,
// 3 volcano cars, drift scoring, gravel corners, live position tower,
// on its own engine.
// One job: own the state machine (menu -> countdown -> racing -> finished),
// the grid, the race clock, and the fixed-step loop. Driving, AI, drawing,
// sound and the screenshot scenes live in their own modules.

import { VIEW_W, VIEW_H, LAPS, PLAYER_CARS, RIVALS, COUNTDOWN_MS, TRAUMA_RISE, TRAUMA_DECAY, TRAUMA_OFFROAD } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar } from './car.js';
import { driveAI } from './opponents.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createFeel } from './feel.js';
import { drawHUD, drawCountdown, drawMenu, drawResults } from './hud.js';
import { createSound } from './audio.js';
import { prepareShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const track = buildTrack();
const feel = createFeel();
const renderer = createRenderer(track, feel);
const input = createInput(canvas);
const sound = createSound();

let state = 'menu';
let selected = 0;
let cars = [];
let player = null;
let raceTime = 0;
let countdownLeft = COUNTDOWN_MS;
let lit = 0;
let flash = null, flashAlpha = 0, flashColor = '#7CFC00';
let timeRef = { t: 0 };
let menuRects = null;
let bestLap = null;
let results = null;
let frozen = false; // shot mode: render once, never advance

function placeOnGrid() {
  cars = [];
  const n = track.samples.length;
  const all = [{ ...PLAYER_CARS[selected], skill: 0.95 }, ...RIVALS];
  all.forEach((spec, i) => {
    // Staggered two-wide grid, just behind the start line. Rows are 5 samples
    // apart (~50 px) so no car hides behind the one ahead of it.
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const idx = (n - 4 - row * 5 + n) % n;
    const s = track.samples[idx];
    const x = s.x + s.nx * 30 * side;
    const y = s.y + s.ny * 30 * side;
    const car = createCar(spec, x, y, Math.atan2(s.ty, s.tx));
    car.sample = idx;
    car._prevDist = s.dist;
    car._phase = i * 1.7;
    car.skill = spec.skill;
    cars.push(car);
  });
  player = cars[0];
  // Start behind the line: progress counts up from a small negative offset.
  for (const c of cars) c.progress = c._prevDist - track.length;
}

function startRace() {
  placeOnGrid();
  raceTime = 0;
  timeRef.t = 0;
  countdownLeft = COUNTDOWN_MS;
  lit = 0;
  flash = null;
  results = null;
  state = 'countdown';
  sound.unlock();
}

function finishRace() {
  state = 'finished';
  const rows = [...cars]
    .map((c) => ({
      name: c === player ? `YOU — ${c.name}` : `${c.name} (${c.car || ''})`.trim(),
      time: c.finished ? fmt(c.finishTime) : fmt(raceTime + (track.length * LAPS - c.progress) / 300),
      sort: c.finished ? c.finishTime : 9999 + (track.length * LAPS - c.progress),
      isPlayer: c === player,
    }))
    .sort((a, b) => a.sort - b.sort);
  results = rows;
  sound.stop();
}

function fmt(sec) {
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function setFlash(text, color) {
  flash = text; flashColor = color || '#7CFC00'; flashAlpha = 1;
}

function positionOf(car) {
  const sorted = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
  return sorted.indexOf(car) + 1;
}

// Live standings for the position tower (A.4): every car with the gap in
// seconds to the car ahead of it. Finished cars rank by finish time.
function standings() {
  const sorted = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
  return sorted.map((c, i) => ({
    name: c === player ? 'YOU' : c.name,
    color: c.color,
    isPlayer: c === player,
    gap: i === 0 ? 0 : (sorted[i - 1].progress - c.progress) / Math.max(c.speed, 50),
  }));
}

function update(dt) {
  timeRef.t += dt;
  feel.update(dt);
  if (state === 'menu') {
    const click = input.consumeClick();
    if (click && menuRects) {
      if (click.x >= menuRects.start.x && click.x <= menuRects.start.x + menuRects.start.w &&
          click.y >= menuRects.start.y && click.y <= menuRects.start.y + menuRects.start.h) {
        startRace(); return;
      }
      menuRects.cards.forEach((r, i) => {
        if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) selected = i;
      });
    }
    if (input.key('1')) selected = 0;
    if (input.key('2')) selected = 1;
    if (input.key('3')) selected = 2;
    if (input.key('Enter')) startRace();
    return;
  }

  if (state === 'countdown') {
    const prevLit = lit;
    countdownLeft -= dt * 1000;
    lit = Math.min(3, Math.floor((COUNTDOWN_MS - countdownLeft) / 1000));
    if (lit > prevLit && lit < 3) sound.beep(440);
    if (countdownLeft <= 0) {
      state = 'racing';
      lit = 3;
      sound.beep(880, 0.3);
      setFlash('GO!', '#7CFC00');
    }
    return;
  }

  if (state === 'racing') {
    raceTime += dt;
    // Player.
    const p = input.drive();
    stepCar(player, p, dt, track);
    renderer.addSkids(player);
    // Trauma shake (A.1): hard drifting and off-road jolt the camera.
    if (player.drifting && player.speed > player.top * 0.6) feel.addTrauma(TRAUMA_RISE * dt);
    if (player.offroad) feel.addTrauma(TRAUMA_OFFROAD * dt);
    // Banked drift score bursts as floating feedback text (A.2 + A.6).
    if (player.driftBanked) {
      const banked = player.driftBanked;
      player.driftBanked = null;
      feel.addText(player.x, player.y - 56, `DRIFT +${banked.amount.toLocaleString('en-US')} x${banked.combo}`, '#ffd166');
      if (banked.combo >= 5) feel.addText(player.x, player.y - 92, 'PERFECT DRIFT!', '#7CFC00');
    }
    // Lap 3 eruption (A.7): the volcano blows, ash falls, the ridge turns slick.
    if (player.lap === LAPS - 1 && !track.eruption) {
      track.eruption = true;
      setFlash('ERUPTION!', '#ff8c42');
    }
    // Rivals.
    for (const c of cars) {
      if (c === player) continue;
      if (!c.finished) {
        const ai = driveAI(c, track, player, timeRef.t, c.skill);
        stepCar(c, ai, dt, track);
        renderer.addSkids(c);
        if (c.progress >= LAPS * track.length) { c.finished = true; c.finishTime = raceTime; }
      }
    }
    if (player.progress >= LAPS * track.length && !player.finished) {
      player.finished = true;
      player.finishTime = raceTime;
      finishRace();
      return;
    }
    // Final-lap callout.
    if (player.lap === LAPS - 1 && !player._finalCalled) {
      player._finalCalled = true;
      setFlash('FINAL LAP', '#ffd166');
    }
    if (flashAlpha > 0) flashAlpha -= dt * 0.5;
    sound.engine(player.speed / player.top, player.drifting);
    if (input.key('r')) startRace();
    if (input.key('m')) sound.toggleMute();
    return;
  }

  if (state === 'finished') {
    if (input.key('r') || input.key('Enter')) startRace();
    if (input.key('Escape')) { state = 'menu'; sound.stop(); }
  }
}

function render(dt) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state === 'menu') {
    // Menu over a slow pan of the ridge: draw the track around the start line.
    const s0 = track.samples[0];
    const ghost = { x: s0.x, y: s0.y, speed: 0, lap: 0, gravel: false, offroad: false, progress: 0 };
    renderer.draw(ctx, [], ghost, 0);
    menuRects = drawMenu(ctx, selected, input.hover(), bestLap);
    return;
  }
  renderer.draw(ctx, cars, player, dt);
  if (state === 'countdown') {
    drawCountdown(ctx, lit);
  } else if (state === 'racing' || state === 'finished') {
    drawHUD(ctx, {
      player, position: positionOf(player), total: cars.length,
      raceTime, flash, flashAlpha, flashColor,
      standings: standings(), eruption: track.eruption,
    });
  }
  if (state === 'finished' && results) {
    drawResults(ctx, results, player.name, player.finishTime);
  }
}

// --- Shot mode: deterministic, frozen frames for screenshots ---------------
if (shot) {
  selected = 0;
  placeOnGrid();
  const scene = prepareShot(shot, cars, track, timeRef);
  raceTime = scene.raceTime;
  state = scene.mode;
  lit = scene.lit;
  if (scene.mode === 'finished') {
    const rows = [...cars]
      .map((c) => ({
        name: c === player ? `YOU — ${c.name}` : `${c.name}`,
        time: c.finished ? fmt(c.finishTime) : fmt(raceTime + (track.length * LAPS - c.progress) / 300),
        sort: c.finished ? c.finishTime : 9999 + (track.length * LAPS - c.progress),
        isPlayer: c === player,
      }))
      .sort((a, b) => a.sort - b.sort);
    results = rows;
  }
  if (scene.mode === 'racing') { setFlash('', '#7CFC00'); flashAlpha = 0; }
  // Frozen feedback (A.10): if the frozen frame catches the player mid-drift,
  // the drift score bursts on screen exactly as it would live, with a few
  // extra smoke puffs so the slide reads in a single still frame.
  if (scene.mode === 'racing' && player.drifting && player.driftScore > 0) {
    feel.addText(player.x, player.y - 56, `DRIFT +${Math.round(player.driftScore)} x${player.driftCombo}`, '#ffd166');
    for (let i = 0; i < 3; i++) renderer.particles.smoke(player.x, player.y, player.angle);
  }
  frozen = true;
  render(0);
  document.title = `shot:${shot}`;
} else {
  // --- Live game loop, fixed 1/60s steps ----------------------------------
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
    render(dt);
  }
  requestAnimationFrame(frame);
}
