// Règles de « Ne cligne pas ». Pur : ni DOM, ni caméra, ni rendu.
// La Veilleuse ne bouge que quand le joueur ne la voit pas. Chaque porte a trois verrous à ouvrir
// en recopiant un code. Entre deux portes, un repos permet de cligner.
import { GAME } from './config.js';

const SYMBOLS = 8;

export function createGame({ cfg = GAME, rng = Math.random, training = false } = {}) {
  const g = {
    cfg, rng, state: 'wake', woken: 0, time: 0, step: 0, door: 1, lock: 0, code: [], typed: 0,
    keys: shuffle([...Array(SYMBOLS).keys()], rng), rest: 0, lastStep: -9, hidden: 0, startleIn: Infinity, blinks: 0, errors: 0, busy: 0, hint: 0,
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

function newLock(g) {
  const n = g.cfg.codeLength[Math.min(g.door, g.cfg.codeLength.length) - 1];
  g.code = [];
  while (g.code.length < n) {
    const s = Math.floor(g.rng() * SYMBOLS);
    if (s !== g.code.at(-1)) g.code.push(s);
  }
  g.typed = 0;
  shuffle(g.keys, g.rng);
}

function openDoor(g) {
  g.state = 'play';
  g.lock = 0;
  g.hidden = 0;
  g.startleIn = g.door >= g.cfg.startleFrom ? between(g, g.cfg.startleGap) : Infinity;
  newLock(g);
}

function advance(g, why) {
  if (g.time - g.lastStep < g.cfg.cooldown) return [];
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
  if (g.startleIn <= 0) {
    g.startleIn = between(g, g.cfg.startleGap);
    events.push({ type: 'startle' });
  }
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
    return [{ type: 'wrong', index }];
  }
  g.typed++;
  g.hint = 0;
  const events = [{ type: 'right', index, typed: g.typed }];
  if (g.typed < g.code.length) {
    if (g.door >= g.cfg.shuffleFrom) {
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
  events.push({ type: 'unlock', lock: g.lock });
  if (g.lock < g.cfg.locks) {
    newLock(g);
    g.busy = g.cfg.slide;
    events.push({ type: 'shuffle' });
    return events;
  }
  g.state = 'rest';
  g.rest = g.cfg.rest;
  g.step = Math.max(0, g.step - g.cfg.retreat);
  events.push({ type: 'rest', step: g.step });
  return events;
}

export const doorsOpened = (g) => g.door - 1 + (g.state === 'rest' ? 1 : 0);
