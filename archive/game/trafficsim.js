/* Pure traffic simulation (no three.js, no DOM): car-following (IDM), left-hand lanes, a signalised junction
   and a delay meter. Rendering lives in traffic.js; this file is unit-tested in tests/web/traffic.test.js. */
import { adaptiveSplit, DelayWindow } from './ai.js';

/** Lane centres follow Indian left-hand traffic. Station Rd z=-17 E / -11 W; Ranade x=3 S / -3 N; Market z=37 E / 43 W. */
export const ROUTES = [
  { id: 'sr_e', x0: -128, z0: -17, dx: 1, dz: 0, len: 340, axis: null, stopS: null, density: 2.6 },
  { id: 'sr_w', x0: 212, z0: -11, dx: -1, dz: 0, len: 340, axis: null, stopS: null, density: 2.6 },
  { id: 'ra_s', x0: 3, z0: -8, dx: 0, dz: 1, len: 268, axis: 'NS', stopS: 34, density: 4.2 },
  { id: 'ra_n', x0: -3, z0: 260, dx: 0, dz: -1, len: 268, axis: 'NS', stopS: 206, density: 4.2 },
  { id: 'mk_e', x0: -128, z0: 37, dx: 1, dz: 0, len: 450, axis: 'EW', stopS: 114, density: 1.3 },
  { id: 'mk_w', x0: 322, z0: 43, dx: -1, dz: 0, len: 450, axis: 'EW', stopS: 308, density: 1.3 },
];
export const KINDS = {
  car: { len: 4.1, v0: 10, w: 40 }, taxi: { len: 4.2, v0: 9.5, w: 16 }, auto: { len: 2.7, v0: 8.5, w: 22 }, bus: { len: 10, v0: 7.5, w: 7 }, scooter: { len: 1.9, v0: 9.5, w: 15 },
};
const A = 2.6, B = 4.2, T = 1.15, MINGAP = 2.2, YEL = 3, ALLRED = 2;

export class SignalController {
  constructor(mode = 'fixed') { this.mode = mode; this.phase = 'NS_G'; this.t = 0; this.dur = 16; this.ns = 'g'; this.ew = 'r'; this.cycles = 0; this.fixedG = 16; this.lastSplit = { ns: 16, ew: 16 }; }
  setMode(m) { this.mode = m; }
  _enter(p, sim) {
    this.phase = p; this.t = 0;
    if (p === 'NS_G') { this.cycles++; this.lastSplit = this.mode === 'adaptive' ? adaptiveSplit(sim.queue('NS'), sim.queue('EW')) : { ns: this.fixedG, ew: this.fixedG }; this.dur = this.lastSplit.ns; this.ns = 'g'; this.ew = 'r'; }
    else if (p === 'NS_Y') { this.dur = YEL; this.ns = 'y'; this.ew = 'r'; }
    else if (p === 'AR1') { this.dur = ALLRED; this.ns = 'r'; this.ew = 'r'; }
    else if (p === 'EW_G') { this.dur = this.lastSplit.ew; this.ns = 'r'; this.ew = 'g'; }
    else if (p === 'EW_Y') { this.dur = YEL; this.ns = 'r'; this.ew = 'y'; }
    else { this.dur = ALLRED; this.ns = 'r'; this.ew = 'r'; }
  }
  update(dt, sim) {
    this.t += dt;
    // gap-out: adaptive mode ends a green early once its own queue is empty and the other side is waiting
    if (this.mode === 'adaptive' && (this.phase === 'NS_G' || this.phase === 'EW_G') && this.t > 7) {
      const mine = this.phase === 'NS_G' ? 'NS' : 'EW', other = mine === 'NS' ? 'EW' : 'NS';
      if (sim.queue(mine) === 0 && sim.queue(other) > 0 && sim.approaching(mine, 22) === 0) this.t = this.dur;
    }
    if (this.t >= this.dur) { const order = ['NS_G', 'NS_Y', 'AR1', 'EW_G', 'EW_Y', 'AR2']; this._enter(order[(order.indexOf(this.phase) + 1) % 6], sim); }
  }
}

export class TrafficSim {
  constructor({ rng, routes = ROUTES, mode = 'fixed', demand = 1, junction = true }) {
    this.rng = rng; this.routes = routes.map(r => ({ ...r, list: [], timer: 0 })); this.byId = Object.fromEntries(this.routes.map(r => [r.id, r]));
    this.ctrl = new SignalController(mode); this.junction = junction; this.demand = demand; this.t = 0; this.nextId = 1; this.speedFactor = 1; this.delays = new DelayWindow(75); this.totalDelay = 0; this.crossed = 0;
    this.onSpawn = null; this.onRemove = null; this.vehicles = [];
    this.ctrl._enter('NS_G', this);
    for (const r of this.routes) this._seed(r);
  }
  _pickKind() { const ks = Object.entries(KINDS); let tot = ks.reduce((s, [, k]) => s + k.w, 0), x = this.rng() * tot; for (const [n, k] of ks) { x -= k.w; if (x <= 0) return n; } return 'car'; }
  _seed(r) { const n = Math.floor(r.density * this.demand * r.len / 100); let s = r.len * 0.96; for (let i = 0; i < n && s > 10; i++) { this._spawn(r, s); s -= 100 / (r.density * this.demand) * (0.7 + this.rng() * 0.6); } }
  _spawn(r, s = 0) {
    const kind = this._pickKind(), K = KINDS[kind]; const v = { id: this.nextId++, route: r, kind, len: K.len, v0: K.v0 * (0.9 + this.rng() * 0.2), s, v: s ? K.v0 * 0.7 : K.v0 * 0.8, acc: 0, wait: 0, crossed: false, brake: false, honkAt: 0 };
    r.list.push(v); this.vehicles.push(v); r.list.sort((a, b) => b.s - a.s); if (this.onSpawn) this.onSpawn(v); return v;
  }
  /** vehicles of an axis stopped/slow just before their stop line */
  queue(axis) { let n = 0; for (const r of this.routes) if (r.axis === axis) for (const v of r.list) { const f = v.s + v.len / 2; if (!v.crossed && f < r.stopS + 0.5 && f > r.stopS - 60 && v.v < 1.5) n++; } return n; }
  approaching(axis, d) { let n = 0; for (const r of this.routes) if (r.axis === axis) for (const v of r.list) { const f = v.s + v.len / 2; if (!v.crossed && f < r.stopS && f > r.stopS - d) n++; } return n; }
  signalFor(r) { return r.axis === 'NS' ? this.ctrl.ns : r.axis === 'EW' ? this.ctrl.ew : 'g'; }
  pos(v) { const r = v.route; return { x: r.x0 + r.dx * v.s, z: r.z0 + r.dz * v.s, hx: r.dx, hz: r.dz }; }

  /** hooks.block(route, rearS) -> s of nearest external obstacle ahead (player, pedestrian, parked auto...) or null */
  step(dt, hooks = {}) {
    this.t += dt; if (this.junction) this.ctrl.update(dt, this);
    for (const r of this.routes) {
      const L = r.list;
      for (let i = 0; i < L.length; i++) {
        const v = L[i], front = v.s + v.len / 2; let gap = 1e9, lv = v.v; v.ext = false;
        if (i > 0) { const l = L[i - 1]; gap = (l.s - l.len / 2) - front; lv = l.v; }
        if (r.stopS !== null && !v.crossed && this.junction) {
          const sig = this.signalFor(r), d = r.stopS - front;
          if (sig !== 'g' && d > -0.3) { const canStop = v.v * v.v / (2 * B) < d + 0.3; if (sig === 'r' || canStop) { if (d < gap) { gap = Math.max(0.01, d); lv = 0; } } }
        }
        if (hooks.block) { const b = hooks.block(r, front, v); if (b !== null && b !== undefined && b > front - 0.2) { const g = b - front; if (g < gap) { gap = Math.max(0.01, g); lv = 0; v.ext = true; } } }
        const dv = v.v - lv, sStar = MINGAP + Math.max(0, v.v * T + v.v * dv / (2 * Math.sqrt(A * B)));
        if (v.hold > 0) { v.hold -= dt; gap = Math.min(gap, 0.4); lv = 0; v.ext = true; }
        const v0 = v.v0 * this.speedFactor; let acc = A * (1 - Math.pow(v.v / v0, 4) - Math.pow(sStar / Math.max(gap, 0.3), 2)); acc = Math.max(-9, acc);
        v.brake = acc < -1.2 || (v.v < 0.3 && gap < 6);
        v.v = Math.max(0, v.v + acc * dt); v.acc = acc; v.s += v.v * dt;
        if (r.stopS !== null && !v.crossed) {
          const f = v.s + v.len / 2;
          if (f < r.stopS && v.v < 0.8 && f > r.stopS - 70) v.wait += dt;
          if (f >= r.stopS) { v.crossed = true; this.delays.add(this.t, v.wait); this.totalDelay += v.wait; this.crossed++; }
        }
      }
      // despawn
      while (L.length && L[0].s > r.len + 8) { const v = L.shift(); this.vehicles.splice(this.vehicles.indexOf(v), 1); if (this.onRemove) this.onRemove(v); }
      // spawn
      r.timer -= dt;
      if (r.timer <= 0) {
        const want = r.density * this.demand * r.len / 100, tail = L.length ? L[L.length - 1] : null;
        if (L.length < want && (!tail || tail.s - tail.len / 2 > 9 + tail.v * 1.2)) this._spawn(r, 0);
        r.timer = 1.4 / Math.max(0.2, r.density * this.demand * 0.35) * (0.6 + this.rng() * 0.8);
      }
    }
  }
  stats() { return this.delays.stats(this.t); }
}
