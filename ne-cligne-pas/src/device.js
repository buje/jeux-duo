// Type d'appareil et textes qui en dépendent. Pur : les mesures de l'écran sont passées en paramètre.

// 'fold' : grand écran presque carré (Duo ouvert, autres pliables) ou téléphone signalé plié.
// 'phone', 'tablet' et 'desktop' : écran d'un seul tenant, aucun réglage d'inclinaison.
export function deviceOf({ w, h, sw = w, sh = h, touch = true, folded = false }) {
  if (folded) return 'fold';
  if (!touch) return 'desktop';
  // Un iPad est aussi presque carré : il est plus grand et jamais sous 4:3, contrairement aux pliables ouverts.
  const tablet = (a, b) => Math.min(a, b) >= 740 && Math.max(a, b) / Math.min(a, b) >= 1.32;
  if (tablet(sw, sh)) return 'tablet';
  const short = Math.min(w, h);
  if (short >= 520 && Math.max(w, h) / short < 1.6) return 'fold';
  return Math.min(sw, sh) >= 600 ? 'tablet' : 'phone';
}

const hand = (verb) => `${verb}, touche les symboles affichés en haut, dans l'ordre.`;
export const TEXTS = {
  fold: {
    how: `Pose le téléphone plié sur une table. ${hand('En bas')}`,
    name: 'le téléphone', here: 'Sur ce téléphone', camera: 'la caméra avant',
    train: 'Touche en bas le symbole orange', first: 'Touche d\'abord le symbole orange',
    noFace: 'Je ne vois pas ton visage. Mets-toi face à l\'écran du haut.',
    up: 'Ouvre un peu plus le téléphone', down: 'Referme un peu le téléphone',
    ok: 'Parfait, ne bouge plus le téléphone', far: 70,
  },
  phone: {
    how: `Tiens le téléphone droit, face à ton visage. ${hand('En bas')}`,
    name: 'le téléphone', here: 'Sur ce téléphone', camera: 'la caméra avant',
    train: 'Touche en bas le symbole orange', first: 'Touche d\'abord le symbole orange',
    noFace: 'Je ne vois pas ton visage. Tiens le téléphone face à toi.',
    up: 'Lève un peu le téléphone', down: 'Baisse un peu le téléphone',
    ok: 'Parfait, garde cette position', far: 70,
  },
  tablet: {
    how: `Cale la tablette debout, face à toi. ${hand('En bas')}`,
    name: 'la tablette', here: 'Sur cette tablette', camera: 'la caméra avant',
    train: 'Touche en bas le symbole orange', first: 'Touche d\'abord le symbole orange',
    noFace: 'Je ne vois pas ton visage. Mets-toi face à la tablette.',
    up: 'Lève un peu la tablette', down: 'Baisse un peu la tablette',
    ok: 'Parfait, ne bouge plus la tablette', far: 90,
  },
  desktop: {
    how: 'Mets-toi face à l\'écran. En bas, clique sur les symboles affichés en haut, dans l\'ordre.',
    name: 'l\'ordinateur', here: 'Sur cet ordinateur', camera: 'la webcam',
    train: 'Clique en bas sur le symbole orange', first: 'Clique d\'abord sur le symbole orange',
    noFace: 'Je ne vois pas ton visage. Mets-toi face à la webcam.',
    up: 'Oriente la webcam un peu plus haut', down: 'Oriente la webcam un peu plus bas',
    ok: 'Parfait, reste comme ça', far: 110,
  },
};

export function readDevice() {
  const mq = (q) => matchMedia(q).matches;
  return deviceOf({
    w: innerWidth, h: innerHeight, sw: screen.width, sh: screen.height,
    touch: navigator.maxTouchPoints > 0 && mq('(any-pointer: coarse)') && !mq('(hover: hover) and (pointer: fine)'),
    folded: navigator.devicePosture?.type === 'folded' || mq('(vertical-viewport-segments: 2)'),
  });
}
