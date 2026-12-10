// Détection des clignements et du regard détourné. Pur : ni DOM ni caméra.
//
// Un clignement est une impulsion : le score « œil fermé » monte puis redescend en moins de 0,6 s.
// Un seuil fixe ne suffit pas, car baisser les yeux vers la moitié du bas fait aussi monter le score.
// Dans ce cas il reste haut ou redescend lentement, alors qu'une paupière se rouvre d'un coup.
import { DETECT } from './config.js';

export function createDetector(cfg = DETECT) {
  return { cfg, t: null, base: null, pulse: null, yaw0: 0, away: false, lastFace: null, rise: cfg.rise, closedAt: 0.62, closed: false };
}

// À appeler quand le joueur est face à l'écran : la caméra n'est pas forcément au milieu.
export function setFront(d, yaw) {
  d.yaw0 = yaw;
}

// Règle la sensibilité sur les premiers clignements du joueur (événements 'blink').
export function calibrate(d, blinks) {
  const mid = (f) => blinks.map(f).sort((a, b) => a - b)[blinks.length >> 1];
  const base = mid((b) => b.base);
  const amp = mid((b) => b.peak) - base;
  d.rise = Math.max(0.14, Math.min(0.32, amp * 0.6));
  d.closedAt = base + amp * 0.85;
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
  if (d.closed && blink < d.closedAt) d.closed = false;

  if (d.base === null) d.base = blink;
  if (!d.pulse) {
    if (blink - d.base > d.rise) {
      d.pulse = { t0: t, peak: blink, base: d.base, high: t, gap: dt };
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
    d.closed = blink >= d.closedAt;
    events.push({ type: 'hold', t, level: blink });
  } else if (blink < p.peak - (p.peak - p.base) * c.reopen) {
    d.pulse = null;
    d.base = Math.min(blink, p.base + d.rise / 2);
    // À basse cadence, la chute ne peut pas être mesurée plus finement que deux images.
    const quick = t - p.high <= Math.max(c.fall, p.gap * 2.1);
    if (!quick) d.base = blink;
    events.push({ type: quick ? 'blink' : 'gaze', t, t0: p.t0, dur: t - p.t0, peak: p.peak, base: p.base });
  }
  return events;
}

// Angle gauche-droite de la tête, en degrés, depuis la matrice 4x4 (par colonnes) de MediaPipe.
export function yawOf(m) {
  return (Math.atan2(m[8], m[10]) * 180) / Math.PI;
}
