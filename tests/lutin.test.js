import test from 'node:test';
import assert from 'node:assert/strict';
import { GRIMACES, GAME } from '../tete-du-lutin/src/config.js';
import { measure, neutralOf, scoresOf, createReader, read } from '../tete-du-lutin/src/faces.js';
import { createGame, start, update } from '../tete-du-lutin/src/game.js';
import { hatBox, cropBox } from '../tete-du-lutin/src/photo.js';

const none = Object.fromEntries(GRIMACES.map((g) => [g.id, 0]));
const face = (id, v = 1) => ({ ...none, ...(id ? { [id]: v } : {}) });
const run = (r, sc, sec, want) => { for (let t = 0; t < sec; t += 1 / 30) { const e = read(r, sc, 1 / 30, want); if (e) return e; } return null; };

test('mesures et visage détendu', () => {
  const rest = neutralOf([measure({ mouthSmileLeft: 0.3, mouthSmileRight: 0.3, browInnerUp: 0.2 }, 4), measure({ mouthSmileLeft: 0.3, mouthSmileRight: 0.3, browInnerUp: 0.2 }, 6)]);
  assert.ok(Math.abs(rest.roll - 5) < 1e-9);
  const calm = scoresOf(measure({ mouthSmileLeft: 0.3, mouthSmileRight: 0.3, browInnerUp: 0.2 }, 5), rest);
  for (const g of GRIMACES) assert.ok(calm[g.id] < 0.01, g.id);
  const big = scoresOf(measure({ mouthSmileLeft: 0.9, mouthSmileRight: 0.8, browInnerUp: 0.2 }, 5), rest);
  assert.ok(big.sourire > 0.7 && big.sourcils < 0.01);
  assert.ok(scoresOf(measure({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.1 }, 5), rest).clin > 0.6);
  assert.ok(scoresOf(measure({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.8 }, 5), rest).clin < 0.01, 'les deux yeux fermés ne sont pas un clin d\'œil');
  assert.ok(scoresOf(measure({}, -25), rest).penche > 0.99 && scoresOf(measure({}, 31), rest).penche > 0.99, 'des deux côtés');
});

test('lecture d\'une grimace', () => {
  assert.equal(run(createReader(), face('sourire'), 1, 'sourire').type, 'ok');
  assert.equal(run(createReader(), face('sourire', 0.4), 2, 'sourire'), null, 'sous le seuil');
  // Une autre grimace tenue dès le début (on imitait le lutin) : pas d'erreur avant d'être repassé par un visage calme.
  const r = createReader();
  assert.equal(run(r, face('bisou'), 3, 'sourire'), null);
  assert.equal(run(r, face(null), 0.2, 'sourire'), null);
  assert.deepEqual(run(r, face('bisou'), 2, 'sourire'), { type: 'wrong', got: 'bisou' });
  // Un passage bref par une autre grimace ne compte pas, ni une grimace peu marquée.
  const q = createReader();
  run(q, face(null), 0.1, 'sourire');
  assert.equal(run(q, face('bouche'), GAME.wrongHold * 0.6, 'sourire'), null);
  assert.equal(run(q, face('bouche', 0.5), 2, 'sourire'), null);
  // La bonne grimace gagne même si une autre est active en même temps (bouche ouverte et sourcils levés).
  assert.equal(run(createReader(), { ...face('bouche'), sourcils: 1 }, 1, 'bouche').type, 'ok');
  assert.deepEqual(run(createReader(), face(null), GAME.limit + 1, 'sourire'), { type: 'wrong', got: null });
});

function play(g, answers) {
  // Joue jusqu'au prochain changement d'état marquant. answers(pos) : grimace faite par le joueur.
  const seen = [];
  for (let i = 0; i < 30 * 600 && g.state !== 'over'; i++) {
    const sc = g.state === 'play' ? face(i % 40 < 6 ? null : answers(g)) : face(null);
    seen.push(...update(g, 1 / 30, sc));
    if (seen.some((e) => e.type === 'round' || e.type === 'retry' || e.type === 'over')) break;
  }
  return seen;
}

test('une partie : la suite grandit, trois essais, fin', () => {
  let n = 0;
  const g = createGame(() => ((n += 0.37) % 1));
  assert.equal(start(g)[0].n, 1);
  for (let round = 1; round <= 5; round++) {
    const ev = play(g, (x) => x.seq[x.pos]);
    assert.deepEqual(ev.filter((e) => e.type === 'show').map((e) => e.id), g.seq.slice(0, round), 'le lutin montre toute la suite');
    assert.equal(ev.filter((e) => e.type === 'ok').length, round);
    assert.equal(g.seq.length, round + 1);
    assert.equal(g.best, round);
    for (let i = 1; i < g.seq.length; i++) assert.notEqual(g.seq[i], g.seq[i - 1], 'jamais deux fois la même grimace de suite');
  }
  const wrong = (x) => GRIMACES.find((k) => k.id !== x.seq[x.pos]).id;
  const before = [...g.seq];
  let ev = play(g, wrong);
  assert.equal(g.lives, 2);
  assert.ok(ev.some((e) => e.type === 'retry'));
  assert.deepEqual(g.seq, before, 'même suite après une erreur');
  assert.equal(g.pos, 0);
  play(g, wrong);
  ev = play(g, wrong);
  assert.equal(g.state, 'over');
  assert.deepEqual(ev.at(-1), { type: 'over', best: 5 });
  assert.deepEqual(update(g, 1, face('sourire')), []);
});

test('sans visage, le tour attend', () => {
  const g = createGame(() => 0.1);
  start(g);
  while (g.state !== 'play') update(g, 1 / 30, null);
  for (let i = 0; i < 30 * 20; i++) update(g, 1 / 30, null);
  assert.equal(g.state, 'play');
  assert.equal(g.lives, 3);
});

test('bonnet et cadrage', () => {
  const marks = { top: { x: 300, y: 100 }, chin: { x: 300, y: 300 }, l: { x: 220, y: 200 }, r: { x: 380, y: 200 } };
  const h = hatBox(marks);
  assert.ok(Math.abs(h.angle) < 1e-9 && h.w > 160 * 1.3 && Math.abs(h.x - 300) < 1e-9 && h.y < 80);
  const tilted = hatBox({ top: { x: 400, y: 200 }, chin: { x: 200, y: 200 }, l: { x: 300, y: 120 }, r: { x: 300, y: 280 } });
  assert.ok(Math.abs(tilted.angle - Math.PI / 2) < 1e-9 && tilted.x > 400);
  const c = cropBox(marks, 640, 480);
  assert.ok(c.size <= 480 && c.x >= 0 && c.y >= 0 && c.x + c.size <= 640 && c.y + c.size <= 480);
  assert.ok(c.y < 100 && c.x < 220 && c.x + c.size > 380, 'le visage et le bonnet sont dans le cadre');
});
