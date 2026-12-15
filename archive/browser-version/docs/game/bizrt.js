/* Business runtime: stands in the street and the planning tab on the phone.
   The numbers come from economy.js (suggestQty fits your own notebook, ignores days you sold out, and adds spare stock for the
   asymmetric cost of a missed sale). Nothing here predicts for you without showing what it used. */
import { BIZ, SPOTS, forecastMm, suggestQty, bizCap, bizMean, nextTier, upgradeCost, newBiz } from './economy.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Where each pitch is; the nearest walkable free spot is found at start-up. */
const SPOT_AT = { station: [10, -27], maidan: [62, 79], promenade: [38, 283], mill: [296, 35], market: [62, 35] };
const COLORS = { cart: 0xf2a900, stall: 0x2f8f83, shop: 0xb3261e };
const HELPERS = ['Ramesh', 'Sunita', 'Imran', 'Pooja', 'Ganesh', 'Farida', 'Dattu'];

export function initBiz(ctx) {
  const { W, ui, THREE, player } = ctx, career = ctx.career, C = () => ctx.state.career;
  const rt = ctx.bizRt = {}, spots = {}, meshes = new Map(), pitches = new Map(), keepers = new Map();

  /* ---------------- place the pitches ---------------- */
  function freeNear(x, z) {
    for (let r = 0; r < 14; r += 0.5) for (let a = 0; a < 6.28; a += 0.5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, q = W.resolve(px, pz, 1.4, 0, 1.8); if (Math.abs(q.x - px) < 1e-3 && Math.abs(q.z - pz) < 1e-3 && Math.abs(W.groundAt(px, pz, 5)) < 0.35) return { x: px, z: pz }; }
    return { x, z };
  }
  for (const [id, [x, z]] of Object.entries(SPOT_AT)) spots[id] = freeNear(x, z);
  rt.spots = spots;

  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  function signTexture(text, bg) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 34); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
  function buildStand(b) {
    const g = new THREE.Group(), s = b.kind === 'cart' ? 1 : b.kind === 'stall' ? 1.25 : 1.5, col = COLORS[b.kind];
    const box = (x, y, z, sx, sy, sz, c, m) => { const e = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); e.position.set(x, y, z); e.castShadow = true; g.add(e); return e; };
    box(0, 0.55, 0, 1.6 * s, 0.7, 0.9 * s, 0x8a6a42); box(0, 0.98, 0, 1.7 * s, 0.06, 1.0 * s, 0xd8d2c4);
    for (const dx of [-0.75, 0.75]) for (const dz of [-0.4, 0.4]) box(dx * s, 1.6, dz * s, 0.05, 1.2, 0.05, 0x3a3a3a);
    const roof = box(0, 2.25, 0, 1.9 * s, 0.08, 1.2 * s, col); roof.rotation.z = 0.04;
    box(0, 1.15, 0.45 * s, 1.5 * s, 0.22, 0.04, 0xffffff, new THREE.MeshBasicMaterial({ map: signTexture(BIZ[b.kind].name.toUpperCase().slice(0, 14), '#' + col.toString(16).padStart(6, '0')) }));
    if (b.kind !== 'cart') box(0, 0.2, -0.2, 1.2 * s, 0.4, 0.6, 0x5b3d22);
    for (const dx of [-0.8, 0.8]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), mat(0x222222)); w.rotation.x = Math.PI / 2; w.position.set(dx * s, 0.28, 0.5 * s); g.add(w); }
    return g;
  }
  function ensureStand(b) {
    const spot = spots[b.spot]; if (!spot) return null; let m = meshes.get(b.id);
    if (m && m.kind !== b.kind) { ctx.scene.remove(m.group); meshes.delete(b.id); m = null; }
    if (!m) { const group = buildStand(b); group.position.set(spot.x, W.groundAt(spot.x, spot.z, 5), spot.z); group.rotation.y = Math.PI; ctx.scene.add(group); m = { group, kind: b.kind }; meshes.set(b.id, m); if (!rt.collided) rt.collided = {}; if (!rt.collided[b.spot]) { rt.collided[b.spot] = 1; W.addCollider(spot.x - 1.1, spot.x + 1.1, spot.z - 0.8, spot.z + 0.8, 0, 1.2, 'stand'); } }
    return m;
  }
  function ensurePitch(id) {
    let p = pitches.get(id); if (p) return p; const s = spots[id], g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), mat(0x4a3a2a)); post.position.y = 0.9; g.add(post);
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.05), new THREE.MeshBasicMaterial({ map: signTexture('PITCH TO LET', '#2e7d5b') })); bd.position.y = 1.7; g.add(bd);
    g.position.set(s.x, W.groundAt(s.x, s.z, 5), s.z); ctx.scene.add(g); p = { group: g }; pitches.set(id, p); return p;
  }
  career.onBizAdded = b => ensureStand(b);

  /* ---------------- keepers (hired help) ---------------- */
  function syncKeeper(b) {
    let k = keepers.get(b.id), sp = spots[b.spot]; if (!sp) return;
    if (b.staff > 0 && !k) { const idx = Math.abs([...b.id].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % HELPERS.length, nm = HELPERS[idx]; k = ctx.npcApi.role(nm, ctx.npcApi.L(ctx.randomLook()), sp.x, sp.z - 0.9, Math.PI, 'work', { title: 'Helper', prompt: `Chat with ${nm}`, lines: ['Customers come in waves. After the rain stops, everyone is hungry at once.', 'The notebook says today will be busy.'], barks: ['Garam garam!', 'Ek plate le lo!'], range: 3 }); keepers.set(b.id, k); }
    if (k) k.hidden = b.staff <= 0;
  }

  /* ---------------- the shop tab ---------------- */
  const planQty = (b, sug) => (b.plan ? b.plan.qty : sug.qty);
  const find = id => C().biz.find(b => b.id === id);
  career.registerTab({ id: 'shop', label: 'Shop', order: 4, badge: () => false, html: () => {
    ctx.state.seen.j_biz = 1; const c = C(), list = c.biz;
    if (!list.length) return `<div class="entry"><h3>No business yet</h3><div class="small">Look for a green “Pitch to let” sign (Station forecourt, Maidan gate, Market Road, Girni canteen lane, Kinara promenade) or ask the people who sell things on the street. A cart costs ₹${BIZ.cart.buy}.</div></div>`;
    const day = c.day, fc = forecastMm(c.seed, day);
    return `<div class="small">Day ${day}. Rain forecast ≈ ${fc} mm (usually wrong by ~6 mm). Your plan is used tonight, when the day closes.</div>` + list.map(b => {
      const spec = BIZ[b.kind], sug = suggestQty(b, fc), qty = planQty(b, sug), cap = bizCap(b), nu = nextTier(b.kind), up = upgradeCost(b), last = b.history.slice(-6), sold = b.history.filter(h => h.capped).length;
      return `<div class="entry"><h3>${esc(spec.name)} · ${esc(SPOTS[b.spot].name)}</h3>
        <div class="small">Helpers ${b.staff}/${spec.maxStaff} · wages ${b.fair ? 'fair' : 'cut'} · can make up to ${cap} · ${b.history.length} days in the notebook${sold ? ` (${sold} sold out: those days hide real demand)` : ''}</div>
        <p class="small"><b>Suggestion: make ${sug.qty}.</b> ${esc(sug.note)}</p>
        <div class="tabs"><button data-plan="${b.id}|-10">−10</button><button data-plan="${b.id}|-1">−1</button><button class="on">${qty}</button><button data-plan="${b.id}|1">+1</button><button data-plan="${b.id}|10">+10</button></div>
        <div class="small">Making ${qty} costs ₹${qty * spec.unit}; if all sell you take ₹${qty * spec.price}. Expected demand at the forecast ≈ ${Math.round(bizMean(b, fc))}.</div>
        ${last.length ? `<div class="small">Recent: ${last.map(h => `${h.mm}mm→${h.sold}/${h.made}${h.capped ? '★' : ''}`).join(' · ')} <span style="opacity:.7">(sold/made, ★ sold out)</span></div>` : ''}
        <div class="menu"><button data-use="${b.id}">Use the suggestion (${sug.qty})</button>
        ${b.staff < spec.maxStaff ? `<button data-hire="${b.id}">Hire a helper: +${spec.help} capacity, ₹${b.fair ? spec.wage : Math.round(spec.wage * 0.6)}/day</button>` : ''}${b.staff > 0 ? `<button data-fire="${b.id}">Let a helper go</button>` : ''}
        ${b.staff > 0 ? `<button data-fair="${b.id}">Wages: ${b.fair ? 'fair (switch to cut: risks your name)' : 'cut (switch back to fair)'}</button>` : ''}
        ${nu ? `<button data-up="${b.id}" ${ctx.state.rupees < up ? 'disabled' : ''}>Upgrade to ${esc(BIZ[nu].name)}: ₹${up} (fresh notebook)</button>` : ''}</div></div>`; }).join('');
  }, click: d => {
    const c = C(), fc = forecastMm(c.seed, c.day);
    if (d.plan) { const [id, dl] = d.plan.split('|'), b = find(id); if (!b) return; const sug = suggestQty(b, fc); b.plan = { qty: Math.max(5, Math.min(bizCap(b), planQty(b, sug) + +dl)) }; return true; }
    if (d.use) { const b = find(d.use), sug = suggestQty(b, fc); b.plan = { qty: sug.qty }; return true; }
    if (d.hire) { const b = find(d.hire), spec = BIZ[b.kind]; if (b.staff < spec.maxStaff) { b.staff++; syncKeeper(b); ui.toast('Helper hired. They start tonight.'); } return true; }
    if (d.fire) { const b = find(d.fire); if (b.staff > 0) { b.staff--; syncKeeper(b); } return true; }
    if (d.fair) { const b = find(d.fair); b.fair = !b.fair; ui.toast(b.fair ? 'Fair wages restored.' : 'Wages cut. You save money; helpers notice.'); return true; }
    if (d.up) { const b = find(d.up), nu = nextTier(b.kind), cost = upgradeCost(b); if (ctx.spend(cost)) { b.kind = nu; b.history = []; b.plan = null; ensureStand(b); ctx.sound.good(); career.addMemory(`Upgraded to a ${BIZ[nu].name}`); ui.toast(`Upgraded: ${BIZ[nu].name}.`, 'good'); } return true; }
  } });

  /* ---------------- buying a pitch ---------------- */
  function openPitch(id) {
    career.lock(); const c = C(), spec = BIZ.cart, ok = ctx.state.rupees >= spec.buy;
    const s = ui.modal(`<h2>Pitch to let: ${esc(SPOTS[id].name)}</h2><div class="small">Footfall here is ×${SPOTS[id].factor} compared with the average. A cart sells ${esc(spec.name.toLowerCase())}: ₹${spec.price} each, about ₹${spec.unit} to make. You decide each day how many to make; the phone helps you plan.</div>
      <p class="small">Cart: ₹${spec.buy}. You have ₹${ctx.state.rupees}. You can upgrade it later; each pitch holds one business.</p><div class="menu"><button data-a="buy" ${ok ? '' : 'disabled'}>${ok ? `Open a cart here (₹${spec.buy})` : `Need ₹${spec.buy - ctx.state.rupees} more`}</button><button data-a="no">Not now</button></div>`, 'quest');
    s.onclick = e => { const a = (e.target.dataset || {}).a; if (!a) return; ctx.sound.click(); if (a === 'buy' && ctx.spend(spec.buy)) { const b = newBiz('cart', id, c.day, `cart@${id}`); c.biz.push(b); ensureStand(b); career.addMemory(`Opened a cart at ${SPOTS[id].name}`); c.story.flags.cart_owner = true; ui.toast('Your cart is open. Phone (P) → Shop to plan the first day.', 'good'); ctx.save(); } career.closePanel('quest'); };
  }

  return {
    onStart() { for (const b of C().biz) { ensureStand(b); syncKeeper(b); } },
    update(ctx) {
      const c = C(), P = player.pos; if (!c) return; const owned = new Set(c.biz.map(b => b.spot));
      for (const b of c.biz) { const m = ensureStand(b), sp = spots[b.spot]; if (!m) continue; m.group.visible = !ctx.indoors; if (ctx.indoors) continue; const d = Math.hypot(P.x - sp.x, P.z - sp.z); if (d < 150) ctx.markers.push({ x: sp.x, z: sp.z, color: '#ff8a3d', r: 4, shape: 'sq' }); if (d < 3.8) ctx.interact.push({ x: sp.x, z: sp.z, r: 3.8, label: `Check your ${BIZ[b.kind].name.toLowerCase()} (plan with the phone)`, act: () => ctx.openPhone(null, 'shop') }); }
      for (const id of Object.keys(spots)) { const p = ensurePitch(id), sp = spots[id], show = !owned.has(id) && !ctx.indoors; p.group.visible = show; if (!show) continue; const d = Math.hypot(P.x - sp.x, P.z - sp.z); if (d < 120) ctx.markers.push({ x: sp.x, z: sp.z, color: '#6ecf8f', r: 3 }); if (d < 3.4) ctx.interact.push({ x: sp.x, z: sp.z, r: 3.4, label: `Pitch to let: ${SPOTS[id].name}`, act: () => openPitch(id) }); }
    },
  };
}
