// Fin cachée. Pur : ni DOM, ni caméra, ni rendu.
// Derrière la dernière porte dort un dodo. Cligner le fait danser, fermer les yeux l'endort.
import { PARTY } from './config.js';

export function createParty(cfg = PARTY) {
  return { cfg, phase: 'dark', t: 0, blinks: 0, pose: 0, shut: 0, sinceBlink: 9, beat: 0 };
}

const go = (p, phase) => {
  p.phase = phase;
  p.t = 0;
  return [{ type: phase }];
};

export function partyBlink(p) {
  if (p.phase !== 'dance' && p.phase !== 'meet') return [];
  const first = p.phase === 'meet';
  if (first && p.t < 1.2) return []; // le temps de le découvrir
  p.blinks++;
  p.sinceBlink = 0;
  p.pose = 1 + (p.blinks % 2);
  const events = first ? go(p, 'dance') : [];
  events.push({ type: 'move', n: p.blinks });
  if (p.blinks === p.cfg.guest) events.push({ type: 'guest' });
  if (p.blinks >= p.cfg.blinks) events.push(...go(p, 'tired'));
  return events;
}

// closed : le joueur garde les yeux fermés.
export function partyUpdate(p, dt, closed) {
  p.t += dt;
  p.sinceBlink += dt;
  if (p.phase === 'dark' && p.t > 2.6) return go(p, 'meet');
  if (p.phase === 'dance') p.beat += (dt * p.cfg.bpm) / 60;
  if (p.phase === 'tired') {
    p.pose = 0;
    p.shut = closed ? p.shut + dt : 0;
    if (p.shut >= p.cfg.sleep) {
      p.pose = 3;
      return go(p, 'asleep');
    }
  }
  if (p.phase === 'asleep' && p.t > 6.5) return go(p, 'end');
  return [];
}
