/* On-screen controls for phones and tablets. Pointer events, so every finger is tracked on its own (move with one thumb while the other
   looks around or presses Jump). Buttons behave as keys through Input.press/release, so no game code needs to know about touch.
   The stick is analog while walking and stands in for W/A/S/D while driving (touchmath.driveKeys). Maths lives in touchmath.js (tested). */
import { stickFrom, zoneOf, lookFrom, driveKeys, runs } from './touchmath.js';

const html = `
<div id="t-ghost"><i></i></div>
<div id="t-stick" class="hidden"><i id="t-knob"></i></div>
<div id="t-top">
  <button data-key="KeyM" data-tap aria-label="Map"><svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg></button>
  <button data-key="KeyP" data-tap aria-label="Phone and journal"><svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.5 18.5h3"/></svg></button>
  <button data-key="Escape" data-tap aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg></button>
</div>
<div id="t-btns">
  <button id="t-jump" data-key="Space" aria-label="Jump"><b>Jump</b></button>
  <button id="t-use" data-key="KeyE" aria-label="Use"><b>Use</b></button>
  <button id="t-run" data-latch="ShiftLeft" aria-label="Run"><b>Run</b></button>
  <button id="t-horn" data-key="KeyH" aria-label="Horn"><b>Horn</b></button>
</div>`;

export function initTouch(ctx) {
  const { input } = ctx, body = document.body;
  const root = document.createElement('div'); root.id = 'touch'; root.className = 'hidden'; root.innerHTML = html; body.appendChild(root);
  const $ = s => root.querySelector(s), stickEl = $('#t-stick'), knob = $('#t-knob'), ghost = $('#t-ghost');
  let on = matchMedia('(pointer: coarse)').matches; if (on) body.classList.add('touch');
  const enable = () => { if (!on) { on = true; body.classList.add('touch'); } };
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') enable(); }, true);
  ctx.touch = { get on() { return on; }, root, haptics: true };
  const buzz = ms => { if (ctx.touch.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch { } } };

  /* ---- stick and look ---- */
  const R = () => Math.max(46, Math.min(innerWidth, innerHeight) * 0.11);
  const fingers = new Map();            // pointerId -> { kind, x, y, ox, oy }
  let stick = { x: 0, y: 0, mag: 0 }, driveHeld = new Set();
  const setDriveKeys = want => { for (const k of driveHeld) if (!want.includes(k)) { input.release(k); driveHeld.delete(k); } for (const k of want) if (!driveHeld.has(k)) { input.press(k); driveHeld.add(k); } };
  const applyStick = () => {
    if (ctx.player.mode === 'drive') { input.stick.x = input.stick.y = 0; input.autoRun = false; setDriveKeys(driveKeys(stick)); }
    else { setDriveKeys([]); input.stick.x = stick.x; input.stick.y = stick.y; input.autoRun = runs(stick); }
  };
  const placeStick = (ox, oy, dx, dy) => { const r = R(), d = Math.hypot(dx, dy), k = d > r ? r / d : 1; stickEl.style.width = stickEl.style.height = 2 * r + 'px'; stickEl.style.transform = `translate(${ox - r}px, ${oy - r}px)`; knob.style.transform = `translate(-50%, -50%) translate(${dx * k}px, ${dy * k}px)`; };
  root.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || !input.enabled) return; e.preventDefault();
    const hasMove = [...fingers.values()].some(f => f.kind === 'move'), z = hasMove ? 'look' : zoneOf(e.clientX, e.clientY, innerWidth, innerHeight);
    fingers.set(e.pointerId, { kind: z, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY }); try { root.setPointerCapture(e.pointerId); } catch { }
    if (z === 'move') { stickEl.classList.remove('hidden'); ghost.classList.add('hidden'); placeStick(e.clientX, e.clientY, 0, 0); }
  });
  root.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return; e.preventDefault();
    if (f.kind === 'look') { const d = lookFrom(e.clientX - f.x, e.clientY - f.y); input.look(d.dx, d.dy); f.x = e.clientX; f.y = e.clientY; return; }
    const s = stickFrom(e.clientX - f.ox, e.clientY - f.oy, R()); f.ox += s.ox; f.oy += s.oy; stick = s; placeStick(f.ox, f.oy, e.clientX - f.ox, e.clientY - f.oy); applyStick();
  });
  const lift = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.kind === 'move') { stick = { x: 0, y: 0, mag: 0 }; applyStick(); stickEl.classList.add('hidden'); ghost.classList.remove('hidden'); } };
  root.addEventListener('pointerup', lift); root.addEventListener('pointercancel', lift); root.addEventListener('lostpointercapture', lift);
  for (const t of ['touchstart', 'touchmove']) root.addEventListener(t, e => e.preventDefault(), { passive: false });   // the page itself must never scroll, zoom or pull-to-refresh while playing
  root.addEventListener('contextmenu', e => e.preventDefault());

  /* ---- buttons ---- */
  const tapKey = code => { for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); };
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return; e.preventDefault(); b.classList.add('down'); buzz(8);
    if (b.dataset.tap !== undefined) { tapKey(b.dataset.key); return; }
    if (b.dataset.latch) { const c = b.dataset.latch, was = input.virtual.has(c); was ? input.release(c) : input.press(c); b.classList.toggle('on', !was); return; }
    try { b.setPointerCapture(e.pointerId); } catch { } b._pid = e.pointerId; input.press(b.dataset.key);
  });
  const up = e => { const b = e.target.closest && e.target.closest('button'); if (!b) return; b.classList.remove('down'); if (b.dataset.key && b.dataset.tap === undefined && !b.dataset.latch) input.release(b.dataset.key); };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', up);

  /* ---- per-frame ---- */
  let wasDrive = null;
  ctx.touch.update = () => {
    const show = on && ctx.mode === 'play'; root.classList.toggle('hidden', !show);
    if (!show) { if (fingers.size || stick.mag) { fingers.clear(); stick = { x: 0, y: 0, mag: 0 }; applyStick(); stickEl.classList.add('hidden'); ghost.classList.remove('hidden'); } if (input.virtual.has('ShiftLeft')) { input.release('ShiftLeft'); $('#t-run').classList.remove('on'); } return; }
    const drive = ctx.player.mode === 'drive';
    if (drive !== wasDrive) { wasDrive = drive; root.classList.toggle('driving', drive); $('#t-jump b').textContent = drive ? 'Brake' : 'Jump'; $('#t-use b').textContent = drive ? 'Exit' : 'Use'; applyStick(); }
    $('#t-use').classList.toggle('on', !!ctx.best);
  };
  ctx.touch.hapticsOn = v => { ctx.touch.haptics = v; };
}
