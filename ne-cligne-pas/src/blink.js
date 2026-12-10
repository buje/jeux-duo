// Détection des clignements et du regard détourné. Pur : ni DOM ni caméra.
//
// Un clignement est une impulsion : le score « œil fermé » monte puis redescend en moins de 0,6 s.
// Un seuil fixe ne suffit pas, car baisser les yeux vers la moitié du bas fait aussi monter le score.
// Dans ce cas il reste haut ou redescend lentement, alors qu'une paupière se rouvre d'un coup.
import { DETECT } from './config.js';

export function createDetector(cfg = DETECT) {
  return { cfg, t: null, base: null, pulse: null, yaw0: 0, away: false, lastFace: null, shut: cfg.shut, shut0: cfg.shut, tuned: false, closed: false };
}

// À appeler quand le joueur est face à l'écran : la caméra n'est pas forcément au milieu.
export function setFront(d, yaw) {
  d.yaw0 = yaw;
}

// Règle la sensibilité sur les premiers clignements du joueur (événements 'blink').
export function calibrate(d, blinks) {
  const mid = (f) => blinks.map(f).sort((a, b) => a - b)[blinks.length >> 1];
  d.shut = Math.max(0.3, Math.min(0.95, mid((b) => b.peak)));
  d.shut0 = d.shut;
  d.tuned = true;
}

// sample : { t, face, blink, yaw }. Renvoie la liste des événements de cette image.
export function step(d, { t, face, blink, yaw = 0 }) {
  const c = d.cfg;
  const events = [];
  const dt = d.t === null ? 0 : Math.max(0, t - d.t);
  d.t = t;

  if (!face) {
    d.closed = false;
    d.pulse = null;
    d.base = null;
    if (d.lastFace === null) d.lastFace = t;
    if (!d.away && t - d.lastFace > c.lost) {
      d.away = true;
      events.push({ type: 'away', t, why: 'visage perdu' });
    }
    return events;
  }
  d.lastFace = t;

  const turn = Math.abs(yaw - d.yaw0);
  if (!d.away && turn > c.awayYaw) {
    d.away = true;
    events.push({ type: 'away', t, why: 'tête tournée' });
  } else if (d.away && turn < c.backYaw) {
    d.away = false;
    events.push({ type: 'back', t });
  }
  // De profil, un des deux yeux est mal vu : le score ne veut plus rien dire.
  if (d.away) {
    d.closed = false;
    d.pulse = null;
    d.base = null;
    return events;
  }

  // Yeux gardés fermés : signalé tant que le score reste au niveau d'un œil fermé.
  if (d.closed && blink < d.shut - 0.07) d.closed = false;

  if (d.base === null) d.base = blink;
  if (!d.pulse) {
    const room = Math.max(0, d.shut - d.base);
    // Avant réglage, on ne connaît pas le niveau fermé de ce joueur : seuil plus bas.
    if (blink - d.base > Math.max(c.minRise, d.tuned ? room * c.rise : Math.max(0.16, room * 0.35))) {
      d.pulse = { t0: t, peak: blink, base: d.base, room, high: t, gap: dt };
    } else {
      const tau = blink < d.base ? c.baseFall : c.baseTau;
      d.base += (blink - d.base) * (1 - Math.exp(-dt / tau));
    }
    return events;
  }

  const p = d.pulse;
  p.peak = Math.max(p.peak, blink);
  p.gap = Math.max(p.gap, dt);
  if (blink >= p.peak - (p.peak - p.base) * 0.2) p.high = t;
  if (t - p.t0 > c.maxBlink) {
    d.pulse = null;
    d.base = blink;
    d.closed = blink >= d.shut - 0.035;
    events.push({ type: 'hold', t, level: blink });
  } else if (blink < p.peak - (p.peak - p.base) * c.reopen) {
    d.pulse = null;
    d.base = Math.min(blink, p.base + (p.peak - p.base) * 0.3);
    // À basse cadence, la chute ne peut pas être mesurée plus finement que deux images.
    const quick = t - p.high <= Math.max(c.fall, p.gap * 2.1);
    const deep = !d.tuned ? p.peak - p.base >= p.room * 0.45 : p.high - p.t0 < c.brief ? p.peak - p.base >= p.room * c.depth : p.peak >= d.shut - c.margin;
    if (!quick) d.base = blink;
    // Le niveau fermé suit lentement le joueur (fatigue, lumière, posture).
    if (quick && deep) d.shut = Math.max(d.shut0 - 0.04, Math.min(d.shut0 + 0.08, d.shut + (p.peak - d.shut) * 0.12));
    events.push({ type: quick && deep ? 'blink' : 'gaze', t, t0: p.t0, dur: t - p.t0, peak: p.peak, base: p.base });
  }
  return events;
}

// Angle gauche-droite de la tête, en degrés, depuis la matrice 4x4 (par colonnes) de MediaPipe.
export function yawOf(m) {
  return (Math.atan2(m[8], m[10]) * 180) / Math.PI;
}
