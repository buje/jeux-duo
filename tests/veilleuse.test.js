import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, blink, update, tap, doorsOpened } from '../ne-cligne-pas/src/game.js';
import { GAME } from '../ne-cligne-pas/src/config.js';

function seeded(s = 7) {
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
function started() {
  const g = createGame({ rng: seeded() });
  for (let i = 0; i < GAME.wakeBlinks; i++) blink(g);
  update(g, 1, false);
  return g;
}
const solve = (g) => { const n = g.code.length; let ev = []; for (let i = 0; i < n; i++) { update(g, 0.4, false); ev = tap(g, g.keys.indexOf(g.code[g.typed])); } return ev; };

test('trois clignements lancent la partie sans faire avancer la Veilleuse', () => {
  const g = started();
  assert.equal(g.state, 'play');
  assert.equal(g.step, 0);
});
test('un clignement = un pas, la prise arrive au dernier', () => {
  const g = started();
  for (let i = 1; i < GAME.steps; i++) { assert.equal(blink(g)[0].type, 'step'); update(g, 1, false); }
  assert.equal(blink(g)[0].type, 'caught');
  assert.equal(g.state, 'caught');
  assert.deepEqual(blink(g), []);
});
test('elle ne bouge jamais quand on la regarde', () => {
  const g = started();
  for (let i = 0; i < 6000; i++) update(g, 1 / 60, false);
  assert.equal(g.step, 0);
});
test('regarder ailleurs la fait avancer en continu', () => {
  const g = started();
  for (let i = 0; i < 60 * 1.5; i++) update(g, 1 / 60, true);
  assert.equal(g.step, 3);
});
test('une erreur ne fait pas perdre les symboles déjà trouvés', () => {
  const g = started();
  tap(g, g.keys.indexOf(g.code[0]));
  assert.equal(g.typed, 1);
  assert.equal(tap(g, (g.keys.indexOf(g.code[1]) + 1) % 8)[0].type, 'wrong');
  assert.equal(g.typed, 1);
  assert.ok(g.hint > 0);
  assert.equal(tap(g, g.keys.indexOf(g.code[1]))[0].type, 'right');
});
test('les touches ne répondent pas pendant qu\'elles glissent', () => {
  const g = started();
  solve(g);
  assert.deepEqual(tap(g, (g.keys.indexOf(g.code[0]) + 1) % 8), []);
  update(g, 0.4, false);
  assert.equal(tap(g, g.keys.indexOf(g.code[0]))[0].type, 'right');
});
test('entraînement sans danger, puis réveil', () => {
  const g = createGame({ rng: seeded(), training: true });
  assert.deepEqual(blink(g), []);
  update(g, 5, true);
  assert.equal(g.step, 0);
  assert.equal(solve(g).at(-1).type, 'trained');
  assert.equal(g.state, 'wake');
});
test('trois verrous ouvrent la porte, le repos est sans danger et elle recule', () => {
  const g = started();
  for (let i = 0; i < 4; i++) { blink(g); update(g, 1, false); }
  solve(g); solve(g);
  assert.equal(solve(g).at(-1).type, 'rest');
  assert.equal(g.step, 4 - GAME.retreat);
  assert.equal(doorsOpened(g), 1);
  blink(g); update(g, 1, true);
  assert.equal(g.step, 1);
  update(g, GAME.rest, false);
  assert.equal(g.state, 'play');
  assert.equal(g.door, 2);
  assert.equal(doorsOpened(g), 1);
});
test('vingt portes se jouent jusqu\'au bout', () => {
  const g = started();
  for (let d = 0; d < 20; d++) { for (let i = 0; i < GAME.locks; i++) solve(g); update(g, GAME.rest + 0.1, false); }
  assert.equal(doorsOpened(g), 20);
  assert.equal(g.code.length, 6);
  assert.deepEqual([...g.keys].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});
