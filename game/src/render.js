// Merapi Ridge Rush — world rendering.
// One job: draw the ridge, the road, the volcano and the cars on the canvas.
// The camera follows the player; the HUD is hud.js's job. Feel (shake,
// feedback text) lives in feel.js, particles in particles.js, colours in
// palette.js — this module only arranges them on screen.

import { PALETTE } from './palette.js';
import { createParticles } from './particles.js';
import { KERB_CURVATURE, SPEED_LINES_MIN } from './config.js';
import { cornerCurvature } from './track.js';

// Deterministic decoration: seeded so every run paints the same ridge.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORLD_W = 2400, WORLD_H = 1600;

export function createRenderer(track, feel) {
  const particles = createParticles();
  let time = 0;
  const rnd = mulberry32(20261203);
  const trees = [];
  const tufts = [];
  for (let i = 0; i < 90; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    const near = track.samples.reduce((m, s) => Math.min(m, (s.x - x) ** 2 + (s.y - y) ** 2), Infinity);
    if (near > 130 * 130) trees.push({ x, y, r: 9 + rnd() * 10 });
  }
  for (let i = 0; i < 260; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    const near = track.samples.reduce((m, s) => Math.min(m, (s.x - x) ** 2 + (s.y - y) ** 2), Infinity);
    if (near > 110 * 110) tufts.push({ x, y, r: 2 + rnd() * 3, light: rnd() > 0.5 });
  }
  const rocks = [];
  for (let i = 0; i < 40; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    rocks.push({ x, y, r: 4 + rnd() * 9 });
  }
  const skids = []; // {x, y, angle, life}

  function roadPath(ctx, from, to) {
    ctx.beginPath();
    ctx.moveTo(track.samples[from].x, track.samples[from].y);
    for (let i = from + 1; i <= to; i++) ctx.lineTo(track.samples[i % track.samples.length].x, track.samples[i % track.samples.length].y);
  }

  function drawTrack(ctx) {
    // Grass.
    ctx.fillStyle = '#1d3a24';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // Grass tufts: small speckles so the grass is not flat, never on the road.
    for (const t of tufts) {
      ctx.fillStyle = t.light ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Volcano in the infield, shaded slopes, snow cap, drifting smoke.
    const vg = ctx.createLinearGradient(1000, 760, 1400, 1080);
    vg.addColorStop(0, '#5a463c');
    vg.addColorStop(1, '#3a2d26');
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.moveTo(1000, 1080); ctx.lineTo(1200, 760); ctx.lineTo(1400, 1080); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(1200, 760); ctx.lineTo(1400, 1080); ctx.lineTo(1260, 1080); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath();
    ctx.moveTo(1150, 840); ctx.lineTo(1200, 760); ctx.lineTo(1250, 840); ctx.lineTo(1225, 860); ctx.lineTo(1200, 838); ctx.lineTo(1175, 860); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(235,235,235,0.32)';
    ctx.beginPath(); ctx.ellipse(1200, 728, 62, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1250, 702, 46, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1150, 700, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a86a';
    ctx.font = 'bold 26px "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MT MERAPI', 1200, 1130);
    ctx.textAlign = 'left';

    // Rocks and trees (off road only).
    ctx.fillStyle = '#5d5d5d';
    for (const r of rocks) { ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill(); }
    for (const t of trees) {
      ctx.fillStyle = '#5a3d24';
      ctx.fillRect(t.x - 2, t.y + t.r * 0.4, 4, t.r * 0.7);
      ctx.fillStyle = '#0f2a17';
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2e6b34';
      ctx.beginPath(); ctx.arc(t.x - 2, t.y - 3, t.r * 0.68, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f8a46';
      ctx.beginPath(); ctx.arc(t.x - 4, t.y - 5, t.r * 0.36, 0, Math.PI * 2); ctx.fill();
    }

    // Asphalt: full loop, then gravel bends over it, then edge + centre lines.
    const n = track.samples.length;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = 116;
    roadPath(ctx, 0, n - 1); ctx.closePath(); ctx.stroke();
    for (const [a, b] of track.gravel) {
      const i0 = Math.floor((a / track.length) * n), i1 = Math.ceil((b / track.length) * n);
      ctx.strokeStyle = PALETTE.gravel;
      ctx.lineWidth = 116;
      roadPath(ctx, i0, i1); ctx.stroke();
    }
    // Edge lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    const off = 52;
    for (const side of [1, -1]) {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const s = track.samples[i % n];
        const x = s.x + s.nx * off * side, y = s.y + s.ny * off * side;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    roadPath(ctx, 0, n - 1); ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);

    // Start / finish line: checkered strip across the road at sample 0.
    const s0 = track.samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(Math.atan2(s0.ny, s0.nx));
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.finishWhite : PALETTE.finishBlack;
        ctx.fillRect(-58 + c * 14.5, -8 + r * 8, 14.5, 8);
      }
    }
    ctx.restore();

    // Start gantry: two posts at the road edges and a banner across the
    // road just before the line, so the finish reads as a place, not paint.
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(Math.atan2(s0.ty, s0.tx));
    ctx.fillStyle = '#222';
    ctx.fillRect(-44, -70, 10, 16);
    ctx.fillRect(-44, 54, 10, 16);
    ctx.fillStyle = PALETTE.feedbackGold;
    ctx.fillRect(-42, -62, 14, 124);
    ctx.fillStyle = '#20230f';
    ctx.font = 'bold 11px "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(-35, 0);
    ctx.rotate(Math.PI / 2);
    ctx.fillText('MERAPI RIDGE RUSH', 0, 4);
    ctx.restore();
    ctx.restore();

    // Kerbs (A.5): red-white blocks on the OUTSIDE of sharp corners only.
    // A corner's outside is the side opposite its turn direction.
    for (let i = 0; i < n; i += 2) {
      const c = cornerCurvature(track, i);
      if (Math.abs(c) <= KERB_CURVATURE) continue;
      const s = track.samples[i];
      const side = c > 0 ? -1 : 1; // left turn -> outside is the right side
      const kx = s.x + s.nx * 62 * side, ky = s.y + s.ny * 62 * side;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.fillRect(-9, -6, 18, 12);
      ctx.restore();
    }

    // Brake signs (A.11): a board at the start of every sharp corner.
    for (const [a] of track.brakeZones) {
      const idx = Math.floor((a / track.length) * n) % n;
      const s = track.samples[idx];
      ctx.save();
      ctx.translate(s.x + s.nx * 78, s.y + s.ny * 78);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillStyle = '#222';
      ctx.fillRect(-3, 0, 6, 26);
      ctx.fillStyle = PALETTE.kerbRed;
      ctx.beginPath(); ctx.roundRect(-34, -26, 68, 26, 4); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px "Segoe UI", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BRAKE', 0, -7);
      ctx.restore();
    }
  }

  function drawCar(ctx, car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Silhouette differs per car (A.8): 'gt' long and low, 'dart' pointed,
    // 'grip' tall and boxy — told apart by shape, not just colour.
    let L = isPlayer ? 46 : 42, W = isPlayer ? 24 : 22;
    if (car.shape === 'dart') { L += 6; W -= 4; }
    else if (car.shape === 'grip') { L -= 6; W += 5; }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.roundRect(-L / 2 + 3, -W / 2 + 4, L, W, 8); ctx.fill();
    // Body.
    ctx.fillStyle = car.dark;
    ctx.beginPath(); ctx.roundRect(-L / 2, -W / 2, L, W, 8); ctx.fill();
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.roundRect(-L / 2 + 2, -W / 2 + 2, L - 4, W - 4, 6); ctx.fill();
    if (car.shape === 'dart') {
      // Pointed nose.
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.moveTo(L / 2 - 2, -W / 2 + 4); ctx.lineTo(L / 2 + 8, 0); ctx.lineTo(L / 2 - 2, W / 2 - 4);
      ctx.closePath(); ctx.fill();
    }
    // Cabin + nose stripe (silhouette differs per car).
    ctx.fillStyle = 'rgba(15,25,35,0.9)';
    const cabW = car.shape === 'grip' ? W * 0.78 : W * 0.64;
    ctx.beginPath(); ctx.roundRect(-L * 0.18, -cabW / 2, L * 0.34, cabW, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(L * 0.28, -W * 0.28, 3, W * 0.56);
    // Spoiler for rivals, sleek nose for the player.
    ctx.fillStyle = car.dark;
    if (isPlayer) { ctx.fillRect(L / 2 - 6, -W / 2 + 2, 5, W - 4); }
    else { ctx.fillRect(-L / 2 - 2, -W / 2 - 3, 4, W + 6); }
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(L / 2 - 2, -W / 2 + 3, 3, 4);
    ctx.fillRect(L / 2 - 2, W / 2 - 7, 3, 4);
    // Wheels.
    ctx.fillStyle = '#0a0a0a';
    const wy = W / 2 - 1;
    ctx.fillRect(-L * 0.32, -wy - 3, 12, 5);
    ctx.fillRect(-L * 0.32, wy - 2, 12, 5);
    ctx.fillRect(L * 0.28, -wy - 3, 12, 5);
    ctx.fillRect(L * 0.28, wy - 2, 12, 5);
    ctx.restore();
  }

  function addSkids(car) {
    if (!car.drifting) return;
    const bx = car.x - Math.cos(car.angle) * 14, by = car.y - Math.sin(car.angle) * 14;
    const px = -Math.sin(car.angle), py = Math.cos(car.angle);
    skids.push({ x: bx + px * 9, y: by + py * 9, angle: car.angle, life: 1 });
    skids.push({ x: bx - px * 9, y: by - py * 9, angle: car.angle, life: 1 });
    if (skids.length > 400) skids.splice(0, skids.length - 400);
  }

  return {
    addSkids,
    // Expose the particle pool so shot mode can seed a frozen burst.
    particles,
    draw(ctx, cars, player, dt) {
      time += dt;
      // Trauma shake (A.1): the whole world jolts by trauma squared.
      const sh = feel ? feel.shake() : { dx: 0, dy: 0, rot: 0 };
      // Camera follows the player, clamped inside the world.
      const camX = Math.max(640, Math.min(WORLD_W - 640, player.x));
      const camY = Math.max(360, Math.min(WORLD_H - 360, player.y));
      ctx.save();
      ctx.translate(640, 360);
      ctx.rotate(sh.rot);
      ctx.translate(-640, -360);
      ctx.translate(640 - camX + sh.dx, 360 - camY + sh.dy);
      drawTrack(ctx);
      // Skid marks fade.
      for (let i = skids.length - 1; i >= 0; i--) {
        const s = skids[i];
        s.life -= dt * 0.25;
        if (s.life <= 0) { skids.splice(i, 1); continue; }
        ctx.save();
        ctx.translate(s.x, s.y); ctx.rotate(s.angle);
        ctx.fillStyle = `rgba(10,10,10,${0.4 * s.life})`;
        ctx.fillRect(-14, -2, 28, 4);
        ctx.restore();
      }
      // Tyre smoke (A.3): every drifting car puffs from its rear wheels.
      // In frozen shot mode this runs once, so the frame keeps one burst.
      for (const c of cars) {
        if (c.drifting) particles.smoke(c.x, c.y, c.angle);
      }
      particles.update(dt);
      particles.draw(ctx);
      // Cars, rivals first so the player draws on top.
      for (const c of cars) if (c !== player) drawCar(ctx, c, false);
      drawCar(ctx, player, true);
      // Floating feedback text (A.6) in world space.
      if (feel) feel.draw(ctx);
      ctx.restore();

      // Eruption ash (A.7): grey flakes across the whole screen, lap 3.
      // Positions come from the renderer's seeded RNG, never Math.random,
      // so a frozen frame is reproducible.
      if (track.eruption) {
        for (let i = 0; i < 5; i++) {
          particles.ash(camX - 640 + rnd() * 1280, camY - 360 + rnd() * 80);
        }
      }

      // Speed lines (A.3): thin white streaks at the screen edges past 85%
      // of top speed. Positions come from the render clock, so a frozen
      // screenshot (dt = 0) always shows the same streaks.
      if (player.speed > SPEED_LINES_MIN * player.top) {
        const frac = (player.speed / player.top - SPEED_LINES_MIN) / (1 - SPEED_LINES_MIN);
        ctx.save();
        ctx.strokeStyle = `rgba(255,255,255,${0.28 * frac})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          const edge = i % 2 === 0 ? 0 : 1280;
          const y = ((i * 173 + time * 900) % 720 + 720) % 720;
          const len = 40 + ((i * 53) % 60);
          ctx.beginPath();
          ctx.moveTo(edge === 0 ? 6 : 1274, y);
          ctx.lineTo(edge === 0 ? 6 + len : 1274 - len, y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Minimap: track outline + dots, top-right is the HUD's job — draw here
      // in screen space after the camera restore.
      const mw = 150, mh = 100, mx = 1280 - mw - 16, my = 94;
      ctx.fillStyle = 'rgba(8,14,10,0.6)';
      ctx.beginPath(); ctx.roundRect(mx - 6, my - 6, mw + 12, mh + 12, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      track.samples.forEach((s, i) => {
        const x = mx + (s.x / WORLD_W) * mw, y = my + (s.y / WORLD_H) * mh;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath(); ctx.stroke();
      for (const c of cars) {
        ctx.fillStyle = c === player ? '#ffd166' : c.color;
        ctx.beginPath();
        ctx.arc(mx + (c.x / WORLD_W) * mw, my + (c.y / WORLD_H) * mh, c === player ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
}
