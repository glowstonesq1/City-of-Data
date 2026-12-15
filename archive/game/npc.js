import * as THREE from 'three';
import { buildHumanoid, animate, randomLook, ARCHETYPES } from './character.js';
import { shortestPath } from './ai.js';
import { clamp, damp, dampAng, dist2, makeRng } from './util.js';

const NAMES = ['Meera', 'Sandeep', 'Farida', 'Joseph', 'Gurpreet', 'Lata', 'Vikram', 'Neha', 'Rohan', 'Shabana', 'Anil', 'Pooja', 'Dinesh', 'Sunita', 'Imran', 'Kavita', 'Mahesh', 'Tanvi', 'Arjun', 'Rekha', 'Suresh', 'Nisha'];
const WALK_LINES = ['Excuse me, thoda side dena.', 'Itni baarish…', 'Late ho gaya!', 'Chai peene ka mann hai.', 'Mera phone 2% pe hai.', 'Kitni bheed hai aaj.', 'Local pakadni hai.', 'Yeh road kabhi theek nahi hogi.'];
const SHELTER_LINES = ['Baarish ruk jaaye bas.', 'Yahan jagah hai, aa jao.', 'Umbrella ghar pe bhool gaya.', 'Monsoon mein Mumbai alag hi hai.'];
const RUSH_LINES = ['Train chhoot jayegi!', 'Sorry sorry, jaldi hai!', 'Platform ek, platform ek!'];

export function initNPCs(ctx) {
  const { scene, W, weather, sim } = ctx, G = W.graph, nodes = G.nodes, rng = makeRng(9001);
  const npcs = [], roles = [], walkers = [];
  ctx.peds = [];
  let uid = 1;

  /* ---------------- helpers ---------------- */
  const edgeCross = (a, b) => { const e = nodes[a].adj.find(e => e.to === b); return e && e.cross; };
  function crossingSafe(ax, az, bx, bz) {
    // is any vehicle (or the player's auto) about to cross the line A->B?
    const check = (r, s, v, len, vel) => {
      // intersection of the crossing segment with lane line of route r
      let sx = null;
      if (r.dz === 0 && Math.abs(ax - bx) < 0.01 && (r.z0 - az) * (r.z0 - bz) <= 0) sx = (ax - r.x0) * r.dx;
      else if (r.dx === 0 && Math.abs(az - bz) < 0.01 && (r.x0 - ax) * (r.x0 - bx) <= 0) sx = (az - r.z0) * r.dz;
      if (sx === null) return true;
      const front = s + len / 2, d = sx - front;
      if (Math.abs(sx - s) < len / 2 + 1.2 && vel > 0.3) return false;
      if (d > -len / 2 - 1 && d < 4.5 + vel * 2.4 && vel > 0.4) return false;
      if (Math.abs(sx - s) < len / 2 + 0.8 && vel <= 0.3) return false; // stopped on the crossing
      return true;
    };
    for (const v of sim.vehicles) if (!check(v.route, v.s, v, v.len, v.v)) return false;
    const a = ctx.auto; if (a) { const dx = Math.sin(a.h), dz = Math.cos(a.h); const sp = Math.abs(a.v); const fake = { dx: 0, dz: 0 };
      // coarse: auto within 7m + speed margin of the crossing midpoint
      const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (Math.hypot(a.x - mx, a.z - mz) < 5 + sp * 1.5 && sp > 0.5) return false; }
    return true;
  }
  const randomNode = (near, rad) => { for (let i = 0; i < 30; i++) { const n = nodes[(rng() * nodes.length) | 0]; if (n.kind === 'x') continue; if (!near || dist2(n.x, n.z, near.x, near.z) < rad * rad) return n; } return nodes[(rng() * nodes.length) | 0]; };

  /* ---------------- base NPC ---------------- */
  function make(look, name, role, x, z, y = 0) {
    // NPCs are seen at street distance, so they use a reduced-detail humanoid (~40% of the hero's triangles)
    const h = buildHumanoid(look, 0.6); h.root.position.set(x, y, z); scene.add(h.root);
    const n = { id: uid++, h, name, role, x, z, y, facing: Math.random() * 6, speed: 0, state: 'idle', anim: 'idle', vx: 0, vz: 0, path: null, pi: 0, wait: 0, lateral: (rng() - 0.5) * 1.4, hidden: false, t: Math.random() * 10, line: 0, nextBark: 6 + Math.random() * 10, r: 0.3, shelter: null, scare: 0 };
    npcs.push(n); return n;
  }
  function look(over = {}, o = {}) { return randomLook(rng, over); }
  const say = (n, text, ttl = 3.6) => ctx.say('npc' + n.id, n.name, text, () => ({ x: n.x, y: (n.y || 0) + 2.15 * n.h.H, z: n.z }), ttl);
  ctx.sayNpc = say;
  const bark = (n, lines, dist = 14) => { if (Math.hypot(n.x - ctx.player.pos.x, n.z - ctx.player.pos.z) < dist && ctx.t > n.nextBark) { n.nextBark = ctx.t + 9 + Math.random() * 12; say(n, lines[(Math.random() * lines.length) | 0]); } };

  /* ---------------- walkers on the footpath graph ---------------- */
  function planWalk(n, dest) {
    const a = G.nearest(n.x, n.z), b = dest || randomNode(ctx.player.pos, 110); if (!a || !b || a === b) { n.path = null; return false; }
    const p = shortestPath(nodes, a.id, b.id); if (!p) { n.path = null; return false; } n.path = p.ids; n.pi = 0; n.state = 'walk'; return true;
  }
  function spawnWalker(role = 'walker') {
    const P = ctx.player.pos; let node = null;
    for (let i = 0; i < 12; i++) { const c = randomNode(P, 85); const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 22) { node = c; break; } }
    if (!node) node = randomNode(P, 85);
    const rusher = role === 'rusher';
    const lk = look(rng() < 0.45 ? { acc: rng.pick([0, 4, 4, 1, 3]) } : {}); const n = make(lk, rng.pick(NAMES), role, node.x, node.z);
    n.walkSpeed = rusher ? 3.6 : 1.15 + rng() * 0.55; n.rusher = rusher; n.hasUmb = lk.acc === 4; if (rusher) n.dest = nodes.reduce((b, c) => !b || dist2(c.x, c.z, 0, -28) < dist2(b.x, b.z, 0, -28) ? c : b, null);
    planWalk(n, rusher ? n.dest : null); walkers.push(n); return n;
  }
  const TARGET_WALKERS = 34;
  function updateWalker(n, dt, rain) {
    const P = ctx.player.pos, dP = Math.hypot(n.x - P.x, n.z - P.z);
    // too far from the player: recycle somewhere ahead
    if (dP > 135 || n.recycle) { const c = randomNode(P, 85); if (Math.hypot(c.x - P.x, c.z - P.z) > 30) { n.x = c.x; n.z = c.z; n.state = 'idle'; n.wait = 0; n.path = null; n.recycle = false; } else return; }
    let anim = 'idle', sp = 0;
    // rain: umbrella-less walkers seek shelter once it is properly pouring
    if (rain > 0.6 && !n.hasUmb && n.state !== 'shelter_go' && n.state !== 'shelter_wait' && !n.rusher && n.shelterOk !== false) {
      let best = null, bd = 1e9; for (const s of W.shelters) { const d = dist2(n.x, n.z, s.x, s.z); if (d < bd) { bd = d; best = s; } }
      if (best && bd < 40 * 40) { n.shelter = { x: best.x + (rng() - 0.5) * 1.6, z: best.z + 0.9 + (rng() - 0.5) * 0.6 }; n.state = 'shelter_go'; n.path = null; } else n.shelterOk = false;
    }
    if (n.state === 'shelter_go') {
      const dx = n.shelter.x - n.x, dz = n.shelter.z - n.z, d = Math.hypot(dx, dz); sp = 3.2; if (d < 0.5) { n.state = 'shelter_wait'; n.wait = 3 + rng() * 5; } else { n.x += dx / d * sp * dt; n.z += dz / d * sp * dt; n.facing = dampAng(n.facing, Math.atan2(dx, dz), 12, dt); anim = 'run'; }
    } else if (n.state === 'shelter_wait') { if (rain < 0.3) { n.wait -= dt; if (n.wait <= 0) { n.state = 'idle'; n.shelterOk = true; } } anim = 'idle'; if (Math.random() < 0.0008 && dP < 14) say(n, SHELTER_LINES[(Math.random() * 4) | 0]); }
    else if (n.state === 'idle') { n.wait -= dt; if (n.wait <= 0) { planWalk(n); n.wait = 0.5 + rng() * 3; if (!n.path) n.wait = 1; } }
    else if (n.state === 'walk' && n.path) {
      const a = nodes[n.path[n.pi]], b = nodes[n.path[Math.min(n.pi + 1, n.path.length - 1)]];
      if (n.pi >= n.path.length - 1) { n.state = 'idle'; n.wait = 1 + rng() * 5; n.path = null; if (n.rusher) { n.recycle = true; } }
      else {
        const cross = edgeCross(a.id, b.id); let ox = 0, oz = 0; if (!cross) { const sx = b.x - a.x, sz = b.z - a.z, sl = Math.hypot(sx, sz) || 1; ox = -sz / sl * n.lateral; oz = sx / sl * n.lateral; }
        const tx = b.x + ox, tz = b.z + oz; let dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz);
        if (cross && n.pi >= 0 && Math.hypot(n.x - a.x, n.z - a.z) < 1.6 && !n.crossing) {
          if (!crossingSafe(a.x, a.z, b.x, b.z) && (n.waitCross = (n.waitCross || 0) + dt) < 22) { anim = 'idle'; sp = 0; n.facing = dampAng(n.facing, Math.atan2(b.x - a.x, b.z - a.z), 8, dt); if (n.waitCross > 2 && Math.random() < 0.004 && dP < 12) say(n, 'Itna traffic…'); n.pi = n.pi; this_apply(n, sp, anim, dt); return; }
          n.crossing = true; n.waitCross = 0;
        }
        sp = n.walkSpeed * (n.crossing ? 1.25 : 1);
        if (d < 0.45) { n.pi++; n.crossing = false; } else { n.x += dx / d * sp * dt; n.z += dz / d * sp * dt; n.facing = dampAng(n.facing, Math.atan2(dx, dz), 9, dt); anim = sp > 2.6 ? 'run' : 'walk'; }
        if (n.rusher && dP < 16) bark(n, RUSH_LINES, 16); else if (dP < 9 && Math.random() < 0.0012) say(n, WALK_LINES[(Math.random() * WALK_LINES.length) | 0]);
      }
    }
    // react to the player's auto
    const A = ctx.auto; if (A && A.driving && Math.abs(A.v) > 3) { const d = Math.hypot(n.x - A.x, n.z - A.z); if (d < 4.5) { const dx = n.x - A.x, dz = n.z - A.z, l = Math.hypot(dx, dz) || 1; n.x += dx / l * 4 * dt; n.z += dz / l * 4 * dt; anim = 'run'; if (!n.scared) { n.scared = true; say(n, ['Arre arre!', 'Dekh ke chala!', 'Haye Ram!'][(Math.random() * 3) | 0], 2.4); setTimeout(() => n.scared = false, 4000); } } }
    this_apply(n, sp, anim, dt);
  }
  function this_apply(n, sp, anim, dt) { n.sp = sp; n.anim = anim; }

  /* ---------------- role NPCs ---------------- */
  const chat = {};
  function role(name, lookv, x, z, face, anim, opts = {}) {
    const n = make(lookv, name, opts.role || 'role', x, z, opts.y || 0); n.facing = face; n.fixed = true; n.baseAnim = anim; n.lines = opts.lines || []; n.title = opts.title || ''; n.prompt = opts.prompt; n.act = opts.act; n.range = opts.range || 3.4; n.barks = opts.barks || []; n.homeX = x; n.homeZ = z;
    roles.push(n); return n;
  }
  const L = (o) => ({ skin: 3, hairStyle: 1, hairColor: 0, facial: 0, top: 3, topColor: 0, bottom: 1, bottomColor: 8, shoes: 1, acc: 0, body: 1, age: 1, ...o });
  const A = W.anchors, plotNear = name => W.plots.find(p => p.sign === name);
  const doorPos = (name, dz = 0) => { const p = plotNear(name); if (!p) return null; const d = W.doorOf(p); return { x: d.x, z: d.z + dz, p }; };

  function placeRoles() {
    // vada pav vendor (stock-forecast activity lives here)
    role('Sakharam', L({ skin: 4, hairStyle: 1, top: 1, topColor: 3, facial: 2, age: 2 }), A.vadapav.x + 0.2, A.vadapav.z - 1.15, 0, 'work', { title: 'Vada pav stall', prompt: 'Talk to the vada pav vendor', barks: ['Garam garam vada pav!', 'Baarish mein vada pav, bas!', 'Do vada pav, ek chutney extra!'], lines: ['Rain days I sell more. Dry days, fewer. Who knows how many to make?'], act: c => c.activities.vendor() });
    // chai uncle
    role('Chotu Kaka', L({ skin: 3, hairStyle: 1, hairColor: 3, top: 1, topColor: 8, facial: 3, age: 2, body: 2 }), A.chai.x - 0.4, A.chai.z - 0.95, 0, 'sip', { title: 'Chai tapri', prompt: 'Buy chai (₹10)', barks: ['Chai garam! Kadak chai!', 'Cutting chai, ek rupaya kam mein… nahi, ₹10.', 'Baarish aur chai, perfect combination.'], act: c => { if (c.spend(10)) { c.ui.toast('Chai: hot, sweet, and worth the rain.'); c.sayNpc(c.npcByName('Chotu Kaka'), 'Aur ek? Bol na, sharma mat.'); } } });
    // tiffin hub: dabbawala (delivery activity)
    role('Dnyaneshwar', L({ skin: 3, hairStyle: 7, hairColor: 0, top: 2, topColor: 0, bottom: 1, bottomColor: 0, shoes: 1, facial: 2, age: 1, body: 1 }), A.hub.x, A.hub.z - 1.15, 0, 'work', { title: 'Tiffin kitchen', prompt: 'Talk to the dabbawala', barks: ['Tiffin time! Sab time pe pahunchna chahiye.', 'Ek dabba late hua toh poori chain hilti hai.'], act: c => c.activities.dabba() });
    // traffic constable beside the signal box
    role('Constable Pawar', L({ skin: 3, hairStyle: 1, hairColor: 0, top: 3, topColor: 7, bottom: 1, bottomColor: 11, shoes: 2, facial: 2, age: 1, body: 1 }), 12.2, 33.7, -2.4, 'point', { title: 'Traffic', prompt: 'Chat with the constable', barks: ['Signal pe dhyan do, bhai!', 'Zebra pe hi cross karo.'], lines: ['Rain, rush hour, no one reads the signal. My feet hurt more than my voice.'], range: 2.4, act: c => c.activities.cop() });
    // mechanic
    role('Salim bhai', L({ skin: 4, hairStyle: 6, top: 0, topColor: 8, bottom: 0, bottomColor: 1, shoes: 1, facial: 1, age: 1 }), A.mechanic.x + 1.6, A.mechanic.z + 1.3, -2.2, 'hammer', { title: 'Garage', prompt: 'Chat with the mechanic', barks: ['Silencer phat gaya… phir se!', 'Baarish mein sab scooter bandh ho jaate hain.'], lines: ['Water in the engine is the monsoon special. Never ride through deep water, beta.'] });
    // tailor: wardrobe
    const tp = A.tailor; role('Kishor-ji', L({ skin: 3, hairStyle: 2, hairColor: 3, top: 3, topColor: 4, bottom: 1, bottomColor: 8, acc: 1, age: 2, facial: 0 }), A.wardrobe.x - 1.2, A.wardrobe.z + 0.3, 1.4, 'work', { title: 'Kishor Tailors', prompt: 'Open the wardrobe', barks: ['Naye kapde? Andar aao!', 'Stitching, alteration, sab kuch.'], range: 3.4, act: c => c.openWardrobe() });
    // vendors & shopkeepers at named shops
    const fr = doorPos('FRESH FRUITS'); if (fr) role('Rukhsana', L({ skin: 2, hairStyle: 3, top: 4, topColor: 4, bottom: 4, bottomColor: 4, age: 1, body: 1 }), fr.x + 1.2, fr.z + 0.2, 0, 'wave', { title: 'Fruit stall', prompt: 'Chat with the fruit seller', barks: ['Aam, kela, anar! Taaza!', 'Baarish mein bhi fruit fresh!'], lines: ['Mangoes are the sweetest in summer. In monsoon, it is guavas and bhutta.'] });
    for (const [nm, who, ln] of [['GUPTA HARDWARE', 'Gupta-ji', 'Nails, pipes, leak-fixers. Monsoon is my best season, strangely.'], ['KIRANA STORES', 'Mrs Nair', 'I know what everyone buys before they do.'], ['PHARMACY', 'Pharmacist Dsouza', 'Umbrella, paracetamol, repeat.'], ['SWEET MART', 'Halwai Mohan', 'Jalebi in the rain. Do not argue.'], ['BAKERY', 'Baker Irani', 'Bun maska, fresh at six.']]) {
      const d = doorPos(nm); if (d) role(who, L({ skin: rng.int(1, 4), hairStyle: rng.pick([1, 2, 6]), top: rng.pick([1, 3]), topColor: rng.int(0, 11), age: rng.pick([1, 2]), facial: rng.pick([0, 2]) }), d.x + (rng() - 0.5) * 3, d.z + 0.8, 0, rng.pick(['idle', 'wave', 'work']), { title: nm, prompt: `Chat with ${who}`, lines: [ln], barks: [ln.split('.')[0] + '.'], range: 3 });
    }
    // bus-stop waiters
    for (const [sx, sz, ry] of [[-45, -7.2, 0], [45, -22.5, Math.PI]]) for (let i = 0; i < 2; i++) { const o = (i - 0.5) * 1.5; role(rng.pick(NAMES), look({ acc: rng.pick([0, 0, 3]) }), sx + o, sz + (ry === 0 ? -0.1 : 0.1), ry === 0 ? 0.2 : Math.PI - 0.2, 'idle', { role: 'waiter', title: 'Waiting for the bus', prompt: 'Say hi', lines: ['The 17 is never on time. Then three come together.', 'Phone, rain, wait. The usual.'], barks: ['Bus kab aayegi…', 'Sab late hain aaj.'] }); }
  }
  ctx.npcByName = nm => roles.find(r => r.name === nm);

  /* ---------------- station commuters ---------------- */
  const st = W.station, commuters = [];
  function spawnCommuters() {
    for (let i = 0; i < 14; i++) {
      const plat = i < 9 ? 1 : 2, sp = st.spots.filter(s => s.plat === plat)[(i * 2 + (plat === 2 ? 1 : 0)) % st.spots.filter(s => s.plat === plat).length];
      const n = make(look({ acc: rng.pick([0, 3, 3, 4]) }), rng.pick(NAMES), 'commuter', sp.x + (rng() - 0.5) * 1.5, sp.z, st.PY); n.plat = plat; n.spot = sp; n.state = 'wait'; n.facing = plat === 1 ? -Math.PI / 2 * 0 - 3.1 : 0; n.facing = plat === 1 ? Math.PI : 0; commuters.push(n);
    }
  }
  st.listeners.push((ev, tr) => {
    const plat = tr.z === st.trains[0].z ? 1 : 2;
    if (ev === 'stopped') {
      let k = 0;
      commuters.filter(c => c.plat === plat && c.state === 'wait').forEach(c => { c.state = 'board'; c.boardDelay = k++ * 0.9 + rng() * 0.6; });
      // alighters: a few people step off and walk away through the hall
      commuters.filter(c => c.plat === plat && c.state === 'gone').slice(0, 6).forEach((c, i) => { c.state = 'alight'; c.hidden = false; const sp = st.spots.filter(s => s.plat === plat)[i * 1 % 9]; c.x = sp.x - 1 + i * 0.4; c.z = tr.z + (plat === 1 ? 2.0 : -2.0); c.y = st.PY; c.alightDelay = i * 0.7; c.hidden = true; });
      ctx.sound.bell(); if (Math.hypot(ctx.player.pos.x, ctx.player.pos.z + 50) < 60) ctx.ui.toast('A local train pulls in.');
    }
    if (ev === 'departing') commuters.filter(c => c.plat === plat && c.state === 'boarded').forEach(c => { c.state = 'gone'; c.hidden = true; });
  });
  function updateCommuter(n, dt) {
    const tr = st.trains[n.plat - 1]; n.y = st.PY;
    if (n.state === 'wait') { n.anim = 'idle'; n.facing = dampAng(n.facing, n.plat === 1 ? -Math.PI : 0, 4, dt); if (Math.random() < 0.0004 && Math.hypot(n.x - ctx.player.pos.x, n.z - ctx.player.pos.z) < 14) say(n, ['Local late hai.', 'Ladies dabba kidhar?', 'Aaj bheed kam hai.'][(Math.random() * 3) | 0]); }
    else if (n.state === 'board') { n.boardDelay -= dt; if (n.boardDelay > 0) { n.anim = 'idle'; return; } const doorZ = tr.z + (n.plat === 1 ? 1.75 : -1.75), dx = n.spot.x - n.x, dz = doorZ - n.z, d = Math.hypot(dx, dz); if (d < 0.5) { n.state = 'boarded'; n.hidden = true; } else { n.x += dx / d * 2.2 * dt; n.z += dz / d * 2.2 * dt; n.facing = Math.atan2(dx, dz); n.anim = 'walk'; n.sp = 2.2; } }
    else if (n.state === 'alight') { n.alightDelay -= dt; if (n.alightDelay > 0) return; n.hidden = false; const tx = 0, tz = -46.5; const dx = (n.plat === 1 ? n.x : 34) - n.x, dz = (n.plat === 1 ? -47 : -48.4) - n.z, d = Math.hypot(dx, dz); const mx = n.plat === 1 ? n.x : 34; if (d < 0.6) { n.state = 'wait2'; n.wait = 1; } else { n.x += dx / d * 1.9 * dt; n.z += dz / d * 1.9 * dt; n.facing = Math.atan2(dx, dz); n.anim = 'walk'; n.sp = 1.9; } }
    else if (n.state === 'wait2') { n.wait -= dt; n.anim = 'idle'; if (n.wait <= 0) { // walk along the platform towards the hall passage, then rejoin as a waiting commuter later
        const dx = 0 - n.x; if (Math.abs(dx) < 0.8) { n.state = 'gone'; n.hidden = true; } else { n.x += Math.sign(dx) * 1.9 * dt; n.facing = Math.sign(dx) * Math.PI / 2; n.anim = 'walk'; n.sp = 1.9; } } }
    else if (n.state === 'gone') { /* wait for the next arrival */ if (Math.random() < 0.0015 && !tr.doorsOpen) { n.state = 'wait'; n.hidden = false; const sps = st.spots.filter(s => s.plat === n.plat); n.spot = sps[(Math.random() * sps.length) | 0]; n.x = n.spot.x + (rng() - 0.5); n.z = n.spot.z; } }
  }

  /* ---------------- frame update ---------------- */
  const hidden = new THREE.Vector3();
  function applyAnim(n, dt, t, rain) {
    const P = ctx.player.pos, d = Math.hypot(n.x - P.x, n.z - P.z);
    const range = ctx.profile ? ctx.profile.npcRange : 95;                   // graphics profile: how far pedestrians are drawn, and whether they cast shadows
    const sh = !ctx.profile || ctx.profile.npcShadows; if (n._sh !== sh) { n._sh = sh; n.h.root.traverse(o => { if (o.isMesh) o.castShadow = sh; }); }
    n.h.root.visible = !n.hidden && d < range; if (n.hidden || d >= range) return;
    // resolve against static colliders (walls, stalls), except role NPCs that stand in their stalls
    if (!n.fixed && n.state !== 'board' && n.state !== 'alight' && n.state !== 'wait2') { const r = W.resolve(n.x, n.z, 0.28, n.y || 0, 1.7); n.x = r.x; n.z = r.z; }
    if (!n.fixed && n.role !== 'commuter') n.y = W.groundAt(n.x, n.z, (n.y || 0) + 0.4);
    n.h.root.position.set(n.x, n.y || 0, n.z); n.h.root.rotation.y = n.facing;
    if (d < 70) animate(n.h, dt, n.anim, n.sp || 0, t + n.id, rain > 0.2);
  }
  let spawnT = 0, rushT = 30;
  return {
    onStart() { },
    init() { ctx.roles = roles; ctx.npcApi = { make, role, L }; ctx.randomLook = () => look(); placeRoles(); spawnCommuters(); for (let i = 0; i < TARGET_WALKERS; i++) spawnWalker(i % 11 === 0 ? 'rusher' : 'walker'); ctx.npcs = npcs; ctx.walkers = walkers; },
    update(ctx, dt) {
      const rain = weather.rain, t = ctx.t, P = ctx.player.pos;
      ctx.peds.length = 0;
      for (const n of walkers) { n.sp = 0; updateWalker(n, dt, rain); if (!n.hidden) ctx.peds.push({ x: n.x, z: n.z, r: 0.3 }); }
      for (const n of roles) {
        if (n.hidden) continue;
        n.anim = n.baseAnim; n.sp = 0; const d = Math.hypot(n.x - P.x, n.z - P.z);
        if (d < 5 && n.role !== 'waiter') { const want = Math.atan2(P.x - n.x, P.z - n.z); if (n.baseAnim === 'idle' || n.baseAnim === 'wave') n.facing = dampAng(n.facing, want, 3, dt); if (n.baseAnim === 'work' && d < 3) n.anim = 'wave'; }
        if (n.name === 'Constable Pawar') { // points at whichever axis is moving
          const ns = sim.ctrl.ns === 'g' || sim.ctrl.ns === 'y'; n.facing = dampAng(n.facing, ns ? 0 : Math.PI / 2, 3, dt); n.anim = ns ? 'point' : 'wave'; }
        if (n.barks.length) bark(n, n.barks, 13);
        if (n.prompt && d < n.range) ctx.interact.push({ x: n.x, z: n.z, r: n.range, label: n.prompt, prio: 1, act: () => { if (n.act) n.act(ctx); else { const ln = n.lines.length ? n.lines : ['Mumbai is a busy city. Take your time.']; say(n, ln[n.line++ % ln.length], 4.6); } } });
        else if (n.lines.length && d < 2.6) ctx.interact.push({ x: n.x, z: n.z, r: 2.6, label: `Chat with ${n.name}`, act: () => say(n, n.lines[n.line++ % n.lines.length], 4.6) });
      }
      for (const n of commuters) { n.sp = 0; updateCommuter(n, dt); }
      for (const n of npcs) applyAnim(n, dt, t, rain);
      ctx.peds.push(...[]);
      // rushing students appear regularly while a train is due
      rushT -= dt; if (rushT <= 0) { rushT = 40 + Math.random() * 40; const w = walkers.find(w => !w.rusher && Math.hypot(w.x - P.x, w.z - P.z) > 50); if (w && st.trains.some(tr => tr.state === 'approach')) { w.rusher = true; w.walkSpeed = 3.4; planWalk(w, nodes.reduce((b, c) => !b || dist2(c.x, c.z, 0, -28) < dist2(b.x, b.z, 0, -28) ? c : b, null)); } }
      // minimap: interesting NPCs
      ctx.markers.push({ x: A.vadapav.x, z: A.vadapav.z, color: '#e0a100', r: 4 }, { x: A.hub.x, z: A.hub.z, color: '#9be0d3', r: 4 }, { x: A.wardrobe.x, z: A.wardrobe.z, color: '#e8a0b4', r: 4 });
    },
    npcs, walkers, roles, commuters, make, say,
  };
}
