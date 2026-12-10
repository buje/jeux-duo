import test from 'node:test';
import assert from 'node:assert/strict';
import { openingAngle, advise } from '../ne-cligne-pas/src/placement.js';

const lean = (deg, s = 1) => ({ x: 0, y: -9.8 * Math.cos((deg * Math.PI) / 180), z: -9.8 * s * Math.sin((deg * Math.PI) / 180) });
test('angle du pli, quel que soit le signe donné par le téléphone', () => {
  assert.ok(Math.abs(openingAngle(lean(0)) - 90) < 0.01);
  assert.ok(Math.abs(openingAngle(lean(20)) - 110) < 0.01);
  assert.ok(Math.abs(openingAngle(lean(20, -1)) - 110) < 0.01);
  assert.ok(openingAngle(lean(90)) > 179);
  assert.equal(openingAngle({ x: 20, y: 9, z: 3 }), null);
  assert.equal(openingAngle({ x: null, y: null, z: null }), null);
});
test('consignes de placement', () => {
  const h = { x: 0, y: 0, z: 40 };
  assert.equal(advise(h, 112).ok, true);
  assert.equal(advise(h, null).ok, true);
  assert.equal(advise(h, 179).ok, true, 'capteur dans la moitié posée : on se fie au visage');
  assert.equal(advise(null, 112).ok, false);
  assert.match(advise(h, 150).text, /Referme/);
  assert.match(advise({ ...h, y: 20 }, 112).text, /Ouvre/);
  assert.match(advise({ ...h, y: -20 }, 112).text, /Referme/);
  assert.match(advise({ ...h, z: 90 }, 112).text, /Rapproche/);
});
