import test from 'node:test'; import assert from 'node:assert/strict';
import { TrafficSim, ROUTES } from '../../docs/game/trafficsim.js';
import { makeRng } from '../../docs/game/rng.js';

function run(mode, seed, secs = 900, demand = 1) { const s = new TrafficSim({ rng: makeRng(seed), mode, demand }); for (let t = 0; t < secs; t += 0.1) s.step(0.1); return s; }
const avg = s => s.totalDelay / Math.max(1, s.crossed);

test('vehicles never overlap or pass through each other in a lane', () => {
  const s = new TrafficSim({ rng: makeRng(3), mode: 'fixed' }); let minGap = 1e9;
  for (let t = 0; t < 400; t += 0.1) { s.step(0.1); for (const r of s.routes) for (let i = 1; i < r.list.length; i++) minGap = Math.min(minGap, (r.list[i - 1].s - r.list[i - 1].len / 2) - (r.list[i].s + r.list[i].len / 2)); }
  assert.ok(minGap > -0.05, `bumper gap went to ${minGap.toFixed(2)}`);
});
test('red light stops traffic: no vehicle crosses its stop line while its signal is red', () => {
  const s = new TrafficSim({ rng: makeRng(4), mode: 'fixed' }); let violations = 0;
  for (let t = 0; t < 600; t += 0.1) { const before = s.routes.filter(r => r.axis).flatMap(r => r.list.map(v => [v, r, v.crossed])); s.step(0.1); for (const [v, r, was] of before) if (!was && v.crossed && s.signalFor(r) === 'r' && s.ctrl.t > 0.6 && !(s.ctrl.phase.startsWith('AR'))) violations++; }
  assert.equal(violations, 0);
});
test('signal cycle is safe: both axes are never green or yellow at the same time', () => { const s = new TrafficSim({ rng: makeRng(5), mode: 'adaptive' }); for (let t = 0; t < 600; t += 0.1) { s.step(0.1); assert.ok(!(s.ctrl.ns !== 'r' && s.ctrl.ew !== 'r')); } });
test('traffic stops for a blocker (pedestrian/player) in the lane', () => {
  const s = new TrafficSim({ rng: makeRng(6), mode: 'fixed', junction: false }); const BL = 120, block = r => r.id === 'sr_e' ? BL : null;
  const behind = new Set(); let worst = -1e9, stoppedBehind = 0;
  for (let t = 0; t < 120; t += 0.1) { s.step(0.1, { block }); for (const v of s.byId.sr_e.list) { const f = v.s + v.len / 2; if (!behind.has(v.id) && f <= BL - 0.5 && !v._seen) { behind.add(v.id); } v._seen = true; if (behind.has(v.id)) { worst = Math.max(worst, f - BL); if (v.v < 0.2 && f > BL - 8) stoppedBehind++; } } }
  assert.ok(behind.size > 3, 'test needs vehicles approaching the blocker'); assert.ok(worst < 0.2, `a vehicle ran ${worst.toFixed(2)}m into the blocker`); assert.ok(stoppedBehind > 0, 'vehicles should queue up behind it');
});
test('adaptive signals cut average delay under uneven demand (several seeds)', () => {
  let better = 0, f = 0, a = 0; const N = 6;
  for (let seed = 11; seed < 11 + N; seed++) { const df = avg(run('fixed', seed)), da = avg(run('adaptive', seed)); f += df; a += da; if (da < df) better++; }
  assert.ok(better >= N - 1, `adaptive better on ${better}/${N} seeds`); assert.ok(a < f * 0.9, `adaptive ${(a / N).toFixed(2)}s vs fixed ${(f / N).toFixed(2)}s`);
});
test('with equal demand on both axes the adaptive rule is not wildly worse than fixed', () => {
  const eq = ROUTES.map(r => ({ ...r, density: r.axis ? 2.5 : r.density })); let f = 0, a = 0;
  for (const seed of [21, 22, 23]) { for (const [mode, acc] of [['fixed', 'f'], ['adaptive', 'a']]) { const s = new TrafficSim({ rng: makeRng(seed), routes: eq, mode }); for (let t = 0; t < 900; t += 0.1) s.step(0.1); if (acc === 'f') f += avg(s); else a += avg(s); } }
  assert.ok(a < f * 1.35, `adaptive ${a.toFixed(1)} vs fixed ${f.toFixed(1)}`);
});
test('adaptive controller gives the longer green to the longer queue; fixed controller ignores queues', () => {
  const mk = mode => { const s = new TrafficSim({ rng: makeRng(1), mode }); s.queue = ax => ax === 'NS' ? 12 : 1; s.ctrl._enter('NS_G', s); return s.ctrl; };
  const a = mk('adaptive'), f = mk('fixed'); assert.ok(a.lastSplit.ns > a.lastSplit.ew + 6 && a.dur === a.lastSplit.ns); assert.equal(f.lastSplit.ns, f.lastSplit.ew);
});
test('held vehicle stops (argument event) and followers queue behind it; heavy-rain speed factor slows free flow', () => {
  const s = new TrafficSim({ rng: makeRng(8), mode: 'fixed', junction: false }); for (let t = 0; t < 20; t += 0.1) s.step(0.1);
  const lead = s.byId.sr_e.list.find(v => v.s > 60 && v.s < 200); lead.hold = 60; for (let t = 0; t < 30; t += 0.1) s.step(0.1); assert.ok(lead.v < 0.2, 'held vehicle should be stopped'); const f = s.byId.sr_e.list[s.byId.sr_e.list.indexOf(lead) + 1]; assert.ok(f && f.v < 0.5, 'follower should be queued behind'); assert.ok((lead.s - lead.len / 2) - (f.s + f.len / 2) > -0.05, 'no overlap');
  const fast = new TrafficSim({ rng: makeRng(9), junction: false }), slow = new TrafficSim({ rng: makeRng(9), junction: false }); slow.speedFactor = 0.8;
  const avgV = x => { for (let t = 0; t < 60; t += 0.1) x.step(0.1); return x.vehicles.reduce((a, v) => a + v.v, 0) / x.vehicles.length; }; assert.ok(avgV(slow) < avgV(fast) * 0.92);
});
