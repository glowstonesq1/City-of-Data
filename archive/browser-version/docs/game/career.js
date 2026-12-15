/* Career system: the days, the money, the homes and the journeys between districts.
   Pure rules live in economy.js / transit.js / story.js; this file connects them to the world (clock, doors, phone).
   Other runtimes (story, gigs, businesses) register phone tabs through ctx.career.tabs. */
import { HOMES, canBuyHome, rankOf, dayRainMm, forecastMm, dayClose } from './economy.js';
import { quote, STOPS, MODES } from './transit.js';
import { districtAt, DISTRICTS } from './districts.js';
import { CHAPTERS } from './storydata.js';
import { makeRng } from './rng.js';

const $ = (q, r = document) => r.querySelector(q);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HOME_SIGNS = ['AAJI NIWAS', 'RANADE HEIGHTS', 'MILL TERRACE', 'SEA VIEW APTS'];

export function initCareer(ctx) {
  const { W, ui, player, weather } = ctx;
  const career = ctx.career = { tabs: [], lastReport: null };
  const C = () => ctx.state.career;

  /** The pure economy reads this: cash is the same number the HUD shows. */
  career.econ = () => { const S = ctx.state, c = S.career; return { get cash() { return S.rupees; }, set cash(v) { S.rupees = v; }, get homeTier() { return c.homeTier; }, set homeTier(v) { c.homeTier = v; }, get owed() { return c.owed; }, set owed(v) { c.owed = v; }, biz: c.biz, ledger: c.ledger, seed: c.seed }; };
  career.rank = () => rankOf(C().story.xp);
  /** World facts the story engine looks at. */
  career.facts = () => { const c = C(); return { day: c.day, cash: ctx.state.rupees, rank: career.rank().i, home: c.homeTier, bizCount: c.biz.length, hasShop: c.biz.some(b => b.kind === 'shop') }; };
  career.addMemory = text => { const c = C(); if (c.memories.some(m => m.text === text)) return; c.memories.push({ day: c.day, text }); if (c.memories.length > 40) c.memories.shift(); };
  career.addXp = (n, why) => { const s = C().story, before = career.rank().i; s.xp += n; const after = career.rank(); if (after.i > before) { ui.toast(`Rank up: ${after.title}. Bigger jobs and better pay.`, 'good'); ctx.sound.good(); career.addMemory(`Became a ${after.title}`); } void why; };
  career.lock = () => { ctx.mode = 'ui'; ctx.input.enabled = false; if (document.pointerLockElement) document.exitPointerLock(); };
  career.unlock = () => { ctx.mode = 'play'; ctx.input.enabled = true; };
  career.closePanel = id => { ui.close(id); career.unlock(); };
  ctx.timeLabel = () => `Day ${ctx.state && ctx.state.career ? C().day : 1} · ${weather.hourStr()}`;

  /* ---------------- days ---------------- */
  const dayTarget = d => clamp(dayRainMm(C().seed, d) / 40, 0, 0.95);
  career.today = () => { const c = C(); return { day: c.day, mm: dayRainMm(c.seed, c.day), forecast: forecastMm(c.seed, c.day) }; };
  career.setDayWeather = () => { weather.rainTarget = dayTarget(C().day); weather.showerTimer = 0; };
  /** Close the current day: rent, businesses, ledger. Always followed by the next day starting. */
  career.closeDay = () => {
    const c = C(), d = c.day; const rep = dayClose(career.econ(), d, makeRng((c.seed + d * 977) | 0));
    c.story.rep.trust += rep.trust; c.lastClosed = d; c.day = d + 1; c.earned += rep.biz.reduce((a, b) => a + Math.max(0, b.profit), 0);
    if (rep.biz.some(b => b.profit > 0)) c.story.flags.ran_biz = true;
    career.setDayWeather(); career.lastReport = rep; return rep;
  };
  let prevT = 0;
  career.sleepNow = async () => {
    const h = weather.time; if (ctx.mode === 'ui') return;
    if (h >= 6 && h < 19) { ui.toast('Not sleepy yet. The bed is for after 19:00.'); return; }
    career.lock(); await ui.fadeTo(1, 700);
    const rep = h >= 19 ? career.closeDay() : null; weather.time = 6.5; prevT = weather.time;
    if (ctx.home && ctx.home.inside && ctx.home.inside.poster) { /* poster repaints on next entry */ }
    ctx.save(); await ui.fadeTo(0, 700); career.unlock(); career.report(rep);
  };
  career.report = rep => {
    const t = career.today(), c = C();
    const head = rep ? `Day ${rep.day} is done` : `Morning, day ${c.day}`;
    const biz = rep && rep.biz.length ? `<div class="entry"><h3>Your businesses</h3>${rep.biz.map(b => `<div class="small"><b>${esc(b.name)}</b>: made ${b.made}, sold ${b.sold}${b.wasted ? `, ${b.wasted} wasted` : ''}${b.missed ? `, ${b.missed} customers turned away` : ''}. ${b.profit >= 0 ? '+' : '−'}₹${Math.abs(b.profit)}</div>`).join('')}</div>` : '';
    const s = ui.modal(`<h2>${head}</h2><div class="small">${weather.hourStr()} · cash ₹${ctx.state.rupees}</div>
      ${rep ? `<div class="entry"><h3>Last night</h3>${rep.lines.map(l => `<p class="small">${esc(l)}</p>`).join('') || '<p class="small">A quiet night.</p>'}<p class="small">Rain yesterday: ${rep.mm} mm. Net: ${rep.net >= 0 ? '+' : '−'}₹${Math.abs(Math.round(rep.net))}.</p></div>` : ''}${biz}
      <div class="entry"><h3>Today</h3><p class="small">Phone forecast: about ${t.forecast} mm of rain. Forecasts are wrong by around 6 mm, so treat them as a range, not a promise.</p></div>
      <div class="menu"><button data-a="ok">Start the day</button><button data-a="wallet">Open accounts</button></div>`, 'quest');
    career.lock(); s.onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; ctx.sound.click(); career.closePanel('quest'); if (a === 'wallet') ctx.openPhone(null, 'wallet'); };
  };

  /* ---------------- homes + estate office ---------------- */
  const plotFor = i => i === 2 ? W.anchors.millTerrace : i === 3 ? W.anchors.seaView : W.plots.find(p => p.sign === HOME_SIGNS[i]);
  career.openEstate = () => {
    career.lock(); const c = C(), S = career.econ();
    const rows = HOMES.slice(1).map((h, k) => { const t = k + 1, own = c.homeTier >= t, next = t === c.homeTier + 1, ok = canBuyHome(S, t);
      return `<div class="entry"><h3>${esc(h.name)} ${own ? '· yours' : ''}</h3><div class="small">${esc(h.where)} · ₹${h.price} to buy · ₹${h.upkeep} a day upkeep</div><p class="small">${esc(h.blurb)}</p>${own ? '' : next ? `<div class="menu"><button data-buy="${t}" ${ok ? '' : 'disabled'}>${ok ? `Buy for ₹${h.price}` : `Need ₹${h.price - ctx.state.rupees} more`}</button></div>` : '<div class="small">Move up one step at a time.</div>'}</div>`; }).join('');
    const s = ui.modal(`<h2>Chitnis Estates</h2><div class="small">You live in: ${esc(HOMES[c.homeTier].name)}. Cash ₹${ctx.state.rupees}. Rent is charged every night; unpaid rent is carried, never a reason to lose your home.</div>${rows}<div class="menu"><button data-a="close">Leave</button></div>`, 'quest');
    s.onclick = e => { const d = e.target.dataset || {}; if (d.a === 'close') { ctx.sound.click(); career.closePanel('quest'); } if (d.buy) { const t = +d.buy; if (!canBuyHome(career.econ(), t)) { ctx.sound.bad(); return; } ctx.state.rupees -= HOMES[t].price; c.homeTier = t; ctx.sound.good(); career.addMemory(`Moved into ${HOMES[t].name}`); ui.toast(`Keys in hand: ${HOMES[t].name}.`, 'good'); c.story.flags[`home${t}`] = true; ctx.save(); career.closePanel('quest'); } };
  };

  /* ---------------- transit ---------------- */
  career.openTransit = from => {
    career.lock(); const h = weather.time;
    const rows = Object.keys(STOPS).filter(k => k !== from).map(to => { const o = Object.keys(MODES).map(m => ({ m, q: quote(from, to, m, h) }));
      return `<div class="entry"><h3>${esc(STOPS[to].name)}</h3><div class="menu">${o.filter(x => x.q.ok).map(x => `<button data-go="${to}|${x.m}">${MODES[x.m].name}: ₹${x.q.fare}, about ${x.q.minutes} min</button>`).join('') || ''}</div>${o.filter(x => !x.q.ok && x.q.reason && !/does not serve/.test(x.q.reason)).map(x => `<div class="small">${esc(x.q.reason)}</div>`).join('')}</div>`; }).join('');
    const s = ui.modal(`<h2>${esc(STOPS[from].name)}</h2><div class="small">It is ${weather.hourStr()}. Fares and times are a simple model (distance, mode, rush hour), not a real timetable.</div>${rows}<div class="menu"><button data-a="close">Stay here</button></div>`, 'quest');
    s.onclick = e => { const d = e.target.dataset || {}; if (d.a === 'close') { ctx.sound.click(); career.closePanel('quest'); } if (d.go) { const [to, m] = d.go.split('|'); ride(from, to, m); } };
  };
  async function ride(from, to, mode) {
    const q = quote(from, to, mode, weather.time); if (!q.ok) { ui.toast(q.reason, 'bad'); return; } if (!ctx.spend(q.fare)) return;
    ui.close('quest'); await ui.fadeTo(1, 500);
    const nt = weather.time + q.minutes / 60; if (nt >= 24) { weather.time = nt - 24; career.closeDay(); ui.toast('Midnight passed on the way. Your day was closed.'); } else weather.time = nt; prevT = weather.time;
    const c = C(); c.rides[mode] = (c.rides[mode] || 0) + 1;
    const S = STOPS[to]; player.mode = 'walk'; player.teleport(S.x, S.z); player.yaw = Math.PI; player.facing = 0; career.noteDistrict(true);
    career.unlock(); ui.toast(`${S.name}: ${MODES[mode].name}, ${q.minutes} min.`); if (career.onRide) career.onRide(from, to, mode); await ui.fadeTo(0, 500); ctx.save();
  }

  /* ---------------- districts ---------------- */
  let lastD = null;
  career.noteDistrict = quiet => {
    if (ctx.indoors) return; const d = districtAt(player.pos.x, player.pos.z), c = C(); if (d.id === lastD) return; const first = !c.visited[d.id]; lastD = d.id;
    c.visited[d.id] = 1; if (d.id === 'girni') c.story.flags.v_girni = true; if (d.id === 'kinara') c.story.flags.v_kinara = true;
    if (!quiet || first) ui.toast(first ? `First time in ${d.name}. New jobs and people here.` : `${d.name}`, first ? 'good' : ''); if (first && d.id !== 'ranade') career.addMemory(`First visit to ${d.name}`);
  };

  /* ---------------- phone: tabbed, registry-based ---------------- */
  let tab = 'learn', layer = null;
  career.registerTab = t => { career.tabs = career.tabs.filter(x => x.id !== t.id); career.tabs.push(t); career.tabs.sort((a, b) => a.order - b.order); };
  career.registerTab({ id: 'learn', label: 'Learn', order: 0, html: () => ctx.learnBody(layer), click: d => { if (d.l) { layer = d.l; ctx.state.layer = d.l; return true; } } });
  career.registerTab({ id: 'wallet', label: 'Wallet', order: 3, html: () => {
    const c = C(), r = career.rank(), t = career.today(), h = HOMES[c.homeTier], last = c.ledger.slice(-6);
    return `<div class="entry"><h3>₹${ctx.state.rupees}</h3><div class="small">${esc(r.title)}${r.next ? ` · ${r.toNext} xp to ${esc(r.next)}` : ''} · ${c.story.gigs} jobs done · earned ₹${c.earned} in business</div></div>
      <div class="entry"><h3>${esc(h.name)}</h3><div class="small">${esc(h.where)} · upkeep ₹${h.upkeep}/day${c.owed ? ` · carrying ₹${c.owed} unpaid` : ''}</div></div>
      <div class="entry"><h3>Today · day ${c.day}</h3><div class="small">Forecast ≈ ${t.forecast} mm (typically wrong by ~6 mm).</div></div>
      ${last.length ? `<div class="entry"><h3>Recent days</h3><div class="small">${last.map(l => `Day ${l.day}: ${l.mm} mm → ${l.net >= 0 ? '+' : '−'}₹${Math.abs(Math.round(l.net))}`).join('<br>')}</div></div>` : ''}
      <div class="entry"><h3>Journeys</h3><div class="small">Trains ${c.rides.train || 0} · buses ${c.rides.bus || 0} · taxis ${c.rides.taxi || 0}${c.ownAuto ? ' · you own an auto' : ''}</div></div>`; } });
  career.registerTab({ id: 'story', label: 'Story', order: 1, html: () => {
    const c = C(), s = c.story, ch = (ctx.storyRt && ctx.storyRt.chapter()) || CHAPTERS[0], pend = ctx.storyRt ? ctx.storyRt.pending() : {};
    const bars = Object.entries({ trade: 'Trade', route: 'Routes & data', civic: 'Neighbourhood', trust: 'Trust' }).map(([k, n]) => `<div class="small">${n}: ${'●'.repeat(clamp(s.rep[k], 0, 8))}${'○'.repeat(clamp(8 - s.rep[k], 0, 8))}</div>`).join('');
    return `<div class="entry"><h3>Chapter ${ch.id}: ${esc(ch.title)}</h3><div class="small">${esc(ch.blurb)}</div></div>
      <div class="entry"><h3>People with something to say</h3><div class="small">${Object.keys(pend).length ? Object.keys(pend).map(n => `<b>${esc(n)}</b>${ctx.storyRt && ctx.storyRt.where(n) ? ` — ${esc(ctx.storyRt.where(n))}` : ''}`).join('<br>') : 'Nobody is waiting. Do jobs, visit new places, come back tomorrow.'}</div></div>
      <div class="entry"><h3>What the neighbourhood thinks</h3>${bars}<div class="small">This changes with what you do. Nothing here is a score you must max.</div></div>
      ${s.ending ? `<div class="entry"><h3>Where your story landed</h3><div class="small">${esc(ctx.storyRt ? ctx.storyRt.endingText(s.ending) : s.ending)} You can keep playing.</div></div>` : ''}`; } });
  function renderPhone() {
    const cur = career.tabs.find(t => t.id === tab) || career.tabs[0];
    const s = ui.modal(`<h2>Phone</h2><div class="tabs">${career.tabs.map(t => `<button data-t="${t.id}" class="${t.id === cur.id ? 'on' : ''}">${esc(t.label)}${t.badge && t.badge() ? ' •' : ''}</button>`).join('')}</div>${cur.html()}<div class="menu"><button data-a="close">Close phone</button></div>`, 'phone');
    s.onclick = e => { const d = e.target.dataset || {}; if (d.t) { tab = d.t; ctx.sound.click(); renderPhone(); return; } if (d.a === 'close') { ctx.sound.click(); career.closePanel('phone'); return; } ctx.sound.click(); const r = cur.click && cur.click(d, e); if (r) renderPhone(); };
    return s;
  }
  career.rerenderPhone = () => { if (ui.isOpen('phone')) renderPhone(); };
  ctx.openPhone = (focus, app) => {
    layer = ctx.state.layer || 'everyday'; career.lock(); ctx.mode = 'phone'; tab = app || (focus ? 'learn' : tab);
    const s = renderPhone(); if (focus) { const h = [...s.querySelectorAll('.entry h3')][0]; if (h) h.scrollIntoView(); } void focus;
  };

  /* ---------------- the big map (M) ---------------- */
  career.openMap = () => {
    const m = ui.mapImg; if (!m) return; career.lock(); const k = Math.min(innerWidth * 0.92 / m.w, innerHeight * 0.66 / m.h), w = Math.round(m.w * k), h = Math.round(m.h * k);
    const s = ui.modal(`<h2>Map</h2><canvas id="bigmap" width="${w}" height="${h}" style="display:block;margin:6px auto;border-radius:8px"></canvas><div class="small">White arrow: you · gold square: job board · blue: stations and bus stops · teal square: your front door · orange: your businesses · green: pitches to let · gold ring: someone to talk to or your job. M or Esc to close.</div>`, 'quest');
    s.firstChild.classList.add('wide'); const g = $('#bigmap', s).getContext('2d'); g.drawImage(m.canvas, 0, 0, w, h);
    const X = x => (x - m.x0) * k, Z = z => (z - m.z0) * k, dot = (x, z, col, r = 5, sq = false, ring = false) => { g.fillStyle = col; g.strokeStyle = '#000b'; g.lineWidth = 1.5; g.beginPath(); if (sq) g.rect(X(x) - r, Z(z) - r, 2 * r, 2 * r); else g.arc(X(x), Z(z), r, 0, 6.3); g.fill(); g.stroke(); if (ring) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(X(x), Z(z), r + 5, 0, 6.3); g.stroke(); } };
    g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffffffcc'; for (const d of Object.values(DISTRICTS)) g.fillText(d.name, X((Math.max(d.x0, -127) + Math.min(d.x1, 330)) / 2), Z(d.id === 'kinara' ? 160 : d.id === 'girni' ? -48 : -55));
    const c = C(), b = W.anchors.board; if (b) dot(b.x, b.z, '#f2a900', 5, true); for (const st of Object.values(STOPS)) dot(st.x, st.z, '#6cc3ff', 4);
    const hd = W.doorOf(plotFor(c.homeTier)); if (hd) dot(hd.x, hd.z, '#9be0d3', 5, true); if (ctx.bizRt) { for (const bz of c.biz) { const sp = ctx.bizRt.spots[bz.spot]; if (sp) dot(sp.x, sp.z, '#ff8a3d', 5, true); } const own = new Set(c.biz.map(x => x.spot)); for (const [id, sp] of Object.entries(ctx.bizRt.spots)) if (!own.has(id)) dot(sp.x, sp.z, '#6ecf8f', 4); }
    if (ctx.storyRt) for (const n of Object.keys(ctx.storyRt.pending())) { const r = ctx.npcByName(n); if (r) dot(r.x, r.z, '#ffd23f', 4, false, true); }
    if (c.gig) { const st = c.gig.steps[Math.min(c.gig.i, c.gig.steps.length - 1)]; if (st) dot(st.place.x, st.place.z, '#ffd23f', 5, false, true); }
    g.save(); g.translate(X(player.pos.x), Z(player.pos.z)); g.rotate(Math.PI - (player.facing || 0)); g.fillStyle = '#fff'; g.strokeStyle = '#0a1a20'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    career.mapOpen = s;
  };
  addEventListener('keydown', e => { if (e.code !== 'KeyM' || e.repeat) return; if (career.mapOpen && ui.screens.quest === career.mapOpen) { career.mapOpen = null; career.closePanel('quest'); } else if (ctx.mode === 'play' && !ctx.indoors) career.openMap(); });

  /* ---------------- frame ---------------- */
  return {
    onStart() { prevT = weather.time; lastD = null; career.setDayWeather(); const c = C(); if (c.lastClosed === 0 && c.day === 1) career.addMemory('Arrived in Mumbai'); career.noteDistrict(true); },
    update(ctx, dt) {
      const c = C(), P = player.pos; if (!c) return;
      // midnight while awake: the day closes quietly
      if (weather.time < prevT - 12) { const rep = career.closeDay(); ui.toast(`Midnight. Day ${rep.day} closed (${rep.net >= 0 ? '+' : '−'}₹${Math.abs(Math.round(rep.net))}). Sleep at home to start fresh.`); }
      prevT = weather.time;
      // the weather you see follows the day's real rain (with the odd shower on top)
      if (!(weather.showerTimer > 0)) weather.rainTarget += (dayTarget(c.day) - weather.rainTarget) * Math.min(1, dt * 0.05);
      if (ctx.indoors) return;
      career.noteDistrict();
      // your front door
      const t = c.homeTier, p = plotFor(t), d = p && W.doorOf(p);
      if (d && Math.hypot(P.x - d.x, P.z - d.z) < 4) ctx.interact.push({ x: d.x, z: d.z, r: 3, label: `Go home: ${HOMES[t].name}`, prio: 1, act: () => ctx.home.enter(t, { x: P.x, z: P.z }, d) });
      if (d) ctx.markers.push({ x: d.x, z: d.z, color: '#9be0d3', r: 4, shape: 'sq' });
      // the estate office
      const e = W.anchors.estate && W.doorOf(W.anchors.estate); if (e && Math.hypot(P.x - e.x, P.z - e.z) < 4) ctx.interact.push({ x: e.x, z: e.z, r: 3, label: 'Chitnis Estates: homes for sale', prio: 2, act: () => career.openEstate() });
      // stops
      for (const [id, s] of Object.entries(STOPS)) { const dd = Math.hypot(P.x - s.x, P.z - s.z); if (dd < 4) ctx.interact.push({ x: s.x, z: s.z, r: 3.6, label: `Travel from ${s.short}`, act: () => career.openTransit(id) }); if (dd < 130) ctx.markers.push({ x: s.x, z: s.z, color: '#6cc3ff', r: 3 }); }
    },
  };
}
