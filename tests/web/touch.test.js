import test from 'node:test'; import assert from 'node:assert/strict';
import { stickFrom, zoneOf, lookFrom, driveKeys, runs, lookGain } from '../../docs/game/touchmath.js';

test('stick: dead zone, direction, full deflection and screen-up = forward', () => {
  assert.equal(stickFrom(3, 3, 60).mag, 0, 'tiny wobble is ignored');
  const f = stickFrom(0, -60, 60); assert.ok(f.y > 0.99 && Math.abs(f.x) < 1e-9, 'finger above the origin = forward');
  const r = stickFrom(60, 0, 60); assert.ok(r.x > 0.99 && Math.abs(r.y) < 1e-9);
  const half = stickFrom(0, -33, 60).mag; assert.ok(half > 0.3 && half < 0.6, 'ramps smoothly after the dead zone: ' + half);
  assert.equal(stickFrom(0, 0, 60).mag, 0);
});
test('stick: past the rim the origin follows the finger by the overshoot', () => {
  const s = stickFrom(0, -100, 60); assert.equal(s.mag, 1); assert.ok(Math.abs(s.oy - -40) < 1e-9 && Math.abs(s.ox) < 1e-9, JSON.stringify(s));
  const inside = stickFrom(20, 0, 60); assert.equal(inside.ox, 0);
});
test('zones: lower-left moves, everything else looks, and portrait gives the stick more width', () => {
  assert.equal(zoneOf(100, 300, 844, 390), 'move'); assert.equal(zoneOf(600, 300, 844, 390), 'look'); assert.equal(zoneOf(100, 40, 844, 390), 'look', 'top-left is not the stick');
  assert.equal(zoneOf(180, 600, 390, 844), 'move'); assert.equal(zoneOf(250, 600, 390, 844), 'look'); assert.equal(zoneOf(180, 200, 390, 844), 'look');
});
test('look: scales swipe distance and keeps direction', () => { const l = lookFrom(10, -5); assert.equal(l.dx, 10 * lookGain); assert.equal(l.dy, -5 * lookGain); });
test('driving: stick becomes W/A/S/D only past the threshold, diagonals give two keys', () => {
  assert.deepEqual(driveKeys({ x: 0.1, y: 0.2 }), []); assert.deepEqual(driveKeys({ x: 0, y: 0.9 }), ['KeyW']); assert.deepEqual(driveKeys({ x: -0.7, y: -0.7 }).sort(), ['KeyA', 'KeyS']);
});
test('run: only near-full deflection sprints', () => { assert.ok(runs({ mag: 0.95 })); assert.ok(!runs({ mag: 0.8 })); });
