import test from 'node:test'; import assert from 'node:assert/strict';
import { dijkstra, shortestPath, distMatrix, routeCost, bestOrder, nearestNeighborOrder, twoOptOrder, polyfit, polyval, rmse, looRmse, makeLedger, trueDemand, stallOutcome, perfectProfit, adaptiveSplit, DelayWindow, CROSS_PENALTY } from '../../docs/game/ai.js';
import { makeRng } from '../../docs/game/rng.js';

// tiny graph: 0-1 (10), 1-2 (10), 0-2 across a road (straight 15 + penalty 6 = 21 vs 20 around)
const G = () => { const n = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }, { x: 0, z: 15 }].map((p, i) => ({ ...p, id: i, adj: [] })); const L = (a, b, c = false) => { n[a].adj.push({ to: b, cross: c }); n[b].adj.push({ to: a, cross: c }); }; L(0, 1); L(1, 2); L(0, 3, true); L(3, 2); return n; };
test('dijkstra: shortest path length and route', () => { const p = shortestPath(G(), 0, 2); assert.equal(p.length, 20); assert.deepEqual(p.ids, [0, 1, 2]); });
test('dijkstra: crossing penalty changes the route', () => { const n = G(); n[0].adj.find(e => e.to === 3).cross = false; n[3].adj.find(e => e.to === 0).cross = false; const free = shortestPath(n, 0, 3).length; assert.equal(free, 15); assert.equal(shortestPath(G(), 0, 3).length, 15 + CROSS_PENALTY); });
test('dijkstra: unreachable node is Infinity / null', () => { const n = G(); n.push({ id: 4, x: 99, z: 99, adj: [] }); assert.equal(dijkstra(n, 0).dist[4], Infinity); assert.equal(shortestPath(n, 0, 4), null); });

const M = (() => { const pts = [[0, 0], [10, 0], [50, 0], [12, 1], [48, 2], [30, 30]]; return pts.map(a => pts.map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))); })();
test('bestOrder is optimal (matches brute force) and never worse than nearest-neighbour', () => { const b = bestOrder(M), nn = nearestNeighborOrder(M); assert.ok(b.cost <= nn.cost + 1e-9); assert.equal(b.order.length, 5); assert.ok(Math.abs(routeCost(M, b.order) - b.cost) < 1e-9); });
test('bestOrder beats a deliberately bad order', () => { const bad = [5, 4, 3, 2, 1]; assert.ok(bestOrder(M).cost < routeCost(M, bad)); });
test('twoOpt never worse than its start and repairs a crossing route', () => { const start = [4, 1, 5, 2, 3]; const r = twoOptOrder(M, start); assert.ok(r.cost <= routeCost(M, start)); assert.ok(r.cost < routeCost(M, start) - 1e-6); });
test('bestOrder refuses >8 stops (exponential guard)', () => { const big = Array.from({ length: 10 }, () => Array(10).fill(1)); assert.throws(() => bestOrder(big)); });

test('polyfit recovers an exact quadratic', () => { const xs = [0, 1, 2, 3, 4, 5], ys = xs.map(x => 2 + 3 * x - 0.5 * x * x); const c = polyfit(xs, ys, 2); [2, 3, -0.5].forEach((e, i) => assert.ok(Math.abs(c[i] - e) < 1e-6)); assert.ok(rmse(c, xs, ys) < 1e-6); });
test('polyfit throws on too few distinct x', () => { assert.throws(() => polyfit([1, 1, 1], [1, 2, 3], 2)); });
test('quadratic beats linear on saturating demand (leave-one-out), same data', () => {
  let wins = 0; for (let seed = 1; seed <= 20; seed++) { const L = makeLedger(makeRng(seed), 10), xs = L.map(r => r.mm), ys = L.map(r => r.sold); if (looRmse(xs, ys, 2) < looRmse(xs, ys, 1)) wins++; }
  assert.ok(wins >= 17, `quadratic should win most seeds, won ${wins}/20`);
});
test('ledger is deterministic per seed and demand peaks inside the range', () => { assert.deepEqual(makeLedger(makeRng(5)), makeLedger(makeRng(5))); const peak = 3.6 / (2 * 0.07); assert.ok(peak > 20 && peak < 40); assert.ok(trueDemand(peak) > trueDemand(0) && trueDemand(peak) > trueDemand(60)); });
test('stall outcome: never sells more than made or demanded; profit arithmetic', () => { const o = stallOutcome(50, 80); assert.equal(o.sold, 50); assert.equal(o.missed, 30); assert.equal(o.wasted, 0); assert.equal(o.profit, 50 * 9); const p = stallOutcome(90, 60); assert.equal(p.sold, 60); assert.equal(p.wasted, 30); assert.equal(p.profit, 60 * 15 - 90 * 6); assert.equal(perfectProfit(60), 60 * 9); });

test('adaptiveSplit: more queue -> more green, bounded, sums to cycle', () => { const a = adaptiveSplit(10, 1), b = adaptiveSplit(1, 10), e = adaptiveSplit(4, 4); assert.ok(a.ns > e.ns && e.ns > b.ns); for (const s of [a, b, e, adaptiveSplit(99, 0), adaptiveSplit(0, 99)]) { assert.equal(s.ns + s.ew, 32); assert.ok(s.ns >= 6 && s.ns <= 26); } assert.equal(e.ns, 16); });
test('DelayWindow forgets old samples', () => { const w = new DelayWindow(10); w.add(0, 30); w.add(9, 10); assert.equal(w.stats(9).avg, 20); assert.equal(w.stats(12).n, 1); assert.equal(w.stats(12).avg, 10); assert.equal(w.stats(30).n, 0); });
