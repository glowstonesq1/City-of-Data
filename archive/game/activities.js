import * as THREE from 'three';
import { distMatrix, bestOrder, nearestNeighborOrder, routeCost, shortestPath, makeLedger, polyfit, polyval, rmse, looRmse, trueDemand, gauss, stallOutcome, perfectProfit, PRICE, COST } from './ai.js';
import { buildHumanoid, LOCKED } from './character.js';
import { LAYERS, ENTRIES, NUDGES } from './journal.js';
import { makeRng, clamp, dist2 } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtM = m => `${Math.round(m)} m`;

export function initActivities(ctx) {
  const { scene, W, ui, sim, weather, player } = ctx, G = W.graph, nodes = G.nodes;
  const act = ctx.activities = {};
  const seen = id => { const s = ctx.state.seen; if (!s['j_' + id]) { s['j_' + id] = 1; ui.toast('Phone: new journal entry — press P.'); } };
  const done = id => !!ctx.state.done[id];
  const mark = id => { ctx.state.done[id] = (ctx.state.done[id] || 0) + 1; checkInsider(); };
  const unlock = key => { if (!ctx.state.unlocked.includes(key)) { ctx.state.unlocked.push(key); const [r, i] = key.split(':'); ui.toast('Unlocked at the tailor: a new look.', 'good'); } };
  function checkInsider() {
    const d = ctx.state.done; if (d.dabba && d.signal && d.stall && !ctx.state.seen.insider) { ctx.state.seen.insider = 1; ctx.state.rupees += 100; ctx.sound.good(); ui.toast('Monsoon Insider: you helped deliver, signal and sell. +₹100. Try the chawl rooftop — marked on your map.', 'good'); }
  }
  const lockMode = fn => { ctx.mode = 'ui'; ctx.input.enabled = false; if (document.pointerLockElement) document.exitPointerLock(); fn(); };
  const closeUI = id => { ui.close(id); ctx.mode = 'play'; ctx.input.enabled = true; };

  /* =========================================================
     1. TIFFIN DELIVERY: routing (Dijkstra + exhaustive order search)
     ========================================================= */
  const STOPS = [['Dr. Mehta Clinic', 'DR. MEHTA CLINIC'], ['Sathe Accounting', 'SATHE ACCOUNTING'], ['Gupta Hardware', 'GUPTA HARDWARE'], ['Sahyadri Chawl, room 12', 'SAHYADRI CHAWL'], ['Deshmukh Press', 'DESHMUKH PRESS']];
  let plan = null, run = null, routeMesh = null, carrier = null;
  function buildPlan() {
    if (plan) return plan;
    const hubNode = G.nearest(W.anchors.hub.x, W.anchors.hub.z + 2.5);
    const stops = STOPS.map(([name, sign]) => { const p = W.plots.find(q => q.sign === sign), d = W.doorOf(p); return { name, sign, x: d.x, z: d.z, node: G.nearest(d.x, d.z) }; });
    const ids = [hubNode.id, ...stops.map(s => s.node.id)], M = distMatrix(nodes, ids);
    plan = { hubNode, stops, ids, M, best: bestOrder(M), nn: nearestNeighborOrder(M) }; return plan;
  }
  act.dabba = () => {
    seen('dabba'); const p = buildPlan();
    if (run) { ui.toast('You are already carrying the tiffins.'); ctx.sayNpc(ctx.npcByName('Dnyaneshwar'), 'Arre, dabbe tumhare paas hain! Jao jao.'); return; }
    lockMode(() => ui.modal(`<h2>Five tiffins, one round</h2><p>Lunch boxes are ready for five places around the neighbourhood. Deliver them in any order you like; walk, run, or take the auto. Each one pays ₹15, and the whole round pays more the less ground you cover.</p>
      <p class="small">${p.stops.map(s => esc(s.name)).join(' · ')}</p><p class="small">Your phone has a route helper if you want a second opinion. Ignore it if you like.</p>
      <div class="menu"><button data-a="go">Take the tiffins</button><button data-a="no">Not now</button></div>`, 'quest').onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; ctx.sound.click(); closeUI('quest'); if (a === 'go') startRun(); });
  };
  function startRun() {
    const p = buildPlan(); run = { visited: [], left: new Set([1, 2, 3, 4, 5]), t0: ctx.t, dist: 0, last: { x: player.pos.x, z: player.pos.z } };
    // a little stack of tiffin tins in the right hand
    const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 14), new THREE.MeshStandardMaterial({ color: 0xc7ccd1, metalness: 0.7, roughness: 0.35 })); c.position.y = i * 0.095; g.add(c); } g.position.set(0, -0.55, 0.12); carrier = g; player.human.armR.add(g);
    ui.toast('Tiffins loaded. Deliveries are marked on your map.', 'good'); updateRunObjective();
  }
  function updateRunObjective() { const n = run.visited.length; ctx.objective = { title: `Tiffin round: ${n}/5 delivered`, sub: n < 5 ? 'Choose your own order. The yellow rings on the map are the stops.' : '' }; }
  function finishRun() {
    const p = buildPlan(), order = run.visited, cost = routeCost(p.M, order), best = p.best.cost, nn = p.nn.cost, eff = best / cost; const reward = Math.round(40 + 80 * eff * eff), secs = Math.round(ctx.t - run.t0);
    player.human.armR.remove(carrier); carrier = null; run = null; ctx.objective = null; ctx.earn(reward, 'tiffin round'); mark('dabba'); ctx.state.stats.delivered += 5; unlock('hairStyle:7');
    showRoute(p, p.best.order);
    const names = o => o.map(i => p.stops[i - 1].name.split(' ')[0] + (p.stops[i - 1].name.includes('Chawl') ? ' Chawl' : '')).join(' → ');
    lockMode(() => ui.modal(`<h2>Round complete · ${secs}s</h2>
      <div class="entry"><h3>Your order: ${fmtM(cost)} of walking</h3><div class="small">${esc(names(order))}</div></div>
      <div class="entry"><h3>Best of all 120 orders: ${fmtM(best)}</h3><div class="small">${esc(names(p.best.order))}${eff > 0.999 ? ' · that is exactly your order.' : ''}</div></div>
      <div class="entry"><h3>Phone helper (nearest next): ${fmtM(nn)}</h3><div class="small">${esc(names(p.nn.order))}${nn > best + 0.5 ? ' · a quick shortcut, but not the best order here.' : ' · happened to be best this time.'}</div></div>
      <div class="pbar"><i style="width:${Math.round(eff * 100)}%"></i></div><p>${eff > 0.999 ? 'You found the shortest possible round. ' : `Your round was ${Math.round((cost / best - 1) * 100)}% longer than the best. `}The gold line in the street shows the best route. Reward: <b>+₹${reward}</b>. A new hair style is waiting at the tailor.</p>
      <div class="menu"><button data-a="ok">Back to the city</button><button data-a="phone">Why can't a computer just guess?</button></div>`, 'quest').onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; ctx.sound.click(); closeUI('quest'); if (a === 'phone') { ctx.openPhone('dabba'); } });
  }
  function showRoute(p, order) {
    if (routeMesh) { scene.remove(routeMesh); routeMesh = null; }
    const pts = []; let cur = p.hubNode.id; for (const i of order) { const q = shortestPath(nodes, cur, p.stops[i - 1].node.id); if (q) pts.push(...q.ids.map(id => nodes[id])); cur = p.stops[i - 1].node.id; }
    const geos = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l < 0.1) continue; const g = new THREE.PlaneGeometry(0.55, l); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(dx, dz)); g.translate((a.x + b.x) / 2, 0.16, (a.z + b.z) / 2); geos.push(g); }
    if (!geos.length) return; import('../vendor/BufferGeometryUtils.js').then(({ mergeGeometries }) => { routeMesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color: 0xf2a900, transparent: true, opacity: 0.85, depthWrite: false })); routeMesh.renderOrder = 5; routeMesh.userData.ttl = 60; scene.add(routeMesh); });
  }
  function tickRun(dt) {
    if (routeMesh) { routeMesh.userData.ttl -= dt; routeMesh.material.opacity = clamp(routeMesh.userData.ttl / 8, 0, 0.85); if (routeMesh.userData.ttl <= 0) { scene.remove(routeMesh); routeMesh = null; } }
    if (!run) return; const p = buildPlan();
    p.stops.forEach((s, i) => { if (!run.left.has(i + 1)) return; ctx.markers.push({ x: s.x, z: s.z, color: '#f2a900', ring: true }); const d = Math.hypot(s.x - player.pos.x, s.z - player.pos.z); if (d < 4.2) ctx.interact.push({ x: s.x, z: s.z, r: 4.2, label: `Deliver tiffin · ${s.name}`, prio: 2, act: () => deliver(i + 1) }); });
  }
  function deliver(i) {
    const p = buildPlan(), s = p.stops[i - 1]; run.visited.push(i); run.left.delete(i); ctx.earn(15); ctx.sound.good();
    const keeper = ctx.roles.find(r => r.title === s.sign); if (keeper) ctx.sayNpc(keeper, 'Shukriya, bilkul time pe!', 3.5);
    player.override = { anim: 'interact', face: Math.atan2(s.x - player.pos.x, s.z - player.pos.z) }; setTimeout(() => player.override = null, 600);
    updateRunObjective(); if (run.left.size === 0) setTimeout(finishRun, 700);
  }
  ctx.routeHelper = () => { if (!run) return null; const p = buildPlan(); const left = [...run.left]; if (!left.length) return null; let cur = run.visited.length ? run.visited[run.visited.length - 1] : 0, order = [], rem = new Set(left); while (rem.size) { let b = -1, bd = 1e9; for (const s of rem) if (p.M[cur][s] < bd) { bd = p.M[cur][s]; b = s; } order.push(b); rem.delete(b); cur = b; } return order.map(i => p.stops[i - 1].name); };

  /* =========================================================
     2. SIGNAL PILOT: fixed timer vs queue-based rule
     ========================================================= */
  let pilot = null, dock = null;
  const signalPos = W.anchors.signalBox;
  function dockHTML() {
    const c = sim.ctrl, st = sim.stats(), qN = sim.queue('NS'), qE = sim.queue('EW');
    const base = pilot && pilot.res.fixed ? `${pilot.res.fixed.avg.toFixed(1)} s (n=${pilot.res.fixed.n})` : '—', ad = pilot && pilot.res.adaptive ? `${pilot.res.adaptive.avg.toFixed(1)} s (n=${pilot.res.adaptive.n})` : '—';
    let body = '';
    if (!pilot) body = `<p class="small">Two roads share this junction: Ranade Rd (north–south, busy) and Market Rd (east–west). Right now: <b>${c.mode === 'fixed' ? 'fixed timer, equal greens' : 'queue-based rule'}</b>.</p>
      <div class="menu"><button data-a="pilot">Run the pilot: ${PILOT_SEC}s fixed, then ${PILOT_SEC}s queue-based</button>${done('signal') ? `<button data-a="toggle">Switch to ${c.mode === 'fixed' ? 'queue-based' : 'fixed timer'} for good</button>` : ''}</div>`;
    else if (pilot.phase !== 'done') body = `<p><b>${pilot.phase === 'fixed' ? 'Baseline: fixed timer' : 'Trial: queue-based rule'}</b> — ${Math.max(0, Math.ceil(PILOT_SEC - pilot.t))}s left. Go watch the junction.</p><div class="pbar"><i style="width:${clamp(pilot.t / PILOT_SEC * 100, 0, 100)}%"></i></div>`;
    else body = `<p><b>Result:</b> fixed ${base} vs queue-based ${ad}.</p><p class="small">${pilot.verdict}</p><div class="menu"><button data-a="keep">Keep the queue-based rule</button><button data-a="again">Run it again (check the noise)</button><button data-a="revert">Back to the fixed timer</button></div>`;
    return `<h3 style="margin:0 0 6px;font-size:15px;color:var(--gold)">Signal controller box</h3>${body}<table class="led"><tr><th>Waiting now</th><th>Ranade (N–S)</th><th>Market (E–W)</th></tr><tr><td>vehicles</td><td>${qN}</td><td>${qE}</td></tr><tr><td>green (s)</td><td>${c.lastSplit.ns}</td><td>${c.lastSplit.ew}</td></tr></table><div class="small">Avg wait, last 75 s: ${st.n ? st.avg.toFixed(1) + ' s' : '—'} · <button data-a="close" style="font-size:12px;padding:2px 8px;border-radius:6px;border:1px solid #fff3;background:#fff1">Close</button></div>`;
  }
  const PILOT_SEC = 80;
  function ensureDock() {
    if (dock) return dock; dock = document.createElement('div'); dock.id = 'dock'; Object.assign(dock.style, { position: 'absolute', right: '14px', bottom: '110px', width: 'min(340px,92vw)', padding: '12px 14px', background: 'var(--glass)', borderRadius: '12px', backdropFilter: 'blur(6px)', pointerEvents: 'auto', fontSize: '14px', borderLeft: '4px solid var(--gold)' });
    dock.onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; ctx.sound.click(); if (a === 'close') closeDock(); if (a === 'pilot') startPilot(); if (a === 'keep') { sim.ctrl.setMode('adaptive'); ui.toast('Queue-based signal is now on for this junction.', 'good'); pilot = null; } if (a === 'revert') { sim.ctrl.setMode('fixed'); pilot = null; } if (a === 'again') startPilot(); if (a === 'toggle') { sim.ctrl.setMode(sim.ctrl.mode === 'fixed' ? 'adaptive' : 'fixed'); } dock._h = ''; };
    ui.hud.appendChild(dock); return dock;
  }
  function closeDock() { if (dock) { dock.remove(); dock = null; } if (pilot && pilot.phase !== 'done') { pilot = null; } }
  act.cop = () => { seen('signal'); ctx.sayNpc(ctx.npcByName('Constable Pawar'), 'Rain, rush hour and everyone thinks the signal is a suggestion. The controller box is right there: city engineers allow a supervised pilot.', 6); ctx.state.seen.cop = 1; };
  act.signalBox = () => { seen('signal'); ensureDock(); ctx.objective = null; };
  function startPilot() { sim.ctrl.setMode('fixed'); pilot = { phase: 'fixed', t: 0, res: {}, d0: sim.totalDelay, c0: sim.crossed }; ctx.objective = { title: 'Signal pilot: watch the junction', sub: 'Baseline first. The box on the corner shows live waits.' }; }
  function tickPilot(dt) {
    if (!pilot || pilot.phase === 'done') return; pilot.t += dt;
    if (pilot.t >= PILOT_SEC) {
      const n = sim.crossed - pilot.c0, avg = n ? (sim.totalDelay - pilot.d0) / n : 0;
      if (pilot.phase === 'fixed') { pilot.res.fixed = { avg, n }; pilot.phase = 'adaptive'; pilot.t = 0; pilot.d0 = sim.totalDelay; pilot.c0 = sim.crossed; sim.ctrl.setMode('adaptive'); ui.toast('Baseline recorded. Now the queue-based rule.'); }
      else {
        pilot.res.adaptive = { avg, n }; pilot.phase = 'done'; const f = pilot.res.fixed.avg, a = avg; const ch = f > 0 ? (a - f) / f * 100 : 0;
        pilot.verdict = a < f * 0.95 ? `Average wait fell by ${Math.abs(ch).toFixed(0)}%. One trial is noisy, so run it again before you trust it; the pattern, not one number, is the evidence.` : a > f * 1.05 ? `This time the queue-based rule was ${ch.toFixed(0)}% worse. That can happen: traffic is random in short trials. Run it again.` : 'No clear difference in this trial. Short trials are noisy; try again, or watch when one road is much busier.';
        if (!done('signal') && pilot.res.fixed.n >= 6 && pilot.res.adaptive.n >= 6) { mark('signal'); ctx.earn(60, 'signal pilot'); unlock('top:2'); ctx.sound.good(); }
        ctx.objective = null; sim.ctrl.setMode('adaptive'); // leave it on while the player reads the result
      }
    }
  }

  /* =========================================================
     3. VADA PAV STALL: line vs curve forecast, then open the stall
     ========================================================= */
  let ledger = null, stallDay = 0; const stallRng = () => makeRng(1000 + stallDay * 37);
  act.vendor = () => {
    seen('stall'); seen('rain'); if (!ledger) { ledger = makeLedger(stallRng(), 10); }
    lockMode(() => stallPanel({ model: 2, rain: Math.round(clamp(weather.rain, 0, 1) * 60), made: null }));
  };
  function stallPanel(st) {
    const xs = ledger.map(r => r.mm), ys = ledger.map(r => r.sold), c1 = polyfit(xs, ys, 1), c2 = polyfit(xs, ys, 2);
    const c = st.model === 1 ? c1 : c2, pred = Math.max(0, polyval(c, st.rain)); if (st.made === null) st.made = Math.round(pred / 5) * 5;
    const m1 = { fit: rmse(c1, xs, ys), loo: looRmse(xs, ys, 1) }, m2 = { fit: rmse(c2, xs, ys), loo: looRmse(xs, ys, 2) };
    const s = ui.modal(`<h2>Sakharam's notebook</h2><p class="small">Ten earlier days: rain that day and vada pav sold. Which pattern should he trust for tonight's rain?</p>
      <canvas class="chart" width="480" height="170"></canvas>
      <div class="tabs"><button data-m="1" class="${st.model === 1 ? 'on' : ''}">Straight line</button><button data-m="2" class="${st.model === 2 ? 'on' : ''}">Curve (can bend)</button></div>
      <table class="led"><tr><th></th><th>Line</th><th>Curve</th></tr><tr><td>Error on the 10 days it learned</td><td>${m1.fit.toFixed(1)}</td><td>${m2.fit.toFixed(1)}</td></tr><tr><td>Error on a day it did not see</td><td>${m1.loo.toFixed(1)}</td><td>${m2.loo.toFixed(1)}</td></tr></table>
      <div class="row2"><span>Rain tonight</span><input type="range" min="0" max="65" value="${st.rain}" data-r><b style="min-width:62px;text-align:right">${st.rain} mm</b></div>
      <p>Model says about <b>${Math.round(pred)}</b> customers.</p>
      <div class="row2"><span>Make</span><input type="range" min="10" max="150" step="5" value="${st.made}" data-k><b style="min-width:62px;text-align:right">${st.made}</b></div>
      <p class="small">Each vada pav costs ₹${COST} to make and sells for ₹${PRICE}. Unsold ones are wasted; missed customers are lost sales.</p>
      <div class="menu"><button data-a="open">Open the stall for the evening</button><button data-a="close">Not now</button></div>`, 'quest');
    drawChart($('canvas', s), xs, ys, c1, c2, st); const re = () => { closeUI('quest'); lockMode(() => stallPanel(st)); };
    s.onclick = e => { const d = e.target.dataset || {}; if (d.m) { st.model = +d.m; st.made = null; ctx.sound.click(); re(); } if (d.a === 'close') { ctx.sound.click(); closeUI('quest'); } if (d.a === 'open') { ctx.sound.click(); closeUI('quest'); runStall(st, pred); } };
    s.oninput = e => { if (e.target.dataset.r !== undefined) { st.rain = +e.target.value; st.made = null; re(); setTimeout(() => { const r = $('[data-r]'); r && r.focus(); }, 0); } if (e.target.dataset.k !== undefined) { st.made = +e.target.value; const b = e.target.nextElementSibling; b.textContent = st.made; } };
  }
  function drawChart(cv, xs, ys, c1, c2, st) {
    const g = cv.getContext('2d'), W_ = cv.width, H = cv.height, px = x => 36 + x / 65 * (W_ - 50), py = y => H - 24 - y / 150 * (H - 38);
    g.fillStyle = '#0a1a20'; g.fillRect(0, 0, W_, H); g.strokeStyle = '#ffffff22'; g.fillStyle = '#9fb7bf'; g.font = '11px sans-serif';
    for (let y = 0; y <= 150; y += 50) { g.beginPath(); g.moveTo(36, py(y)); g.lineTo(W_ - 10, py(y)); g.stroke(); g.fillText(y, 8, py(y) + 4); } for (let x = 0; x <= 60; x += 20) g.fillText(x + ' mm', px(x) - 12, H - 6);
    const curve = (c, col, dash) => { g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash(dash); g.beginPath(); for (let x = 0; x <= 65; x += 1) { const y = clamp(polyval(c, x), -10, 170); x ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y)); } g.stroke(); g.setLineDash([]); };
    curve(st.model === 1 ? c2 : c1, '#ffffff2e', [4, 4]); curve(st.model === 1 ? c1 : c2, st.model === 1 ? '#d9482b' : '#2f8f83', []);
    g.fillStyle = '#f2a900'; xs.forEach((x, i) => { g.beginPath(); g.arc(px(x), py(ys[i]), 4.5, 0, 6.3); g.fill(); });
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px(st.rain), 8); g.lineTo(px(st.rain), H - 24); g.stroke();
  }
  let stallQueue = [];
  function runStall(st, pred) {
    const rng = makeRng(555 + stallDay * 11 + st.rain), demand = Math.max(0, trueDemand(st.rain) + gauss(rng) * 5), o = stallOutcome(st.made, demand), best = perfectProfit(demand);
    stallDay++; const firstTime = !done('stall'); mark('stall'); const earn = Math.max(0, Math.round(o.profit / 10)) + (firstTime ? 40 : 0);
    // the street shows it: a queue of customers forms, shop sign toasts, vendor reacts
    const v = ctx.npcByName('Sakharam'); const n = clamp(Math.round(o.sold / 12), 1, 8); stallQueue.forEach(q => q.hidden = true);
    stallQueue = []; for (let i = 0; i < n; i++) { const p = W.anchors.vadapav; const c = ctx.npcApi.make(ctx.randomLook(), ['Meera', 'Rohan', 'Farida', 'Joseph'][i % 4], 'customer', p.x - 0.5 + i * 0.1, p.z + 1.5 + i * 0.85); c.fixed = true; c.baseAnim = 'idle'; c.ttl = 70; c.facing = Math.PI; c.lines = []; c.barks = []; stallQueue.push(c); ctx.roles.push(c); }
    ctx.sayNpc(v, o.missed > 8 ? 'Sold out! Next time make more!' : o.wasted > 8 ? 'So many left over… the rain stopped early.' : 'Aaj ka hisaab thik raha!', 6);
    lockMode(() => ui.modal(`<h2>Evening report</h2><div class="entry"><h3>${o.sold} sold · ${o.wasted} wasted · ${o.missed} customers missed</h3><div class="small">${Math.round(demand)} people wanted vada pav in ${st.rain} mm of rain. You made ${st.made}; the ${st.model === 1 ? 'line' : 'curve'} predicted ${Math.round(pred)}.</div></div>
      <div class="entry"><h3>Profit ₹${o.profit} (best possible ₹${best})</h3><div class="small">Best possible means knowing the exact demand in advance, which nobody does. A good forecast gets close, not all the way.</div></div>
      <p>${st.model === 1 && st.rain > 40 ? 'The straight line keeps rising with rain, but real demand falls when streets flood. That is why a model must be tested on days it has not seen.' : st.model === 2 && Math.abs(pred - demand) < 12 ? 'The curve captured the rise-then-fall. Nice.' : 'Forecasts are rarely exact. Compare the two models at different rain levels.'}</p>
      <p>Reward <b>+₹${earn}</b>${firstTime ? ' (includes a first-day bonus). A new colour is waiting at the tailor.' : '.'}</p><div class="menu"><button data-a="ok">Done</button><button data-a="again">New notebook, new forecast</button></div>`, 'quest').onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; ctx.sound.click(); closeUI('quest'); if (a === 'again') { ledger = makeLedger(stallRng(), 10); act.vendor(); } });
    ctx.state.rupees += earn; ctx.sound.coin(); if (firstTime) unlock('topColor:3');
  }

  /* =========================================================
     4. WARDROBE (tailor) + JOURNAL (phone)
     ========================================================= */
  ctx.openWardrobe = () => {
    if (ctx.mode !== 'play') return; ctx.mode = 'wardrobe'; ctx.input.enabled = false; if (document.pointerLockElement) document.exitPointerLock(); ctx.prevFacing = player.facing; player.facing = Math.atan2(0, 1);
    const look = { ...ctx.state.look }; const apply = l => { ctx.state.look = { ...l }; const h = buildHumanoid(l); player.setHuman(h); if (carrier) h.armR.add(carrier); };
    ui.hud.classList.add('hidden');
    ui.openCreator({ mode: 'wardrobe', look, name: ctx.state.name, unlocked: ctx.state.unlocked, rupees: ctx.state.rupees, onChange: apply, onName: n => ctx.state.name = n, onSound: () => ctx.sound.click(),
      onBuy: (key, price) => { if (!ctx.spend(price)) return false; ctx.state.unlocked.push(key); return true; }, toast: m => ui.toast(m), onDone: l => { Object.assign(ctx.state.look, l); apply(ctx.state.look); ui.close('creator'); ui.show(true); ctx.mode = 'play'; ctx.input.enabled = true; ctx.save(); } });
    ctx.closeWardrobe = () => { ui.close('creator'); ui.show(true); ctx.mode = 'play'; ctx.input.enabled = true; };
    ctx.sayNpc(ctx.npcByName('Kishor-ji'), 'Dekho dekho, jo pasand aaye. Kapde kuch nahi badalte, bas style!', 5);
    // wear-lock: anything still locked gets replaced on exit by the previous valid index (handled by creator not allowing selection)
  };
  /** The Learn tab: journal entries at the chosen depth. Shared by the plain phone below and the tabbed phone in career.js. */
  ctx.learnBody = layer => {
    const help = ctx.routeHelper && ctx.routeHelper(); const items = ENTRIES.filter(e => e.always || ctx.state.seen['j_' + e.id] || e.id === 'rain' && ctx.state.seen['j_rain']);
    const locked = ENTRIES.filter(e => !items.includes(e));
    return `<div class="small">Optional. Pick how deep you want the explanations to go.</div>
        <div class="tabs">${LAYERS.map(([k, n]) => `<button data-l="${k}" class="${layer === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${help ? `<div class="entry"><h3>Route helper</h3><div class="small">If you ask which stop is nearest each time, you'd go: ${help.map(esc).join(' → ')}. Quick, but not always the shortest overall.</div></div>` : ''}
        ${items.map(e => `<div class="entry"><h3>${esc(e.title)}</h3><p>${esc(e[layer])}</p></div>`).join('')}
        ${locked.map(e => `<div class="entry locked"><h3>${esc(e.title)}</h3><div class="small">Not discovered yet. ${esc(e.hint)}</div></div>`).join('')}
        <div class="entry"><h3>Your day so far</h3><div class="small">₹${ctx.state.rupees} · tiffins delivered ${ctx.state.stats.delivered} · auto rides ${ctx.state.stats.rides} · cricket balls found ${ctx.state.collected.length}/${BALLS.length}</div></div>`;
  };
  ctx.openPhone = focus => {
    ctx.mode = 'phone'; ctx.input.enabled = false; if (document.pointerLockElement) document.exitPointerLock(); let layer = ctx.state.layer || 'everyday'; let current = focus;
    const render = () => {
      const s = ui.modal(`<h2>Phone</h2>${ctx.learnBody(layer)}<div class="menu"><button data-a="close">Close phone</button></div>`, 'phone');
      s.onclick = e => { const d = e.target.dataset || {}; if (d.l) { layer = d.l; ctx.state.layer = layer; ctx.sound.click(); render(); } if (d.a === 'close') { ctx.sound.click(); closeUI('phone'); } };
      if (current) { const h = [...s.querySelectorAll('.entry h3')].find(x => x.textContent === (ENTRIES.find(e => e.id === current) || {}).title); if (h) h.scrollIntoView(); current = null; }
    };
    render();
  };

  /* =========================================================
     5. COLLECTIBLES + ROOFTOP DISCOVERY
     ========================================================= */
  const BALLS = [[-100, -21.5], [-60, 14.5], [-30, 32.5], [50, 47.5], [75, 14.5], [41, 95], [-60, 90], [100, -6.5]];
  const ballMeshes = BALLS.map(([x, z], i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.5, emissive: 0x551008, emissiveIntensity: 0.6 })); m.position.set(x, 0.16, z + 0.8); m.castShadow = true; scene.add(m); return m; });
  act.giveBalls = () => {
    const n = ctx.state.collected.length - (ctx.state.returned || 0); if (n <= 0) { ctx.sayNpc(ctx.npcByName('Chintu') || ctx.kids[0], 'Bhaiya, agar humari ball mile toh dena!', 4); return; }
    ctx.state.returned = (ctx.state.returned || 0) + n; ctx.earn(20 * n, `${n} cricket ball${n > 1 ? 's' : ''}`); ctx.kids.forEach(k => ctx.sayNpc(k, ['Yaaay! Ball mil gayi!', 'Bhaiya best hai!', 'Ab match shuru!'][Math.floor(Math.random() * 3)], 3));
    if (ctx.state.returned >= BALLS.length && !ctx.state.seen.balls) { ctx.state.seen.balls = 1; unlock('acc:2'); ctx.sound.good(); ui.toast('All balls home. The kids made you an honorary opener. A cap is waiting at the tailor.', 'good'); }
  };
  const roof = W.anchors.roof;

  /* =========================================================
     frame update
     ========================================================= */
  let idleT = 0, nudge = 0, mapTick = 0;
  return {
    onStart() {
      seen('welcome'); ctx.state.seen['j_welcome'] = 1; run = null; pilot = null; ledger = null;
      ctx.state.collected.forEach(i => { if (ballMeshes[i]) ballMeshes[i].visible = false; });
    },
    update(ctx, dt) {
      const P = player.pos, t = ctx.t;
      tickRun(dt); tickPilot(dt);
      // signal box + dock
      const d = Math.hypot(signalPos.x - P.x, signalPos.z - P.z);
      ctx.interact.push({ x: signalPos.x, z: signalPos.z, r: 3.2, label: 'Open the signal controller box', act: act.signalBox });
      if (dock) { if (d > 22 && !pilot) closeDock(); else { const h = dockHTML(); if (dock._h !== h) { dock._h = h; dock.innerHTML = h; } } }
      if (pilot && !dock) ensureDock();
      if (pilot && pilot.phase !== 'done') ctx.objective = { title: `Signal pilot: ${pilot.phase === 'fixed' ? 'baseline' : 'queue-based'} · ${Math.max(0, Math.ceil(PILOT_SEC - pilot.t))}s`, sub: 'Watch the junction; the box shows live waits.' };
      else if (!run && ctx.objective && ctx.objective.title.startsWith('Signal pilot')) ctx.objective = null;
      // rain slows traffic a little
      sim.speedFactor = weather.rain > 0.65 ? 0.85 : 1;
      // balls
      BALLS.forEach(([x, z], i) => { if (ctx.state.collected.includes(i)) return; const m = ballMeshes[i]; m.visible = true; m.position.y = 0.2 + Math.sin(t * 2 + i) * 0.04; const dd = Math.hypot(x - P.x, z + 0.8 - P.z); if (dd < 60) ctx.markers.push({ x, z: z + 0.8, color: '#d9482b', r: 3 }); if (dd < 2.2) ctx.interact.push({ x, z: z + 0.8, r: 2.2, label: 'Pick up the cricket ball', act: () => { ctx.state.collected.push(i); m.visible = false; ctx.sound.coin(); ui.toast(`Cricket ball ${ctx.state.collected.length}/${BALLS.length}. Kids at the maidan would like it back.`, 'good'); seen('balls'); } }); });
      // rooftop discovery + marker once the three activities are done
      if (done('dabba') && done('signal') && done('stall') && !ctx.state.seen.roof) ctx.markers.push({ x: roof.x, z: roof.z, color: '#9be0d3', ring: true });
      if (!ctx.state.seen.roof && P.y > roof.y - 1.5 && Math.hypot(P.x - roof.x, P.z - roof.z) < 14) { ctx.state.seen.roof = 1; ctx.earn(50, 'rooftop view'); ui.toast('From up here the whole neighbourhood is one system: roads, rain, people.', 'good'); }
      // gentle nudges when nothing has been touched for a while
      idleT += dt; if (ctx.state.seen.welcome && idleT > 75 + nudge * 60 && nudge < NUDGES.length && !run && !pilot) { ui.toast(NUDGES[nudge++]); idleT = 0; }
      // default objective
      if (!run && !pilot) { if (!ctx.objective || ctx.objective.default) ctx.objective = null; }
      ui.objective(ctx.objective && ctx.objective.title, ctx.objective && ctx.objective.sub);
    },
  };
}
