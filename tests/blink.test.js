import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createDetector, step, setFront, yawOf, calibrate } from '../ne-cligne-pas/src/blink.js';
import { matchBeeps, judge, packTrace } from '../ne-cligne-pas/src/report.js';

// Joue un signal et renvoie les types d'événements. signal(t) donne le score ou un échantillon partiel.
function play(signal, seconds, fps = 30, d = createDetector()) {
  const out = [];
  for (let i = 0; i < seconds * fps; i++) {
    const t = i / fps;
    const v = signal(t);
    out.push(...step(d, { t, face: true, yaw: 0, ...(typeof v === 'number' ? { blink: v } : v) }));
  }
  return out;
}
const count = (ev, type) => ev.filter((e) => e.type === type).length;
const pulse = (t, at, dur, h) => (t >= at && t < at + dur ? h * Math.sin((Math.PI * (t - at)) / dur) : 0);
const jitter = (t) => 0.03 * Math.sin(t * 71) + 0.02 * Math.sin(t * 37);

for (const fps of [20, 30, 60]) {
  test(`dix clignements vus à ${fps} images par seconde`, () => {
    const ev = play((t) => { let s = 0.1 + jitter(t); for (let k = 0; k < 10; k++) s += pulse(t, 1 + k * 1.7, 0.25, 0.65); return s; }, 19, fps);
    assert.equal(count(ev, 'blink'), 10);
  });
}
test('yeux ouverts : aucun clignement', () => {
  assert.equal(count(play((t) => 0.1 + jitter(t), 20), 'blink'), 0);
});
test('baisser les yeux puis les relever ne compte pas', () => {
  const ev = play((t) => (t % 4 > 2 ? 0.55 : 0.1) + jitter(t), 20);
  assert.equal(count(ev, 'blink'), 0);
  assert.ok(count(ev, 'hold') >= 4);
});
test('un clignement regard baissé est vu', () => {
  assert.equal(count(play((t) => (t > 1 ? 0.45 : 0.1) + jitter(t) + pulse(t, 4, 0.25, 0.45), 6), 'blink'), 1);
});
test('tête tournée, retour et caméra décentrée', () => {
  const d = createDetector();
  setFront(d, 12);
  const ev = play((t) => ({ blink: 0.1, yaw: t > 1 && t < 2 ? 45 : 12 }), 3, 30, d);
  assert.deepEqual(ev.map((e) => e.type), ['away', 'back']);
});
test('visage perdu : une image manquante est tolérée, une absence est signalée', () => {
  assert.equal(play((t) => ({ blink: 0.1, face: !(t > 1 && t < 1.1) }), 3).length, 0);
  assert.deepEqual(play((t) => ({ blink: 0.1, face: !(t > 1 && t < 2) }), 3).map((e) => e.type), ['away', 'back']);
});
test('angle de la tête lu dans la matrice', () => {
  const a = Math.PI / 6;
  assert.ok(Math.abs(yawOf([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]) - 30) < 1e-9);
});
test('association des bips : un clignement ne compte qu\'une fois', () => {
  const m = matchBeeps([1, 3, 5], [1.4, 1.8, 5.3], 1.3);
  assert.equal(m.hits, 2);
  assert.equal(m.extra, 1);
});
test('verdicts', () => {
  const ok = { fps: 30, open: { seen: 0, real: 0 }, beeps: { hits: 10, total: 10, extra: 0 }, down: { seen: 1, real: 1 }, turns: { hits: 3, total: 3 } };
  assert.equal(judge(ok).verdict.key, 'blink');
  assert.equal(judge({ ...ok, fps: 12 }).verdict.key, 'tune');
  assert.equal(judge({ ...ok, beeps: { hits: 8, total: 10 } }).verdict.key, 'tune');
  assert.equal(judge({ ...ok, down: { seen: 6, real: 0 } }).verdict.key, 'turn');
  assert.equal(judge({ ...ok, down: { seen: 6, real: 0 }, turns: { hits: 0, total: 3 } }).verdict.key, 'none');
});
test('courbe compacte', () => {
  assert.equal(packTrace([{ face: true, blink: 0, down: 1 }, { face: false }]), '0z--');
});

// Mesures réelles faites sur l'iPhone Duo le 10/12/2026 (scores seulement, aucune image).
const duo = JSON.parse(readFileSync(new URL('./fixtures/yeux-duo.json', import.meta.url)));
const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const replay = (trace, every = 1, d = createDetector()) => {
  const out = [];
  for (let i = 0; i < trace.length / 2; i += every) out.push(...step(d, { t: i / duo.fps, face: true, yaw: 0, blink: A.indexOf(trace[i * 2]) / 61 }));
  return out;
};
for (const every of [1, 2, 3]) {
  test(`mesures du Duo à ${60 / every} images par seconde : 10 clignements, aucune erreur`, () => {
    assert.equal(count(replay(duo.open, every), 'blink'), 0);
    const b = replay(duo.beeps, every).filter((e) => e.type === 'blink');
    assert.equal(b.length, 10);
    assert.equal(count(replay(duo.down, every), 'blink'), 0);
    const d = createDetector();
    calibrate(d, b.slice(0, 3));
    assert.equal(count(replay(duo.beeps, every, d), 'blink'), 10);
  });
}
test('yeux gardés fermés puis rouverts', () => {
  const d = createDetector();
  play((t) => (t > 1 ? 0.7 : 0.1), 3, 30, d);
  assert.equal(d.closed, true);
  step(d, { t: 3.1, face: true, yaw: 0, blink: 0.1 });
  assert.equal(d.closed, false);
});
