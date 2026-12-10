// Règles de « Ne cligne pas ». Pur : ni DOM, ni caméra, ni rendu.
// La Veilleuse ne bouge que quand le joueur ne la voit pas. Chaque porte a des verrous à ouvrir en recopiant
// un code. Les premières portes donnent un repos où cligner est permis, les suivantes s'enchaînent.
import { GAME } from './config.js';

const SYMBOLS = 8;

export function createGame({ cfg = GAME, rng = Math.random, training = false } = {}) {
  const g = {
    cfg, rng, state: 'wake', woken: 0, time: 0, step: 0, door: 1, lock: 0, code: [], typed: 0,
    keys: shuffle([...Array(SYMBOLS).keys()], rng), rest: 0, lastStep: -9, hidden: 0, startleIn: Infinity, blinks: 0, errors: 0, hits: 0, played: 0, busy: 0, hint: 0, opened: 0, score: 0, driftIn: Infinity, limit: Infinity, left: Infinity,
  };
  // Entraînement : un code sans danger, avant le réveil.
  if (training) {
    g.state = 'train';
    newLock(g);
  }
  return g;
}

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const between = (g, [a, b]) => a + g.rng() * (b - a);

// Temps accordé pour n symboles au verrou en cours.
export function timeFor(g, n) {
  const { base, pace } = g.cfg.clock;
  const all = g.cfg.doors.reduce((a, d) => a + d.locks, 0);
  const done = g.cfg.doors.slice(0, g.door - 1).reduce((a, d) => a + d.locks, 0) + g.lock;
  const each = pace[0] + ((pace[1] - pace[0]) * done) / (all - 1);
  return (base + n * (each + (doorOf(g).shuffle ? g.cfg.slide : 0))) * (g.cfg.clock.ease[g.door - 1] || 1);
}

export const doorOf = (g) => g.cfg.doors[g.door - 1];

function newLock(g) {
  const n = doorOf(g).len;
  g.code = [];
  while (g.code.length < n) {
    const s = Math.floor(g.rng() * SYMBOLS);
    if (s !== g.code.at(-1)) g.code.push(s);
  }
  g.typed = 0;
  shuffle(g.keys, g.rng);
  g.limit = g.left = g.state === 'train' ? Infinity : timeFor(g, n) + (g.lock === 0 ? g.cfg.clock.lead : 0);
}

const planDrift = (g) => (doorOf(g).drift ? between(g, doorOf(g).drift) : Infinity);

// Déplacement spontané : quelques échanges, ou tout le clavier. Au moins deux touches changent toujours de place.
function drift(g) {
  const before = g.keys.join();
  const { swaps } = doorOf(g);
  if (swaps) {
    const order = shuffle([...g.keys.keys()], g.rng);
    for (let n = 0; n < swaps; n++) {
      const [a, b] = [order[n * 2], order[n * 2 + 1]];
      [g.keys[a], g.keys[b]] = [g.keys[b], g.keys[a]];
    }
  } else {
    do shuffle(g.keys, g.rng);
    while (g.keys.join() === before);
  }
  g.busy = g.cfg.slide;
  g.driftIn = planDrift(g);
  return { type: 'drift' };
}

function openDoor(g) {
  g.state = 'play';
  g.lock = 0;
  g.hidden = 0;
  g.startleIn = doorOf(g).startle ? between(g, g.cfg.startleGap) : Infinity;
  newLock(g);
  g.driftIn = planDrift(g);
}

// force : une erreur ou un temps écoulé coûte toujours un pas, même juste après un clignement.
function advance(g, why, force = false) {
  if (!force && g.time - g.lastStep < g.cfg.cooldown) return [];
  g.lastStep = g.time;
  g.step++;
  if (g.step < g.cfg.steps) return [{ type: 'step', step: g.step, why }];
  g.state = 'caught';
  return [{ type: 'caught', why }];
}

export function blink(g) {
  if (g.state === 'wake') {
    g.woken++;
    if (g.woken < g.cfg.wakeBlinks) return [{ type: 'wake', n: g.woken }];
    openDoor(g);
    return [{ type: 'wake', n: g.woken }, { type: 'start' }];
  }
  if (g.state !== 'play') return [];
  g.blinks++;
  return advance(g, 'blink');
}

// unseen : le joueur a les yeux fermés ou regarde ailleurs.
export function update(g, dt, unseen) {
  g.time += dt;
  g.busy = Math.max(0, g.busy - dt);
  g.hint = Math.max(0, g.hint - dt);
  if (g.state === 'rest') {
    g.rest -= dt;
    if (g.rest > 0) return [];
    g.door++;
    openDoor(g);
    return [{ type: 'door', door: g.door }];
  }
  if (g.state !== 'play') return [];
  const events = [];
  g.startleIn -= dt;
  g.played += dt;
  if (g.startleIn <= 0) {
    g.startleIn = between(g, g.cfg.startleGap);
    events.push({ type: 'startle' });
  }
  g.left -= dt;
  if (g.left <= 0) {
    g.limit = g.left = timeFor(g, g.code.length - g.typed);
    events.push({ type: 'timeout' }, ...advance(g, 'time', true));
    if (g.state !== 'play') return events;
  }
  g.driftIn -= dt;
  if (g.driftIn <= 0) events.push(drift(g));
  if (!unseen) g.hidden = 0;
  else {
    if (g.hidden === 0) events.push(...advance(g, 'unseen'));
    g.hidden += dt;
    if (g.hidden > g.cfg.awayEvery) g.hidden = 0;
  }
  return events;
}

// index : position de la touche sur le clavier.
export function tap(g, index) {
  if ((g.state !== 'play' && g.state !== 'train') || g.busy > 0 || index < 0 || index >= g.keys.length) return [];
  if (g.keys[index] !== g.code[g.typed]) {
    // Le code reste où il en est : on attend toujours le même symbole.
    g.errors++;
    if (g.door === 1) g.hint = 1.5;
    return [{ type: 'wrong', index }, ...(g.state === 'play' ? advance(g, 'wrong', true) : [])];
  }
  g.typed++;
  const pt = g.cfg.points;
  if (g.state === 'play') {
    g.score += pt.symbol * g.door;
    g.hits++;
  }
  g.hint = 0;
  const events = [{ type: 'right', index, typed: g.typed }];
  if (g.typed < g.code.length) {
    if (doorOf(g).shuffle && g.state === 'play') {
      shuffle(g.keys, g.rng);
      g.busy = g.cfg.slide;
      events.push({ type: 'shuffle' });
    }
    return events;
  }
  if (g.state === 'train') {
    g.state = 'wake';
    events.push({ type: 'trained' });
    return events;
  }
  g.lock++;
  // Prime de vitesse : le temps qui restait au chrono.
  const saved = Math.max(0, g.left);
  g.score += Math.round(pt.lock + saved * pt.speed) * g.door;
  events.push({ type: 'unlock', lock: g.lock });
  if (g.lock < doorOf(g).locks) {
    newLock(g);
    g.busy = g.cfg.slide;
    events.push({ type: 'shuffle' });
    return events;
  }
  g.opened++;
  g.score += pt.door * g.door;
  if (g.door === g.cfg.doors.length) {
    g.score += pt.win + pt.spare * (g.cfg.steps - 1 - g.step);
    g.state = 'won';
    events.push({ type: 'won' });
    return events;
  }
  const { rest, retreat } = doorOf(g);
  g.step = Math.max(0, g.step - retreat);
  if (rest > 0) {
    g.state = 'rest';
    g.rest = rest;
    events.push({ type: 'rest', step: g.step });
    return events;
  }
  // Pas de repos : la porte suivante s'enchaîne, les yeux toujours ouverts.
  g.door++;
  openDoor(g);
  g.busy = g.cfg.slide;
  events.push({ type: 'door', door: g.door, chained: true, step: g.step });
  return events;
}

const RANKS = ['Paupières de plomb', 'Somnolent', 'Petit veilleur', 'Garde de nuit', 'Noctambule', 'Insomniaque', 'Regard de pierre', 'Presque une statue', 'Sans paupières'];
export const rankOf = (opened) => RANKS[Math.min(opened, RANKS.length - 1)];
