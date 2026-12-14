import test from 'node:test'; import assert from 'node:assert/strict';
import { dayRainMm, forecastMm, rankOf, RANKS, HOMES, BIZ, newBiz, suggestQty, dayClose, bizMean, bizCap, canBuyHome, upgradeCost } from '../../docs/game/economy.js';
import { makeRng } from '../../docs/game/rng.js';

const mk = (o = {}) => ({ cash: 1000, homeTier: 0, owed: 0, biz: [], ledger: [], seed: 7, ...o });

test('rain is reproducible per (seed, day), within monsoon range, and varied', () => {
  const a = [...Array(60)].map((_, d) => dayRainMm(5, d)), b = [...Array(60)].map((_, d) => dayRainMm(5, d));
  assert.deepEqual(a, b); assert.ok(a.every(v => v >= 0 && v <= 58)); assert.ok(new Set(a.map(Math.round)).size > 20); assert.notDeepEqual(a, [...Array(60)].map((_, d) => dayRainMm(6, d)));
});
test('forecast is honest: close to the truth on average but not equal to it', () => {
  let err = 0, same = 0; const N = 400; for (let d = 1; d <= N; d++) { const e = Math.abs(forecastMm(9, d) - dayRainMm(9, d)); err += e; if (e === 0) same++; }
  assert.ok(err / N > 2 && err / N < 8, `mean abs error ${(err / N).toFixed(2)} mm`); assert.ok(same < N * 0.15);
});
test('ranks are monotonic and the top rank has no next', () => {
  for (let i = 1; i < RANKS.length; i++) assert.ok(RANKS[i].xp > RANKS[i - 1].xp);
  assert.equal(rankOf(0).title, 'Newcomer'); assert.equal(rankOf(60).i, 1); assert.equal(rankOf(59).i, 0); assert.equal(rankOf(99999).next, null);
});
test('homes: only the next tier up can be bought, and only with enough cash', () => {
  assert.ok(!canBuyHome({ homeTier: 0, cash: 100 }, 1)); assert.ok(canBuyHome({ homeTier: 0, cash: HOMES[1].price }, 1)); assert.ok(!canBuyHome({ homeTier: 0, cash: 99999 }, 2));
  for (let i = 1; i < HOMES.length; i++) assert.ok(HOMES[i].price > HOMES[i - 1].price);
});
test('end of day: upkeep is paid, a shortfall is carried (never negative cash, never evicted)', () => {
  const S = mk({ cash: 100 }); const r = dayClose(S, 1, makeRng(1)); assert.equal(S.cash, 70); assert.equal(r.upkeep, 30);
  const P = mk({ cash: 10 }); dayClose(P, 1, makeRng(1)); assert.equal(P.cash, 0); assert.equal(P.owed, 20);
  dayClose(P, 2, makeRng(1)); assert.equal(P.owed, 50 /* 20 carried + 30 new, nothing to pay with */); assert.ok(P.cash >= 0);
});
test('end of day: a business turns a plan into sold/wasted/missed with correct arithmetic', () => {
  const S = mk({ cash: 0, homeTier: 1 }); const b = newBiz('cart', 'maidan', 1); b.plan = { qty: 20 }; S.biz.push(b);
  const rep = dayClose(S, 3, makeRng(2)), it = rep.biz[0], spec = BIZ.cart;
  assert.equal(it.made, 20); assert.equal(it.sold + it.wasted, 20); assert.equal(it.revenue, it.sold * spec.price); assert.equal(it.cost, 20 * spec.unit); assert.equal(it.profit, it.revenue - it.cost - it.wages);
  assert.ok(b.history.length === 1 && b.plan === null);
});
test('stock above capacity is clamped; helpers raise capacity', () => {
  const b = newBiz('cart', 'maidan', 1); assert.equal(bizCap(b), BIZ.cart.cap); b.staff = 1; assert.equal(bizCap(b), BIZ.cart.cap + BIZ.cart.help);
  const S = mk({ homeTier: 1, biz: [b] }); b.plan = { qty: 9999 }; const rep = dayClose(S, 1, makeRng(3)); assert.equal(rep.biz[0].made, bizCap(b));
});
test('underpaying helpers costs trust over time; fair wages do not', () => {
  let trustUnfair = 0, trustFair = 0;
  for (let seed = 1; seed <= 8; seed++) for (const fair of [true, false]) {
    const b = newBiz('cart', 'maidan', 1); b.staff = 1; b.fair = fair; const S = mk({ homeTier: 1, cash: 5000, biz: [b], seed }); const rng = makeRng(seed);
    for (let d = 1; d <= 30; d++) { b.staff = Math.max(b.staff, 1); const r = dayClose(S, d, rng); if (fair) trustFair += r.trust; else trustUnfair += r.trust; }
  }
  assert.equal(trustFair, 0); assert.ok(trustUnfair < -10, `unfair trust ${trustUnfair}`);
});
test('suggestQty ignores stock-out days (they hide demand) and falls back honestly with little data', () => {
  const b = newBiz('stall', 'station', 1); assert.equal(suggestQty(b, 20).degree, 0); assert.match(suggestQty(b, 20).note, /No sales history/);
  const rng = makeRng(11); for (let d = 0; d < 14; d++) { const mm = [0, 5, 12, 20, 26, 33, 41, 50][d % 8]; b.history.push({ day: d, mm, made: 130, sold: Math.round(bizMean(b, mm) + (rng() - 0.5) * 6), capped: false }); }
  const withClear = suggestQty(b, 25); assert.ok(withClear.n === 14 && withClear.degree >= 1);
  const capped = newBiz('stall', 'station', 1); for (let d = 0; d < 14; d++) capped.history.push({ day: d, mm: 10, made: 40, sold: 40, capped: true });
  assert.ok(suggestQty(capped, 10).degree === 0, 'all days capped -> no clear data'); 
});
test('planning from your own data beats the usual human habits (copy yesterday, or one small fixed batch)', () => {
  const total = (policy) => { let sum = 0; for (let seed = 1; seed <= 10; seed++) {
    const b = newBiz('stall', 'station', 1); const S = mk({ cash: 0, homeTier: 1, biz: [b], seed }); const rng = makeRng(seed + 100); let profit = 0;
    for (let d = 1; d <= 40; d++) { b.plan = { qty: policy(b, forecastMm(seed, d)) }; profit += dayClose(S, d, rng).biz[0].profit; } sum += profit; } return sum; };
  const yesterday = total(b => { const l = b.history[b.history.length - 1]; return l ? l.sold : 55; }), fixed60 = total(() => 60), smart = total((b, fm) => suggestQty(b, fm).qty);
  assert.ok(smart > yesterday * 1.3, `smart ${smart} vs copy-yesterday ${yesterday}`); assert.ok(smart > fixed60 * 1.18, `smart ${smart} vs fixed 60 ${fixed60}`);
  // honest limit: a big fixed batch is also good here, because a spare vada pav costs less than a missed sale. We do not claim to beat it.
});
test('a perfect forecaster beats the player on a given day (the model has limits)', () => {
  const b = newBiz('stall', 'station', 1); const S = mk({ homeTier: 1, cash: 0, biz: [b], seed: 4 }); b.plan = { qty: Math.round(bizMean(b, dayRainMm(4, 2))) }; const best = dayClose(S, 2, makeRng(9)).biz[0].profit;
  const S2 = mk({ homeTier: 1, cash: 0, biz: [newBiz('stall', 'station', 1)], seed: 4 }); S2.biz[0].plan = { qty: 5 }; const bad = dayClose(S2, 2, makeRng(9)).biz[0].profit; assert.ok(best > bad);
});
test('upgrade path: cart -> stall -> shop, nothing beyond', () => { assert.ok(upgradeCost({ kind: 'cart' }) > 0); assert.ok(upgradeCost({ kind: 'stall' }) > upgradeCost({ kind: 'cart' })); assert.equal(upgradeCost({ kind: 'shop' }), null); });
test('regression: identical rainfall on every recorded day does not crash the planner', () => {
  const b = newBiz('cart', 'maidan', 1); for (let d = 0; d < 8; d++) b.history.push({ day: d, mm: 0, made: 60, sold: 30 + d, capped: false });
  const s = suggestQty(b, 12); assert.equal(s.degree, 0); assert.ok(s.qty >= 30 && s.qty <= bizCap(b)); assert.match(s.note, /same rain/);
});
test('the planner follows the rain: with a clear history, more forecast rain means more stock (up to the flood peak)', () => {
  const b = newBiz('stall', 'station', 1), rng = makeRng(21); for (let d = 0; d < 20; d++) { const mm = [0, 4, 9, 14, 20, 27, 33, 41, 50, 58][d % 10]; b.history.push({ day: d, mm, made: 130, sold: Math.round(bizMean(b, mm) + (rng() - 0.5) * 4), capped: false }); }
  const q0 = suggestQty(b, 0).qty, q25 = suggestQty(b, 25).qty, q58 = suggestQty(b, 58).qty; assert.ok(q25 > q0 + 15, `${q0} -> ${q25}`); assert.ok(q58 < q25, 'floods cut demand, the curve should know'); assert.equal(suggestQty(b, 25).degree, 2);
});
test('selling: you can never sell more than you made or than people wanted; a sell-out is flagged as hidden demand', () => {
  const big = newBiz('cart', 'maidan', 1); big.plan = { qty: 70 }; const S = mk({ homeTier: 1, cash: 0, biz: [big], seed: 3 }); const r = dayClose(S, 1, makeRng(5)).biz[0];
  assert.ok(r.sold < r.made && r.wasted > 0, 'a cart making 70 on an average day must have leftovers'); assert.ok(r.demandSeen !== null);
  const tiny = newBiz('cart', 'maidan', 1); tiny.plan = { qty: 5 }; const T = mk({ homeTier: 1, cash: 0, biz: [tiny], seed: 3 }); const t = dayClose(T, 1, makeRng(5)).biz[0];
  assert.equal(t.sold, 5); assert.ok(t.missed > 10); assert.equal(t.demandSeen, null, 'when you sell out you never learn true demand'); assert.equal(tiny.history[0].capped, true);
});
