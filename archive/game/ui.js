import { OPT, ROWS, COUNTS, LOCKED, ARCHETYPES } from './character.js';
import { clamp } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const optList = key => key === 'topColor' || key === 'bottomColor' ? OPT.palette : OPT[key];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor() {
    const root = this.root = document.body;
    this.hud = el('div'); this.hud.id = 'hud'; this.hud.classList.add('hidden');
    this.hud.innerHTML = `<div class="chip"><span id="c-time">--:--</span><i class="sep"></i><span id="c-wx">Rain</span><i class="sep"></i><b id="c-rs">₹0</b></div>
      <div id="objective" class="hidden"></div><div id="bubbles"></div><div id="toasts"></div><div id="prompt" class="hidden"></div>
      <canvas id="mini" width="336" height="336"></canvas>
      <div id="hint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move &nbsp; <kbd>Shift</kbd> run &nbsp; <kbd>Space</kbd> jump<br><kbd>E</kbd> interact &nbsp; <kbd>P</kbd> phone &nbsp; <kbd>M</kbd> map &nbsp; <kbd>Esc</kbd> pause<br>Mouse or <kbd>←</kbd><kbd>→</kbd> to look</div>`;
    root.appendChild(this.hud);
    this.fade = el('div', 'fade'); root.appendChild(this.fade);
    this.screens = {}; this.nameTags = [];
    this.mini = $('#mini'); this.mctx = this.mini.getContext('2d'); this.mapImg = null;
    this.bubbles = new Map(); this.toastN = 0;
    setTimeout(() => { const h = $('#hint'); if (h) h.style.opacity = 0.0; }, 45000);
  }
  show(on) { this.hud.classList.toggle('hidden', !on); }
  /* short screens (phone landscape) show fewer toasts, so a burst never covers the character */
  toast(msg, kind = '') { const t = el('div', 'toast ' + kind, msg); $('#toasts').appendChild(t); const cap = innerHeight < 520 ? 2 : 3; while ($('#toasts').children.length > cap) $('#toasts').firstChild.remove(); setTimeout(() => t.remove(), 3800); }
  prompt(html) { const p = $('#prompt'); if (!html) { p.classList.add('hidden'); p._h = ''; return; } if (p._h !== html) { p.innerHTML = html; p._h = html; } p.classList.remove('hidden'); }
  objective(title, sub) { const o = $('#objective'); if (!title) { o.classList.add('hidden'); return; } o.classList.remove('hidden'); const h = `<b>${title}</b>${sub ? `<small>${sub}</small>` : ''}`; if (o._h !== h) { o.innerHTML = h; o._h = h; } }
  stats(time, wx, rs) { $('#c-time').textContent = time; $('#c-wx').textContent = wx; $('#c-rs').textContent = '₹' + rs; }
  /** Speech bubbles pinned to world positions. items: [{id, sx, sy, name, text}] in screen px */
  setBubbles(items) {
    const box = $('#bubbles'), seen = new Set();
    for (const it of items) { seen.add(it.id); let b = this.bubbles.get(it.id); if (!b) { b = el('div', 'bub'); box.appendChild(b); this.bubbles.set(it.id, b); } const h = `<b>${esc(it.name)}</b>${esc(it.text)}`; if (b._h !== h) { b.innerHTML = h; b._h = h; } b.style.left = it.sx + 'px'; b.style.top = it.sy + 'px'; }
    for (const [id, b] of this.bubbles) if (!seen.has(id)) { b.remove(); this.bubbles.delete(id); }
  }
  screen(id, cls = '') { this.close(id); const s = el('div', 'screen ' + cls); s.id = id; this.root.appendChild(s); this.screens[id] = s; return s; }
  close(id) { const s = this.screens[id]; if (s) { s.remove(); delete this.screens[id]; } }
  isOpen(id) { return !!this.screens[id]; }
  anyOpen() { return Object.keys(this.screens).length > 0; }
  closeAll() { Object.keys(this.screens).forEach(k => this.close(k)); }
  fadeTo(a, ms = 500) { this.fade.style.transitionDuration = ms + 'ms'; this.fade.style.opacity = a; return new Promise(r => setTimeout(r, ms)); }

  /* ---- character creator / wardrobe ---- */
  openCreator(o) {
    const s = this.screen('creator'), look = o.look, unlocked = new Set(o.unlocked || []);
    s.innerHTML = `<div class="panel"><h1>Mumbai <span>Unlocked</span></h1><div class="sub">${o.mode === 'wardrobe' ? 'Kishor Tailors — try anything on. Clothes never change what you can do.' : 'Pick who you are. You can change later at the tailor.'}</div>
      <div class="arch"></div><input class="nm" maxlength="14" placeholder="Name" aria-label="Character name"><div class="rows"></div><div class="btns"></div></div><div class="stage"></div>`;
    const arch = $('.arch', s), rows = $('.rows', s), nm = $('.nm', s); nm.value = o.name || '';
    nm.addEventListener('input', () => o.onName && o.onName(nm.value));
    nm.addEventListener('keydown', e => e.stopPropagation()); nm.addEventListener('keyup', e => e.stopPropagation());
    const changed = () => { o.onChange(look); render(); };
    const isLocked = (k, i) => LOCKED[k + ':' + i] && !unlocked.has(k + ':' + i);
    const pick = (k, i) => {
      if (isLocked(k, i)) {
        const price = LOCKED[k + ':' + i];
        if (o.mode !== 'wardrobe') { o.toast && o.toast(`Locked — buy it at Kishor Tailors (₹${price}).`); return; }
        if (!o.onBuy(k + ':' + i, price)) return; unlocked.add(k + ':' + i);
      }
      look[k] = ((i % COUNTS[k]) + COUNTS[k]) % COUNTS[k]; changed();
    };
    function render() {
      arch.innerHTML = ''; if (o.mode !== 'wardrobe') ARCHETYPES.forEach(a => { const b = el('button', '', `${esc(a.name)}<small style="opacity:.7"> · ${esc(a.role)}</small>`); b.onclick = () => { Object.assign(look, a.look); if (!nm.value) { nm.value = a.name; o.onName && o.onName(a.name); } o.onSound && o.onSound(); changed(); }; arch.appendChild(b); });
      rows.innerHTML = '';
      for (const [k, label, type] of ROWS) {
        const r = el('div', 'row'); r.appendChild(el('span', '', label)); const c = el('div', 'ctl'); r.appendChild(c); const list = optList(k);
        if (type === 'swatch') list.forEach((col, i) => { const b = el('button', 'sw' + (look[k] === i ? ' on' : '') + (isLocked(k, i) ? ' lock' : '')); b.style.background = col; b.title = isLocked(k, i) ? `₹${LOCKED[k + ':' + i]}` : ''; b.setAttribute('aria-label', label + ' ' + (i + 1)); b.onclick = () => pick(k, i); c.appendChild(b); });
        else {
          const prev = el('button', 'nav', '‹'), next = el('button', 'nav', '›'), v = el('span', 'val', esc(list[look[k]]));
          const lk = isLocked(k, look[k]); if (lk) v.innerHTML += `<span class="price">₹${LOCKED[k + ':' + look[k]]}</span>`;
          prev.onclick = () => pick(k, look[k] - 1); next.onclick = () => pick(k, look[k] + 1); prev.setAttribute('aria-label', 'Previous ' + label); next.setAttribute('aria-label', 'Next ' + label); c.append(prev, v, next);
        }
        rows.appendChild(r);
      }
      const pend = Object.keys(LOCKED).filter(key => { const [k, i] = key.split(':'); return look[k] === +i && !unlocked.has(key); });
      $('.btns', s).innerHTML = '';
      const btns = $('.btns', s);
      if (o.mode === 'wardrobe') { const b = el('button', 'cta', 'Done'); b.onclick = () => o.onDone(look, nm.value); btns.appendChild(b); if (pend.length) b.textContent = 'Done (locked items won’t be worn)'; }
      else {
        const go = el('button', 'cta', 'Enter Mumbai'); go.onclick = () => o.onEnter(look, nm.value || 'Mumbaikar'); btns.appendChild(go);
        if (o.onContinue) { const c = el('button', 'cta alt', 'Continue saved game'); c.onclick = o.onContinue; btns.insertBefore(c, go); c.style.marginTop = '14px'; c.style.background = '#ffffff1f'; }
        const rnd = el('button', 'cta alt', 'Randomise'); rnd.onclick = () => { o.onRandom(look); changed(); }; btns.appendChild(rnd);
      }
    }
    render(); o.onChange(look);
    return s;
  }

  /* ---- modal card ---- */
  modal(html, id = 'modal') { const s = this.screen(id); s.innerHTML = `<div class="card">${html}</div>`; return s; }

  /* ---- minimap ---- */
  drawMini(player, yaw, markers, rotate = true) {
    const c = this.mctx, S = 336, R = S / 2, SC = 1.5, rot = rotate ? yaw : 0; // forward -> up when rot = yaw
    c.save(); c.clearRect(0, 0, S, S); c.beginPath(); c.arc(R, R, R - 2, 0, 6.2832); c.clip(); c.fillStyle = '#10272e'; c.fillRect(0, 0, S, S);
    c.translate(R, R); c.rotate(rot); c.scale(SC, SC); c.translate(-player.x, -player.z);
    if (this.mapImg) { const m = this.mapImg; c.drawImage(m.canvas, m.x0, m.z0, m.w, m.h); }
    for (const mk of markers) { c.save(); c.translate(mk.x, mk.z); c.rotate(-rot); c.scale(1 / SC, 1 / SC); c.fillStyle = mk.color || '#f2a900'; c.strokeStyle = '#000b'; c.lineWidth = 1.5; c.beginPath(); if (mk.shape === 'sq') c.rect(-5, -5, 10, 10); else c.arc(0, 0, mk.r || 5, 0, 6.2832); c.fill(); c.stroke(); if (mk.ring) { c.strokeStyle = mk.color; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 12 + Math.sin(performance.now() / 250) * 2, 0, 6.2832); c.stroke(); } c.restore(); }
    c.restore();
    c.save(); c.translate(R, R); c.rotate(Math.PI - (player.facing ?? 0) + rot);
    c.fillStyle = '#fff'; c.strokeStyle = '#0a1a20'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 9); c.lineTo(0, 5); c.lineTo(-8, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  /** Pre-render the static city layout once. */
  buildMapImage(W, BOUNDS, station) {
    const x0 = BOUNDS.x0, z0 = -80, x1 = BOUNDS.x1, z1 = BOUNDS.z1 + 12, k = 2, cv = document.createElement('canvas'); cv.width = (x1 - x0) * k; cv.height = (z1 - z0) * k; const g = cv.getContext('2d'); g.scale(k, k); g.translate(-x0, -z0);
    g.fillStyle = '#17333b'; g.fillRect(x0, z0, x1 - x0, z1 - z0);
    g.fillStyle = '#3c4b52'; g.fillRect(x0, -20, 255, 12); g.fillRect(-6, -8, 12, 156); g.fillRect(x0, 34, 255, 12);
    g.fillStyle = '#4a5c63'; g.fillRect(x0, -22, 255, 2); g.fillRect(x0, -8, 255, 2);
    (W.mapDraw || []).forEach(f => f(g));
    g.fillStyle = '#244148'; for (const p of W.plots) g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0);
    g.fillStyle = '#556a55'; g.fillRect(86 - 22, 113 - 22, 44, 44);
    g.fillStyle = '#6b7b80'; g.fillRect(-60, -52, 120, 10); g.fillRect(-60, -68, 120, 8); g.fillStyle = '#2a363b'; g.fillRect(-127, -57, 254, 2); g.fillRect(-127, -73, 254, 2);
    g.strokeStyle = '#2f5058'; g.lineWidth = 1.4; for (const [a, b] of W.graph.edges) { g.beginPath(); g.moveTo(a.x, a.z); g.lineTo(b.x, b.z); g.stroke(); }
    this.mapImg = { canvas: cv, x0, z0, w: x1 - x0, h: z1 - z0 };
  }
}
