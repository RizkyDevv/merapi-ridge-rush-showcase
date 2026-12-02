// Merapi Ridge Rush — game feel (playbook A.6).
// One job: the dedicated feel module the winners' dossiers all list —
// trauma-based camera shake (JuiceBox 2D: shake = trauma squared) plus
// floating feedback text ("DRIFT +120", "COMBO x3") that bursts on screen
// the way PEONY SKY's screenshots burst with "36 CHAIN" and "FULL BLOOM".

import { SHAKE_MAX_PX, SHAKE_MAX_ROT, TRAUMA_DECAY } from './config.js';

export function createFeel() {
  let trauma = 0;
  let time = 0;
  const texts = []; // {x, y, text, color, life, maxLife}

  return {
    get trauma() { return trauma; },
    addTrauma(amount) {
      trauma = Math.min(1, trauma + amount);
    },
    // Floating feedback text in world coordinates. Rises and fades.
    addText(x, y, text, color) {
      texts.push({ x, y, text, color: color || '#ffd166', life: 1.1, maxLife: 1.1 });
      if (texts.length > 12) texts.shift();
    },
    update(dt) {
      time += dt;
      trauma = Math.max(0, trauma - TRAUMA_DECAY * dt);
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.life -= dt;
        t.y -= 34 * dt;
        if (t.life <= 0) texts.splice(i, 1);
      }
    },
    // Deterministic shake offsets for this frame (screen-space px/rad).
    // Seeded by the feel clock so a frozen screenshot shakes the same way
    // every time it is taken.
    shake() {
      const s = trauma * trauma;
      if (s <= 0.0001) return { dx: 0, dy: 0, rot: 0 };
      const w1 = Math.sin(time * 127.1) * 0.5 + Math.sin(time * 311.7) * 0.5;
      const w2 = Math.cos(time * 141.3) * 0.5 + Math.cos(time * 271.9) * 0.5;
      const w3 = Math.sin(time * 97.7) * 0.5 + Math.cos(time * 181.1) * 0.5;
      return {
        dx: w1 * SHAKE_MAX_PX * s,
        dy: w2 * SHAKE_MAX_PX * s,
        rot: w3 * SHAKE_MAX_ROT * s,
      };
    },
    draw(ctx) {
      for (const t of texts) {
        const a = Math.max(0, t.life / t.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = 'bold 26px "Segoe UI", Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }
    },
  };
}
