import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { TrafficSim } from './trafficsim.js';
import { paint, clamp, damp, dampAng, angNorm } from './util.js';
import { CAM_WALK } from './player.js';

/* ---------- vehicle geometry (merged, vertex coloured; front is +z) ---------- */
const col = h => new THREE.Color(h);
function part(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return paint(g, col(color)); }
const bx = (w, h, d, c, x, y, z, rx, ry, rz) => part(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
const cyl = (r, h, c, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12) => part(new THREE.CylinderGeometry(r, r, h, seg), c, x, y, z, rx, ry, rz);
const sph = (r, c, x, y, z) => part(new THREE.SphereGeometry(r, 10, 8), c, x, y, z);
const wheel = (x, y, z, r = 0.32, w = 0.22) => cyl(r, w, '#161616', x, y, z, 0, 0, Math.PI / 2);
const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g));
const WHITE = '#ffffff', GLASS = '#1d2a33';

function buildKind(kind, o = {}) {
  const b = [], t = [], h = [];
  if (kind === 'car' || kind === 'taxi') {
    const low = kind === 'taxi' ? '#15171a' : WHITE, top = kind === 'taxi' ? '#f2b90f' : WHITE;
    b.push(bx(1.72, 0.55, 4.1, low, 0, 0.62, 0), bx(1.6, 0.12, 2.3, top, 0, 1.5, -0.25), bx(1.52, 0.36, 2.2, GLASS, 0, 1.24, -0.25), bx(1.6, 0.14, 2.0, top, 0, 1.0, 0.95), bx(1.72, 0.1, 4.15, '#222', 0, 0.38, 0),
      bx(1.58, 0.1, 0.3, '#222', 0, 0.62, 2.05), bx(1.58, 0.1, 0.3, '#222', 0, 0.62, -2.05), wheel(0.82, 0.32, 1.3), wheel(-0.82, 0.32, 1.3), wheel(0.82, 0.32, -1.3), wheel(-0.82, 0.32, -1.3));
    if (kind === 'taxi') b.push(bx(0.5, 0.14, 0.2, '#f6f1d8', 0, 1.64, -0.25));
    h.push(bx(0.3, 0.14, 0.06, '#fff6d8', 0.6, 0.72, 2.07), bx(0.3, 0.14, 0.06, '#fff6d8', -0.6, 0.72, 2.07));
    t.push(bx(0.34, 0.12, 0.06, '#ff2a1a', 0.6, 0.78, -2.07), bx(0.34, 0.12, 0.06, '#ff2a1a', -0.6, 0.78, -2.07));
  } else if (kind === 'auto') {
    const can = o.canopy || '#f2b90f', low = o.low || '#15171a';
    b.push(bx(1.3, 0.5, 2.3, low, 0, 0.55, -0.2), bx(1.1, 0.16, 0.9, low, 0, 0.78, 0.85), bx(1.4, 0.09, 2.0, can, 0, 1.78, -0.15), bx(1.3, 0.35, 0.9, '#4a1a16', 0, 0.98, -0.65), bx(1.3, 0.3, 0.1, '#4a1a16', 0, 1.2, -1.1),
      bx(1.12, 0.55, 0.05, GLASS, 0, 1.28, 0.9, -0.35), cyl(0.03, 1.0, '#222', 0.6, 1.3, 0.85), cyl(0.03, 1.0, '#222', -0.6, 1.3, 0.85), cyl(0.03, 1.0, '#222', 0.62, 1.3, -1.05), cyl(0.03, 1.0, '#222', -0.62, 1.3, -1.05),
      wheel(0, 0.27, 1.2, 0.27, 0.16), wheel(0.62, 0.27, -0.75, 0.27, 0.16), wheel(-0.62, 0.27, -0.75, 0.27, 0.16), bx(0.36, 0.5, 0.26, '#b8a77a', 0, 1.12, 0.45), sph(0.11, '#8a5a36', 0, 1.5, 0.46), bx(0.7, 0.04, 0.04, '#222', 0, 1.05, 0.95));
    h.push(bx(0.2, 0.16, 0.06, '#fff6d8', 0, 0.82, 1.3)); t.push(bx(0.2, 0.1, 0.05, '#ff2a1a', 0.5, 0.85, -1.36), bx(0.2, 0.1, 0.05, '#ff2a1a', -0.5, 0.85, -1.36));
  } else if (kind === 'bus') {
    b.push(bx(2.5, 2.4, 10, '#b3261e', 0, 1.7, 0), bx(2.54, 0.2, 10.04, '#15171a', 0, 0.62, 0), bx(2.56, 0.85, 9.2, GLASS, 0, 2.2, -0.1), bx(2.4, 0.12, 9.8, '#e9e4d4', 0, 3.0, 0), bx(2.52, 0.14, 10.02, '#e9e4d4', 0, 1.3, 0),
      bx(2.0, 0.34, 0.05, '#ffb300', 0, 2.82, 5.02), bx(1.9, 0.7, 0.05, GLASS, 0, 2.1, 5.02), bx(2.4, 0.4, 0.3, '#222', 0, 0.5, 5.1), bx(2.4, 0.4, 0.3, '#222', 0, 0.5, -5.1));
    for (const z of [-3.2, 3.4]) for (const s of [-1, 1]) b.push(wheel(s * 1.15, 0.5, z, 0.5, 0.3));
    h.push(bx(0.4, 0.22, 0.06, '#fff6d8', 0.85, 0.85, 5.04), bx(0.4, 0.22, 0.06, '#fff6d8', -0.85, 0.85, 5.04)); t.push(bx(0.4, 0.22, 0.06, '#ff2a1a', 0.85, 0.85, -5.04), bx(0.4, 0.22, 0.06, '#ff2a1a', -0.85, 0.85, -5.04));
  } else { // scooter + rider
    b.push(bx(0.42, 0.4, 1.3, WHITE, 0, 0.6, -0.1), bx(0.38, 0.1, 0.55, '#1a1a1a', 0, 0.86, -0.3), cyl(0.025, 0.7, '#333', 0, 0.8, 0.62, -0.3), wheel(0, 0.27, 0.62, 0.27, 0.12), wheel(0, 0.27, -0.55, 0.27, 0.12),
      bx(0.34, 0.55, 0.24, '#3f6fb5', 0, 1.2, -0.25), sph(0.11, '#8a5a36', 0, 1.65, -0.22), sph(0.125, '#2b2b2b', 0, 1.7, -0.22), bx(0.5, 0.05, 0.05, '#222', 0, 1.08, 0.38), bx(0.12, 0.45, 0.14, '#2a2e3a', 0.12, 0.88, -0.05), bx(0.12, 0.45, 0.14, '#2a2e3a', -0.12, 0.88, -0.05));
    h.push(bx(0.14, 0.1, 0.05, '#fff6d8', 0, 0.98, 0.7)); t.push(bx(0.14, 0.06, 0.05, '#ff2a1a', 0, 0.75, -0.72));
  }
  return { body: merge(b), tails: merge(t), heads: merge(h) };
}
const GEOS = {}; const geoFor = (k, o) => { const key = k + (o ? JSON.stringify(o) : ''); return GEOS[key] || (GEOS[key] = buildKind(k, o)); };

const TINTS = ['#e8e6df', '#c0392b', '#2c4f7c', '#3a3d42', '#b9bec2', '#6d8f7a', '#a97c50', '#d9c27a', '#7a2f3b', '#f0f0f0'];
const SCOOT = ['#c0392b', '#2c4f7c', '#2e7d5b', '#e0a100', '#3a3d42'];
const mats = {
  body: {}, head: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff2c8, emissiveIntensity: 0.1, roughness: 0.3 }),
  tailOn: new THREE.MeshStandardMaterial({ color: 0x331111, emissive: 0xff1a0a, emissiveIntensity: 2.2 }), tailOff: new THREE.MeshStandardMaterial({ color: 0x331111, emissive: 0xff1a0a, emissiveIntensity: 0.35 }),
};
const bodyMat = c => mats.body[c] || (mats.body[c] = new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(c), roughness: 0.42, metalness: 0.35, envMapIntensity: 1.0 }));
const fixedMat = (() => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }); return m; })();

function makeMesh(kind, tint, o) {
  const g = geoFor(kind, o), grp = new THREE.Group();
  const body = new THREE.Mesh(g.body, kind === 'car' || kind === 'scooter' ? bodyMat(tint) : fixedMat); body.castShadow = true; body.receiveShadow = false;
  const tails = new THREE.Mesh(g.tails, mats.tailOff), heads = new THREE.Mesh(g.heads, mats.head);
  grp.add(body, tails, heads); grp.userData = { tails }; return grp;
}

const AUTO_R = 1.0;

/** The auto-rickshaw the player can drive. */
class PlayerAuto {
  constructor(scene, W, anchor) {
    this.W = W; this.mesh = makeMesh('auto', null, { canopy: '#2f8f83', low: '#15171a' }); scene.add(this.mesh);
    this.x = anchor.x; this.z = anchor.z; this.h = Math.PI / 2; this.v = 0; this.driving = false; this.steer = 0; this.park = { x: anchor.x, z: anchor.z, h: Math.PI / 2 };
    // painted nameplate so it reads as "yours"
    this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.h;
  }
  update(ctx, dt) {
    const I = ctx.input, W = this.W; let acc = 0;
    if (this.driving) {
      const fwd = I.down('KeyW') || I.down('ArrowUp'), back = I.down('KeyS') || I.down('ArrowDown'), hb = I.down('Space');
      if (fwd) acc = this.v < -0.5 ? 14 : 6.2; if (back) acc = this.v > 0.5 ? -13 : -3.4;
      if (hb) { const d = 15 * dt; this.v = Math.abs(this.v) < d ? 0 : this.v - Math.sign(this.v) * d; }
      const st = (I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0);
      this.steer = damp(this.steer, st, 7, dt);
      if (I.hit('KeyH')) { ctx.sound.horn(); ctx.hornAt = { x: this.x, z: this.z, t: ctx.t }; }
    }
    if (!acc) this.v = Math.abs(this.v) < 0.1 ? 0 : this.v - Math.sign(this.v) * Math.min(Math.abs(this.v), (this.driving ? 2.6 : 8) * dt);
    this.v = clamp(this.v + acc * dt, -4, 12.5);
    // bicycle-ish steering: turn rate shrinks at speed
    const turn = this.steer * clamp(Math.abs(this.v) / 2.2, 0, 1) * (1.55 - Math.abs(this.v) * 0.055) * Math.sign(this.v || 1);
    this.h = angNorm(this.h - turn * dt);
    const dx = Math.sin(this.h), dz = Math.cos(this.h);
    let nx = this.x + dx * this.v * dt, nz = this.z + dz * this.v * dt;
    // two collision circles (front/rear)
    let hit = false;
    for (const off of [0.9, -0.7]) { const ax = nx + dx * off, az = nz + dz * off, r = W.resolve(ax, az, AUTO_R * 0.8, 0, 1.6); if (Math.abs(r.x - ax) > 1e-4 || Math.abs(r.z - az) > 1e-4) { nx += r.x - ax; nz += r.z - az; hit = true; } }
    // AI vehicles
    for (const v of ctx.sim.vehicles) { const p = ctx.sim.pos(v); const cx = p.x, cz = p.z; const ddx = nx - cx, ddz = nz - cz, rr = AUTO_R + (v.kind === 'bus' ? 2.8 : v.kind === 'scooter' ? 0.5 : 1.35); const d = Math.hypot(ddx, ddz); if (d < rr && d > 1e-3) { nx = cx + ddx / d * rr; nz = cz + ddz / d * rr; hit = true; } }
    if (hit && Math.abs(this.v) > 3) { ctx.sound.burst(0.12, 180, 0.2, 'lowpass'); ctx.ui.toast('Bump!'); }
    if (hit) this.v *= 0.35;
    this.x = nx; this.z = nz;
    const m = this.mesh; m.position.set(this.x, 0, this.z); m.rotation.y = this.h; m.rotation.z = -this.steer * clamp(this.v / 12, 0, 1) * 0.07;
    m.userData.tails.material = (acc < 0 || (this.driving && I.down('Space'))) ? mats.tailOn : mats.tailOff;
  }
}

export function initTraffic(ctx) {
  const { scene, W } = ctx;
  const sim = ctx.sim = new TrafficSim({ rng: ctx.rng, mode: 'fixed' });
  const group = new THREE.Group(); scene.add(group); const meshes = new Map(); const rng = ctx.rng;
  sim.onSpawn = v => { const tint = v.kind === 'scooter' ? rng.pick(SCOOT) : rng.pick(TINTS); const m = makeMesh(v.kind, tint); m.visible = false; group.add(m); meshes.set(v.id, m); };
  sim.onRemove = v => { const m = meshes.get(v.id); if (m) { group.remove(m); meshes.delete(v.id); } };
  sim.vehicles.slice().forEach(v => sim.onSpawn(v));
  const auto = new PlayerAuto(scene, W, W.anchors.autoStand); ctx.auto = auto;
  const cache = {};
  let night = 0, sigClock = 0;

  function obstacles(r) {
    // external blockers (player on foot, pedestrians, the player's own auto) close to this lane, as route-s positions
    const out = []; const test = (x, z, rad) => { const s = (x - r.x0) * r.dx + (z - r.z0) * r.dz, lat = Math.abs((x - r.x0) * r.dz - (z - r.z0) * r.dx); if (lat < 1.45 + rad && s > -4 && s < r.len + 4) out.push(s - rad * 0.5 - 0.6); };
    if (!auto.driving) test(ctx.player.pos.x, ctx.player.pos.z, 0.3); else { /* auto handled below */ }
    for (const p of ctx.peds || []) test(p.x, p.z, p.r || 0.3);
    if (Math.hypot(auto.x - r.x0 - r.dx * 0, 0) < 1e9) { const s = (auto.x - r.x0) * r.dx + (auto.z - r.z0) * r.dz, lat = Math.abs((auto.x - r.x0) * r.dz - (auto.z - r.z0) * r.dx); if (lat < 2.0 && s > -4 && s < r.len + 4) out.push(s - 1.6); }
    out.sort((a, b) => a - b); return out;
  }
  const hooks = { block: (r, front) => { const L = cache[r.id]; for (let i = 0; i < L.length; i++) if (L[i] > front - 0.2) return L[i] - front < 38 ? L[i] : null; return null; } };

  function enter() { auto.driving = true; ctx.player.mode = 'drive'; ctx.player.distT = 7.4; ctx.player.pitch = 0.32; ctx.ui.toast('Auto: W/S throttle & brake, A/D steer, Space handbrake, H horn, E get out.'); ctx.state.stats.rides++; ctx.sound.horn(true); }
  function exit() {
    auto.driving = false; auto.v = 0; const p = ctx.player, side = auto.h + Math.PI / 2; let tx = auto.x + Math.sin(side) * 1.7, tz = auto.z + Math.cos(side) * 1.7;
    let r = ctx.W.resolve(tx, tz, 0.4, 0); if (Math.hypot(r.x - tx, r.z - tz) > 0.2) { tx = auto.x - Math.sin(side) * 1.7; tz = auto.z - Math.cos(side) * 1.7; r = ctx.W.resolve(tx, tz, 0.4, 0); }
    p.mode = 'walk'; p.distT = CAM_WALK; p.teleport(r.x, r.z); p.camInit = true; p.facing = auto.h; p.human.root.rotation.y = auto.h; ctx.sound.engine(0, false);
  }
  ctx.enterAuto = enter; ctx.exitAuto = exit;

  return {
    onStart() { },
    update(ctx, dt) {
      night = ctx.weather.night;
      for (const r of sim.routes) cache[r.id] = obstacles(r);
      sim.step(dt, hooks);
      ctx.W.setSignal(sim.ctrl.ns, sim.ctrl.ew);
      mats.head.emissiveIntensity = 0.1 + night * 2.2;
      const px = ctx.player.pos.x, pz = ctx.player.pos.z;
      for (const v of sim.vehicles) {
        const m = meshes.get(v.id); if (!m) continue; const p = sim.pos(v);
        const d2 = (p.x - px) ** 2 + (p.z - pz) ** 2; m.visible = d2 < 190 * 190;
        if (!m.visible) continue;
        m.position.set(p.x, 0, p.z); m.rotation.y = Math.atan2(p.hx, p.hz); m.userData.tails.material = v.brake ? mats.tailOn : mats.tailOff;
        m.rotation.x = clamp(-v.acc * 0.004, -0.03, 0.03);
        if (v.ext && v.v < 0.3) { v.blockT = (v.blockT || 0) + dt; if (v.blockT > 2.6 && ctx.t > (v.honkAt || 0) && d2 < 35 * 35) { v.honkAt = ctx.t + 5 + Math.random() * 4; ctx.sound.horn(v.kind === 'bus'); ctx.hornAt = { x: p.x, z: p.z, t: ctx.t }; if (d2 < 18 * 18) ctx.say('veh' + v.id, v.kind === 'auto' ? 'Auto driver' : 'Driver', ['Arre bhai, side de!', 'Hato yaar, late ho raha hai!', 'Road kisi ka baap ka nahi hai… par thoda hato!'][v.id % 3], { x: p.x, y: 2.4, z: p.z }, 3.2); } } else v.blockT = 0;
      }
      auto.update(ctx, dt);
      if (auto.driving) {
        const P = ctx.player; P.pos.set(auto.x, 0, auto.z); P.facing = auto.h; P.speed = Math.abs(auto.v);
        const h = P.human, off = 0.46; h.root.position.set(auto.x + Math.sin(auto.h) * off, 0.18, auto.z + Math.cos(auto.h) * off); h.root.rotation.y = auto.h;
        // chase camera swings behind when the mouse isn't being used
        const moved = ctx.input.dx || ctx.input.dy || ctx.input.down('ArrowLeft') || ctx.input.down('ArrowRight');
        if (!moved && Math.abs(auto.v) > 1.5) P.yaw = dampAng(P.yaw, auto.h + Math.PI, 1.8, dt);
        ctx.sound.engine(auto.v, true);
        ctx.interact.push({ x: auto.x, z: auto.z, r: 99, label: 'Get out', prio: 100, act: exit });
        ctx.markers.push({ x: auto.x, z: auto.z, color: '#2f8f83', shape: 'sq' });
        // pedestrians scatter handled in npc.js via ctx.auto
      } else {
        ctx.interact.push({ x: auto.x, z: auto.z, r: 3.0, label: 'Drive the auto-rickshaw', act: enter });
        ctx.markers.push({ x: auto.x, z: auto.z, color: '#2f8f83', shape: 'sq', ring: Math.hypot(auto.x - px, auto.z - pz) > 25 });
      }
    },
    menu(ctx, dt) { },
    signalMode: m => sim.ctrl.setMode(m),
  };
}
