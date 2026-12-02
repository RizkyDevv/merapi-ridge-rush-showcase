// Merapi Ridge Rush — input.
// One job: keyboard state and mouse clicks, in canvas coordinates.

export function createInput(canvas) {
  const keys = new Set();
  let click = null;   // {x, y} of the latest unconsumed click
  let hover = { x: 0, y: 0 };

  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  };
  const up = (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  };
  canvas.addEventListener('mousedown', (e) => { click = toCanvas(e); });
  canvas.addEventListener('mousemove', (e) => { hover = toCanvas(e); });

  const pressed = (...names) => names.some((n) => keys.has(n));
  return {
    // Driving: returns { throttle, brake, steer } from the current keys.
    drive() {
      const throttle = pressed('ArrowUp', 'w') ? 1 : 0;
      const brake = pressed('ArrowDown', 's', ' ') ? 1 : 0;
      const steer = (pressed('ArrowLeft', 'a') ? -1 : 0) + (pressed('ArrowRight', 'd') ? 1 : 0);
      return { throttle, brake, steer };
    },
    anyKey() { return keys.size > 0; },
    key(name) { return keys.has(name); },
    consumeClick() { const c = click; click = null; return c; },
    hover() { return hover; },
    inRect(x, y, w, h) { return hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h; },
  };
}
