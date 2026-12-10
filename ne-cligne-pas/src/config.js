// Réglages de la détection et du test. Temps en secondes, angles en degrés, scores de 0 à 1.
export const DETECT = {
  shut: 0.67, // score d'un œil fermé, réglé ensuite sur le joueur
  // La course de la paupière est ce qui sépare le niveau actuel de l'œil fermé. Elle rétrécit quand le regard baisse.
  rise: 0.5, // part de la course pour suspecter un clignement
  // Pour confirmer, le score doit arriver à moins de margin du niveau d'un œil fermé. Un coup d'œil du code vers les
  // touches, ou d'une rangée à l'autre, s'arrête avant. Regard très bas, la marge suit la course restante (slack).
  margin: 0.052,
  slack: 0.42,
  minRise: 0.05, // plancher, au-dessus du tremblement du score
  reopen: 0.5, // part de la hausse à reperdre pour considérer l'œil rouvert
  fall: 0.13, // durée maximale de la réouverture (0,07 s mesurée sur le Duo, 0,25 s quand le regard descend)
  maxBlink: 0.6, // au-delà, ce n'est pas un clignement (regard baissé ou yeux fermés)
  baseTau: 0.4, // vitesse d'adaptation du niveau « yeux ouverts »
  baseFall: 0.08, // adaptation plus rapide quand le score descend
  awayYaw: 25, // tête tournée
  backYaw: 15, // tête revenue (plus bas que awayYaw pour éviter les allers-retours)
  lost: 0.35, // visage perdu depuis ce temps : le joueur ne regarde plus
};

export const PROTOCOL = {
  open: 8,
  blinks: 10,
  blinkGap: [1.5, 2.3],
  hitWindow: 1.3, // délai maximal entre le bip et le clignement détecté
  taps: 12,
  turns: 3,
  turnTime: 2.2,
};

// Placement du téléphone. Angles en degrés, distances en cm, high/low/side en proportion de la distance.
export const PLACE = { ideal: [100, 125], slack: 6, flat: 168, high: 0.34, low: -0.34, side: 0.4, near: 22, far: 70 };

export const GAME = {
  slide: 0.32, // temps pendant lequel les touches glissent et ne répondent pas
  steps: 8, // positions de la Veilleuse, la dernière est la prise
  wakeBlinks: 3, // clignements pour lancer la partie, qui servent aussi à régler la détection
  // Les 8 portes du jeu. locks : verrous, len : symboles par code, rest : repos après la porte (0 : aucun droit de
  // cligner), retreat : pas rendus, shuffle : les touches bougent après chaque symbole, startle : bruits soudains.
  // drift : les touches changent de place toutes seules, au hasard dans cet intervalle. swaps : nombre d'échanges (0 : toutes).
  doors: [
    { locks: 2, len: 3, rest: 4, retreat: 3 },
    { locks: 2, len: 4, rest: 3, retreat: 2 },
    { locks: 3, len: 4, rest: 2, retreat: 2, startle: true },
    { locks: 3, len: 5, rest: 0, retreat: 2, startle: true, drift: [5, 8], swaps: 2 },
    { locks: 3, len: 6, rest: 0, retreat: 1, startle: true, shuffle: true, drift: [4, 7], swaps: 3 },
    { locks: 3, len: 7, rest: 0, retreat: 1, startle: true, shuffle: true, drift: [3.5, 6], swaps: 0 },
    { locks: 4, len: 7, rest: 0, retreat: 1, startle: true, shuffle: true, drift: [3, 5], swaps: 0 },
    { locks: 4, len: 8, rest: 0, retreat: 0, startle: true, shuffle: true, drift: [2.4, 4.2], swaps: 0 },
  ],
  // Chrono de chaque verrou : base + symboles restants x allure. L'allure se resserre à chaque verrou, de la première
  // valeur à la dernière. lead : temps en plus au premier verrou d'une porte.
  // ease : temps multiplié sur les premières portes, pour prendre le jeu en main. Temps écoulé : un pas, puis ça repart.
  clock: { base: 0.9, pace: [1.5, 0.62], lead: 0.8, ease: [1.9, 1.45, 1.2] },
  // Points, tous multipliés par le numéro de la porte sauf win et spare.
  points: { symbol: 10, lock: 50, door: 200, speed: 20, win: 5000, spare: 500 },
  startleGap: [6, 13],
  cooldown: 0.25, // temps minimal entre deux pas
  awayEvery: 0.55, // un pas à ce rythme quand on ne regarde pas
};

// Fin cachée : clignements pour danser, puis temps les yeux fermés.
export const PARTY = { blinks: 16, guest: 5, sleep: 2.2, bpm: 116 };
