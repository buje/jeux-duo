// Détection des clignements et du regard détourné. Pur : ni DOM ni caméra.
//
// Un clignement est une impulsion : le score « œil fermé » monte puis redescend en moins de 0,6 s.
// Un seuil fixe ne suffit pas, car baisser les yeux vers la moitié du bas fait aussi monter le score.
// Dans ce cas il reste haut, et le niveau de référence s'y adapte.
import { DETECT } from './config.js';

export function createDetector(cfg = DETECT) {
  return { cfg, t: null, base: null, pulse: null, yaw0: 0, away: false, lastFace: null };
}

// À appeler quand le joueur est face à l'écran : la caméra n'est pas forcément au milieu.
export function setFront(d, yaw) {
  d.yaw0 = yaw;
}

// sample : { t, face, blink, yaw }. Renvoie la liste des événements de cette image.
export function step(d, { t, face, blink, yaw = 0 }) {
  const c = d.cfg;
  const events = [];
  const dt = d.t === null ? 0 : Math.max(0, t - d.t);
  d.t = t;

  if (!face) {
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
    d.pulse = null;
    d.base = null;
    return events;
  }

  if (d.base === null) d.base = blink;
  if (!d.pulse) {
    if (blink - d.base > c.rise) {
      d.pulse = { t0: t, peak: blink, base: d.base };
    } else {
      const tau = blink < d.base ? c.baseFall : c.baseTau;
      d.base += (blink - d.base) * (1 - Math.exp(-dt / tau));
    }
    return events;
  }

  const p = d.pulse;
  p.peak = Math.max(p.peak, blink);
  if (t - p.t0 > c.maxBlink) {
    d.pulse = null;
    d.base = blink;
    events.push({ type: 'hold', t, level: blink });
  } else if (blink < p.peak - (p.peak - p.base) * c.reopen) {
    d.pulse = null;
    d.base = Math.min(blink, p.base + c.rise / 2);
    events.push({ type: 'blink', t, t0: p.t0, dur: t - p.t0, peak: p.peak, base: p.base });
  }
  return events;
}

// Angle gauche-droite de la tête, en degrés, depuis la matrice 4x4 (par colonnes) de MediaPipe.
export function yawOf(m) {
  return (Math.atan2(m[8], m[10]) * 180) / Math.PI;
}
