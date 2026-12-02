// Merapi Ridge Rush — sound.
// One job: WebAudio synth only (no audio files). Engine hum, gravel skid and
// countdown beeps. Silent until the first user gesture; shot mode never starts it.

export function createSound() {
  let ctx = null, engine = null, engineGain = null, skid = null, skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass'; low.frequency.value = 700;
      engine.connect(low); low.connect(engineGain); engineGain.connect(ctx.destination);
      engine.start();

      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skid = ctx.createBufferSource();
      skid.buffer = buf; skid.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(band); band.connect(skidGain); skidGain.connect(ctx.destination);
      skid.start();
    } catch {
      ctx = null;
    }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    engine(speed01, drifting) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(55 + speed01 * 165, t, 0.08);
      engineGain.gain.setTargetAtTime(0.045 + speed01 * 0.05, t, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, t, 0.06);
    },
    beep(freq, dur = 0.16) {
      if (!ctx || muted) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    },
    stop() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };
}
