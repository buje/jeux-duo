// Règles : le lutin montre une suite de grimaces, le joueur la refait dans l'ordre, la suite grandit d'une grimace
// par manche. Trois essais en tout. Pur : ni DOM ni caméra.
import { GRIMACES, GAME } from './config.js';
import { createReader, read } from './faces.js';

export function createGame(rng = Math.random) {
  return { rng, seq: [], lives: GAME.lives, state: 'idle', pos: 0, best: 0, t: 0, i: -1, on: false, reader: null, lost: null };
}

const showTime = (n, c) => c.show[0] + (c.show[1] - c.show[0]) * Math.min(1, (n - 1) / 9);

function grow(g) {
  const last = g.seq[g.seq.length - 1];
  let id;
  do id = GRIMACES[Math.floor(g.rng() * GRIMACES.length)].id;
  while (id === last);
  g.seq.push(id);
}

function demo(g) {
  g.state = 'show';
  g.t = 0;
  g.i = -1;
  g.on = false;
  g.pos = 0;
}

export function start(g) {
  grow(g);
  demo(g);
  return [{ type: 'round', n: 1 }];
}

// scores : score de chaque grimace, ou null si le visage n'est pas visible (le tour attend).
export function update(g, dt, scores, c = GAME) {
  const ev = [];
  if (g.state === 'show') {
    g.t += dt;
    const d = showTime(g.seq.length, c);
    const at = g.t - c.lead;
    const i = Math.floor(at / (d + c.gap));
    if (at >= 0 && i >= g.seq.length) {
      g.state = 'play';
      g.reader = createReader();
      g.on = false;
      ev.push({ type: 'turn' });
    } else if (at >= 0) {
      const on = at - i * (d + c.gap) < d;
      if (i !== g.i && on) ev.push({ type: 'show', i, id: g.seq[i] });
      else if (g.on && !on) ev.push({ type: 'hide' });
      g.i = i;
      g.on = on;
    }
  } else if (g.state === 'play' && scores) {
    const id = g.seq[g.pos];
    const r = read(g.reader, scores, dt, id, c);
    if (r?.type === 'ok') {
      ev.push({ type: 'ok', pos: g.pos, id });
      g.pos++;
      g.reader = createReader();
      if (g.pos === g.seq.length) {
        g.best = g.seq.length;
        g.state = 'cheer';
        g.t = 0;
        ev.push({ type: 'done', n: g.best });
      }
    } else if (r?.type === 'wrong') {
      g.lives--;
      g.lost = { expected: id, got: r.got };
      ev.push({ type: 'wrong', expected: id, got: r.got, lives: g.lives });
      g.state = g.lives > 0 ? 'again' : 'over';
      g.t = 0;
      if (g.state === 'over') ev.push({ type: 'over', best: g.best });
    }
  } else if (g.state === 'cheer' || g.state === 'again') {
    g.t += dt;
    if (g.t >= (g.state === 'cheer' ? c.cheer : c.again)) {
      if (g.state === 'cheer') {
        grow(g);
        ev.push({ type: 'round', n: g.seq.length });
      } else ev.push({ type: 'retry', lives: g.lives });
      demo(g);
    }
  }
  return ev;
}

// Part de la bonne grimace déjà tenue, de 0 à 1, pour l'anneau autour du joueur.
export const holding = (g, c = GAME) => (g.state === 'play' && g.reader ? Math.min(1, g.reader.hold / c.hold) : 0);
