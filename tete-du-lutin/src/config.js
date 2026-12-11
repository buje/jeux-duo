// Réglages du jeu. Temps en secondes, scores de 0 à 1, angles en degrés.

// th : score à dépasser pour que la grimace compte. note : sa note, jouée quand le lutin la montre.
// cell : case du lutin dans img/ (0 : visage neutre).
export const GRIMACES = [
  { id: 'sourire', name: 'Grand sourire', th: 0.45, note: 523, cell: 1 },
  { id: 'bouche', name: 'Bouche en O', th: 0.45, note: 587, cell: 2 },
  { id: 'bisou', name: 'Bisou', th: 0.45, note: 659, cell: 3 },
  { id: 'sourcils', name: 'Sourcils levés', th: 0.45, note: 698, cell: 4 },
  { id: 'clin', name: 'Clin d\'œil', th: 0.3, note: 784, cell: 5 },
  { id: 'fache', name: 'Air fâché', th: 0.38, note: 880, cell: 6 },
  { id: 'penche', name: 'Tête penchée', th: 0.5, note: 988, cell: 7 },
  { id: 'travers', name: 'Bouche de travers', th: 0.35, note: 1047, cell: 8 },
];
export const BY = Object.fromEntries(GRIMACES.map((g) => [g.id, g]));

export const GAME = {
  lives: 3,
  hold: 0.25, // temps à tenir la bonne grimace
  wrongHold: 0.8, // temps à tenir une autre grimace pour que ce soit une erreur
  strong: 1.3, // une autre grimace ne compte que bien marquée : seuil multiplié
  limit: 7, // temps maximal par grimace
  tilt: 26, // inclinaison de la tête qui vaut un score de 1
  calm: 1.2, // temps de visage détendu mesuré avant la partie
  lead: 0.8, // pause avant que le lutin commence
  show: [1.15, 0.6], // durée de chaque grimace du lutin, de la première manche à la dixième
  gap: 0.22, // retour au visage neutre entre deux grimaces
  cheer: 1.2, // pause après une manche réussie
  again: 1.9, // pause après une erreur
};

// Bonnet posé sur le joueur : largeur en largeurs de visage, point d'ancrage dans l'image (milieu du bord en fourrure),
// lift : décalage vers le haut depuis le haut du front, en hauteurs de visage.
export const HAT = { scale: 1.6, ax: 0.39, ay: 0.76, lift: 0.17 };
