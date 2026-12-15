/* Gig runtime: the job board, the active job, and its pay. gigs.js generates endless seeded jobs; this file puts them in the street.
   Multi-drop rounds are graded against the exact best order (exhaustive search) and compared with "always go to the nearest stop next". */
import { genBoard, gradeRound, roundPay, rankMult } from './gigs.js';
import { distMatrix, nearestNeighborOrder } from './ai.js';
import { makeRng } from './rng.js';
import { districtAt } from './districts.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const title = s => s.replace(/\w\S*/g, w => w[0] + w.slice(1).toLowerCase()).replace(/\bDr\./, 'Dr.');
const DOOR_SIGNS = new Set(['AAJI NIWAS', 'RANADE HEIGHTS', 'MILL TERRACE', 'SEA VIEW APTS', 'SAHYADRI CHAWL', 'GIRNI DATA CO-OP', 'SETH TRADING', 'CHITNIS ESTATES', 'MILL CANTEEN', 'CITY BUS DEPOT', 'LOGISTICS HUB', 'DR. MEHTA CLINIC', 'SATHE ACCOUNTING', 'DESHMUKH PRESS']);
const STANDS = [['Auto stand', -26, -27.5], ['Chawl bus stop', -45, -8.4], ['Maidan gate', 45.5, 88], ['Market Road shelter', 168, 49], ['Mill lane shelter', 236, 34], ['Promenade shelter', 14, 270]];

export function initGigs(ctx) {
  const { W, ui, player, weather } = ctx, career = ctx.career, G = W.graph, C = () => ctx.state.career;
  const rt = ctx.gigsRt = {};
  let places = null, M = null;

  /* ---------------- the world as the generator sees it ---------------- */
  function world() {
    if (!places) {
      places = []; const nodes = [];
      for (const p of W.plots) { if (!p.sign || /ROAD|JOB BOARD|OFFICE/.test(p.sign)) continue; const d = W.doorOf(p); places.push({ id: `${p.sign}@${Math.round(d.x)},${Math.round(d.z)}`, sign: p.sign, name: title(p.sign), kind: DOOR_SIGNS.has(p.sign) ? 'door' : 'shop', district: districtAt(d.x, d.z).id, x: d.x, z: d.z }); }
      for (const [name, x, z] of STANDS) places.push({ id: `stand:${name}`, name, kind: 'stop', district: districtAt(x, z).id, x, z });
      places.forEach((p, i) => { p.idx = i; nodes.push(G.nearest(p.x, p.z).id); }); M = distMatrix(G.nodes, nodes);
    }
    const c = C(), raining = weather.rain > 0.4;
    return { places, dist: (a, b) => M[a.idx][b.idx] + 6, rank: career.rank().i, day: c.day, raining, hasAuto: true, ownAuto: !!c.ownAuto };
  }
  rt.world = world;
  rt.placeCount = () => world().places.length;

  /* ---------------- board ---------------- */
  function ensureBoard() {
    const c = C(); if (c.board && c.board.day === c.day && c.board.gigs.length >= 4) return c.board;
    const rng = makeRng((c.seed * 131 + c.day * 7919) | 0); c.board = { day: c.day, n: 0, gigs: genBoard(rng, world(), 5) }; return c.board;
  }
  function refill() { const c = C(), b = c.board; b.n++; const rng = makeRng((c.seed * 977 + c.day * 31 + b.n * 7) | 0); const g = genBoard(rng, world(), 1)[0]; if (g) { g.id += `#${b.n}`; b.gigs.push(g); } }
  rt.board = ensureBoard;
  const fmtLim = s => `${Math.round(s / 60 * 10) / 10} min`;
  const stepText = (gig, st) => ({ pickup: `Pick up ${gig.item || 'the package'} at ${st.place.name}`, drop: `Hand over ${gig.item || 'the package'} at ${st.place.name}`, buy: `Buy ${gig.item} at ${st.place.name} (₹${st.price})`, find: `Look around ${st.place.name} for ${gig.item}`, ride_pick: `Drive the auto to ${st.place.name} to pick up the passenger`, ride_drop: `Drive the passenger to ${st.place.name}` }[st.act] || st.act);

  career.openBoard = () => {
    career.lock(); const c = C(), b = ensureBoard(), busy = !!c.gig, r = career.rank();
    const cards = b.gigs.map((g, k) => `<div class="entry"><h3>${esc(g.title)}</h3><div class="small">${esc(g.blurb)}</div><div class="small">Pays about ₹${g.reward}${g.kind === 'multidrop' ? ' (more for a shorter round)' : ''} · about ${fmtLim(g.limit)} after the pickup · ${g.xp} xp</div><div class="menu"><button data-take="${k}" ${busy ? 'disabled' : ''}>${busy ? 'Finish your current job first' : 'Take this job'}</button></div></div>`).join('');
    const s = ui.modal(`<h2>Job board</h2><div class="small">${esc(r.title)} · pay ×${rankMult(r.i).toFixed(2)} · new jobs every morning, and as these are taken. No one checks where you came from.</div>${cards}<div class="menu"><button data-a="close">Leave</button></div>`, 'quest');
    s.onclick = e => { const d = e.target.dataset || {}; if (d.a === 'close') { ctx.sound.click(); career.closePanel('quest'); } if (d.take !== undefined) { ctx.sound.click(); take(+d.take); } };
  };
  function take(k) {
    const c = C(), b = ensureBoard(), g = b.gigs[k]; if (!g || c.gig) return; b.gigs.splice(k, 1); refill();
    const first = g.steps[0].place, trip = Math.hypot(player.pos.x - first.x, player.pos.z - first.z) * 1.3 / (g.kind === 'ride' ? 6 : 3.2);   // the clock includes getting to the pickup
    c.gig = { ...JSON.parse(JSON.stringify(g)), i: 0, left: Math.round(g.limit + trip), visited: [] }; career.closePanel('quest'); ui.toast(`Job taken: ${g.title}`, 'good'); ctx.save();
  }
  rt.abandon = () => { const c = C(); if (!c.gig) return; ui.toast('Job dropped. No penalty, but nobody got their parcel.'); c.gig = null; ctx.objective = null; career.rerenderPhone(); };

  /* ---------------- phone tab ---------------- */
  career.registerTab({ id: 'gigs', label: 'Jobs', order: 2, badge: () => !!C().gig, html: () => {
    const c = C(), g = c.gig, r = career.rank();
    const active = g ? `<div class="entry"><h3>${esc(g.title)}</h3><div class="small">${esc(g.blurb)}</div><p class="small"><b>Now:</b> ${esc(stepText(g, nowStep(g)))}<br>Time left: ${Math.max(0, Math.ceil(g.left))} s</p><div class="menu"><button data-abandon="1">Drop this job</button></div></div>` : `<div class="entry"><h3>No job in hand</h3><div class="small">The job board is beside Chotu Kaka’s chai tapri. Parcels, errands, lost things, tiffin rounds and auto fares.</div></div>`;
    return `${active}<div class="entry"><h3>${c.story.gigs} jobs done</h3><div class="small">${esc(r.title)} · pay ×${rankMult(r.i).toFixed(2)}${r.next ? ` · ${r.toNext} xp to ${esc(r.next)}` : ''}${c.ownAuto ? ' · you own an auto: fares are all yours' : ''}</div></div>
      <div class="entry"><h3>How rounds are graded</h3><div class="small">A multi-drop round is graded by the exact best order, found by trying every order (with real footpath distances). A shorter round pays more.</div></div>`; },
    click: d => { if (d.abandon) { rt.abandon(); return false; } } });

  /* ---------------- running a job ---------------- */
  const doLabel = (g, st) => { const it = g.item || 'the package', p = st.place.name; return { pickup: `Pick up ${it} (${p})`, drop: `Hand over ${it} (${p})`, buy: `Buy ${it} for ₹${st.price} (${p})`, find: `Search around ${p} for ${it}` }[st.act] || st.act; };
  const nowStep = g => g.steps[Math.min(g.i, g.steps.length - 1)];
  /** Steps you can do right now. A multi-drop round can be done in any order once everything is picked up. */
  function activeSteps(g) {
    if (g.kind === 'multidrop') return g.i === 0 ? [{ k: 0, st: g.steps[0] }] : g.steps.map((st, k) => ({ k, st })).filter(o => o.k > 0 && !g.visited.includes(o.k));
    return [{ k: g.i, st: g.steps[g.i] }];
  }
  function doStep(g, k) {
    const st = g.steps[k]; if (st.act === 'buy') { if (!ctx.spend(st.price)) return; }
    ctx.sound.click();
    if (g.kind === 'multidrop') { if (k === 0) g.i = 1; else { g.visited.push(k); } if (k === 0) ui.toast(`Loaded. ${g.steps.length - 1} drops: choose your own order.`); else ui.toast(`Delivered to ${st.place.name} (${g.visited.length}/${g.steps.length - 1})`); if (g.visited.length === g.steps.length - 1) return finish(g); }
    else { g.i = k + 1; if (g.i >= g.steps.length) return finish(g); ui.toast(st.act === 'pickup' ? `Picked up. Next: ${g.steps[g.i].place.name}` : st.act === 'find' ? `Found it. Take it back to ${g.steps[g.i].place.name}.` : st.act === 'buy' ? `Bought. Next: ${g.steps[g.i].place.name}` : 'Done'); }
  }
  function finish(g) {
    const c = C(); let pay = g.reward, extra = '';
    if (g.kind === 'multidrop') {
      const gr = gradeRound(g, g.visited), nn = nearestNeighborOrder(g.M).cost; pay = roundPay(g, gr.eff); const n = g.steps.length - 1;
      extra = `<div class="entry"><h3>Your round</h3><div class="small">You walked ${Math.round(gr.cost)} m. The best possible order is ${Math.round(gr.best)} m, so you were ${Math.round(gr.eff * 100)}% efficient. “Always go to the nearest next stop” would have been ${Math.round(nn)} m. The game checked all ${fact(n)} possible orders to find the best.</div></div>`;
      if (c.story.flags.routekit) extra += `<div class="entry"><h3>Meera’s route kit</h3><div class="small">Best order for this round: ${g.bestOrder.map(i => esc(g.steps[i].place.name)).join(' → ')}.</div></div>`;
    }
    ctx.state.rupees += pay; ctx.sound.coin(); c.story.gigs++; career.addXp(g.xp); c.gig = null; ctx.objective = null; refillIfLow();
    if (c.story.gigs % 5 === 0) career.addMemory(`Finished ${c.story.gigs} jobs`); if (c.story.gigs === 1) career.addMemory('First job done');
    if (g.kind === 'multidrop' || g.kind === 'ride') { /* a summary card for the interesting ones */ }
    if (extra) { career.lock(); const s = ui.modal(`<h2>Round complete</h2><div class="small">${esc(g.title)}</div>${extra}<p>You earned <b>₹${pay}</b> · +${g.xp} xp.</p><div class="menu"><button data-a="ok">Back to the street</button></div>`, 'quest'); s.onclick = e => { if ((e.target.dataset || {}).a) { ctx.sound.click(); career.closePanel('quest'); } }; }
    else ui.toast(`Job done: +₹${pay} · +${g.xp} xp`, 'good'); ctx.save();
  }
  const fact = n => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
  const refillIfLow = () => { const b = C().board; if (b && b.gigs.length < 4) refill(); };

  return {
    onStart() { const c = C(); if (c.gig && !c.gig.steps) c.gig = null; ensureBoard(); },
    update(ctx, dt) {
      const c = C(), P = ctx.player.pos, A = ctx.auto; if (!c || ctx.indoors) return;
      // the board
      const bd = W.anchors.board; if (bd) { ctx.markers.push({ x: bd.x, z: bd.z, color: '#f2a900', shape: 'sq', r: 4 }); if (Math.hypot(P.x - bd.x, P.z - bd.z) < 3.6) ctx.interact.push({ x: bd.x, z: bd.z, r: 3.6, label: c.gig ? 'Read the job board (finish your job first)' : 'Read the job board', prio: 3, act: () => career.openBoard() }); }
      const g = c.gig; if (!g) return;
      g.left -= dt; if (g.left <= 0) { ui.toast('Too late: the customer found someone else. No penalty. The next one is yours.', 'bad'); c.gig = null; ctx.objective = null; return; }
      const act = activeSteps(g), rideStep = act[0] && (act[0].st.act === 'ride_pick' || act[0].st.act === 'ride_drop');
      for (const { k, st } of act) {
        const pl = st.place; ctx.markers.push({ x: pl.x, z: pl.z, color: '#ffd23f', ring: true, r: 5 });
        const d = Math.hypot(P.x - pl.x, P.z - pl.z), da = A ? Math.hypot(A.x - pl.x, A.z - pl.z) : 99;
        if (st.act === 'ride_pick' || st.act === 'ride_drop') { if (A && A.driving && da < 5.5 && Math.abs(A.v) < 3.2) { g.dwell = (g.dwell || 0) + dt; if (g.dwell > 0.7) { g.dwell = 0; ctx.sound.bell && ctx.sound.bell(); if (st.act === 'ride_pick') ui.toast('Passenger on board.'); doStep(g, k); return; } } else g.dwell = 0; }
        else if (d < 4.2) ctx.interact.push({ x: pl.x, z: pl.z, r: 4.2, label: doLabel(g, st), prio: 3, act: () => doStep(g, k) });
      }
      // objective line
      const first = act[0] && act[0].st, multi = g.kind === 'multidrop' && g.i > 0;
      ctx.objective = { title: g.title, sub: `${multi ? `Drops left: ${g.steps.length - 1 - g.visited.length}. Any order. ` : `${stepText(g, first)}. `}${Math.max(0, Math.ceil(g.left))} s left${rideStep && !(A && A.driving) ? ` · the auto is at the stand` : ''}` };
    },
  };
}
