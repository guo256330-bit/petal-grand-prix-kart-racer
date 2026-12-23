// Petal Grand Prix — synthesized sound: a little engine hum that follows
// speed, countdown beeps, item chimes and a finish jingle. WebAudio only,
// created on the first user gesture; no audio files, no network.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 60;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, delay = 0, slideTo = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    engine(speedRatio, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.028 + speedRatio * 0.03 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engine.frequency.setTargetAtTime(58 + speedRatio * 175, ctx.currentTime, 0.06);
    },
    beep(final) { tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.12); },
    item() { tone(660, 0.12, 'triangle', 0.18); tone(990, 0.16, 'triangle', 0.18, 0.09); },
    use(kind) {
      if (kind === 'turbo') tone(300, 0.5, 'sawtooth', 0.1, 0, 1200);
      else if (kind === 'shield') tone(520, 0.35, 'sine', 0.16, 0, 900);
      else tone(700, 0.18, 'triangle', 0.14, 0, 350);
    },
    pad() { tone(500, 0.35, 'sawtooth', 0.08, 0, 1100); },
    spin() { tone(800, 0.5, 'square', 0.1, 0, 160); },
    lap(final) { tone(final ? 784 : 587, 0.16, 'triangle', 0.18); tone(final ? 1047 : 880, 0.24, 'triangle', 0.18, 0.13); },
    finish(win) {
      const notes = win ? [523, 659, 784, 1047, 1319] : [392, 440, 523];
      notes.forEach((f, i) => tone(f, 0.32, 'triangle', 0.2, i * 0.15));
    },
  };
}
