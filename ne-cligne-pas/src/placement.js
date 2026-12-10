// Aide au placement du téléphone : angle du pli et position du visage. Les calculs sont purs.
import { PLACE } from './config.js';

// Ouverture du pli en degrés, si le capteur est dans la moitié debout et l'autre moitié posée à plat.
// Écran vertical : 90. Écran à plat : 180. Renvoie null si la mesure est inutilisable.
export function openingAngle(g) {
  if (!g || g.z == null) return null;
  const n = Math.hypot(g.x, g.y, g.z);
  if (n < 7 || n > 13) return null; // téléphone secoué
  return 90 + (Math.asin(Math.min(1, Math.abs(g.z) / n)) * 180) / Math.PI;
}

// head : { x, y, z } en cm vu de la caméra, ou null. angle : degrés ou null.
// Renvoie une seule consigne à la fois, la plus utile.
export function advise(head, angle, c = PLACE) {
  // Un capteur à plat est dans la moitié posée : il ne dit rien du pli.
  const known = angle !== null && angle < c.flat;
  if (!head) return { ok: false, known, text: 'Je ne vois pas ton visage. Mets-toi face à l\'écran du haut.' };
  const up = head.y / head.z;
  if (up > c.high) return { ok: false, known, text: 'Ouvre un peu plus le téléphone' };
  if (up < c.low) return { ok: false, known, text: 'Referme un peu le téléphone' };
  if (head.z < c.near) return { ok: false, known, text: 'Recule un peu' };
  if (head.z > c.far) return { ok: false, known, text: 'Rapproche-toi un peu' };
  if (Math.abs(head.x) / head.z > c.side) return { ok: false, known, text: 'Mets-toi bien en face' };
  if (known && angle > c.ideal[1] + c.slack) return { ok: false, known, text: 'Referme un peu le téléphone' };
  if (known && angle < c.ideal[0] - c.slack) return { ok: false, known, text: 'Ouvre un peu plus le téléphone' };
  return { ok: true, known, text: 'Parfait, ne bouge plus le téléphone' };
}

let angle = null;
let on = false;
export const currentAngle = () => angle;

// À appeler pendant un geste du joueur. Sans capteur ou sans autorisation, le placement se fait au visage seul.
export async function startMotion() {
  if (on || typeof DeviceMotionEvent === 'undefined') return;
  try {
    if (DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission()) !== 'granted') return;
  } catch {
    return;
  }
  on = true;
  addEventListener('devicemotion', (e) => {
    const a = openingAngle(e.accelerationIncludingGravity);
    if (a !== null) angle = angle === null ? a : angle + (a - angle) * 0.12;
  });
}

// Téléphone vu de côté : la moitié posée, la zone idéale et la moitié debout à son angle.
export function drawSide(svg, a, known) {
  const P = (deg, r) => `${(120 + r * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(112 - r * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;
  const [i0, i1] = PLACE.ideal;
  const good = !known || (a >= i0 - PLACE.slack && a <= i1 + PLACE.slack);
  svg.innerHTML = `<path d="M120 112 L${P(i0, 100)} A100 100 0 0 0 ${P(i1, 100)} Z" fill="#80ffb8" opacity=".24"/>
    <path d="M222 112 H120 L${P(known ? a : (i0 + i1) / 2, 92)}" fill="none" stroke="${good ? '#80ffb8' : '#ffb45e'}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M10 120 H240" stroke="#efe4cf" stroke-opacity=".35" stroke-width="2"/>`;
}
