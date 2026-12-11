// Lecture des grimaces depuis les scores de MediaPipe. Pur : ni DOM ni caméra.
import { GRIMACES, BY, GAME } from './config.js';

// s : scores bruts de MediaPipe par nom. roll : inclinaison de la tête en degrés.
export function measure(s, roll = 0) {
  const v = (k) => s[k] || 0;
  const avg = (a, b) => (v(a) + v(b)) / 2;
  return {
    sourire: avg('mouthSmileLeft', 'mouthSmileRight'),
    bouche: v('jawOpen'),
    bisou: v('mouthPucker'),
    sourcils: Math.max(v('browInnerUp'), avg('browOuterUpLeft', 'browOuterUpRight')),
    clin: Math.abs(v('eyeBlinkLeft') - v('eyeBlinkRight')),
    fache: avg('browDownLeft', 'browDownRight'),
    travers: Math.max(v('mouthLeft'), v('mouthRight')),
    roll,
  };
}

// Moyenne de plusieurs mesures : le visage détendu du joueur, qui sert de zéro.
export function neutralOf(list) {
  const out = {};
  for (const k of Object.keys(list[0])) out[k] = list.reduce((a, m) => a + m[k], 0) / list.length;
  return out;
}

// Score de chaque grimace de 0 à 1, par rapport au visage détendu.
export function scoresOf(m, neutral, c = GAME) {
  const out = {};
  for (const g of GRIMACES) {
    if (g.id === 'penche') out.penche = Math.min(1, Math.abs(m.roll - neutral.roll) / c.tilt);
    else out[g.id] = Math.max(0, (m[g.id] - neutral[g.id]) / Math.max(0.2, 1 - neutral[g.id]));
  }
  return out;
}

export function createReader() {
  return { hold: 0, wrong: 0, wrongId: null, armed: false, t: 0 };
}

// À chaque image pendant le tour du joueur. Renvoie { type: 'ok' }, { type: 'wrong', got } ou null.
// Une autre grimace ne compte comme erreur qu'après un passage par un visage sans grimace marquée :
// on ne punit ni la grimace précédente qui se défait ni celle qu'on imitait en regardant le lutin.
export function read(r, sc, dt, expected, c = GAME) {
  r.t += dt;
  if (sc[expected] > BY[expected].th) {
    r.hold += dt;
    r.wrong = 0;
    return r.hold >= c.hold ? { type: 'ok' } : null;
  }
  r.hold = 0;
  let worst = null;
  let most = 1;
  for (const g of GRIMACES) {
    const k = sc[g.id] / (g.th * c.strong);
    if (g.id !== expected && k > most) {
      worst = g.id;
      most = k;
    }
  }
  if (!worst) {
    r.armed = true;
    r.wrong = 0;
    r.wrongId = null;
  } else if (r.armed) {
    r.wrong = worst === r.wrongId ? r.wrong + dt : dt;
    r.wrongId = worst;
    if (r.wrong >= c.wrongHold) return { type: 'wrong', got: worst };
  }
  return r.t > c.limit ? { type: 'wrong', got: null } : null;
}
