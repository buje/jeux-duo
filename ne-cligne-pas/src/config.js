// Réglages de la détection et du test. Temps en secondes, angles en degrés, scores de 0 à 1.
export const DETECT = {
  rise: 0.22, // hausse du score au-dessus du niveau « yeux ouverts » pour suspecter un clignement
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
  locks: 3, // verrous par porte
  codeLength: [3, 4, 4, 5, 5, 6], // longueur du code selon la porte
  shuffleFrom: 3, // à partir de cette porte, les touches changent de place après chaque bon symbole
  startleFrom: 2, // à partir de cette porte, des bruits soudains
  startleGap: [6, 13],
  rest: 4.5, // repos entre deux portes : cligner est permis
  retreat: 3, // pas rendus quand une porte s'ouvre
  cooldown: 0.25, // temps minimal entre deux pas
  awayEvery: 0.55, // un pas à ce rythme quand on ne regarde pas
};
