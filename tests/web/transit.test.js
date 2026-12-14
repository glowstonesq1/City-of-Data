import test from 'node:test'; import assert from 'node:assert/strict';
import { quote, bestQuote, STOPS, MODES, stopNear, routeLen } from '../../docs/game/transit.js';

test('trains run 05:00 to midnight; a night traveller must take a taxi', () => {
  assert.ok(quote('shivneri', 'girni', 'train', 9).ok); assert.ok(!quote('shivneri', 'girni', 'train', 2).ok); assert.match(quote('shivneri', 'girni', 'train', 2).reason, /not running/);
  assert.ok(quote('shivneri', 'girni', 'taxi', 2).ok); assert.equal(bestQuote('shivneri', 'girni', 2).mode, 'taxi'); assert.equal(bestQuote('shivneri', 'girni', 12).mode, 'train');
});
test('fare grows with distance, is symmetric, and a taxi costs more than the train', () => {
  const near = quote('shivneri', 'maidan', 'bus', 12), far = quote('shivneri', 'kinara', 'bus', 12); assert.ok(far.fare > near.fare);
  assert.equal(quote('girni', 'kinara', 'train', 12).fare, quote('kinara', 'girni', 'train', 12).fare); assert.ok(quote('shivneri', 'kinara', 'taxi', 12).fare > quote('shivneri', 'kinara', 'train', 12).fare);
});
test('only served stops can be used; you cannot travel to where you already are', () => {
  assert.ok(!quote('ranade', 'girni', 'train', 12).ok); assert.match(quote('ranade', 'girni', 'train', 12).reason, /does not serve/); assert.ok(!quote('girni', 'girni', 'bus', 12).ok);
});
test('every stop has a sensible position and connects to the others by some mode in daytime', () => {
  const ids = Object.keys(STOPS); for (const a of ids) for (const b of ids) if (a !== b) assert.ok(bestQuote(a, b, 12), `${a}->${b}`);
  for (const m of Object.values(MODES)) assert.ok(m.to > m.from);
});
test('stopNear finds the closest stop within range and nothing far away', () => { assert.equal(stopNear(1, -28), 'shivneri'); assert.equal(stopNear(500, 500), null); assert.ok(routeLen('shivneri', 'kinara', 'train') > 250); });
