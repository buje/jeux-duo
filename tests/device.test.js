import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceOf, TEXTS } from '../ne-cligne-pas/src/device.js';
import { advise } from '../ne-cligne-pas/src/placement.js';

const at = (w, h, sw, sh, more) => deviceOf({ w, h, sw, sh, ...more });
test('pliables ouverts', () => {
  for (const [w, h, sw, sh] of [[669, 869, 669, 869], [669, 760, 669, 869], [869, 600, 669, 869], [701, 720, 701, 841], [750, 730, 750, 832]]) assert.equal(at(w, h, sw, sh), 'fold', `${w}x${h}`);
  assert.equal(at(412, 900, 412, 1000, { folded: true }), 'fold');
  assert.equal(at(669, 780, 430, 600), 'fold', 'ouvert après le chargement, taille d\'écran pas encore à jour');
});
test('écrans d\'un seul tenant', () => {
  for (const [w, h, sw, sh] of [[375, 553, 375, 667], [393, 660, 393, 852], [440, 760, 440, 956], [412, 785, 412, 915], [740, 340, 393, 852], [430, 520, 430, 600]]) assert.equal(at(w, h, sw, sh), 'phone', `${w}x${h}`);
  for (const [w, h, sw, sh] of [[744, 1060, 744, 1133], [768, 954, 768, 1024], [1080, 736, 810, 1080], [1032, 1300, 1032, 1376], [1133, 660, 744, 1133]]) assert.equal(at(w, h, sw, sh), 'tablet', `${w}x${h}`);
  assert.equal(at(1280, 680, 1440, 900, { touch: false }), 'desktop');
  assert.equal(at(700, 760, 1440, 900, { touch: false }), 'desktop');
});
test('hors pliable, aucun texte ne parle de plier ni d\'ouvrir', () => {
  const keys = Object.keys(TEXTS.fold).sort();
  for (const k of ['phone', 'tablet', 'desktop']) {
    assert.deepEqual(Object.keys(TEXTS[k]).sort(), keys);
    assert.doesNotMatch(Object.values(TEXTS[k]).join(' '), /pli|ouvre|referme|écran du haut/i);
    if (k !== 'phone') assert.doesNotMatch(Object.values(TEXTS[k]).join(' '), /téléphone/);
    const h = { x: 0, y: 0, z: 40 };
    // L'angle du capteur est ignoré.
    assert.equal(advise(h, 150, k).ok, true);
    assert.equal(advise({ ...h, y: 20 }, null, k).text, TEXTS[k].up);
    assert.equal(advise({ ...h, y: -20 }, null, k).text, TEXTS[k].down);
  }
});
