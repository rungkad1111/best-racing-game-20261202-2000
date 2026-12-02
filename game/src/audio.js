// Synthesised sound: no audio files, everything is WebAudio oscillators and filtered
// noise. Engine hum pitched by speed, skid hiss, boost whoosh, countdown beeps,
// checkpoint chime, finish fanfare. Silent when the browser has no audio (headless).

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = noise;
      skidSource.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSource.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, seconds, type = 'sine', volume = 0.12, when = 0) {
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ac.currentTime + when);
    gain.gain.linearRampToValueAtTime(volume, ac.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(ac.currentTime + when);
    osc.stop(ac.currentTime + when + seconds + 0.05);
  }

  return {
    resume() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Engine hum follows the player's speed; called every frame. */
    engine(speed01, boosting, running) {
      const ac = ensure();
      if (!ac || muted) return;
      if (!running) {
        engineGain.gain.setTargetAtTime(0, ac.currentTime, 0.1);
        return;
      }
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165 + (boosting ? 40 : 0), ac.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.045 + speed01 * 0.05, ac.currentTime, 0.1);
    },
    skid(on) {
      const ac = ensure();
      if (!ac || muted) return;
      skidGain.gain.setTargetAtTime(on ? 0.05 : 0, ac.currentTime, 0.05);
    },
    beep(final) {
      tone(final ? 880 : 440, 0.18, 'square', 0.1);
    },
    go() {
      tone(880, 0.5, 'square', 0.12);
      tone(1320, 0.5, 'sine', 0.08, 0.05);
    },
    chime() {
      tone(1046, 0.15, 'sine', 0.1);
      tone(1568, 0.25, 'sine', 0.1, 0.1);
    },
    whoosh() {
      const ac = ensure();
      if (!ac || muted) return;
      const src = ac.createBufferSource();
      const noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      src.buffer = noise;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, ac.currentTime);
      filter.frequency.exponentialRampToValueAtTime(3200, ac.currentTime + 0.4);
      const gain = ac.createGain();
      gain.gain.value = 0.14;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start();
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.12, i * 0.12));
    },
  };
}
