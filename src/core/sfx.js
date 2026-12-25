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
    // 0.51.0 — savaş borusu ve afet gümbürtüsü.
    war: () => {
      tone(220, 0.18, { type: "sawtooth", gain: 0.035 });
      tone(220, 0.18, { type: "sawtooth", when: 0.2, gain: 0.035 });
      tone(330, 0.42, { type: "sawtooth", when: 0.4, gain: 0.04 });
    },
    disaster: () => {
      tone(70, 0.9, { type: "sine", gain: 0.08, slideTo: 40 });
      tone(140, 0.5, { type: "triangle", when: 0.05, gain: 0.03, slideTo: 90 });
    },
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

  // ---- Arka plan müziği ----
  // 0.51.0 — tek akorluk ses yerine üretken müzik (madde 38, B9). Her ruh
  // halinin kendi temposu, dizisi, akor yürüyüşü ve çalgıları var: Sanayi,
  // Dijital ve Uzay çağı, savaş ve afet/kriz. Akorlar ölçü ölçü değişir,
  // bas ve ezgi her 8 ölçüde yeniden kurulur; aynı parça saatlerce dönmez.
  // Ruh hali değişince eski parça yavaşça kısılıp yenisi açılır.
  const MUSIC_STORAGE_KEY = "yeni-ufuklar-music";
  let musicEnabled = false;
  try {
    musicEnabled = global.localStorage?.getItem(MUSIC_STORAGE_KEY) === "1";
  } catch (error) {
    musicEnabled = false;
  }

  const MODES = {
    major: [0, 2, 4, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
  };
  // progression: dizi basamakları (0 = I). lead/pad/bass: dalga türü.
  const MOODS = {
    sanayi: {
      bpm: 82,
      root: 48,
      mode: "major",
      progressions: [
        [0, 4, 5, 3],
        [0, 3, 4, 4],
        [5, 3, 0, 4],
      ],
      pad: "triangle",
      lead: "triangle",
      bass: "sine",
      density: 0.55,
      arp: false,
      gain: 0.05,
    },
    dijital: {
      bpm: 98,
      root: 50,
      mode: "dorian",
      progressions: [
        [0, 3, 0, 6],
        [0, 4, 3, 3],
        [5, 6, 0, 0],
      ],
      pad: "sine",
      lead: "square",
      bass: "triangle",
      density: 0.45,
      arp: true,
      gain: 0.04,
    },
    uzay: {
      bpm: 62,
      root: 52,
      mode: "lydian",
      progressions: [
        [0, 1, 0, 6],
        [0, 1, 4, 3],
      ],
      pad: "sine",
      lead: "sine",
      bass: "sine",
      density: 0.3,
      arp: false,
      gain: 0.05,
    },
    savas: {
      bpm: 108,
      root: 45,
      mode: "minor",
      progressions: [
        [0, 5, 6, 0],
        [0, 3, 6, 4],
      ],
      pad: "sawtooth",
      lead: "triangle",
      bass: "triangle",
      density: 0.5,
      arp: false,
      pulse: true,
      gain: 0.035,
    },
    afet: {
      bpm: 58,
      root: 42,
      mode: "minor",
      progressions: [
        [0, 3, 0, 4],
        [0, 5, 3, 4],
      ],
      pad: "sine",
      lead: "sine",
      bass: "sine",
      density: 0.22,
      arp: false,
      gain: 0.045,
    },
  };
  const MOOD_IDS = Object.keys(MOODS);

  let music = null; // { mood, master, filter, timer, nextTime, bar, beat, ... }
  let wantedMood = "sanayi";

  const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);
  function degreeNote(mood, degree, octave = 0) {
    const scale = MODES[mood.mode];
    const n = scale.length;
    const d = ((degree % n) + n) % n;
    const oct = Math.floor(degree / n) + octave;
    return mood.root + scale[d] + 12 * oct;
  }
  function chordOf(mood, degree) {
    return [0, 2, 4].map((k) => degreeNote(mood, degree + k, 1));
  }

  function voice(ctx, out, freq, start, length, type, gain, attack = 0.04) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, gain * 0.6),
      start + Math.max(attack + 0.01, length * 0.6),
    );
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(amp);
    amp.connect(out);
    osc.start(start);
    osc.stop(start + length + 0.05);
    osc.onended = () => {
      try {
        osc.disconnect();
        amp.disconnect();
      } catch (error) {
        /* yoksay */
      }
    };
  }

  // Bir ölçüyü (4 vuruş) önceden zamanlar.
  function scheduleBar(ctx, m, start) {
    const mood = MOODS[m.mood];
    const beat = 60 / mood.bpm;
    if (m.bar % 8 === 0) {
      // Her 8 ölçüde yeni yürüyüş ve yeni ezgi başlangıcı.
      m.progression =
        mood.progressions[Math.floor(Math.random() * mood.progressions.length)];
      m.melody = Math.floor(Math.random() * 5);
    }
    const degree = m.progression[m.bar % m.progression.length];
    const chord = chordOf(mood, degree);
    // Pad: akor, bütün ölçü boyunca.
    for (const note of chord)
      voice(ctx, m.out, midiHz(note), start, beat * 4.2, mood.pad, 0.05, 0.5);
    // Bas: 1. ve 3. vuruş (savaşta her vuruş).
    const bassNote = midiHz(degreeNote(mood, degree, 0));
    for (let b = 0; b < 4; b += mood.pulse ? 1 : 2)
      voice(
        ctx,
        m.out,
        bassNote,
        start + b * beat,
        beat * 0.9,
        mood.bass,
        0.09,
        0.02,
      );
    // Arpej (Dijital çağ): sekizliklerle akor notaları.
    if (mood.arp)
      for (let k = 0; k < 8; k += 1)
        voice(
          ctx,
          m.out,
          midiHz(chord[k % 3] + 12),
          start + k * beat * 0.5,
          beat * 0.4,
          "triangle",
          0.025,
          0.01,
        );
    // Ezgi: dizide küçük adımlarla gezer; ölçünün son vuruşu çoğunlukla sus.
    for (let b = 0; b < 4; b += 1) {
      if (Math.random() > mood.density || (b === 3 && Math.random() < 0.6))
        continue;
      const step = [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
      m.melody = Math.max(-2, Math.min(9, m.melody + step));
      const target =
        Math.random() < 0.35
          ? degree + 2 * Math.floor(Math.random() * 3)
          : null;
      const deg = target ?? degree + m.melody;
      voice(
        ctx,
        m.out,
        midiHz(degreeNote(mood, deg, 2)),
        start + b * beat,
        beat * (Math.random() < 0.3 ? 1.8 : 0.9),
        mood.lead,
        0.045,
        0.02,
      );
    }
    m.bar += 1;
    return beat * 4;
  }

  function startMusic() {
    if (!musicEnabled || music) return false;
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    try {
      music = createTrack(ctx, wantedMood);
      return true;
    } catch (error) {
      music = null;
      return false;
    }
  }

  function createTrack(ctx, moodId) {
    const mood = MOODS[moodId] ?? MOODS.sanayi;
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = moodId === "uzay" ? 1800 : 1400;
    filter.Q.value = 0.5;
    filter.connect(master);
    master.connect(ctx.destination);
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(mood.gain, ctx.currentTime + 2.5);
    const track = {
      mood: moodId,
      master,
      out: filter,
      bar: 0,
      melody: 0,
      progression: mood.progressions[0],
      nextTime: ctx.currentTime + 0.1,
      timer: null,
    };
    const tick = () => {
      if (!track.timer) return;
      while (track.nextTime < ctx.currentTime + 0.6)
        track.nextTime += scheduleBar(ctx, track, track.nextTime);
    };
    track.timer = global.setInterval(tick, 250);
    tick();
    return track;
  }

  function fadeOut(track) {
    if (!track) return;
    global.clearInterval(track.timer);
    track.timer = null;
    const ctx = ensureContext();
    try {
      const now = ctx ? ctx.currentTime : 0;
      const current = Math.max(0.0001, track.master.gain.value);
      track.master.gain.cancelScheduledValues(now);
      track.master.gain.setValueAtTime(current, now);
      track.master.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      global.setTimeout(() => {
        try {
          track.master.disconnect();
        } catch (error) {
          /* yoksay */
        }
      }, 6000);
    } catch (error) {
      /* yoksay */
    }
  }

  function stopMusic() {
    if (!music) return false;
    fadeOut(music);
    music = null;
    return true;
  }

  // Oyunun durumuna göre ruh hali: "sanayi" | "dijital" | "uzay" |
  // "savas" | "afet". Aynı ruh halinde bir şey değişmez.
  function setMusicMood(moodId) {
    if (!MOOD_IDS.includes(moodId)) return false;
    if (moodId === wantedMood && (!music || music.mood === moodId))
      return false;
    wantedMood = moodId;
    if (!music) return false;
    const ctx = ensureContext();
    if (!ctx) return false;
    fadeOut(music);
    try {
      music = createTrack(ctx, moodId);
    } catch (error) {
      music = null;
    }
    return true;
  }

  function musicMood() {
    return music?.mood ?? wantedMood;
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
    setMusicMood,
    musicMood,
    MOODS,
    MODES,
    chordOf,
    degreeNote,
    MUSIC_STORAGE_KEY,
  };
})(globalThis);
