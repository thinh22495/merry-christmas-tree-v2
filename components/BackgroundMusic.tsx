import React, { useState, useEffect, useRef, useCallback } from 'react';

const STORAGE_KEY = 'lan-xmas-music';
const BEAT = 0.48; // ~125 bpm
const LOOP_BEATS = 68;
const LOOP_SECONDS = LOOP_BEATS * BEAT;
const SCHEDULE_INTERVAL_MS = 400;
const SCHEDULE_LOOKAHEAD = 0.8;

/** Optional user-supplied track; checked before falling back to the built-in music-box carol. */
const MUSIC_CANDIDATES = ['/music/song.mp3', '/music/song.m4a', '/music/song.ogg'];

type MelodyNote = [beat: number, midi: number, beats: number];

// MIDI note numbers used by the arrangement (C major).
const C4 = 60;
const D4 = 62;
const E4 = 64;
const F4 = 65;
const G4 = 67;
const A4 = 69;
const B4 = 71;
const C5 = 72;
const E5 = 76;
const G5 = 79;

/**
 * "Jingle Bells" — chorus (public domain), 16 bars plus a little music-box tag.
 * Each entry is [start beat, midi note, length in beats].
 */
const MELODY: MelodyNote[] = [
  // Bars 1-4: Jingle bells, jingle bells, jingle all the way
  [0, E4, 1], [1, E4, 1], [2, E4, 2],
  [4, E4, 1], [5, E4, 1], [6, E4, 2],
  [8, E4, 1], [9, G4, 1], [10, C4, 1], [11, D4, 1],
  [12, E4, 3.5],
  // Bars 5-8: Oh what fun it is to ride in a one-horse open sleigh
  [16, F4, 1], [17, F4, 1], [18, F4, 1], [19, F4, 1],
  [20, F4, 1], [21, E4, 1], [22, E4, 1], [23, E4, 1],
  [24, E4, 1], [25, D4, 1], [26, D4, 1], [27, E4, 1],
  [28, D4, 1], [29, G4, 1], [30, G4, 0.6],
  // Bars 9-12: repeat
  [32, E4, 1], [33, E4, 1], [34, E4, 2],
  [36, E4, 1], [37, E4, 1], [38, E4, 2],
  [40, E4, 1], [41, G4, 1], [42, C4, 1], [43, D4, 1],
  [44, E4, 3.5],
  // Bars 13-16: Oh what fun it is to ride in a one-horse open sleigh
  [48, F4, 1], [49, F4, 1], [50, F4, 1], [51, F4, 1],
  [52, F4, 1], [53, E4, 1], [54, E4, 1], [55, E4, 1],
  [56, G4, 1], [57, G4, 1], [58, F4, 1], [59, D4, 1],
  [60, C4, 3.5],
  // Bar 17: shimmering music-box tag
  [64, C4, 0.5], [64.5, E4, 0.5], [65, G4, 0.5], [65.5, C5, 0.5],
  [66, E5, 0.5], [66.5, G5, 0.5], [67, C5, 1.5],
];

interface Chord {
  bass: number;
  tones: number[];
}

const CHORD_C: Chord = { bass: 48, tones: [C4, E4, G4] };
const CHORD_F: Chord = { bass: 53, tones: [A4 - 12, C4, F4] };
const CHORD_G: Chord = { bass: 43, tones: [B4 - 12, D4, G4] };

const BAR_CHORDS: Chord[] = [
  CHORD_C, CHORD_C, CHORD_C, CHORD_C,
  CHORD_F, CHORD_F, CHORD_C, CHORD_G,
  CHORD_C, CHORD_C, CHORD_C, CHORD_C,
  CHORD_F, CHORD_F, CHORD_G, CHORD_C,
];

const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

interface SynthEngine {
  ctx: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  nextLoopStart: number;
  timer: number;
}

const createNoiseBuffer = (ctx: AudioContext) => {
  const length = Math.floor(ctx.sampleRate * 0.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
};

/** Music-box bell: a clear sine fundamental plus two quick metallic partials. */
const playBell = (
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  ring: number,
  gain: number
) => {
  const partials: [number, number, number][] = [
    [1, 1, 1],
    [2, 0.32, 0.55],
    [3.01, 0.12, 0.36],
  ];
  for (const [mult, amp, ringScale] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    const env = ctx.createGain();
    const peak = gain * amp;
    const end = start + ring * ringScale;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(env).connect(dest);
    osc.start(start);
    osc.stop(end + 0.05);
  }
};

/** Warm sustained pad voice for the chord bed. */
const playPad = (
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gain: number
) => {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(gain, start + 0.35);
  env.gain.setValueAtTime(gain, start + duration - 0.5);
  env.gain.linearRampToValueAtTime(0.0001, start + duration + 0.35);
  osc.connect(env).connect(dest);
  osc.start(start);
  osc.stop(start + duration + 0.4);
};

/** Soft bass note on the bar root. */
const playBass = (
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number
) => {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(0.18, start + 0.05);
  env.gain.setValueAtTime(0.14, start + duration - 0.4);
  env.gain.linearRampToValueAtTime(0.0001, start + duration + 0.25);
  osc.connect(env).connect(dest);
  osc.start(start);
  osc.stop(start + duration + 0.3);
};

/** Sleigh-bell "ch" — filtered noise burst. */
const playSleigh = (
  ctx: AudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  start: number,
  gain: number
) => {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 5200;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), start + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
  src.connect(highpass).connect(env).connect(dest);
  src.start(start);
  src.stop(start + 0.18);
};

const scheduleLoop = (engine: SynthEngine, loopStart: number) => {
  const { ctx, master, noise } = engine;

  for (const [beat, midi, beats] of MELODY) {
    const start = loopStart + beat * BEAT;
    const ring = Math.min(2.1, beats * BEAT + 0.85);
    playBell(ctx, master, midiToFreq(midi), start, ring, 0.3);
  }

  for (let bar = 0; bar < BAR_CHORDS.length; bar++) {
    const chord = BAR_CHORDS[bar];
    const barStart = loopStart + bar * 4 * BEAT;
    const barLength = 4 * BEAT;

    for (const tone of chord.tones) {
      playPad(ctx, master, midiToFreq(tone), barStart, barLength, 0.034);
    }
    playBass(ctx, master, midiToFreq(chord.bass), barStart, barLength);

    // The sleigh bells carry the chorus sections and sit back a little in the verses.
    const energy =
      (bar >= 4 && bar < 8) || bar >= 12 ? 0.9 : bar >= 8 ? 0.68 : 0.5;
    const hits: [number, number][] = [
      [1, 0.036],
      [2, 0.026],
      [3, 0.042],
      [3.5, 0.024],
    ];
    for (const [offset, baseGain] of hits) {
      playSleigh(ctx, master, noise, barStart + offset * BEAT, baseGain * energy);
    }
  }

  // Closing shimmer of the tag bar.
  const tagStart = loopStart + 64 * BEAT;
  playSleigh(ctx, master, noise, tagStart + BEAT * 0.5, 0.03);
  playSleigh(ctx, master, noise, tagStart + BEAT * 1.5, 0.03);
};

const createSynthEngine = (ctx: AudioContext): SynthEngine => {
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.72, now + 1.4);

  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 7600;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 24;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.006;
  compressor.release.value = 0.25;

  master.connect(tone).connect(compressor).connect(ctx.destination);

  // Lightweight echo "hall" so the bells glow without an impulse-response asset.
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.27;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.3;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 2600;
  const wet = ctx.createGain();
  wet.gain.value = 0.16;
  tone.connect(delay);
  delay.connect(damp);
  damp.connect(feedback);
  feedback.connect(delay);
  damp.connect(wet);
  wet.connect(compressor);

  const engine: SynthEngine = {
    ctx,
    master,
    noise: createNoiseBuffer(ctx),
    nextLoopStart: now + 0.25,
    timer: 0,
  };

  const tick = () => {
    if (ctx.state !== 'running') return;
    while (engine.nextLoopStart - ctx.currentTime < SCHEDULE_LOOKAHEAD) {
      scheduleLoop(engine, engine.nextLoopStart);
      engine.nextLoopStart += LOOP_SECONDS;
    }
  };

  tick();
  engine.timer = window.setInterval(tick, SCHEDULE_INTERVAL_MS);
  return engine;
};

export const BackgroundMusic: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [isPlaying, setIsPlaying] = useState(false);

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const playingRef = useRef(false);
  const startingRef = useRef(false);
  const synthRef = useRef<SynthEngine | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const gestureHandlerRef = useRef<(() => void) | null>(null);
  const gesturePendingRef = useRef(false);
  const startRef = useRef<(fromGesture: boolean) => void>(() => {});

  const unbindGesture = useCallback(() => {
    const handler = gestureHandlerRef.current;
    if (!handler) return;
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('keydown', handler);
    window.removeEventListener('touchstart', handler);
    gestureHandlerRef.current = null;
  }, []);

  const bindGesture = useCallback(() => {
    if (gestureHandlerRef.current) return;
    const handler = () => {
      if (!enabledRef.current || playingRef.current) return;
      // A click that lands while the first (blocked) attempt is still winding down must not be lost.
      if (startingRef.current) {
        gesturePendingRef.current = true;
        return;
      }
      startRef.current(true);
    };
    gestureHandlerRef.current = handler;
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler);
    window.addEventListener('touchstart', handler, { passive: true });
  }, []);

  const tryStart = useCallback(
    async (fromGesture: boolean) => {
      if (!enabledRef.current || playingRef.current || startingRef.current) return;
      startingRef.current = true;
      try {
        // 1. A real track in /music takes priority when present.
        const url = audioUrlRef.current;
        if (url) {
          let el = audioElRef.current;
          if (!el) {
            el = new Audio(url);
            el.loop = true;
            el.preload = 'auto';
            el.volume = 0.55;
            audioElRef.current = el;
          }
          await el.play();
          if (!enabledRef.current) {
            el.pause();
            return;
          }
          playingRef.current = true;
          setIsPlaying(true);
          unbindGesture();
          return;
        }

        // 2. Built-in music-box carol synthesised with Web Audio (no audio files needed).
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;

        const ctx = new AudioCtor();
        if (ctx.state !== 'running') {
          // Browsers only allow audible output after a user gesture; give resume() a moment.
          void ctx.resume().catch(() => {});
          await new Promise((resolve) => window.setTimeout(resolve, fromGesture ? 40 : 150));
        }
        if (ctx.state !== 'running' || !enabledRef.current) {
          void ctx.close().catch(() => {});
          return;
        }

        const engine = createSynthEngine(ctx);
        synthRef.current = engine;
        playingRef.current = true;
        setIsPlaying(true);
        unbindGesture();
      } catch {
        // Autoplay still blocked or the audio file failed — the next user gesture retries.
      } finally {
        startingRef.current = false;
        if (gesturePendingRef.current) {
          gesturePendingRef.current = false;
          if (enabledRef.current && !playingRef.current) {
            window.setTimeout(() => {
              if (enabledRef.current && !playingRef.current && !startingRef.current) {
                startRef.current(true);
              }
            }, 0);
          }
        }
      }
    },
    [unbindGesture]
  );
  startRef.current = tryStart;

  const stopAudio = useCallback(() => {
    playingRef.current = false;
    setIsPlaying(false);

    const synth = synthRef.current;
    synthRef.current = null;
    if (synth) {
      window.clearInterval(synth.timer);
      const { ctx, master } = synth;
      const t = ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
        master.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      } catch {
        // Ignore if the context was already closing.
      }
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 300);
    }

    const el = audioElRef.current;
    if (el) el.pause();
  }, []);

  const persistEnabled = (value: boolean) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
    } catch {
      // Storage can be unavailable in private mode; the toggle still works for this visit.
    }
  };

  // On first visit: look for an optional track, then try to start (or arm the first-gesture hook).
  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      for (const candidate of MUSIC_CANDIDATES) {
        try {
          const res = await fetch(candidate, { method: 'HEAD' });
          const type = res.headers.get('content-type') || '';
          if (res.ok && type.startsWith('audio/')) {
            if (!cancelled) audioUrlRef.current = candidate;
            break;
          }
        } catch {
          // Not present — try the next candidate.
        }
      }
      if (cancelled || !enabledRef.current) return;
      bindGesture();
      startRef.current(false);
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, [bindGesture]);

  // Pause when the tab is hidden so the music never runs in the background.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        void synthRef.current?.ctx.suspend().catch(() => {});
        audioElRef.current?.pause();
      } else if (enabledRef.current && playingRef.current) {
        const synth = synthRef.current;
        if (synth) void synth.ctx.resume().catch(() => {});
        else if (audioElRef.current) void audioElRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      unbindGesture();
      const synth = synthRef.current;
      if (synth) {
        window.clearInterval(synth.timer);
        void synth.ctx.close().catch(() => {});
        synthRef.current = null;
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
    };
  }, [unbindGesture]);

  const handleToggle = useCallback(() => {
    if (enabledRef.current && playingRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      persistEnabled(false);
      gesturePendingRef.current = false;
      unbindGesture();
      stopAudio();
      return;
    }
    enabledRef.current = true;
    setEnabled(true);
    persistEnabled(true);
    gesturePendingRef.current = false;
    void tryStart(true);
  }, [stopAudio, tryStart, unbindGesture]);

  const label = isPlaying ? 'Tắt nhạc nền' : 'Bật nhạc nền';

  return (
    <button
      type="button"
      className={`music-toggle ${isPlaying ? 'is-playing' : ''} ${enabled ? '' : 'is-muted'}`}
      onClick={handleToggle}
      aria-label={label}
      aria-pressed={isPlaying}
      title={label}
    >
      {isPlaying ? (
        <span className="music-toggle__eq" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : (
        <svg className="music-toggle__icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9 17.5V6.2l10-2.2v11.3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="6.4" cy="17.6" r="2.6" fill="currentColor" />
          <circle cx="16.4" cy="15.4" r="2.6" fill="currentColor" />
          {!enabled && (
            <path d="M3.5 3.5l17 17" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          )}
        </svg>
      )}
    </button>
  );
};
