import test from 'node:test';
import assert from 'node:assert/strict';
import { createParty, partyBlink, partyUpdate } from '../ne-cligne-pas/src/party.js';
import { PARTY } from '../ne-cligne-pas/src/config.js';

const run = (p, s, closed = false) => { const ev = []; for (let i = 0; i < s * 30; i++) ev.push(...partyUpdate(p, 1 / 30, closed)); return ev.map((e) => e.type); };
test('la fin cachée se déroule jusqu\'au bout', () => {
  const p = createParty();
  assert.deepEqual(partyBlink(p), []);
  assert.deepEqual(run(p, 4.5), ['meet']);
  const seen = [];
  for (let i = 0; i < PARTY.blinks; i++) { seen.push(...partyBlink(p).map((e) => e.type)); run(p, 0.4); }
  assert.equal(seen[0], 'dance');
  assert.ok(seen.includes('guest'));
  assert.equal(p.phase, 'tired');
  run(p, 1.5, true);
  run(p, 0.2, false);
  assert.equal(p.phase, 'tired', 'rouvrir les yeux trop tôt remet à zéro');
  assert.deepEqual(run(p, PARTY.sleep + 0.2, true), ['asleep']);
  assert.deepEqual(run(p, 7), ['end']);
});
