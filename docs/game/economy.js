/* Pure economy for the story layer: homes, ranks, businesses and the end-of-day close. No DOM, no three.js.
   Unit-tested in tests/web/economy.test.js. Prices are game-scale rupees, not real Mumbai prices (see D-14). */
import { trueDemand, gauss, polyfit, polyval, looRmse } from './ai.js';
import { makeRng } from './rng.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- homes ---------- */
export const HOMES = [
  { id: 0, name: 'Chawl room 7', where: 'Aaji Niwas, Ranade Nagar', price: 0, upkeep: 30, size: [5.2, 4.2], blurb: 'One room, one window, a shared tap down the corridor. Aaji collects rent when she remembers.' },
  { id: 1, name: '1 BHK, Ranade Heights', where: 'Ranade Nagar', price: 2500, upkeep: 15, size: [8.5, 6.5], blurb: 'A proper bedroom, a sofa and a door you can lock.' },
  { id: 2, name: '2 BHK, Maidan View', where: 'Ranade Nagar', price: 7000, upkeep: 30, size: [11, 8], blurb: 'Space for family to visit. You can hear the cricket from the balcony.' },
  { id: 3, name: 'Sea-facing flat, Sagar Kinara', where: 'Sagar Kinara', price: 18000, upkeep: 60, size: [14, 9], blurb: 'The whole wall is a window. On clear nights you can see the ferries.' },
];
export const canBuyHome = (S, tier) => { const h = HOMES[tier]; return !!h && tier === S.homeTier + 1 && S.cash >= h.price; };

/* ---------- ranks ---------- */
export const RANKS = [
  { xp: 0, title: 'Newcomer' }, { xp: 60, title: 'Runner' }, { xp: 200, title: 'Regular' },
  { xp: 500, title: 'Local hand' }, { xp: 1100, title: 'Neighbourhood name' }, { xp: 2200, title: 'City pro' },
];
export function rankOf(xp) {
  let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  const next = RANKS[i + 1] || null;
  return { i, title: RANKS[i].title, next: next && next.title, toNext: next ? next.xp - xp : 0, progress: next ? (xp - RANKS[i].xp) / (next.xp - RANKS[i].xp) : 1 };
}

/* ---------- weather: the hidden truth and the forecast the player can see ---------- */
/** Rain that will actually fall on `day`, in mm. Deterministic per (seed, day). Monsoon-skewed. */
export function dayRainMm(seed, day) {
  const r = makeRng((seed * 7919 + day * 104729) | 0); const roll = r();
  const mm = roll < 0.16 ? 0 : roll < 0.34 ? 2 + r() * 6 : roll < 0.7 ? 8 + r() * 14 : roll < 0.92 ? 22 + r() * 14 : 36 + r() * 22;
  return Math.round(mm * 10) / 10;
}
/** What the phone forecast says for `day`: the truth plus honest forecast error (about 6 mm). */
export function forecastMm(seed, day) {
  const r = makeRng((seed * 3571 + day * 15485863) | 0);
  return Math.round(clamp(dayRainMm(seed, day) + gauss(r) * 6, 0, 60) * 10) / 10;
}

/** Typical size of the forecast's rain error, in mm (matches forecastMm). */
export const FORECAST_SIGMA = 6;
/** Upper-tail normal quantile for a critical ratio in (0.5, 0.97): Shore's approximation, good to ~0.05. */
const z = cr => { const p = clamp(cr, 0.5, 0.97); return p <= 0.5 ? 0 : 5.5556 * (1 - Math.pow((1 - p) / p, 0.1186)); };

/* ---------- businesses ---------- */
export const BIZ = {
  cart:  { name: 'Vada pav cart',        buy: 900,  price: 15, unit: 6,  cap: 70,  scale: 0.55, noise: 4,  wage: 35, help: 25, maxStaff: 1 },
  stall: { name: 'Chaat stall',          buy: 2800, price: 22, unit: 9,  cap: 130, scale: 1.0,  noise: 6,  wage: 45, help: 45, maxStaff: 2 },
  shop:  { name: 'Snacks & tiffin shop', buy: 8000, price: 28, unit: 11, cap: 260, scale: 1.8,  noise: 9,  wage: 50, help: 80, maxStaff: 3 },
};
/** Where a business can be set up. `factor` scales footfall. */
export const SPOTS = {
  station:  { name: 'Station forecourt', factor: 1.25 },
  maidan:   { name: 'Maidan gate',       factor: 0.9 },
  promenade:{ name: 'Kinara promenade',  factor: 1.15 },
  mill:     { name: 'Girni canteen lane', factor: 1.0 },
  market:   { name: 'Market Road',       factor: 1.1 },
};
export const nextTier = kind => kind === 'cart' ? 'stall' : kind === 'stall' ? 'shop' : null;
export const upgradeCost = b => { const n = nextTier(b.kind); return n ? Math.round((BIZ[n].buy - BIZ[b.kind].buy * 0.5) / 10) * 10 : null; };

export function newBiz(kind, spot, day, id) { return { id: id || `${kind}@${spot}`, kind, spot, since: day, staff: 0, fair: true, plan: null, history: [] }; }
/** How much the player can make tomorrow at most. */
export const bizCap = b => BIZ[b.kind].cap + b.staff * BIZ[b.kind].help;
/** Expected demand for a given rain (what a perfect forecaster would aim at). */
export const bizMean = (b, mm) => trueDemand(mm) * BIZ[b.kind].scale * (SPOTS[b.spot] ? SPOTS[b.spot].factor : 1);

/** Suggest how many to make from a business's own history. Honest about stock-outs hiding demand. */
export function suggestQty(b, mmForecast, degree = 'auto') {
  const spec = BIZ[b.kind], h = b.history.filter(r => !r.capped);        // a day that sold out says "at least", not "exactly"
  const cap = bizCap(b);
  if (h.length < 4) {
    const recent = b.history.slice(-4); const base = recent.length ? recent.reduce((s, r) => s + r.sold, 0) / recent.length * 1.1 : spec.cap * 0.55;
    return { qty: clamp(Math.round(base), 5, cap), degree: 0, n: h.length, rmse: null, note: recent.length ? 'Not enough clear days to fit a line yet; using your recent sales plus 10%.' : 'No sales history yet; a cautious starting guess.' };
  }
  const xs = h.map(r => r.mm), ys = h.map(r => r.sold); let d = degree;
  if (new Set(xs.map(x => Math.round(x * 2))).size < 2) { const avg = ys.reduce((s, y) => s + y, 0) / ys.length; return { qty: clamp(Math.round(avg * 1.05), 5, cap), degree: 0, n: h.length, rmse: null, note: 'Every clear day had the same rain, so there is no pattern to fit yet; using your average sales plus 5%.' }; }
  if (d === 'auto') { const distinct = new Set(xs.map(x => Math.round(x))).size; d = distinct >= 5 && h.length >= 6 && looRmse(xs, ys, 2) < looRmse(xs, ys, 1) ? 2 : 1; }
  let c; try { c = polyfit(xs, ys, d); } catch { d = 1; c = polyfit(xs, ys, 1); }
  const err = Math.sqrt(xs.reduce((s, x, i) => s + (polyval(c, x) - ys[i]) ** 2, 0) / xs.length);
  const point = polyval(c, mmForecast), slope = (polyval(c, mmForecast + 3) - polyval(c, mmForecast - 3)) / 6;
  const sigma = Math.sqrt(err * err + (slope * FORECAST_SIGMA) ** 2), safety = z(((spec.price - spec.unit) / spec.price)) * sigma;     // asymmetric costs: missing a sale hurts more than a spare one
  return { qty: clamp(Math.round(point + safety), 5, cap), point: Math.round(point), safety: Math.round(safety), degree: d, n: h.length, rmse: err, note: (d === 2 ? 'A curve fits your clear days better than a straight line.' : 'A straight line is enough for the days you have so far.') + ` Includes ${Math.round(safety)} spare because a missed sale costs more than a spare one.` };
}

/* ---------- end of day ---------- */
/**
 * Close the day that just finished. Mutates S (a plain object) and returns a report.
 * S: { cash, homeTier, owed, biz[], ledger[], seed }; report.trust is a reputation change for the caller to apply.
 * Rain for the day is the hidden truth dayRainMm(seed, day); the plan was made from forecastMm.
 */
export function dayClose(S, day, rng) {
  const rep = { day, mm: dayRainMm(S.seed, day), lines: [], upkeep: 0, shortfall: 0, biz: [], net: 0, trust: 0 };
  const home = HOMES[S.homeTier];
  if (home.upkeep) {
    const due = home.upkeep + Math.min(S.owed, 200); const pay = Math.min(S.cash, due); S.cash -= pay; rep.upkeep = pay;
    const left = due - pay; S.owed = Math.max(0, left); if (left > 0) rep.shortfall = left;
    rep.lines.push(left > 0 ? `${S.homeTier === 0 ? 'Aaji' : 'The society'} is carrying ₹${left} for you. No hurry, but it adds up.` : `${S.homeTier === 0 ? 'Rent' : 'Society fee'} paid: ₹${pay}.`);
  }
  rep.net -= rep.upkeep;
  for (const b of S.biz) {
    const spec = BIZ[b.kind], plan = b.plan || { qty: suggestQty(b, forecastMm(S.seed, day)).qty };
    const cap = bizCap(b), made = clamp(Math.round(plan.qty), 0, cap);
    const demand = Math.max(0, Math.round(bizMean(b, rep.mm) + gauss(rng) * spec.noise * Math.sqrt(spec.scale)));
    const sold = Math.min(made, demand), revenue = sold * spec.price, cost = made * spec.unit, wages = b.staff * (b.fair ? spec.wage : Math.round(spec.wage * 0.6));
    const profit = revenue - cost - wages; S.cash = Math.max(0, S.cash + profit); rep.net += profit;
    b.history.push({ day, mm: rep.mm, made, sold, capped: sold === made && demand > made }); if (b.history.length > 40) b.history.shift();
    b.plan = null;
    const item = { id: b.id, name: `${spec.name} · ${SPOTS[b.spot].name}`, made, sold, demand: null, wasted: made - sold, missed: Math.max(0, demand - made), revenue, cost, wages, profit };
    item.demandSeen = sold < made ? demand : null; // only visible when you did not sell out
    rep.biz.push(item);
    if (!b.fair && b.staff && rng() < 0.35) { rep.trust -= 1; rep.lines.push(`Your helper at the ${spec.name.toLowerCase()} grumbled about the wage. Word travels.`); if (rng() < 0.25) { b.staff--; rep.lines.push('A helper quit.'); } }
  }
  const row = { day, mm: rep.mm, net: rep.net, cash: S.cash }; S.ledger.push(row); if (S.ledger.length > 30) S.ledger.shift();
  return rep;
}
