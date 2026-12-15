import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { paint, clamp, dampAng, dist2, makeRng, lerp } from './util.js';
import { randomLook } from './character.js';

const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g));
const box = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return paint(g, new THREE.Color(c)); };

/** Street dogs, pigeons, cricket kids, and the random events director. */
export function initLife(ctx) {
  const { scene, W, weather, player, sim, ui } = ctx, G = W.graph, nodes = G.nodes, rng = makeRng(777), P = player.pos;
  const roles = ctx.roles, api = ctx.npcApi;

  /* ---------------- cricket at the maidan ---------------- */
  const M = W.anchors.maidan, kidLook = o => ({ skin: rng.int(1, 4), hairStyle: rng.pick([1, 2, 6]), hairColor: 0, facial: 0, top: 0, topColor: rng.int(0, 11), bottom: rng.pick([2, 0]), bottomColor: rng.pick([1, 8, 5]), shoes: rng.pick([0, 3]), acc: 0, body: 0, age: 0, ...o });
  const mk = (name, x, z, face, anim, look) => { const n = api.make(kidLook(look), name, 'kid', x, z); n.fixed = true; n.facing = face; n.baseAnim = anim; n.barks = ['Howzaat!', 'Aye, bowling pe dhyan de!', 'Chhakka!', 'Ball idhar!']; n.lines = ['Bhaiya, kisi ko ball dikhi? Hum roz ek kho dete hain.']; n.prompt = 'Talk to the kids'; n.act = c => c.activities.giveBalls(); n.range = 4.5; n.h.root.scale.setScalar(0.82); roles.push(n); return n; };
  const bowler = mk('Chintu', M.x, M.z + 9, Math.PI, 'throw'), bat = mk('Pintu', M.x, M.z - 8, 0, 'bat'), f1 = mk('Rani', M.x - 7, M.z - 4, 1.2, 'idle'), f2 = mk('Bunty', M.x + 8, M.z + 3, -1.4, 'idle');
  ctx.kids = [bowler, bat, f1, f2];
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.5 })); ball.castShadow = true; scene.add(ball);
  let cT = 0; const targets = [f1, f2];
  function cricket(dt) {
    cT = (cT + dt) % 6; const bx0 = bowler.x, bz0 = bowler.z, bx1 = bat.x, bz1 = bat.z - 0.5; let x, y, z;
    if (cT < 1.2) { x = bx0; z = bz0; y = 1.2; bowler.baseAnim = 'throw'; }
    else if (cT < 1.9) { const u = (cT - 1.2) / 0.7; x = lerp(bx0, bx1, u); z = lerp(bz0, bz1, u); y = 1.2 * (1 - u) + 0.3 + Math.sin(u * Math.PI) * 0.4; bat.baseAnim = 'bat'; }
    else { const tg = targets[Math.floor(Math.floor((ctx.t) / 6) % 2)], u = clamp((cT - 1.9) / 2.2, 0, 1); x = lerp(bx1, tg.x, u); z = lerp(bz1, tg.z, u); y = 0.2 + Math.sin(u * Math.PI) * 2.6; tg.baseAnim = u > 0.85 ? 'wave' : 'idle'; tg.facing = dampAng(tg.facing, Math.atan2(bx1 - tg.x, bz1 - tg.z), 2, dt); if (cT > 5.2) { /* fielder returns it */ } }
    ball.position.set(x, y, z); ball.visible = Math.hypot(M.x - P.x, M.z - P.z) < 110;
  }

  /* ---------------- street dogs ---------------- */
  const dogGeo = merge([box(0.28, 0.3, 0.8, '#b78a5a', 0, 0.5, 0), box(0.2, 0.2, 0.22, '#b78a5a', 0, 0.62, 0.5), box(0.12, 0.1, 0.14, '#6b4a2e', 0, 0.58, 0.64), box(0.05, 0.12, 0.05, '#6b4a2e', 0.08, 0.77, 0.48), box(0.05, 0.12, 0.05, '#6b4a2e', -0.08, 0.77, 0.48), box(0.05, 0.05, 0.3, '#b78a5a', 0, 0.62, -0.5, -0.6),
    ...[[0.1, 0.3], [-0.1, 0.3], [0.1, -0.3], [-0.1, -0.3]].map(([x, z]) => box(0.07, 0.35, 0.07, '#a07848', x, 0.2, z))]);
  const dogMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const dogs = [[-14, -24], [-18, -3.5], [24, -25], [40, 55], [-52, 63]].map(([x, z], i) => { const m = new THREE.Mesh(dogGeo, dogMat); m.castShadow = true; scene.add(m); return { m, x, z, hx: x, hz: z, state: i % 3 === 0 ? 'sleep' : 'wander', t: Math.random() * 6, tx: x, tz: z, face: Math.random() * 6, nextBark: 5 }; });
  function updateDogs(dt) {
    for (const d of dogs) {
      const dP = Math.hypot(d.x - P.x, d.z - P.z); d.m.visible = dP < 100; if (!d.m.visible) continue;
      if (d.state === 'sleep') { d.m.scale.set(1, 0.62, 1); d.m.position.set(d.x, -0.06, d.z); if (dP < 3.2 && player.speed > 4) { d.state = 'wander'; ctx.say('dog' + d.hx, 'Street dog', 'Woof!', { x: d.x, y: 1.1, z: d.z }, 2); ctx.sound.tone(260, 0.12, 'sawtooth', 0.06, -80); } d.m.rotation.y = d.face; continue; }
      d.m.scale.set(1, 1, 1); d.t -= dt;
      if (d.t <= 0) { d.t = 3 + Math.random() * 6; const a = Math.random() * 6.28, r = 3 + Math.random() * 7; d.tx = d.hx + Math.cos(a) * r; d.tz = d.hz + Math.sin(a) * r; if (Math.random() < 0.2) { d.state = 'sleep'; d.hx = d.x; d.hz = d.z; } }
      const dx = d.tx - d.x, dz = d.tz - d.z, l = Math.hypot(dx, dz); let sp = 0; if (l > 0.4) { sp = dP < 4 ? 2.6 : 1.3; const nx = d.x + dx / l * sp * dt, nz = d.z + dz / l * sp * dt, r = W.resolve(nx, nz, 0.3, 0, 0.8); d.x = r.x; d.z = r.z; d.face = dampAng(d.face, Math.atan2(dx, dz), 8, dt); }
      d.m.position.set(d.x, Math.abs(Math.sin(ctx.t * 9)) * 0.03 * (sp > 0 ? 1 : 0), d.z); d.m.rotation.y = d.face; d.m.rotation.z = Math.sin(ctx.t * 10) * 0.02 * (sp > 0 ? 1 : 0);
    }
  }

  /* ---------------- pigeons (one instanced mesh) ---------------- */
  const pg = merge([box(0.12, 0.1, 0.22, '#8d97a3', 0, 0.12, 0), box(0.07, 0.07, 0.07, '#6e7783', 0, 0.2, 0.12), box(0.04, 0.03, 0.05, '#e0a100', 0, 0.2, 0.17), box(0.1, 0.02, 0.12, '#7c8691', 0, 0.12, -0.16), box(0.34, 0.02, 0.14, '#7c8691', 0, 0.15, 0)]);
  const PN = 28, pm = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), PN); pm.frustumCulled = false; scene.add(pm);
  const flocks = [[0, -27], [-18, -26], [26, -25], [-16, -3], [41, 56], [-42, 33.4]];
  const birds = Array.from({ length: PN }, (_, i) => { const f = flocks[i % flocks.length]; const x = f[0] + (rng() - 0.5) * 5, z = f[1] + (rng() - 0.5) * 4; return { x, z, hx: f[0], hz: f[1], y: 0, state: 'peck', t: rng() * 3, tx: x, tz: z, face: rng() * 6, fly: 0, from: null }; });
  const dummy = new THREE.Object3D();
  function updateBirds(dt) {
    for (let i = 0; i < PN; i++) {
      const b = birds[i]; const dP = Math.hypot(b.x - P.x, b.z - P.z);
      if (b.state === 'peck') {
        b.t -= dt; if (b.t <= 0) { b.t = 0.6 + Math.random() * 2; b.tx = b.x + (Math.random() - 0.5) * 0.8; b.tz = b.z + (Math.random() - 0.5) * 0.8; } const dx = b.tx - b.x, dz = b.tz - b.z; b.x += dx * dt * 1.4; b.z += dz * dt * 1.4; if (Math.abs(dx) + Math.abs(dz) > 0.05) b.face = dampAng(b.face, Math.atan2(dx, dz), 8, dt);
        const scared = dP < 3.0 && player.speed > 1.8 || (ctx.auto.driving && Math.hypot(b.x - ctx.auto.x, b.z - ctx.auto.z) < 6 && Math.abs(ctx.auto.v) > 2);
        if (scared) { b.state = 'fly'; b.fly = 0; b.from = { x: b.x, z: b.z }; const a = Math.random() * 6.28, r = 9 + Math.random() * 7; b.tx = b.hx + Math.cos(a) * r; b.tz = b.hz + Math.sin(a) * r; if (Math.random() < 0.3) ctx.sound.burst(0.15, 3000, 0.03); }
      } else { b.fly += dt / (1.6 + (i % 5) * 0.12); const u = clamp(b.fly, 0, 1); b.x = lerp(b.from.x, b.tx, u); b.z = lerp(b.from.z, b.tz, u); b.y = Math.sin(u * Math.PI) * (2.2 + (i % 4) * 0.5); b.face = Math.atan2(b.tx - b.from.x, b.tz - b.from.z); if (u >= 1) { b.state = 'peck'; b.y = 0; b.t = 2; if (Math.hypot(b.x - b.hx, b.z - b.hz) > 14) { b.x = b.hx + (Math.random() - 0.5) * 4; b.z = b.hz + (Math.random() - 0.5) * 3; } } }
      dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.state === 'fly' ? -0.3 : Math.abs(Math.sin(ctx.t * 5 + i)) > 0.8 && b.state === 'peck' ? 0.5 : 0, b.face, 0); const flap = b.state === 'fly' ? 1 + Math.sin(ctx.t * 30 + i) * 0.5 : 1; dummy.scale.set(flap, b.state === 'fly' ? 1 + Math.sin(ctx.t * 30 + i) * 0.35 : 1, 1); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix);
    }
    pm.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- random events director ---------------- */
  let evT = 25, last = '', active = {};
  const near = (pred, min, max) => { const c = nodes.filter(n => { const d = Math.hypot(n.x - P.x, n.z - P.z); return d > min && d < max && (!pred || pred(n)); }); return c.length ? c[(Math.random() * c.length) | 0] : null; };
  const EVENTS = {
    shower() { if (weather.rain < 0.5) { weather.startShower(50, 0.95); ctx.ui.toast('A sudden shower! Everyone heads for cover.'); return true; } return false; },
    argument() {
      const cand = sim.vehicles.filter(v => (v.kind === 'auto' || v.kind === 'taxi' || v.kind === 'car') && Math.hypot(sim.pos(v).x - P.x, sim.pos(v).z - P.z) < 45 && v.v > 3); const a = cand[0]; if (!a) return false;
      const list = a.route.list, i = list.indexOf(a); const b = list[i + 1]; if (!b || b.s > a.s - 0) { /* follower might not exist */ }
      a.hold = 8; ctx.sound.horn(); const pa = sim.pos(a); ctx.say('arg1', a.kind === 'auto' ? 'Auto driver' : 'Driver', 'Arre, tu pehle aage badh na!', { x: pa.x, y: 2.3, z: pa.z }, 4.5); const fb = list[i + 1];
      if (fb) setTimeout(() => { const pb = sim.pos(fb); ctx.say('arg2', 'Auto driver', 'Meter se chalna padta hai, bhai!', { x: pb.x, y: 2.3, z: pb.z }, 4); ctx.sound.horn(true); }, 1800); return true;
    },
    ball() {
      const n = near(x => !x.adj.some(e => e.cross), 18, 40); if (!n) return false; const nb = nodes[n.adj[0].to]; const dx = nb.x - n.x, dz = nb.z - n.z, l = Math.hypot(dx, dz) || 1;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.5 })); b.castShadow = true; scene.add(b);
      const kid = api.make(kidLook(), 'Golu', 'kid', n.x - dx / l * 9, n.z - dz / l * 9); kid.h.root.scale.setScalar(0.82);
      active.ball = { b, x: n.x, z: n.z, vx: dx / l * 5, vz: dz / l * 5, kid, t: 0, done: false }; ctx.say('kidball', 'Golu', 'Ball! Ball pakdo!', () => ({ x: kid.x, y: 1.9, z: kid.z }), 3.5); return true;
    },
    stock() {
      const keeper = roles.find(r => r.role === 'role' && r.title && /HARDWARE|KIRANA|PHARMACY|SWEET|BAKERY/.test(r.title) && Math.hypot(r.x - P.x, r.z - P.z) < 70); if (!keeper) return false;
      const n = near(x => true, 12, 26); if (!n) return false; const c = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x9a7040, roughness: 0.8 })); c.position.set(n.x, 0.3, n.z); c.castShadow = true; scene.add(c);
      active.stock = { c, keeper, x: n.x, z: n.z, state: 'lost', t: 0 }; ctx.sayNpc(keeper, 'Mere dabbe gir gaye! Kisi ne dekha kahin?', 6); ui.toast(`${keeper.name}'s delivery crate fell off a cart. Marked on your map.`); return true;
    },
    directions() {
      if (active.aaji || ctx.state.seen.aajiDone) return false; const x = P.x * 0.2, z = -26; const n = api.make({ skin: 3, hairStyle: 4, hairColor: 4, facial: 0, top: 4, topColor: 2, bottom: 4, bottomColor: 2, shoes: 1, acc: 1, body: 1, age: 2 }, 'Aaji', 'asker', clamp(x, -10, 10), z);
      n.fixed = true; n.baseAnim = 'idle'; active.aaji = { n, state: 'ask', t: 0 }; ctx.say('aaji', 'Aaji', 'Beta… platform number ek kidhar hai? Mujhe aankhon se thoda kam dikhta hai.', () => ({ x: n.x, y: 2.1, z: n.z }), 7); ui.toast('An elderly woman near the station forecourt needs directions.'); return true;
    },
  };
  function stepEvents(dt) {
    evT -= dt; if (evT <= 0) { const names = Object.keys(EVENTS).filter(k => k !== last); for (let i = 0; i < 4; i++) { const k = names[(Math.random() * names.length) | 0]; if (EVENTS[k]()) { last = k; break; } } evT = 38 + Math.random() * 40; }
    const a = active.ball; if (a) {
      a.t += dt; const dp = Math.hypot(a.x - P.x, a.z - P.z); a.x += a.vx * dt; a.z += a.vz * dt; a.vx *= 1 - 0.55 * dt; a.vz *= 1 - 0.55 * dt; a.b.position.set(a.x, 0.1, a.z);
      const k = a.kid; if (!a.done) { const dx = a.x - k.x, dz = a.z - k.z, l = Math.hypot(dx, dz); if (l > 0.8) { k.x += dx / l * 4.2 * dt; k.z += dz / l * 4.2 * dt; k.facing = Math.atan2(dx, dz); k.anim = 'run'; k.sp = 4.2; } else { a.done = true; a.b.visible = false; ctx.say('kidball', 'Golu', 'Mil gayi! Thanks!', () => ({ x: k.x, y: 1.9, z: k.z }), 2.5); } }
      if (!a.done && dp < 2.5) ctx.interact.push({ x: a.x, z: a.z, r: 2.5, label: 'Kick the ball back to the kid', act: () => { a.vx = (k.x - a.x) * 0.9; a.vz = (k.z - a.z) * 0.9; a.done = true; ctx.earn(10, 'ball returned'); ctx.say('kidball', 'Golu', 'Thanks bhaiya!', () => ({ x: k.x, y: 1.9, z: k.z }), 3); } });
      if (a.done && a.t > 8) { k.hidden = true; scene.remove(a.b); active.ball = null; } else if (!a.done) ctx.markers.push({ x: a.x, z: a.z, color: '#d9482b', r: 3 });
    }
    const s = active.stock; if (s) {
      s.t += dt; const kp = s.keeper;
      if (s.state === 'lost') { ctx.markers.push({ x: s.x, z: s.z, color: '#f2a900', ring: true }); if (Math.hypot(s.x - P.x, s.z - P.z) < 2.4) ctx.interact.push({ x: s.x, z: s.z, r: 2.4, label: 'Pick up the crate', act: () => { s.state = 'carry'; s.c.visible = false; ui.toast(`Carrying ${kp.name}'s crate.`); } }); if (s.t > 150) { scene.remove(s.c); active.stock = null; } }
      else if (s.state === 'carry') { ctx.markers.push({ x: kp.x, z: kp.z, color: '#f2a900', ring: true }); if (Math.hypot(kp.x - P.x, kp.z - P.z) < 3.2) ctx.interact.push({ x: kp.x, z: kp.z, r: 3.2, label: `Hand the crate to ${kp.name}`, prio: 3, act: () => { ctx.earn(25, 'crate returned'); ctx.sayNpc(kp, 'Bhagwan tumhara bhala kare, beta!', 4); scene.remove(s.c); active.stock = null; } }); }
    }
    const aj = active.aaji; if (aj) {
      const n = aj.n, d = Math.hypot(n.x - P.x, n.z - P.z); aj.t += dt;
      if (aj.state === 'ask') { ctx.markers.push({ x: n.x, z: n.z, color: '#9be0d3', ring: true }); n.facing = dampAng(n.facing, Math.atan2(P.x - n.x, P.z - n.z), 3, dt); if (d < 3) ctx.interact.push({ x: n.x, z: n.z, r: 3, label: 'Guide Aaji to platform 1', act: () => { aj.state = 'follow'; ctx.objective = { title: 'Walk Aaji to platform 1', sub: 'She walks slowly. Wait for her at crossings.' }; ctx.sayNpc(n, 'Dheere chalna beta, ghutne dukhte hain.', 4); } }); if (aj.t > 170) { n.hidden = true; active.aaji = null; } }
      else if (aj.state === 'follow') {
        const dest = { x: 0, z: -47 }; ctx.markers.push({ x: dest.x, z: dest.z, color: '#9be0d3', ring: true });
        const want = clamp(Math.hypot(P.x - n.x, P.z - n.z), 0, 99), tx = P.x, tz = P.z; let sp = 0;
        if (want > 2.4) { const dx = tx - n.x, dz = tz - n.z, l = Math.hypot(dx, dz); sp = clamp(1.5 + (want - 2.4) * 0.15, 1.2, 2.1); const nx = n.x + dx / l * sp * dt, nz = n.z + dz / l * sp * dt, r = W.resolve(nx, nz, 0.3, n.y || 0, 1.7); n.x = r.x; n.z = r.z; n.facing = dampAng(n.facing, Math.atan2(dx, dz), 6, dt); }
        n.y = W.groundAt(n.x, n.z, (n.y || 0) + 0.4); n.sp = sp; n.baseAnim = sp > 0.3 ? 'walk' : 'idle';
        if (want > 9 && Math.random() < 0.01) ctx.sayNpc(n, 'Beta, dheere chalo!', 2.4); if (want > 35) { ctx.objective = null; n.hidden = true; active.aaji = null; }
        if (Math.hypot(n.x - dest.x, n.z - dest.z) < 5.5) { ctx.objective = null; ctx.earn(30, 'guided Aaji'); ctx.sound.good(); ctx.sayNpc(n, 'Jeete raho beta! Bhagwan bhala kare.', 5); ctx.state.seen.aajiDone = 1; n.baseAnim = 'wave'; aj.state = 'done'; aj.t = 0; }
      } else if (aj.state === 'done') { if (aj.t > 8) { n.hidden = true; active.aaji = null; } }
    }
  }
  return {
    update(ctx, dt) { cricket(dt); updateDogs(dt); updateBirds(dt); stepEvents(dt); for (const r of roles) if (r.ttl) { r.ttl -= dt; if (r.ttl <= 0) r.hidden = true; } },
    trigger: name => EVENTS[name] && EVENTS[name](), EVENTS, active,
  };
}
