// Réglages de la détection et du test. Temps en secondes, angles en degrés, scores de 0 à 1.
export const DETECT = {
  rise: 0.22, // hausse du score au-dessus du niveau « yeux ouverts » pour suspecter un clignement
  reopen: 0.5, // part de la hausse à reperdre pour considérer l'œil rouvert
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
