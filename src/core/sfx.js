"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const STORAGE_KEY = "yeni-ufuklar-sfx";

  let enabled = true;
  try {
    enabled = global.localStorage?.getItem(STORAGE_KEY) !== "0";
  } catch (error) {
    enabled = true;
  }

  let context = null;

  function ensureContext() {
    if (context) return context;
    const AudioCtor = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      context = new AudioCtor();
    } catch (error) {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, options = {}) {
    if (!enabled) return;
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const { type = "sine", when = 0, gain = 0.04, slideTo = null } = options;
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const amplifier = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (Number.isFinite(slideTo)) {
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(1, slideTo),
        start + duration,
      );
    }
    amplifier.gain.setValueAtTime(0.0001, start);
    amplifier.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amplifier.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(amplifier);
    amplifier.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
    oscillator.onended = () => {
      try {
        oscillator.disconnect();
        amplifier.disconnect();
      } catch (error) {
        /* yoksay */
      }
    };
  }

  const cues = {
    click: () => tone(520, 0.06, { type: "triangle", gain: 0.03 }),
    success: () => {
      tone(523, 0.12, { gain: 0.045 });
      tone(784, 0.16, { when: 0.1, gain: 0.045 });
    },
    achievement: () => {
      tone(659, 0.12, { gain: 0.05 });
      tone(880, 0.12, { when: 0.11, gain: 0.05 });
      tone(1175, 0.24, { when: 0.22, gain: 0.05 });
    },
    error: () =>
      tone(190, 0.2, { type: "sawtooth", gain: 0.035, slideTo: 120 }),
    event: () =>
      tone(392, 0.16, { type: "triangle", gain: 0.04, slideTo: 470 }),
  };

  function play(cue) {
    if (!enabled) return;
    try {
      const cueFn = cues[cue] || cues.click;
      cueFn();
    } catch (error) {
      // Ses üretimi başarısız olsa bile oyun akışı sürer
    }
  }

  function isEnabled() {
    return enabled;
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try {
      global.localStorage?.setItem(STORAGE_KEY, enabled ? "1" : "0");
    } catch (error) {
      // Depolama yoksa yalnızca oturumda kalır
    }
    return enabled;
  }

  // ---- Arka plan müziği (WebAudio ortam pad'i) ----
  const MUSIC_STORAGE_KEY = "yeni-ufuklar-music";
  let musicEnabled = false;
  try {
    musicEnabled = global.localStorage?.getItem(MUSIC_STORAGE_KEY) === "1";
  } catch (error) {
    musicEnabled = false;
  }
  let musicNodes = null;

  function startMusic() {
    if (!musicEnabled || musicNodes) return false;
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    try {
      const master = ctx.createGain();
      master.gain.value = 0.0001;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 640;
      filter.Q.value = 0.6;
      const frequencies = [110, 164.81, 220, 277.18];
      const oscillators = frequencies.map((frequency, index) => {
        const oscillator = ctx.createOscillator();
        oscillator.type = index % 2 ? "sine" : "triangle";
        oscillator.frequency.value = frequency;
        oscillator.detune.value = (index - 1.5) * 6;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 0.22;
        oscillator.connect(voiceGain);
        voiceGain.connect(filter);
        oscillator.start();
        return oscillator;
      });
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.012;
      lfo.connect(lfoGain);
      lfoGain.connect(master.gain);
      lfo.start();
      filter.connect(master);
      master.connect(ctx.destination);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 3);
      musicNodes = { master, oscillators, lfo };
      return true;
    } catch (error) {
      musicNodes = null;
      return false;
    }
  }

  function stopMusic() {
    if (!musicNodes) return false;
    const nodes = musicNodes;
    musicNodes = null;
    const ctx = ensureContext();
    try {
      const now = ctx ? ctx.currentTime : 0;
      const current = Math.max(0.0001, nodes.master.gain.value);
      nodes.master.gain.cancelScheduledValues(now);
      nodes.master.gain.setValueAtTime(current, now);
      nodes.master.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      global.setTimeout(() => {
        nodes.oscillators.forEach((oscillator) => {
          try {
            oscillator.stop();
            oscillator.disconnect();
          } catch (error) {
            /* yoksay */
          }
        });
        try {
          nodes.lfo.stop();
          nodes.lfo.disconnect();
        } catch (error) {
          /* yoksay */
        }
        try {
          nodes.master.disconnect();
        } catch (error) {
          /* yoksay */
        }
      }, 1400);
      return true;
    } catch (error) {
      return false;
    }
  }

  function isMusicEnabled() {
    return musicEnabled;
  }

  function setMusicEnabled(value) {
    musicEnabled = Boolean(value);
    try {
      global.localStorage?.setItem(MUSIC_STORAGE_KEY, musicEnabled ? "1" : "0");
    } catch (error) {
      // Depolama yoksa yalnızca oturumda kalır
    }
    if (musicEnabled) startMusic();
    else stopMusic();
    return musicEnabled;
  }

  data.sfx = {
    play,
    isEnabled,
    setEnabled,
    STORAGE_KEY,
    startMusic,
    stopMusic,
    isMusicEnabled,
    setMusicEnabled,
    MUSIC_STORAGE_KEY,
  };
})(globalThis);
