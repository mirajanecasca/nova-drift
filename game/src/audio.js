// Original synthesized sound: every effect is an oscillator or filtered noise built
// with the Web Audio API, so the game ships no audio files and makes no requests.
// The context is created on the first player gesture; shot mode never unlocks it.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }

  function tone({ type = 'square', from = 440, to = null, seconds = 0.1, volume = 0.5, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise({ seconds = 0.2, volume = 0.5, lowpass = 1200, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    unlock,
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    laser() { tone({ type: 'square', from: 920, to: 240, seconds: 0.09, volume: 0.28 }); },
    boom() {
      noise({ seconds: 0.28, volume: 0.55, lowpass: 900 });
      tone({ type: 'sine', from: 160, to: 38, seconds: 0.3, volume: 0.5 });
    },
    bigBoom() {
      noise({ seconds: 0.5, volume: 0.7, lowpass: 700 });
      tone({ type: 'sine', from: 120, to: 28, seconds: 0.5, volume: 0.6 });
    },
    hurt() {
      tone({ type: 'sawtooth', from: 180, to: 55, seconds: 0.3, volume: 0.5 });
      noise({ seconds: 0.2, volume: 0.4, lowpass: 600 });
    },
    pickup() {
      tone({ type: 'sine', from: 660, seconds: 0.08, volume: 0.4 });
      tone({ type: 'sine', from: 990, seconds: 0.12, volume: 0.4, delay: 0.07 });
    },
    dash() { noise({ seconds: 0.16, volume: 0.3, lowpass: 3200 }); },
    waveHorn() {
      tone({ type: 'triangle', from: 220, seconds: 0.35, volume: 0.35 });
      tone({ type: 'triangle', from: 330, seconds: 0.35, volume: 0.3, delay: 0.02 });
      tone({ type: 'triangle', from: 440, seconds: 0.4, volume: 0.3, delay: 0.05 });
    },
    gameOver() {
      [392, 311, 233, 175].forEach((f, i) => tone({ type: 'triangle', from: f, seconds: 0.4, volume: 0.35, delay: i * 0.18 }));
    },
  };
}
