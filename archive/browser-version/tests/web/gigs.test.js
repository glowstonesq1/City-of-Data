import test from 'node:test'; import assert from 'node:assert/strict';
import { genGig, genBoard, gradeRound, roundPay, rewardFor, rankMult, GIG_KINDS } from '../../docs/game/gigs.js';
import { makeRng } from '../../docs/game/rng.js';

const NAMES = ['PHARMACY', 'BAKERY', 'SWEET MART', 'GUPTA HARDWARE', 'STATIONERS', 'FRESH FRUITS', 'KISHOR TAILORS', 'DESHMUKH PRESS', 'FLOWERS', 'UDUPI CAFE', 'JUICE CENTER', 'BOOK STALL'];
const places = []; let id = 0; const rng0 = makeRng(1);
for (let i = 0; i < 44; i++) places.push({ id: 'p' + id++, name: i < NAMES.length ? NAMES[i] : `HOUSE ${i}`, kind: i < 24 ? 'shop' : i < 38 ? 'door' : 'stop', district: 'x', x: rng0() * 400, z: rng0() * 300 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) * 1.2;
const world = (o = {}) => ({ places, dist, rank: 0, day: 1, raining: false, hasAuto: true, ownAuto: false, ...o });

test('every kind of gig can be generated and is internally consistent', () => {
  const rng = makeRng(2);
  for (const kind of GIG_KINDS) { let g = null; for (let i = 0; i < 30 && !g; i++) g = genGig(rng, world(), kind); assert.ok(g, kind); assert.equal(g.kind, kind); assert.ok(g.steps.length >= 2 && g.reward > 0 && g.limit > 30 && g.xp > 0, kind); for (const s of g.steps) assert.ok(s.place && s.act); }
});
test('hundreds of distinct gigs: >600 unique across 4000 draws at one rank', () => {
  const rng = makeRng(3), seen = new Set(); for (let i = 0; i < 4000; i++) { const g = genGig(rng, world(), rng.pick(GIG_KINDS)); if (g) seen.add(g.sig); }
  assert.ok(seen.size > 600, `only ${seen.size} unique gigs`);
});
test('a board has variety, no duplicates, and is reproducible from the seed', () => {
  const a = genBoard(makeRng(5), world(), 4), b = genBoard(makeRng(5), world(), 4); assert.deepEqual(a.map(g => g.sig), b.map(g => g.sig)); assert.equal(new Set(a.map(g => g.sig)).size, a.length); assert.ok(new Set(a.map(g => g.kind)).size >= 3);
});
test('rides need an auto; owning it keeps the whole fare', () => {
  const rng = makeRng(6); assert.equal(genGig(rng, world({ hasAuto: false }), 'ride'), null); assert.ok(!genBoard(rng, world({ hasAuto: false }), 5).some(g => g.kind === 'ride'));
  const own = []; const bor = []; for (let s = 1; s < 30; s++) { const o = genGig(makeRng(s), world({ ownAuto: true }), 'ride'), b = genGig(makeRng(s), world({ ownAuto: false }), 'ride'); if (o && b) { own.push(o.reward); bor.push(b.reward); } }
  assert.ok(own.length > 5 && own.every((r, i) => r > bor[i]));
});
test('pay rises with distance and rank; the limit is generous and longer in rain', () => {
  assert.ok(rewardFor('parcel', 200, 0) > rewardFor('parcel', 50, 0)); assert.ok(rewardFor('parcel', 100, 3) > rewardFor('parcel', 100, 0)); assert.ok(rankMult(5) > rankMult(0));
  const a = genGig(makeRng(8), world({ raining: false }), 'parcel'), b = genGig(makeRng(8), world({ raining: true }), 'parcel'); assert.ok(b.limit > a.limit);
});
test('multi-drop: the stored best order is optimal, grading is honest, and pay rewards efficiency', () => {
  const g = genGig(makeRng(9), world(), 'multidrop'); assert.ok(g.steps.length >= 4); const n = g.steps.length - 1;
  const best = gradeRound(g, g.bestOrder); assert.ok(Math.abs(best.eff - 1) < 1e-9);
  const rev = gradeRound(g, [...g.bestOrder].reverse()); assert.ok(rev.eff <= 1 && rev.cost >= best.cost - 1e-9);
  let worst = 1; const perm = (a, k = 0) => { if (k === a.length) { worst = Math.min(worst, gradeRound(g, a).eff); return; } for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; perm(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
  perm(Array.from({ length: n }, (_, i) => i + 1)); assert.ok(worst < 0.95, 'there should be clearly worse orders'); assert.ok(roundPay(g, 1) > roundPay(g, worst));
});
test('gigs are solvable: every place is reachable and distances are positive', () => {
  const rng = makeRng(10); for (let i = 0; i < 300; i++) { const g = genGig(rng, world({ rank: rng.int(0, 5) }), rng.pick(GIG_KINDS)); if (!g) continue; assert.ok(Number.isFinite(g.dist) && g.dist > 0); assert.notEqual(g.steps[0].place, g.steps[1].place); }
});
