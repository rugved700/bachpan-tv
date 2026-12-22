let audioCtx = null;
let noiseBuffer = null;

// Active ambient signal nodes
let activeSignal = null;

function ensureContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

export function playButtonClick() {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.028);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  } catch {
    // Ignore audio errors
  }
}

export function playPowerOn(era) {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (era === '1990s') {
      // Classic CRT degauss thump + gentle whine
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 0.24);
      subGain.gain.setValueAtTime(0.18, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.36);

      const whine = ctx.createOscillator();
      const whineGain = ctx.createGain();
      whine.type = 'sine';
      whine.frequency.setValueAtTime(3200, now + 0.05);
      whine.frequency.exponentialRampToValueAtTime(6800, now + 0.38);
      whineGain.gain.setValueAtTime(0.0001, now);
      whineGain.gain.linearRampToValueAtTime(0.016, now + 0.14);
      whineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      whine.connect(whineGain);
      whineGain.connect(ctx.destination);
      whine.start(now);
      whine.stop(now + 0.46);
    } else {
      // Soft 2010s LCD power-on chime
      const notes = [523.25, 659.25];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.001, now + i * 0.09);
        gain.gain.linearRampToValueAtTime(0.06, now + i * 0.09 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.3);
      });
    }
  } catch {
    // Ignore
  }
}

export function playPowerOff() {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  } catch {
    // Ignore
  }
}

export function playStaticBurst(durationMs = 340, volume = 65, isMuted = false) {
  if (isMuted || volume <= 0) return;
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dur = durationMs / 1000;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(0.8, now);
    const gain = ctx.createGain();
    const level = (volume / 100) * 0.07;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 1.2, dur);
  } catch {
    // Ignore
  }
}

export function stopAmbientSignalAudio() {
  if (!activeSignal) return;
  try {
    if (activeSignal.timerId) {
      window.clearInterval(activeSignal.timerId);
    }
    if (activeSignal.sources) {
      activeSignal.sources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // Already stopped
        }
      });
    }
    if (activeSignal.masterGain && audioCtx) {
      activeSignal.masterGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
      const gainToDisconnect = activeSignal.masterGain;
      window.setTimeout(() => {
        try {
          gainToDisconnect.disconnect();
        } catch {
          // Ignore
        }
      }, 150);
    }
  } catch {
    // Ignore
  }
  activeSignal = null;
}

export function updateSignalVolume(volume, isMuted) {
  if (!activeSignal || !activeSignal.masterGain || !audioCtx) return;
  const target = isMuted ? 0 : (volume / 100) * activeSignal.baseLevel;
  try {
    activeSignal.masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.05);
  } catch {
    // Ignore
  }
}

export function startAmbientSignalAudio(mode, era, volume = 65, isMuted = false) {
  stopAmbientSignalAudio();
  const ctx = ensureContext();
  if (!ctx) return;

  try {
    const masterGain = ctx.createGain();
    const baseLevel = mode === 'av1' ? 0.14 : era === '1990s' ? 0.032 : 0.008;
    masterGain.gain.value = isMuted ? 0 : (volume / 100) * baseLevel;
    masterGain.connect(ctx.destination);

    if (mode === 'av1') {
      // Original nostalgic Indian-classical pentatonic broadcast intermission chime loop
      const melody = [
        261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66,
        329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66, 261.63
      ];
      let step = 0;
      const playNote = () => {
        if (!audioCtx || audioCtx.state !== 'running') return;
        const now = audioCtx.currentTime;
        const freq = melody[step % melody.length];
        step += 1;

        const osc = audioCtx.createOscillator();
        const overtone = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, now);

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.75, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

        osc.connect(filter);
        overtone.connect(filter);
        filter.connect(env);
        env.connect(masterGain);

        osc.start(now);
        overtone.start(now);
        osc.stop(now + 0.72);
        overtone.stop(now + 0.72);
      };

      // Subtle warm tanpura-like drone bed
      const drone = ctx.createOscillator();
      const droneGain = ctx.createGain();
      drone.type = 'sine';
      drone.frequency.setValueAtTime(130.81, ctx.currentTime);
      droneGain.gain.setValueAtTime(0.16, ctx.currentTime);
      drone.connect(droneGain);
      droneGain.connect(masterGain);
      drone.start();

      playNote();
      const timerId = window.setInterval(playNote, 740);
      activeSignal = { mode, masterGain, baseLevel, timerId, sources: [drone] };
    } else if (mode === 'no-signal') {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(era === '1990s' ? 1100 : 520, ctx.currentTime);
      filter.Q.setValueAtTime(era === '1990s' ? 0.65 : 1.4, ctx.currentTime);

      src.connect(filter);
      filter.connect(masterGain);
      src.start();
      activeSignal = { mode, masterGain, baseLevel, timerId: null, sources: [src] };
    }
  } catch {
    // Ignore
  }
}
