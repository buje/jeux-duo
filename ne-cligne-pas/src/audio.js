// Sons du jeu, synthétisés. Le silence fait le gros du travail.
import { ready, tone, noise } from '../../shared/sound.js';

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
    case 'caught':
      [311, 330, 466, 494, 699].forEach((f) => tone({ freq: f, to: f * 1.12, dur: 1.1, type: 'sawtooth', gain: 0.13 }));
      noise({ freq: 1400, q: 0.7, dur: 0.3, gain: 0.8 });
      tone({ freq: 70, to: 30, dur: 1, gain: 0.8 });
      return;
  }
}
