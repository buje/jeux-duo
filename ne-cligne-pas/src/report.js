// Notes et verdict du test. Pur : ni DOM ni caméra.

// Associe chaque bip au premier clignement détecté dans la fenêtre. Un clignement ne sert qu'une fois.
export function matchBeeps(beeps, blinks, window) {
  const free = [...blinks].sort((a, b) => a - b);
  let hits = 0;
  const delays = [];
  for (const b of beeps) {
    const i = free.findIndex((t) => t >= b && t - b <= window);
    if (i < 0) continue;
    delays.push(free[i] - b);
    free.splice(i, 1);
    hits++;
  }
  return { hits, extra: free.length, delays };
}

const grade = (value, good, ok) => (value >= good ? 2 : value >= ok ? 1 : 0);

// r : { fps, open: {seen, real}, beeps: {hits, total, extra}, down: {seen, real}, turns: {hits, total} }
export function judge(r) {
  const openErr = Math.abs(r.open.seen - r.open.real);
  const downErr = Math.abs(r.down.seen - r.down.real);
  const lines = [
    { id: 'beeps', label: 'Clignements vus', value: `${r.beeps.hits} sur ${r.beeps.total}`, note: grade(r.beeps.hits / r.beeps.total, 0.9, 0.7) },
    { id: 'open', label: 'Erreurs, yeux ouverts', value: `${openErr}`, note: grade(-openErr, 0, -1) },
    { id: 'down', label: 'Erreurs, regard en bas', value: `${downErr}`, note: grade(-downErr, -1, -2) },
    { id: 'turns', label: 'Têtes tournées vues', value: `${r.turns.hits} sur ${r.turns.total}`, note: grade(r.turns.hits / r.turns.total, 1, 0.6) },
    { id: 'fps', label: 'Analyses par seconde', value: `${Math.round(r.fps)}`, note: grade(r.fps, 22, 14) },
  ];
  const note = Object.fromEntries(lines.map((l) => [l.id, l.note]));
  // Une cadence basse seule ne condamne pas le clignement : ce sont les erreurs qui comptent.
  const blink = Math.min(note.beeps, note.open, note.down, Math.max(1, note.fps));
  let verdict;
  if (blink === 2) verdict = { key: 'blink', title: 'Le clignement marche', text: 'On peut faire le jeu comme prévu.' };
  else if (blink === 1) verdict = { key: 'tune', title: 'Presque', text: 'Le clignement est utilisable après réglage. Envoie le résultat à Claude.' };
  else if (note.turns > 0) verdict = { key: 'turn', title: 'Plutôt la tête', text: 'Le clignement se trompe trop. Tourner la tête est mieux détecté.' };
  else verdict = { key: 'none', title: 'Pas fiable ici', text: 'Réessaie avec plus de lumière sur ton visage. Envoie quand même le résultat.' };
  return { lines, verdict };
}

// Courbe compacte : deux caractères par image (score œil fermé, score regard en bas), de 0 à 61.
const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function packTrace(samples) {
  const ch = (v) => A[Math.max(0, Math.min(61, Math.round((v || 0) * 61)))];
  return samples.map((s) => (s.face ? ch(s.blink) + ch(s.down) : '--')).join('');
}
