/* Story runtime: the ten people, the dialogue panel and the way choices change the world.
   The rules (conditions, effects, endings) are in story.js; the beats are data in storydata.js. */
import { availableFor, applyChoice, resolveBranch, pending as pendingBeats, condMet } from './story.js';
import { CHAPTERS, BEATS, ENDINGS } from './storydata.js';
import { newBiz } from './economy.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WHERE = {
  'Kamla Aaji': 'Aaji Niwas chawl, Ranade Nagar', 'Chotu Kaka': 'the chai tapri by the job board', 'Dnyaneshwar': 'the tiffin kitchen near the station', 'Sakharam': 'the vada pav stall',
  'Constable Pawar': 'the signal junction', 'Salim bhai': 'the garage', 'Meera Apte': 'Girni Data Co-op, Girni Wada', 'Janaki tai': 'the fish market, Sagar Kinara', 'Mr Chitnis': 'Chitnis Estates, Sagar Kinara', 'Dinkar Seth': 'Seth Trading, Girni Wada',
};
/** A line for the wall of memories when one of these flags is first set. */
const FLAG_MEMORY = { has_room: 'Took room 7 at Aaji Niwas', chai_friend: 'Chai with Chotu Kaka', saver: 'Paid Aaji early', mentor_route: 'Learned the dabba chain', mentor_trade: 'Opened Sakharam’s notebook', mentor_civic: 'Opened the signal box with Pawar', mentor_tech: 'Met Meera at the Data Co-op', kinara_friend: 'Weighed fish with Janaki tai', mandal: 'Joined the dabbawala mandal', cart_owner: 'Bought my first cart', routekit: 'Got Meera’s route kit', open_prices: 'Put the prices on a board', own_auto: 'Bought my own auto', spoke_ward: 'Spoke at the ward meeting', shortcut: 'Took a shortcut I regret', refused_shortcut: 'Said no to cheap oil', partner: 'Signed a fair partnership', redeemed: 'Made it right in person', petition: 'Collected signatures for the maidan', tournament: 'Funded the ward cricket tournament', maidan_saved: 'The maidan stayed open', aaji_friend: 'Promised Aaji a weekly visit' };

export function initStory(ctx) {
  const { W, ui, THREE, weather } = ctx, career = ctx.career, C = () => ctx.state.career;
  const rt = ctx.storyRt = {};
  const names = new Set(); const sprites = new Map();

  /* ---------------- people ---------------- */
  function spawn() {
    const { role, L } = ctx.npcApi, plot = s => W.plots.find(p => p.sign === s), door = s => { const p = plot(s); return p && W.doorOf(p); };
    const aaji = door('AAJI NIWAS'), data = W.anchors.data && W.doorOf(W.anchors.data), seth = W.anchors.seth && W.doorOf(W.anchors.seth), est = W.anchors.estate && W.doorOf(W.anchors.estate), fs = W.anchors.fishScale;
    const mk = (name, look, x, z, face, anim, title, lines, barks) => role(name, L(look), x, z, face, anim, { title, prompt: `Talk to ${name}`, lines, barks, range: 3.2 });
    if (aaji) mk('Kamla Aaji', { skin: 3, hairStyle: 2, hairColor: 5, top: 3, topColor: 5, bottom: 1, bottomColor: 4, age: 2, body: 2, acc: 1 }, aaji.x + 1.8, aaji.z - 0.3, 0, 'idle', 'Chawl landlady', ['Mind the wet step, it has been like that since 1987.', 'Eat something. You are thinner than your photo.'], ['Paani aaya? Tap check karo!', 'Beta, chappal bahar rakho.']);
    if (data) mk('Meera Apte', { skin: 3, hairStyle: 5, hairColor: 0, top: 3, topColor: 2, bottom: 1, bottomColor: 1, age: 1, body: 1, acc: 3 }, data.x - 1.8, data.z - 0.2, 0, 'idle', 'Data Co-op analyst', ['Every route is a list of numbers. Wait, did you count the crossing?'], ['One more run and the model improves… maybe.']);
    if (fs) mk('Janaki tai', { skin: 4, hairStyle: 3, hairColor: 0, top: 4, topColor: 8, bottom: 4, bottomColor: 8, age: 2, body: 2 }, fs.x + 1.6, fs.z + 0.8, 0, 'work', 'Fish trader', ['The price is on the slate. Today. Tomorrow ask again.'], ['Taaza machhi! Subah ki!', 'Bhaav pucho, bhaav!']);
    if (est) mk('Mr Chitnis', { skin: 3, hairStyle: 1, hairColor: 6, top: 3, topColor: 0, bottom: 1, bottomColor: 11, age: 2, body: 1, acc: 1, shoes: 2 }, est.x - 0.2, est.z + 3.2, 1.57, 'idle', 'Estate agent', ['A good house is the one you can afford on a bad month.'], []);
    if (seth) mk('Dinkar Seth', { skin: 2, hairStyle: 1, hairColor: 0, top: 3, topColor: 0, bottom: 1, bottomColor: 0, age: 2, body: 2, facial: 2, acc: 1, shoes: 2 }, seth.x - 0.4, seth.z + 1.6, 1.57, 'idle', 'Wholesaler', ['Margins, my friend. Margins.'], []);
    for (const n of ctx.roles) { if (!WHERE[n.name]) continue; names.add(n.name); n.prompt0 = n.prompt; n.act0 = n.act; n.act = () => talk(n); }
    // a small gold "!" above anyone with something to say
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#f2a900'; g.beginPath(); g.arc(32, 32, 28, 0, 6.3); g.fill(); g.fillStyle = '#201500'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('!', 32, 48);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const n of ctx.roles) if (names.has(n.name)) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); sp.scale.set(0.42, 0.42, 1); sp.position.set(0, 2.45, 0); sp.renderOrder = 9; sp.visible = false; n.h.root.add(sp); sprites.set(n.name, sp); }
  }
  const npcOf = name => ctx.roles.find(r => r.name === name);

  /* ---------------- state helpers ---------------- */
  rt.pending = () => pendingBeats(C().story, career.facts());
  rt.where = n => WHERE[n];
  rt.endingText = k => (ENDINGS[k] ? `${ENDINGS[k].title}: ${ENDINGS[k].text}` : k);
  rt.chapter = () => { const S = C().story, doneMax = Math.max(1, ...BEATS.filter(b => S.done[b.id]).map(b => b.ch)); return CHAPTERS.find(c => c.id === doneMax) || CHAPTERS[0]; };
  career.giveBiz = (kind, spot) => { const c = C(); let id = `${kind}@${spot}`, k = 1; while (c.biz.some(b => b.id === id)) id = `${kind}@${spot}#${++k}`; const b = newBiz(kind, spot, c.day, id); c.biz.push(b); if (career.onBizAdded) career.onBizAdded(b); return b; };

  /* ---------------- dialogue ---------------- */
  let open = null;
  function close() { if (!open) return; removeEventListener('keydown', open.key); ui.close('talk'); open = null; career.unlock(); }
  function talk(n) {
    if (ctx.mode !== 'play') return; const c = C(), list = availableFor(c.story, career.facts(), n.name);
    if (!list.length) { if (n.act0) return n.act0(ctx); const ln = n.lines.length ? n.lines : ['Mumbai is a busy city. Take your time.']; return ctx.sayNpc(n, ln[n.line++ % ln.length], 4.6); }
    play(list[0], n.name);
  }
  rt.talk = talk;
  function play(beat, who) {
    career.lock(); const s = ui.screen('talk', 'talk'); const S = C().story; let lines = [...beat.text], i = 0, phase = 'lines', branch = null; const face = npcOf(who); if (face) { const P = ctx.player.pos; face.facing = Math.atan2(P.x - face.x, P.z - face.z); }
    const render = () => {
      let body;
      if (phase === 'lines') body = `<div class="line">${esc(lines[i])}</div><div class="opts"><button data-a="next">${i < lines.length - 1 ? 'Continue' : beat.branches ? 'Hear the result' : 'Reply'}</button></div><div class="hint">Space or Enter to continue · Esc to leave</div>`;
      else if (phase === 'branch') body = `<div class="line">${esc(lines[i])}</div><div class="opts"><button data-a="next">${i < lines.length - 1 ? 'Continue' : 'Done'}</button></div>`;
      else { const x = career.facts(); body = `<div class="line">${esc(lines[lines.length - 1])}</div><div class="opts">${beat.choices.map((ch, k) => { const noCash = ch.cost && x.cash < ch.cost, noReq = ch.req && !condMet(ch.req, S, x); return `<button data-c="${k}" ${noCash || noReq ? 'disabled' : ''}>${k + 1}. ${esc(ch.t)}${noCash ? `<small>You need ₹${ch.cost - x.cash} more.</small>` : noReq ? `<small>You are not ready for this one yet.</small>` : ''}</button>`; }).join('')}</div><div class="hint">Press a number or click · Esc to think about it</div>`; }
      s.innerHTML = `<div class="talkbox"><div class="who">${esc(who)}</div>${body}</div>`;
    };
    const next = () => {
      if (phase === 'lines' || phase === 'branch') { if (i < lines.length - 1) { i++; render(); return; }
        if (phase === 'branch') { finishBranch(); return; }
        if (beat.branches) { const r = resolveBranch(S, beat, career.facts()); branch = r; lines = r.text; i = 0; phase = 'branch'; render(); return; }
        phase = 'choices'; render(); }
    };
    const choose = k => { const x = career.facts(), ch = beat.choices[k]; if (!ch) return; const before = snapshot(); const r = applyChoice(S, beat, k, x); if (!r.ok) { ui.toast(r.reason, 'bad'); ctx.sound.bad(); return; } ctx.sound.click(); close(); applyOut(r.out, before, beat); };
    const finishBranch = () => { const before = snapshot(); const out = branch.out; close(); applyOut(out, before, beat, true); };
    s.onclick = e => { const d = e.target.dataset || {}; if (d.a === 'next') { ctx.sound.click(); next(); } else if (d.c !== undefined) choose(+d.c); };
    const key = e => { if (!ui.isOpen('talk')) { removeEventListener('keydown', key); if (open && open.key === key) open = null; return; } if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (phase !== 'choices') next(); } else if (/^Digit[1-9]$/.test(e.code) && phase === 'choices') choose(+e.code.slice(5) - 1); };
    addEventListener('keydown', key); open = { key }; render();
  }
  const snapshot = () => ({ flags: { ...C().story.flags }, rank: career.rank().i });
  function applyOut(out, before, beat, isBranch) {
    const c = C(), s = ctx.state; void isBranch;
    if (out.cash) { s.rupees = Math.max(0, s.rupees + out.cash); if (out.cash > 0) { ctx.sound.coin(); ui.toast(`+₹${out.cash}`, 'good'); } else ui.toast(`−₹${-out.cash}`); }
    if (out.clearOwed) c.owed = 0;
    for (const g of out.give) { if (g.startsWith('biz:')) { const [kind, spot] = g.slice(4).split('@'); career.giveBiz(kind, spot); ui.toast('You now own a business. Open the phone (P) → Shop to plan it.', 'good'); } else if (g === 'auto') { c.ownAuto = true; ui.toast('The auto is yours now: every fare is yours.', 'good'); } }
    for (const f of Object.keys(c.story.flags)) if (!before.flags[f] && FLAG_MEMORY[f]) career.addMemory(FLAG_MEMORY[f]);
    const r = career.rank(); if (r.i > before.rank) { ui.toast(`Rank up: ${r.title}. Bigger jobs and better pay.`, 'good'); ctx.sound.good(); career.addMemory(`Became a ${r.title}`); }
    if (out.ending) showEnding(out.ending);
    else if (out.act) setTimeout(() => runAct(out.act), 60);
    ctx.save(); void beat;
  }
  function runAct(a) { const A = ctx.activities; if (ctx.mode !== 'play') return; if (a === 'dabba') A.dabba(); else if (a === 'vendor') A.vendor(); else if (a === 'signal') A.signalBox(); else if (a === 'homes') career.openEstate(); }
  function showEnding(k) {
    const e = ENDINGS[k], c = C(); career.addMemory(`Story landed: ${e.title}`); career.lock();
    const s = ui.modal(`<h2>${esc(e.title)}</h2><p>${esc(e.text)}</p><div class="entry"><div class="small">Day ${c.day} · ${c.story.gigs} jobs · ${esc(career.rank().title)} · ${c.biz.length} business${c.biz.length === 1 ? '' : 'es'} · home: ${esc(['Chawl room 7', '1 BHK, Ranade Heights', '2 BHK, Mill Terrace', 'Sea-facing flat'][c.homeTier])}</div></div><p class="small">This is one ending, not the end. The city keeps going: more jobs, more rain, bigger homes.</p><div class="menu"><button data-a="ok">Keep playing</button></div>`, 'quest');
    s.onclick = e2 => { if ((e2.target.dataset || {}).a) { ctx.sound.click(); career.closePanel('quest'); } };
  }
  rt.showEnding = showEnding;

  /* ---------------- frame ---------------- */
  spawn();
  return {
    onStart() { close(); },
    update(ctx, dt) {
      const c = C(), S = c.story, P = ctx.player.pos; void dt;
      // things the game itself notices
      const d = ctx.state.done; if (d.dabba) S.flags.done_dabba = true; if (d.signal) S.flags.done_signal = true; if (d.stall) S.flags.done_stall = true;
      if (S.flags.umbrella && !S.flags.umbrella_used && weather.rain > 0.5 && !ctx.indoors) { S.flags.umbrella_used = true; ui.toast('Your umbrella just earned its ₹40.', 'good'); career.addMemory('Stayed dry with a proper umbrella'); }
      if (ctx.indoors) { for (const sp of sprites.values()) sp.visible = false; return; }
      const pend = pendingBeats(S, career.facts()); let first = null, fd = 1e9;
      for (const [name, sp] of sprites) { const n = npcOf(name), has = !!pend[name]; sp.visible = has; if (n) { n.prompt = has ? `Talk to ${name} (has something to say)` : n.prompt0; if (has) { ctx.markers.push({ x: n.x, z: n.z, color: '#ffd23f', ring: true, r: 5 }); const dd = Math.hypot(n.x - P.x, n.z - P.z); if (dd < fd) { fd = dd; first = name; } } } }
      if (!ctx.objective && first && ctx.mode === 'play') ui.objective(`Talk to ${first}`, `${WHERE[first]} · gold ring on the map`);
    },
  };
}
