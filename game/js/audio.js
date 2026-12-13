// audio.js — WebAudio-synthesised sound: no audio files, no network.
// Every effect is oscillators + filtered noise shaped by envelopes.

import { save, persistSave } from './state.js';

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = save.muted ? 0 : 0.5;
  // A gentle feedback delay gives the little synth a hall to ring in.
  const delay = ctx.createDelay(0.6);
  delay.delayTime.value = 0.16;
  const fb = ctx.createGain(); fb.gain.value = 0.22;
  const wet = ctx.createGain(); wet.gain.value = 0.18;
  master.connect(ctx.destination);
  master.connect(delay); delay.connect(fb); fb.connect(delay);
  delay.connect(wet); wet.connect(ctx.destination);
  return ctx;
}

export function toggleMute() {
  save.muted = !save.muted;
  persistSave();
  if (master) master.gain.value = save.muted ? 0 : 0.5;
  return save.muted;
}
export function isMuted() { return !!save.muted; }

function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ensureAudio() || save.muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { vol = 0.2, freq = 1200, q = 0.8, delay = 0, type = 'bandpass' } = {}) {
  if (!ensureAudio() || save.muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.09, { type: 'triangle', vol: 0.12 }); tone(990, 0.07, { type: 'sine', vol: 0.06, delay: 0.03 }); },
  move() { noise(0.16, { vol: 0.10, freq: 500, type: 'lowpass' }); },
  step() { noise(0.05, { vol: 0.05, freq: 380, type: 'lowpass' }); },
  confirm() { tone(523, 0.1, { type: 'triangle', vol: 0.14 }); tone(784, 0.14, { type: 'triangle', vol: 0.14, delay: 0.07 }); },
  cancel() { tone(392, 0.1, { type: 'triangle', vol: 0.1, slide: -120 }); },
  bow() { noise(0.2, { vol: 0.14, freq: 2400, q: 2 }); tone(1180, 0.16, { type: 'sine', vol: 0.05, slide: -500 }); },
  fire() { noise(0.35, { vol: 0.2, freq: 700, type: 'lowpass' }); tone(160, 0.3, { type: 'sawtooth', vol: 0.07, slide: -70 }); },
  swing() { noise(0.14, { vol: 0.13, freq: 1600, q: 1.4 }); },
  hit() { noise(0.12, { vol: 0.22, freq: 900 }); tone(140, 0.14, { type: 'square', vol: 0.1, slide: -60 }); },
  crit() {
    noise(0.22, { vol: 0.26, freq: 2000, q: 1 });
    tone(1568, 0.24, { type: 'triangle', vol: 0.16 });
    tone(2093, 0.3, { type: 'sine', vol: 0.1, delay: 0.05 });
  },
  miss() { noise(0.16, { vol: 0.1, freq: 2800, q: 2.5 }); },
  heal() {
    [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', vol: 0.11, delay: i * 0.07 }));
  },
  shield() { tone(880, 0.25, { type: 'triangle', vol: 0.1 }); tone(1320, 0.3, { type: 'sine', vol: 0.07, delay: 0.06 }); },
  death() { tone(220, 0.5, { type: 'sawtooth', vol: 0.12, slide: -150 }); noise(0.4, { vol: 0.14, freq: 400, type: 'lowpass' }); },
  banner() { tone(196, 0.35, { type: 'triangle', vol: 0.16 }); tone(294, 0.4, { type: 'triangle', vol: 0.12, delay: 0.1 }); },
  victory() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      tone(f, 0.34, { type: 'triangle', vol: 0.16, delay: i * 0.13 }));
    noise(0.8, { vol: 0.05, freq: 6000, type: 'highpass', delay: 0.2 });
  },
  defeat() {
    [392, 370, 349, 311].forEach((f, i) =>
      tone(f, 0.45, { type: 'triangle', vol: 0.15, delay: i * 0.2 }));
  },
  upgrade() {
    [440, 554, 659, 880].forEach((f, i) =>
      tone(f, 0.28, { type: 'sine', vol: 0.13, delay: i * 0.08 }));
  },
  gate() { tone(1047, 0.4, { type: 'sine', vol: 0.14 }); tone(1568, 0.5, { type: 'sine', vol: 0.1, delay: 0.1 }); },
};
