import test from 'node:test'; import assert from 'node:assert/strict';
import { PROFILES, ORDER, detectProfile, DynRes, pixelRatioFor, parseSetting } from '../../docs/game/quality.js';

const run = (d, ms, seconds) => { let dropped = false; for (let t = 0; t < seconds; t += ms / 1000) { d.update(ms); dropped = dropped || d.dropProfile; } return dropped; };

test('profiles are ordered from heavy to light on every cost axis', () => {
  for (let i = 1; i < ORDER.length; i++) { const a = PROFILES[ORDER[i - 1]], b = PROFILES[ORDER[i]]; assert.ok(b.pixelCap <= a.pixelCap && b.shadowHalf <= a.shadowHalf && b.shadowMap <= a.shadowMap && b.minScale <= a.minScale && b.targetMs >= a.targetMs, ORDER[i]); }
  assert.equal(PROFILES.low.shadowHalf, 0, 'low has no shadows');
  for (let i = 1; i < ORDER.length; i++) { const a = PROFILES[ORDER[i - 1]], b = PROFILES[ORDER[i]]; assert.ok(b.npcRange <= a.npcRange && b.detail <= a.detail && (a.npcShadows || !b.npcShadows), `${b.id} never asks for more pedestrian or detail work than ${a.id}`); }
  assert.ok(PROFILES.high.npcShadows && !PROFILES.medium.npcShadows && !PROFILES.low.npcShadows, 'pedestrian shadows are a High-only cost');
});

test('detectProfile: phones never start on high; weak machines start low; a good desktop starts high', () => {
  assert.equal(detectProfile({ touch: true, dpr: 3, cores: 8, memoryGB: 8, width: 390, height: 844 }), 'medium');
  assert.equal(detectProfile({ touch: true, dpr: 2, cores: 4, memoryGB: 4, width: 390, height: 844 }), 'low');
  assert.equal(detectProfile({ touch: true, dpr: 2, cores: 6, memoryGB: 2, width: 768, height: 1024 }), 'low');
  assert.equal(detectProfile({ touch: false, dpr: 1, cores: 8, memoryGB: 16, width: 1920, height: 1080 }), 'high');
  assert.equal(detectProfile({ touch: false, dpr: 2, cores: 4, memoryGB: 8, width: 2560, height: 1440 }), 'medium');
  assert.equal(detectProfile({ touch: false, dpr: 1, cores: 2, memoryGB: 8, width: 1366, height: 768 }), 'low');
  assert.equal(detectProfile(), 'high', 'no information: assume a desktop');
});

test('DynRes lowers the render scale when frames are too slow, down to the profile floor, then asks to drop a profile', () => {
  const d = new DynRes(PROFILES.high);
  assert.equal(d.scale, 1);
  const dropped = run(d, 50, 30);                                   // 20 fps against a 58 fps budget
  assert.equal(d.scale, PROFILES.high.minScale);
  assert.ok(dropped, 'floor reached and still slow: ask for the next profile down');
});

test('DynRes recovers resolution when there is headroom, and never overshoots 1', () => {
  const d = new DynRes(PROFILES.high); run(d, 50, 10); assert.ok(d.scale < 1);
  const low = d.scale; run(d, 8, 30); assert.ok(d.scale > low, 'recovered'); assert.equal(d.scale, 1);
});

test('DynRes ignores a tab-switch spike and holds steady inside the budget', () => {
  const d = new DynRes(PROFILES.medium); run(d, 20, 5);
  for (let i = 0; i < 30; i++) d.update(4000);                      // returning to a hidden tab: 4 s "frames"
  run(d, 20, 5); assert.equal(d.scale, 1, 'spikes are not a performance signal');
  assert.ok(!run(d, 25, 20), 'a frame time between the budget and 1.15x of it must not trigger a drop');
});

test('a slow phone on medium ends at a lower scale; a fast one stays at full resolution', () => {
  const slow = new DynRes(PROFILES.medium), fast = new DynRes(PROFILES.medium);
  run(slow, 40, 20); run(fast, 14, 20);
  assert.ok(slow.scale < 1 && fast.scale === 1);
});

test('pixelRatioFor caps the device ratio by profile and scales it, never below 0.5', () => {
  assert.equal(pixelRatioFor(PROFILES.high, 3, 1), 2);
  assert.equal(pixelRatioFor(PROFILES.medium, 3, 1), 1.5);
  assert.equal(pixelRatioFor(PROFILES.low, 3, 0.5), 0.5);
  assert.equal(pixelRatioFor(PROFILES.high, 1, 0.7), 0.7);
  assert.equal(pixelRatioFor(PROFILES.low, 1, 0.1), 0.5);
});

test('parseSetting accepts only the four known values', () => {
  assert.deepEqual(['high', 'medium', 'low', 'auto', 'ultra', null, undefined, ''].map(parseSetting), ['high', 'medium', 'low', 'auto', 'auto', 'auto', 'auto', 'auto']);
});
