// Merapi Ridge Rush — HUD and screens.
// One job: everything drawn in screen space — the race HUD, the countdown
// lights, the menu, the results. The world itself is render.js's job.

import { PLAYER_CARS, LAPS } from './config.js';

function fmtTime(sec) {
  if (!isFinite(sec) || sec <= 0) return '--:--.---';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8, 14, 10, ${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// --- Race HUD -------------------------------------------------------------
export function drawHUD(ctx, state) {
  const { player, position, total, raceTime } = state;
  const kmh = Math.round(player.speed * 0.32);
  const lap = Math.min(LAPS, player.lap + 1);

  panel(ctx, 16, 14, 250, 64);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px "Segoe UI", Verdana, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`LAP ${lap}/${LAPS}`, 32, 36);
  ctx.font = '15px "Segoe UI", Verdana, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(fmtTime(raceTime), 32, 62);

  // Drift score (A.2): live slide value while drifting, banked total below.
  if (player.drifting && player.driftScore > 0) {
    ctx.font = 'bold 20px "Segoe UI", Verdana, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`DRIFT +${Math.round(player.driftScore)} x${player.driftCombo}`, 32, 92);
  } else if (player.totalScore > 0) {
    ctx.font = '15px "Segoe UI", Verdana, sans-serif';
    ctx.fillStyle = '#c8e6c9';
    ctx.fillText(`SCORE ${Math.round(player.totalScore).toLocaleString('en-US')}`, 32, 92);
  }

  panel(ctx, 1080, 14, 184, 64);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px "Segoe UI", Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${kmh} km/h`, 1248, 36);
  ctx.font = '15px "Segoe UI", Verdana, sans-serif';
  ctx.fillStyle = '#8be9c9';
  ctx.fillText(`${position} / ${total}`, 1248, 62);
  ctx.textAlign = 'left';

  // Live position tower (A.4): P1-P5 with gaps to the car ahead.
  if (state.standings && state.standings.length > 1) {
    const x = 1080, y = 206, w = 184, rowH = 24;
    panel(ctx, x, y, w, 28 + state.standings.length * rowH, 0.66);
    ctx.font = 'bold 13px "Segoe UI", Verdana, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'left';
    ctx.fillText('POSITIONS', x + 12, y + 16);
    state.standings.forEach((s, i) => {
      const ry = y + 30 + i * rowH;
      ctx.fillStyle = s.color;
      ctx.fillRect(x + 12, ry - 5, 10, 10);
      ctx.font = (s.isPlayer ? 'bold ' : '') + '14px "Segoe UI", Verdana, sans-serif';
      ctx.fillStyle = s.isPlayer ? '#ffd166' : '#fff';
      ctx.fillText(`P${i + 1} ${s.name}`, x + 28, ry + 2);
      if (i > 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#c8e6c9';
        ctx.fillText(`+${s.gap.toFixed(2)}s`, x + w - 10, ry + 2);
        ctx.textAlign = 'left';
      }
    });
  }

  // Surface warning.
  if (player.gravel || player.offroad) {
    ctx.font = 'bold 15px "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = player.gravel ? '#f5b301' : '#e5484d';
    ctx.fillText(player.gravel ? 'GRAVEL — EASY ON THE STEERING' : 'OFF ROAD — SLOWING DOWN', 640, 96);
    ctx.textAlign = 'left';
  }

  // Eruption warning (A.7): lap 3, the volcano blows and the ash zone turns slick.
  if (state.eruption) {
    ctx.font = 'bold 20px "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8c42';
    ctx.fillText('🌋 ERUPTION WARNING — ASH FALLING, GRIP DOWN ON THE RIDGE', 640, 126);
    ctx.textAlign = 'left';
  }

  if (state.flash) {
    ctx.font = 'bold 44px "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = state.flashColor || '#7CFC00';
    ctx.globalAlpha = Math.max(0, state.flashAlpha);
    ctx.fillText(state.flash, 640, 200);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
}

// --- Countdown lights -----------------------------------------------------
export function drawCountdown(ctx, lit) {
  const cx = 640, cy = 215;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 34px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('MERAPI RIDGE RUSH', cx, 92);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '17px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('3 LAPS · 4 RIVALS · DRIFT SCORING · 1 VOLCANO', cx, 122);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(8,14,10,0.72)';
  ctx.beginPath(); ctx.roundRect(cx - 130, cy - 44, 260, 88, 12); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const x = cx - 84 + i * 84;
    ctx.beginPath(); ctx.arc(x, cy, 30, 0, Math.PI * 2);
    ctx.fillStyle = i < lit ? '#ff2e2e' : '#3a1515';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
  }
  if (lit >= 3) {
    ctx.font = 'bold 40px "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = 'center'; ctx.fillStyle = '#7CFC00';
    ctx.fillText('GO!', cx, cy + 92);
    ctx.textAlign = 'left';
  }
}

// --- Menu -----------------------------------------------------------------
export function drawMenu(ctx, selected, hover, raceBest) {
  ctx.fillStyle = 'rgba(6, 12, 8, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('MERAPI RIDGE RUSH', 640, 120);
  ctx.fillStyle = '#e8f5e9';
  ctx.font = '20px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('Three laps around the volcano ridge. Four rivals. One loose-gravel hairpin too many.', 640, 158);

  // Car cards.
  PLAYER_CARS.forEach((car, i) => {
    const x = 250 + i * 270, y = 210, w = 240, h = 210;
    const hot = hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
    const sel = selected === i;
    ctx.fillStyle = sel ? 'rgba(255, 209, 102, 0.22)' : hot ? 'rgba(255,255,255,0.10)' : 'rgba(8,14,10,0.78)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd166' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = sel ? 3 : 1; ctx.stroke();
    // Car silhouette (same shapes as in the race: gt long, dart pointed, grip boxy).
    ctx.save();
    ctx.translate(x + w / 2, y + 78);
    const shape = car.shape || 'gt';
    const cw = shape === 'dart' ? 116 : shape === 'grip' ? 92 : 104;
    const ch = shape === 'dart' ? 32 : shape === 'grip' ? 44 : 40;
    ctx.fillStyle = car.dark;
    ctx.beginPath(); ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 10); ctx.fill();
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.roundRect(-cw / 2 + 4, -ch / 2 + 4, cw - 8, ch - 8, 8); ctx.fill();
    if (shape === 'dart') {
      ctx.beginPath();
      ctx.moveTo(cw / 2 - 4, -ch / 2 + 6); ctx.lineTo(cw / 2 + 12, 0); ctx.lineTo(cw / 2 - 4, ch / 2 - 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(20,30,40,0.85)';
    ctx.beginPath(); ctx.roundRect(-18, -12, 34, 24, 5); ctx.fill();
    ctx.fillStyle = '#111';
    [-46, 30].forEach((wx) => { ctx.fillRect(wx, -22, 16, 8); ctx.fillRect(wx, 14, 16, 8); });
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px "Segoe UI", Verdana, sans-serif';
    ctx.fillText(car.name, x + w / 2, y + 148);
    ctx.fillStyle = '#c8e6c9';
    ctx.font = '15px "Segoe UI", Verdana, sans-serif';
    ctx.fillText(car.desc, x + w / 2, y + 176);
    ctx.fillStyle = '#ffd166';
    ctx.font = '14px "Segoe UI", Verdana, sans-serif';
    ctx.fillText(`Top ${Math.round(car.top * 0.32)} km/h · Accel ${Math.round(car.accel / 5)} · Grip ${car.grip.toFixed(0)}`, x + w / 2, y + 198);
  });

  // Start button.
  const bx = 490, by = 470, bw = 300, bh = 64;
  const hot = hover.x >= bx && hover.x <= bx + bw && hover.y >= by && hover.y <= by + bh;
  ctx.fillStyle = hot ? '#ffcf4d' : '#ffd166';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill();
  ctx.fillStyle = '#20230f';
  ctx.font = 'bold 26px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('START RACE', 640, by + 33);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('Pick a car with the mouse or keys 1-3, then Enter or click START RACE.', 640, 570);
  ctx.fillText('Drive with Arrows or WASD · Space brakes · R restarts · M mutes', 640, 596);
  if (raceBest) {
    ctx.fillStyle = '#8be9c9';
    ctx.fillText(`Best lap so far: ${fmtTime(raceBest)}`, 640, 626);
  }
  ctx.textAlign = 'left';
  return { start: { x: bx, y: by, w: bw, h: bh }, cards: PLAYER_CARS.map((_, i) => ({ x: 250 + i * 270, y: 210, w: 240, h: 210 })) };
}

// --- Results --------------------------------------------------------------
export function drawResults(ctx, rows, playerName, totalTime) {
  ctx.fillStyle = 'rgba(6, 12, 8, 0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 52px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('RACE COMPLETE', 640, 110);
  ctx.fillStyle = '#e8f5e9';
  ctx.font = '20px "Segoe UI", Verdana, sans-serif';
  ctx.fillText(`${playerName} — total ${fmtTime(totalTime)}`, 640, 148);

  panel(ctx, 390, 180, 500, 300, 0.85);
  rows.forEach((r, i) => {
    const y = 224 + i * 52;
    ctx.font = (r.isPlayer ? 'bold ' : '') + '22px "Segoe UI", Verdana, sans-serif';
    ctx.fillStyle = r.isPlayer ? '#ffd166' : '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${r.name}`, 420, y);
    ctx.textAlign = 'right';
    ctx.fillText(r.time, 860, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '16px "Segoe UI", Verdana, sans-serif';
  ctx.fillText('Press R or Enter to race again · Esc for the menu', 640, 520);
  ctx.textAlign = 'left';
}
