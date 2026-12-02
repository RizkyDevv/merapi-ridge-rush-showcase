// Merapi Ridge Rush — pooled particles (playbook A.6).
// One job: smoke, sparks and ash with zero allocation per frame. A fixed
// pool is recycled forever (VOIDSTORM pattern); nothing here news anything
// while the race runs, so 60 fps never stutters on garbage collection.

import { SMOKE_POOL, SMOKE_LIFE } from './config.js';

// Seeded RNG for the pool itself, so a frozen screenshot always shows the
// same puffs: the smoke in ?shot=cover is reproducible, not a dice roll.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// kinds: 'smoke' (grows, fades), 'spark' (fast, short), 'ash' (drifts down).
export function createParticles(capacity = SMOKE_POOL) {
  const srnd = mulberry32(20261203);
  const pool = [];
  for (let i = 0; i < capacity; i++) {
    pool.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, kind: 'smoke', color: '' });
  }
  let cursor = 0;

  function spawn(x, y, vx, vy, size, life, kind, color) {
    const p = pool[cursor];
    cursor = (cursor + 1) % pool.length;
    p.alive = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.size = size; p.life = life; p.maxLife = life; p.kind = kind; p.color = color;
  }

  return {
    // A puff of tyre smoke at the rear wheels of a drifting car.
    smoke(x, y, angle) {
      const px = -Math.sin(angle), py = Math.cos(angle);
      for (const side of [1, -1]) {
        const bx = x - Math.cos(angle) * 16 + px * 9 * side;
        const by = y - Math.sin(angle) * 16 + py * 9 * side;
        spawn(bx, by, (srnd() - 0.5) * 24, (srnd() - 0.5) * 24 - 8,
          6 + srnd() * 6, SMOKE_LIFE * (0.8 + srnd() * 0.4), 'smoke', '');
      }
    },
    // Volcano ash falling over the whole screen during the lap-3 eruption.
    ash(x, y) {
      spawn(x, y, (srnd() - 0.5) * 12, 30 + srnd() * 30,
        2 + srnd() * 3, 1.6 + srnd(), 'ash', '');
    },
    update(dt) {
      for (const p of pool) {
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) { p.alive = false; continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'smoke') { p.vx *= 0.98; p.vy *= 0.98; p.size += 14 * dt; }
      }
    },
    draw(ctx) {
      for (const p of pool) {
        if (!p.alive) continue;
        const a = p.life / p.maxLife;
        if (p.kind === 'smoke') {
          ctx.fillStyle = `rgba(200,200,200,${0.5 * a})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'ash') {
          ctx.fillStyle = `rgba(120,110,100,${0.7 * a})`;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        } else {
          ctx.fillStyle = p.color || '#ffd166';
          ctx.globalAlpha = a;
          ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
          ctx.globalAlpha = 1;
        }
      }
    },
    // How many particles are alive right now (used by the cover-shot seeder).
    aliveCount() {
      let n = 0;
      for (const p of pool) if (p.alive) n++;
      return n;
    },
  };
}
