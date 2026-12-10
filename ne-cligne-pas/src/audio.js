// Sons du jeu, synthétisés. Le silence fait le gros du travail.
import { ready, tone, noise, graph } from '../../shared/sound.js';

let hiss = null;
function whiteNoise(ctx) {
  if (hiss) return hiss;
  hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hiss;
}
function band(ctx, freq, q) {
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

// Fond sonore continu : un grondement et une respiration rauque qui se rapproche. level de 0 à 1.
let bed = null;
export function ambience(level) {
  const g = graph();
  if (!g) return;
  const { ctx, master } = g;
  if (!bed) {
    if (!level) return;
    const low = ctx.createGain();
    low.gain.value = 0;
    for (const f of [41, 43.3, 61.7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 150;
      o.connect(lp).connect(low);
      o.start();
    }
    const src = ctx.createBufferSource();
    src.buffer = whiteNoise(ctx);
    src.loop = true;
    const breath = ctx.createGain();
    breath.gain.value = 0;
    const throat = band(ctx, 620, 2.2);
    src.connect(throat).connect(breath);
    src.connect(band(ctx, 1750, 5)).connect(breath);
    src.start();
    low.connect(master);
    breath.connect(master);
    bed = { low, breath, throat };
  }
  const t = ctx.currentTime;
  bed.low.gain.setTargetAtTime(level * 0.2, t, 0.4);
  // Inspiration courte, silence, expiration longue. On ne l'entend que quand elle est proche.
  const c = (t % 3.4) / 3.4;
  const air = c < 0.28 ? Math.sin((c / 0.28) * Math.PI) * 0.6 : c > 0.38 && c < 0.88 ? Math.sin(((c - 0.38) / 0.5) * Math.PI) : 0;
  const rasp = 0.75 + 0.25 * Math.sin(t * 47) * Math.sin(t * 31);
  bed.breath.gain.setTargetAtTime(Math.max(0, level - 0.5) * 2 * air * rasp * 0.5, t, 0.03);
  bed.throat.frequency.setTargetAtTime(c < 0.33 ? 900 : 560, t, 0.08);
}

// Cri : voix instable passée dans des résonances de gorge, saturée, avec du souffle.
function scream({ ctx, master }) {
  const t = ctx.currentTime;
  const end = t + 1.55;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(1, t + 0.03);
  env.gain.setValueAtTime(1, t + 0.95);
  env.gain.exponentialRampToValueAtTime(0.001, end);
  const drive = ctx.createWaveShaper();
  drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 6));
  const sum = ctx.createGain();
  sum.gain.value = 0.9;
  const throat = [780, 1450, 2750, 3900].map((f, i) => {
    const b = band(ctx, f, 5);
    const g = ctx.createGain();
    g.gain.value = [1, 1.1, 0.9, 0.5][i];
    b.connect(g).connect(sum);
    return b;
  });
  for (const base of [612, 655, 931]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    const pitch = new Float32Array(90);
    for (let i = 0; i < 90; i++) {
      const k = i / 89;
      pitch[i] = base * (0.7 + 0.5 * Math.min(1, k * 7) - 0.25 * k * k) * (1 + (Math.random() - 0.5) * 0.16);
    }
    o.frequency.setValueCurveAtTime(pitch, t, 1.5);
    throat.forEach((b) => o.connect(b));
    o.start(t);
    o.stop(end);
  }
  const n = ctx.createBufferSource();
  n.buffer = whiteNoise(ctx);
  const ng = ctx.createGain();
  ng.gain.value = 0.7;
  n.connect(ng);
  throat.forEach((b) => ng.connect(b));
  n.start(t);
  n.stop(end);
  const level = ctx.createGain();
  level.gain.value = 0.6;
  sum.connect(drive).connect(env).connect(level).connect(master);
}

export function play(name, k = 0) {
  if (!ready()) return;
  switch (name) {
    case 'wake':
      tone({ freq: 196 - k * 24, dur: 1.4, type: 'sine', gain: 0.3 });
      tone({ freq: (196 - k * 24) * 1.06, dur: 1.4, type: 'sine', gain: 0.16 });
      return;
    case 'step': {
      // k : proximité de 0 à 1. Bois qui cède, puis deux notes trop proches.
      const g = 0.25 + k * 0.55;
      tone({ freq: 74, to: 38, dur: 0.4, type: 'sine', gain: g });
      noise({ freq: 260 + k * 200, q: 9, dur: 0.22, gain: g * 0.9 });
      tone({ freq: 523 + k * 260, dur: 0.9 + k * 0.5, type: 'triangle', gain: 0.03 + k * 0.1 });
      tone({ freq: 554 + k * 275, dur: 0.9 + k * 0.5, type: 'triangle', gain: 0.03 + k * 0.1 });
      return;
    }
    case 'heart':
      tone({ freq: 58, to: 40, dur: 0.16, gain: 0.25 + k * 0.4 });
      tone({ freq: 52, to: 36, dur: 0.18, gain: 0.18 + k * 0.3, delay: 0.2 });
      return;
    case 'right':
      tone({ freq: 392 * 2 ** (k / 6), dur: 0.16, type: 'triangle', gain: 0.22 });
      return;
    case 'wrong':
      tone({ freq: 130, to: 92, dur: 0.28, type: 'square', gain: 0.14 });
      return;
    case 'unlock':
      noise({ freq: 1900, q: 6, dur: 0.06, gain: 0.5 });
      noise({ freq: 900, q: 5, dur: 0.12, gain: 0.6, delay: 0.09 });
      return;
    case 'rest':
      [262, 330, 392].forEach((f, i) => tone({ freq: f, dur: 1.8, gain: 0.12, delay: i * 0.18 }));
      return;
    case 'startle':
      noise({ freq: 420, q: 0.8, dur: 0.28, gain: 0.9, pan: Math.random() * 1.6 - 0.8 });
      tone({ freq: 95, to: 45, dur: 0.35, type: 'triangle', gain: 0.6 });
      return;
    case 'tick':
      tone({ freq: 880 + k * 160, dur: 0.07, type: 'square', gain: 0.1 + k * 0.03 });
      return;
    case 'drift':
      noise({ freq: 520, q: 2, dur: 0.16, gain: 0.35 });
      noise({ freq: 380, q: 2, dur: 0.14, gain: 0.3, delay: 0.13 });
      return;
    case 'door':
      noise({ freq: 700, q: 4, dur: 0.2, gain: 0.6 });
      tone({ freq: 110, to: 70, dur: 0.6, type: 'triangle', gain: 0.4 });
      return;
    case 'squawk':
      tone({ freq: 420, to: 880, dur: 0.14, type: 'sawtooth', gain: 0.16 });
      tone({ freq: 900, to: 380, dur: 0.3, type: 'sawtooth', gain: 0.16, delay: 0.14 });
      return;
    case 'move':
      tone({ freq: [523, 659, 784, 1047][k % 4], dur: 0.2, type: 'square', gain: 0.1 });
      tone({ freq: 500, to: 900, dur: 0.1, type: 'sawtooth', gain: 0.09 });
      return;
    case 'note':
      tone({ freq: [392, 440, 523, 587, 659, 784, 880, 1047][k], dur: 0.3, type: 'triangle', gain: 0.25 });
      return;
    case 'yawn':
      tone({ freq: 300, to: 480, dur: 0.6, type: 'triangle', gain: 0.2 });
      tone({ freq: 480, to: 170, dur: 1.1, type: 'triangle', gain: 0.2, delay: 0.6 });
      return;
    case 'lullaby':
      [659, 587, 523, 392, 440, 523].forEach((f, i) => tone({ freq: f, dur: 1.1, gain: 0.14, delay: i * 0.55 }));
      [1.2, 3.4].forEach((d) => noise({ freq: 240, q: 3, dur: 0.3, gain: 0.5, delay: d }));
      return;
    case 'caught':
      scream(graph());
      noise({ freq: 300, q: 0.6, dur: 0.3, gain: 0.9 });
      tone({ freq: 88, to: 28, dur: 1.1, gain: 0.8 });
      return;
  }
}

// Musique de la fin cachée, calée sur le temps fort du jeu. beat : position en temps, null pour l'arrêter.
let lastHalf = -1;
export function music(beat) {
  if (beat === null) {
    lastHalf = -1;
    return;
  }
  const half = Math.floor(beat * 2);
  if (half === lastHalf || !ready()) return;
  lastHalf = half;
  const bar = [98, 98, 131, 147][Math.floor(half / 8) % 4];
  if (half % 2 === 0) tone({ freq: 130, to: 44, dur: 0.16, gain: 0.6 });
  else noise({ freq: 7000, q: 1.2, dur: 0.05, gain: 0.3 });
  if (half % 4 === 2) noise({ freq: 1700, q: 0.9, dur: 0.12, gain: 0.35 });
  tone({ freq: bar * (half % 2 ? 2 : 1), dur: 0.16, type: 'sawtooth', gain: 0.1 });
}
