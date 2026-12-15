/* Pure gig generator: the endless supply of small jobs behind the hand-written story. No DOM, no three.js.
   Tested in tests/web/gigs.test.js. Multi-drop gigs are graded against the exact best order (ai.js bestOrder). */
import { bestOrder, routeCost } from './ai.js';

export const GIG_KINDS = ['parcel', 'multidrop', 'errand', 'ride', 'lost'];
const ITEMS = ['a tiffin', 'school uniform', 'a bag of masala', 'spare bulbs', 'printed forms', 'a box of sweets', 'a folded umbrella', 'fresh vegetables', 'a birthday cake', 'repaired slippers', 'a parcel of books', 'a steel water can'];
const SIGN_ITEM = { PHARMACY: 'medicines', BAKERY: 'bun maska and bread', 'SWEET MART': 'a box of jalebi', 'GUPTA HARDWARE': 'pipes and washers', STATIONERS: 'exercise books', 'FRESH FRUITS': 'a basket of guavas', 'KISHOR TAILORS': 'a stitched blouse', MEDICAL: 'cough syrup', 'DESHMUKH PRESS': 'wedding cards', 'FLOWERS': 'marigold garlands' };
const LOST = ['a school bag', 'a steel tiffin box', 'a pair of glasses', 'a house key', 'a cricket cap', 'a small umbrella'];

export const rankMult = rank => 1 + 0.12 * rank;
/** Rewards scale with distance, kind and rank. Durations are generous (a brisk walk) so rain never makes a gig impossible. */
export const rewardFor = (kind, dist, rank, extra = 0) => Math.round(({ parcel: 16, errand: 14, ride: 20, lost: 25, multidrop: 30 }[kind] + 0.2 * dist + extra) * rankMult(rank));
export const limitFor = (dist, raining) => Math.round((dist / 2.1 + 70) * (raining ? 1.25 : 1));

const itemFor = (p, rng) => SIGN_ITEM[p.sign || p.name] || rng.pick(ITEMS);

/**
 * world: { places:[{id,name,kind,district,x,z}], dist(a,b)->metres walking, rank, day, raining, ownAuto, hasAuto }
 * Returns one gig, or null if the world is too small.
 */
export function genGig(rng, world, kind) {
  const P = world.places, shops = P.filter(p => p.kind === 'shop' || p.kind === 'stall'), doors = P.filter(p => p.kind === 'door' || p.kind === 'shop' || p.kind === 'stall'), stands = P.filter(p => p.kind === 'stop' || p.kind === 'stand');
  const D = (a, b) => world.dist(a, b); const rank = world.rank || 0;
  const away = (from, list, min, max) => { const c = list.filter(p => p !== from && D(from, p) >= min && D(from, p) <= max); return c.length ? rng.pick(c) : null; };
  const sig = (...ids) => `${kind}:${ids.join('>')}`;
  if (kind === 'parcel') {
    const a = rng.pick(shops); const b = away(a, doors, 40, 90 + rank * 60); if (!a || !b) return null; const it = itemFor(a, rng), d = D(a, b);
    return { kind, title: `Parcel: ${a.name} → ${b.name}`, blurb: `Pick up ${it} at ${a.name} and bring it to ${b.name}.`, item: it, steps: [{ place: a, act: 'pickup' }, { place: b, act: 'drop' }], dist: d, reward: rewardFor(kind, d, rank), xp: 8 + Math.round(d / 40), limit: limitFor(d, world.raining), sig: sig(a.id, b.id, it) };
  }
  if (kind === 'errand') {
    const a = rng.pick(shops), b = away(a, doors, 30, 100 + rank * 50); if (!a || !b) return null; const it = itemFor(a, rng), price = 8 + rng.int(0, 5) * 3, d = D(a, b);
    return { kind, title: `Errand: ${it}`, blurb: `${b.name} needs ${it} from ${a.name}. Pay ₹${price} there; they will pay you back with a tip.`, item: it, price, steps: [{ place: a, act: 'buy', price }, { place: b, act: 'drop' }], dist: d, reward: rewardFor(kind, d, rank, price), xp: 7 + Math.round(d / 40), limit: limitFor(d, world.raining), sig: sig(a.id, b.id, it) };
  }
  if (kind === 'multidrop') {
    const hub = rng.pick(shops), n = 3 + Math.min(2, rank >> 1) + (rng.chance(0.3) ? 1 : 0), picked = [];
    for (let guard = 0; picked.length < n && guard < 60; guard++) { const c = rng.pick(doors); if (c !== hub && !picked.includes(c) && D(hub, c) < 150 + rank * 40) picked.push(c); }
    if (picked.length < 3) return null;
    const pts = [hub, ...picked], M = pts.map(a => pts.map(b => (a === b ? 0 : D(a, b)))), best = bestOrder(M);
    return { kind, title: `${n}-drop round from ${hub.name}`, blurb: `Deliver to ${n} places in any order. The shorter your round, the better it pays.`, steps: [{ place: hub, act: 'pickup' }, ...picked.map(p => ({ place: p, act: 'drop' }))], M, bestCost: best.cost, bestOrder: best.order, dist: best.cost, reward: rewardFor(kind, best.cost, rank, n * 6), xp: 14 + n * 3, limit: limitFor(best.cost * 1.5, world.raining), sig: sig(hub.id, ...picked.map(p => p.id).sort()) };
  }
  if (kind === 'ride') {
    if (!world.hasAuto) return null;
    const a = rng.pick(stands), b = away(a, stands, 80, 260 + rank * 80); if (!a || !b) return null; const d = Math.hypot(a.x - b.x, a.z - b.z) * 1.25;
    return { kind, title: `Auto fare: ${a.name} → ${b.name}`, blurb: `A passenger at ${a.name} needs the auto to ${b.name}. ${world.ownAuto ? 'It is your own auto, so the whole fare is yours.' : 'The stand keeps 25% for the borrowed auto.'}`, steps: [{ place: a, act: 'ride_pick' }, { place: b, act: 'ride_drop' }], dist: d, reward: Math.round(rewardFor(kind, d, rank) * (world.ownAuto ? 1 : 0.75)), xp: 9 + Math.round(d / 50), limit: Math.round(d / 4 + 60), sig: sig(a.id, b.id) };
  }
  if (kind === 'lost') {
    const owner = rng.pick(doors), it = rng.pick(LOST), where = away(owner, P, 25, 120); if (!where) return null; const d = D(owner, where) + 20;
    return { kind, title: `Lost: ${it}`, blurb: `Someone near ${owner.name} lost ${it} somewhere around ${where.name}. Look near there, then bring it back.`, item: it, steps: [{ place: where, act: 'find' }, { place: owner, act: 'drop' }], dist: d * 2, reward: rewardFor(kind, d * 2, rank), xp: 10 + Math.round(d / 40), limit: limitFor(d * 2.4, world.raining), sig: sig(owner.id, where.id, it) };
  }
  return null;
}

/** A fresh board of offers: variety first, then fill. `seed` makes a board reproducible. */
export function genBoard(rng, world, n = 4) {
  const out = [], seen = new Set(); const kinds = GIG_KINDS.filter(k => k !== 'ride' || world.hasAuto);
  for (let guard = 0; out.length < n && guard < 80; guard++) {
    const k = out.length < kinds.length && guard < 40 ? kinds[(out.length + guard) % kinds.length] : rng.pick(kinds);
    const g = genGig(rng, world, k); if (g && !seen.has(g.sig)) { seen.add(g.sig); g.id = `${world.day}.${out.length}.${g.sig}`; out.push(g); }
  }
  return out;
}
/** Grade a multi-drop round: efficiency 1 = exactly the best order. */
export function gradeRound(gig, order) { const c = routeCost(gig.M, order); return { cost: c, best: gig.bestCost, eff: Math.min(1, gig.bestCost / Math.max(1e-6, c)) }; }
export const roundPay = (gig, eff) => Math.round(gig.reward * (0.6 + 0.5 * eff * eff));
