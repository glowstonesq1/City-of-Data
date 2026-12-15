/* Pure logic behind the in-world AI activities. No DOM, no three.js: unit-tested in tests/web/ai.test.js. */

/* ---------- Routing (dabbawala deliveries) ---------- */
export const CROSS_PENALTY = 6; // metres-equivalent cost of waiting at a road crossing

/** Dijkstra over the walking graph. nodes[i] = {id,x,z,adj:[{to,cross}]}. Returns {dist, prev}. */
export function dijkstra(nodes, src) {
  const n = nodes.length, dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  dist[src] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0) break; done[u] = true;
    for (const e of nodes[u].adj) {
      const v = nodes[e.to], w = Math.hypot(nodes[u].x - v.x, nodes[u].z - v.z) + (e.cross ? CROSS_PENALTY : 0);
      if (dist[u] + w < dist[e.to]) { dist[e.to] = dist[u] + w; prev[e.to] = u; }
    }
  }
  return { dist, prev };
}
export function pathTo(prev, dst) { const p = []; for (let v = dst; v >= 0; v = prev[v]) p.push(v); return p.reverse(); }
export function shortestPath(nodes, a, b) { const { dist, prev } = dijkstra(nodes, a); return dist[b] === Infinity ? null : { length: dist[b], ids: pathTo(prev, b) }; }
/** Matrix of shortest distances between the given node ids (index 0 is the start/hub). */
export function distMatrix(nodes, ids) { return ids.map(a => { const { dist } = dijkstra(nodes, a); return ids.map(b => dist[b]); }); }
/** Cost of visiting stops in `order` (indices 1..n) starting at index 0, no return. */
export function routeCost(M, order) { let c = 0, cur = 0; for (const s of order) { c += M[cur][s]; cur = s; } return c; }
function* perms(a) { if (a.length <= 1) { yield a.slice(); return; } for (let i = 0; i < a.length; i++) { const r = a.slice(0, i).concat(a.slice(i + 1)); for (const p of perms(r)) yield [a[i], ...p]; } }
/** Exact optimum by exhaustive search (fine up to ~8 stops). */
export function bestOrder(M) { const n = M.length - 1; if (n > 8) throw new Error('too many stops for exact search'); let best = null, bc = Infinity; for (const p of perms(Array.from({ length: n }, (_, i) => i + 1))) { const c = routeCost(M, p); if (c < bc - 1e-9) { bc = c; best = p; } } return { order: best, cost: bc }; }
export function nearestNeighborOrder(M) { const n = M.length - 1, left = new Set(Array.from({ length: n }, (_, i) => i + 1)), order = []; let cur = 0; while (left.size) { let b = -1, bd = Infinity; for (const s of left) if (M[cur][s] < bd || (M[cur][s] === bd && s < b)) { bd = M[cur][s]; b = s; } order.push(b); left.delete(b); cur = b; } return { order, cost: routeCost(M, order) }; }
/** 2-opt: reverse segments while it shortens the open path. */
export function twoOptOrder(M, start) { let best = start.slice(), bc = routeCost(M, best), improved = true; while (improved) { improved = false; for (let i = 0; i < best.length - 1; i++) for (let j = i + 1; j < best.length; j++) { const c = best.slice(); c.splice(i, j - i + 1, ...best.slice(i, j + 1).reverse()); const cc = routeCost(M, c); if (cc < bc - 1e-9) { best = c; bc = cc; improved = true; } } } return { order: best, cost: bc }; }

/* ---------- Demand forecasting (vada pav stall) ---------- */
export const PRICE = 15, COST = 6;
/** Hidden truth: demand rises with rain, then falls when streets flood. Players never see this formula in-game until the Engineer layer. */
export const trueDemand = mm => 55 + 3.6 * mm - 0.07 * mm * mm;

export function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); while (v === 0) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export function makeLedger(rng, days = 10) {
  const rows = [], rains = [0, 4, 9, 14, 20, 27, 33, 41, 50, 58].sort(() => rng() - 0.5).slice(0, days);
  rains.forEach((mm, i) => rows.push({ day: i + 1, mm, sold: Math.max(5, Math.round(trueDemand(mm) + gauss(rng) * 5)) }));
  return rows;
}
/** Least squares polynomial fit via normal equations + Gaussian elimination. Returns coefficients c[0..degree]. */
export function polyfit(xs, ys, degree) {
  const n = degree + 1, A = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (let k = 0; k < xs.length; k++) { const p = []; for (let j = 0; j < 2 * n; j++) p.push(Math.pow(xs[k], j)); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += p[i + j]; A[i][n] += p[i] * ys[k]; } }
  for (let i = 0; i < n; i++) {
    let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]];
    if (Math.abs(A[i][i]) < 1e-12) throw new Error('singular system: not enough distinct x values for this degree');
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
  }
  const c = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * c[j]; c[i] = s / A[i][i]; } return c;
}
export const polyval = (c, x) => c.reduce((s, ci, i) => s + ci * Math.pow(x, i), 0);
export const rmse = (c, xs, ys) => Math.sqrt(xs.reduce((s, x, i) => s + (polyval(c, x) - ys[i]) ** 2, 0) / xs.length);
export function r2(c, xs, ys) { const m = ys.reduce((a, b) => a + b, 0) / ys.length, ss = ys.reduce((s, y) => s + (y - m) ** 2, 0), sr = xs.reduce((s, x, i) => s + (polyval(c, x) - ys[i]) ** 2, 0); return 1 - sr / ss; }
/** Leave-one-out RMSE: honest estimate of how a model of this degree does on days it has not seen. */
export function looRmse(xs, ys, degree) {
  let s = 0; for (let i = 0; i < xs.length; i++) { const tx = xs.filter((_, k) => k !== i), ty = ys.filter((_, k) => k !== i); let c; try { c = polyfit(tx, ty, degree); } catch { return Infinity; } s += (polyval(c, xs[i]) - ys[i]) ** 2; } return Math.sqrt(s / xs.length);
}
export function stallOutcome(made, demand) { const d = Math.max(0, Math.round(demand)), sold = Math.min(made, d); return { sold, wasted: made - sold, missed: Math.max(0, d - made), profit: sold * PRICE - made * COST, demand: d }; }
export const perfectProfit = demand => Math.round(demand) * (PRICE - COST);

/* ---------- Traffic signal control ---------- */
/** Split a fixed cycle's green time between two axes in proportion to queued vehicles, within limits. */
export function adaptiveSplit(qNS, qEW, total = 32, min = 8, max = 26) { const ns = Math.round(total * (qNS + 1) / (qNS + qEW + 2)); const g = Math.min(max, Math.max(min, ns)); return { ns: g, ew: total - g }; }
export class DelayWindow {
  constructor(sec = 75) { this.sec = sec; this.items = []; }
  add(t, delay) { this.items.push({ t, delay }); }
  prune(now) { this.items = this.items.filter(i => now - i.t <= this.sec); }
  stats(now) { this.prune(now); const n = this.items.length; return { n, avg: n ? this.items.reduce((s, i) => s + i.delay, 0) / n : 0 }; }
}
