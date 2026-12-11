// Sons du jeu, synthétisés. Chaque grimace a sa note, comme les touches d'un Simon.
import { tone, noise, ready } from '../../shared/sound.js';

const bell = (freq, delay = 0, gain = 0.3) => {
  tone({ freq, dur: 0.5, type: 'triangle', gain, delay });
  tone({ freq: freq * 2.01, dur: 0.22, type: 'sine', gain: gain * 0.45, delay });
};

export function play(name, a) {
  if (!ready()) return;
  switch (name) {
    case 'note':
      bell(a);
      break;
    case 'ok':
      bell(a, 0, 0.34);
      noise({ freq: 5200, q: 0.8, dur: 0.06, gain: 0.22 });
      break;
    case 'turn':
      tone({ freq: 880, dur: 0.09, type: 'sine', gain: 0.25 });
      tone({ freq: 1175, dur: 0.14, type: 'sine', gain: 0.25, delay: 0.1 });
      break;
    case 'done':
      [659, 784, 988, 1319].forEach((f, i) => bell(f, i * 0.09, 0.26));
      break;
    case 'wrong':
      tone({ freq: 220, to: 117, dur: 0.5, type: 'sawtooth', gain: 0.22 });
      break;
    case 'over':
      [784, 659, 523, 392].forEach((f, i) => bell(f, i * 0.16, 0.26));
      break;
  }
}
