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
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), start + duration);
    }
    amplifier.gain.setValueAtTime(0.0001, start);
    amplifier.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amplifier.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(amplifier);
    amplifier.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
    oscillator.onended = () => {
      try { oscillator.disconnect(); amplifier.disconnect(); } catch (error) { /* yoksay */ }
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
    error: () => tone(190, 0.2, { type: "sawtooth", gain: 0.035, slideTo: 120 }),
    event: () => tone(392, 0.16, { type: "triangle", gain: 0.04, slideTo: 470 })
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

  data.sfx = { play, isEnabled, setEnabled, STORAGE_KEY };
})(globalThis);
