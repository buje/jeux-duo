import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, blink, update, tap, rankOf, timeFor } from '../ne-cligne-pas/src/game.js';
import { GAME } from '../ne-cligne-pas/src/config.js';
import { insert, readChallenge, challengeLink, format } from '../ne-cligne-pas/src/scores.js';

function seeded(s = 7) {
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
function started() {
  const g = createGame({ rng: seeded() });
  for (let i = 0; i < GAME.wakeBlinks; i++) blink(g);
  update(g, 1, false);
  return g;
}
const solve = (g) => { const n = g.code.length; let ev = []; for (let i = 0; i < n; i++) do { update(g, 0.4, false); ev = tap(g, g.keys.indexOf(g.code[g.typed])); } while (!ev.length); /* une touche qui glisse ne répond pas */ return ev; };

test('trois clignements lancent la partie sans faire avancer la Veilleuse', () => {
  const g = started();
  assert.equal(g.state, 'play');
  assert.equal(g.step, 0);
});
test('un clignement = un pas, la prise arrive au dernier', () => {
  const g = started();
  g.left = Infinity;
  for (let i = 1; i < GAME.steps; i++) { assert.equal(blink(g)[0].type, 'step'); update(g, 1, false); }
  assert.equal(blink(g)[0].type, 'caught');
  assert.equal(g.state, 'caught');
  assert.deepEqual(blink(g), []);
});
test('elle ne bouge pas quand on la regarde, tant qu\'il reste du temps', () => {
  const g = started();
  g.left = Infinity;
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
const openDoor = (g) => { let ev = []; for (let n = GAME.doors[g.door - 1].locks; n > 0; n--) ev = solve(g); return ev; };
test('première porte : le repos est sans danger et elle recule', () => {
  const g = started();
  for (let i = 0; i < 4; i++) { blink(g); update(g, 1, false); }
  assert.equal(openDoor(g).at(-1).type, 'rest');
  assert.equal(g.step, 4 - GAME.doors[0].retreat);
  blink(g); update(g, 1, true);
  assert.equal(g.step, 1);
  update(g, GAME.doors[0].rest, false);
  assert.equal(g.state, 'play');
  assert.equal(g.door, 2);
  assert.equal(g.opened, 1);
});
test('les portes montent en difficulté et le repos disparaît à la quatrième', () => {
  const d = GAME.doors;
  for (let i = 1; i < d.length; i++) {
    assert.ok(d[i].locks * d[i].len > d[i - 1].locks * d[i - 1].len, `porte ${i + 1}`);
    assert.ok(d[i].rest <= d[i - 1].rest && d[i].retreat <= d[i - 1].retreat);
  }
  assert.deepEqual(d.map((x) => x.rest > 0), [true, true, true, false, false, false, false, false]);
});
test('sans repos, la porte suivante s\'enchaîne et cligner fait avancer', () => {
  const g = started();
  for (let i = 0; i < 3; i++) { openDoor(g); update(g, 5, false); }
  assert.equal(g.door, 4);
  const e = openDoor(g).at(-1);
  assert.equal(e.type, 'door');
  assert.equal(e.chained, true);
  assert.equal(g.state, 'play');
  update(g, 1, false);
  assert.equal(blink(g)[0].type, 'step');
});
test('la huitième porte fait gagner, le score monte à chaque porte', () => {
  const g = started();
  let last = 0;
  for (let i = 0; i < GAME.doors.length; i++) {
    const e = openDoor(g).at(-1);
    assert.ok(g.score > last);
    last = g.score;
    if (i === GAME.doors.length - 1) assert.equal(e.type, 'won');
    else if (g.state === 'rest') update(g, 5, false);
  }
  assert.equal(g.opened, 8);
  assert.equal(g.state, 'won');
  assert.deepEqual(blink(g), []);
  assert.equal(rankOf(8), 'Sans paupières');
  assert.deepEqual([...g.keys].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});
test('aller vite rapporte plus', () => {
  const run = (pause) => { const g = started(); for (let i = 0; i < g.code.length; i++) { update(g, pause, false); tap(g, g.keys.indexOf(g.code[g.typed])); if (g.lock) break; } return g.score; };
  assert.ok(run(0.4) > run(3));
});
test('classement et liens de défi', () => {
  const a = insert([{ name: 'A', score: 500 }, { name: 'B', score: 100 }], { name: 'C', score: 300 });
  assert.equal(a.place, 2);
  assert.equal(insert(Array.from({ length: 10 }, () => ({ score: 900 })), { score: 1 }).place, 0);
  const url = challengeLink('https://x.fr/jeu/?defi=1#z', 4230, '  Édouard & co  ');
  assert.deepEqual(readChallenge(new URL(url).search), { score: 4230, name: 'Édouard & co' });
  for (const bad of ['', '?defi=abc', '?defi=-4', '?defi=1.5', '?defi=99999999']) assert.equal(readChallenge(bad), null);
  assert.equal(format(1234567), '1\u202f234\u202f567');
});

const atDoor = (n) => { const g = started(); while (g.door < n) { openDoor(g); if (g.state === 'rest') update(g, 5, false); } update(g, 1, false); g.step = 0; return g; };
const wrongKey = (g) => (g.keys.indexOf(g.code[g.typed]) + 1) % 8;
test('dès la première porte, chaque erreur fait avancer, même deux de suite ou juste après un clignement', () => {
  for (let n = 1; n <= 8; n++) {
    const g = atDoor(n);
    g.driftIn = Infinity;
    assert.deepEqual(tap(g, wrongKey(g)).map((e) => e.type), ['wrong', 'step'], `porte ${n}`);
    assert.equal(tap(g, wrongKey(g))[1].type, 'step');
    blink(g);
    const at = g.step;
    tap(g, wrongKey(g));
    assert.equal(g.step, at + 1);
  }
  const g = atDoor(4);
  g.step = GAME.steps - 1;
  g.driftIn = Infinity;
  assert.deepEqual(tap(g, wrongKey(g)).at(-1), { type: 'caught', why: 'wrong' });
});
test('portes 1 à 3 : les touches ne bougent pas seules', () => {
  for (const n of [1, 2, 3]) {
    const g = atDoor(n);
    const before = g.keys.join();
    for (let i = 0; i < 30 * 30; i++) { g.left = 9; update(g, 1 / 30, false); }
    assert.equal(g.keys.join(), before);
  }
});
test('chrono : le temps se réduit à chaque verrou d\'une porte et l\'allure à chaque verrou du jeu', () => {
  const g = started();
  let last = Infinity;
  GAME.doors.forEach((d, i) => {
    g.door = i + 1;
    for (g.lock = 0; g.lock < d.locks; g.lock++) {
      const each = timeFor(g, 2) - timeFor(g, 1) - (d.shuffle ? GAME.slide : 0);
      assert.ok(each < last);
      last = each;
    }
  });
});
test('temps écoulé : un pas, le code est gardé et le chrono repart pour ce qui reste', () => {
  const g = started();
  tap(g, g.keys.indexOf(g.code[0]));
  g.left = 0.01;
  assert.deepEqual(update(g, 0.02, false).map((e) => e.type), ['timeout', 'step']);
  assert.equal(g.typed, 1);
  assert.equal(g.left, timeFor(g, g.code.length - 1));
  g.step = GAME.steps - 1;
  g.left = 0.01;
  assert.deepEqual(update(g, 0.02, false).at(-1), { type: 'caught', why: 'time' });
});
test('à partir de la porte 4, les touches changent de place sans qu\'on y touche', () => {
  for (let n = 4; n <= 8; n++) {
    const g = atDoor(n);
    let moves = 0;
    let keys = g.keys.join();
    for (let i = 0; i < 30 * 30; i++) {
      g.left = 9;
      for (const e of update(g, 1 / 30, false)) if (e.type === 'drift') { moves++; assert.notEqual(g.keys.join(), keys); keys = g.keys.join(); }
    }
    const [a, b] = GAME.doors[n - 1].drift;
    assert.ok(moves >= Math.floor(30 / b) - 1 && moves <= Math.ceil(30 / a), `porte ${n} : ${moves}`);
    assert.equal(g.step, 0);
    assert.deepEqual([...g.keys].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  }
});
test('une touche qui glisse ne répond pas, ensuite l\'erreur compte', () => {
  const g = atDoor(4);
  g.driftIn = 0.01;
  update(g, 0.02, false);
  assert.deepEqual(tap(g, wrongKey(g)), []);
  update(g, GAME.slide + 0.05, false);
  assert.equal(tap(g, wrongKey(g))[1].type, 'step');
});

test('le temps est large au début puis se resserre', () => {
  const g = started();
  assert.ok(g.limit > 11, 'premier verrou');
  const each = GAME.doors.map((d, i) => { g.door = i + 1; g.lock = 0; return timeFor(g, d.len) / d.len; });
  assert.ok(each[0] > each[1] && each[1] > each[2] && each[2] > each[3]);
  assert.ok(each[0] > 2 * each[3]);
});
