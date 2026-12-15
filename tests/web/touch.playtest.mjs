// Touch playtest: emulated phone/tablet (coarse pointer + touch events) driven with real multi-touch through the DevTools protocol.
// Run: NODE_PATH=$(npm root -g) node tests/web/touch.playtest.mjs      (emulation only: this is NOT a test on a physical phone)
import { launch, sleep } from './harness.mjs'; import assert from 'node:assert/strict';
const results = []; const SHOTS = process.env.SHOTS || '';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;   // ONLY=regex runs just matching steps (mutation checks)
const step = async (name, fn) => { if (ONLY && !ONLY.test(name)) return; try { await fn(); results.push(['ok', name]); console.log('  ok  ', name); } catch (e) { results.push(['FAIL', name]); console.log('  FAIL', name, '\n       ', String(e.message || e).slice(0, 500)); } };

const VIEWPORTS = { 'phone-landscape 844x390': [844, 390], 'phone-portrait 390x844': [390, 844], 'tablet-landscape 1024x768': [1024, 768], 'tablet-portrait 768x1024': [768, 1024] };
const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

async function session(w, h, fn) {
  const g = await launch({ viewport: { width: w, height: h }, touch: true }); const P = g.page, ev = (f, a) => P.evaluate(f, a), cdp = await P.context().newCDPSession(P);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  try { await sleep(1000); await P.tap('text=Enter Mumbai'); await ev(() => new Promise(r => { const t = setInterval(() => { if (__game.ctx.mode === 'play') { clearInterval(t); r(); } }, 100); })); await sleep(400);
    await ev(() => { const G = __game; G.weather.rainTarget = 0; G.weather.rain = 0; G.weather.showerTimer = 0; G.weather.startShower = () => { }; G.player.teleport(0, 20); G.player.yaw = Math.PI; G.ctx.state.seen.welcome = 1; });
    await fn({ g, P, ev, touch, cdp, w, h }); } finally { await g.close(); }
}
const pos = ev => ev(() => ({ x: __game.player.pos.x, y: __game.player.pos.y, z: __game.player.pos.z, yaw: __game.player.yaw }));
const fwdOf = yaw => [-Math.sin(yaw), -Math.cos(yaw)];

console.log('Touch playtest (emulated devices)');
await session(844, 390, async ({ g, P, ev, touch }) => {
  await step('touch device is detected: coarse pointer, body.touch, overlay visible, keyboard hint hidden, page cannot scroll', async () => {
    const r = await ev(() => ({ coarse: matchMedia('(pointer: coarse)').matches, body: document.body.classList.contains('touch'), overlay: !document.querySelector('#touch').classList.contains('hidden'), hint: getComputedStyle(document.querySelector('#hint')).display, ov: getComputedStyle(document.documentElement).overflow, ts: getComputedStyle(document.querySelector('#view')).touchAction, horn: getComputedStyle(document.querySelector('#t-horn')).display, jump: document.querySelector('#t-jump b').textContent }));
    assert.deepEqual(r, { coarse: true, body: true, overlay: true, hint: 'none', ov: 'hidden', ts: 'none', horn: 'none', jump: 'Jump' }, 'vehicle-only buttons stay hidden while walking'); });

  await step('left thumb: dragging the stick up walks the character away from the camera, speed follows deflection', async () => {
    const a = await pos(ev); await touch('touchStart', [[120, 300, 1]]); await touch('touchMove', [[120, 270, 1]]); await ev(() => __game.fastForward(1.5)); const half = await pos(ev);
    await touch('touchMove', [[120, 240, 1]]); await ev(() => __game.fastForward(1.5)); const full = await pos(ev); await touch('touchEnd', []);
    const [fx, fz] = fwdOf(a.yaw), d1 = (half.x - a.x) * fx + (half.z - a.z) * fz, d2 = (full.x - half.x) * fx + (full.z - half.z) * fz;
    assert.ok(d1 > 1.2, `walked forward ${d1}`); assert.ok(d2 > d1 * 1.3, `harder push goes faster: ${d1} then ${d2}`);
    const stopped = await ev(async () => { __game.fastForward(1); return __game.input.stick.x === 0 && __game.input.stick.y === 0; }); assert.ok(stopped, 'releasing the stick zeroes input'); });

  await step('multi-touch: right thumb swipes to look while the left thumb keeps walking', async () => {
    const a = await pos(ev); await touch('touchStart', [[120, 300, 1]]); await touch('touchMove', [[120, 255, 1]]);
    await touch('touchStart', [[120, 255, 1], [600, 200, 2]]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[120, 255, 1], [600 + i * 25, 200, 2]]); await ev(() => __game.fastForward(0.15)); }
    const b = await pos(ev); await touch('touchEnd', []);
    assert.ok(Math.abs(b.yaw - a.yaw) > 0.3, `camera turned ${b.yaw - a.yaw}`); assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > 0.5, 'and the character kept moving');
    assert.ok(await ev(() => document.scrollingElement.scrollTop === 0 && scrollY === 0), 'page did not scroll'); });

  await step('swiping the look area never moves the stick or the page', async () => {
    const a = await pos(ev); await touch('touchStart', [[650, 300, 1]]); for (let i = 1; i <= 5; i++) await touch('touchMove', [[650, 300 - i * 40, 1]]); await touch('touchEnd', []); await ev(() => __game.fastForward(0.5)); const b = await pos(ev);
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 0.15, 'did not walk'); assert.ok(await ev(() => scrollY === 0 && document.scrollingElement.scrollTop === 0)); });

  await step('Jump button: a tap leaves the ground and lands again', async () => {
    const r = await ev(() => { const b = document.querySelector('#t-jump').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    const y0 = (await pos(ev)).y; await touch('touchStart', [[r[0], r[1], 1]]); await touch('touchEnd', []); const maxY = await ev(() => { let m = 0; for (let i = 0; i < 12; i++) { __game.fastForward(0.1); m = Math.max(m, __game.player.pos.y); } return m; });
    assert.ok(maxY > y0 + 0.5, `peak ${maxY} from ${y0}`); await ev(() => __game.fastForward(1.5)); assert.ok(Math.abs((await pos(ev)).y - y0) < 0.2, 'landed'); });

  await step('Use button lights up near something interactive and opens it with a tap', async () => {
    await ev(() => { const v = __game.W.anchors.vadapav; __game.player.teleport(v.x, v.z + 1.8); __game.fastForward(0.3); });
    let lit = false; for (let i = 0; i < 30 && !lit; i++) { lit = await ev(() => !!__game.ctx.best && document.querySelector('#t-use').classList.contains('on')); if (!lit) await sleep(100); } assert.ok(lit, 'button highlighted (a real frame has to run)');
    const r = await ev(() => { const b = document.querySelector('#t-use').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await touch('touchStart', [[r[0], r[1], 1]]); await touch('touchEnd', []); await sleep(300); await ev(() => __game.fastForward(0.2));
    assert.ok(await ev(() => __game.ctx.mode !== 'play' || Object.keys(__game.ui.screens).length > 0), 'something opened'); await ev(() => { __game.ui.closeAll(); __game.ctx.resume(); }); });

  await step('Run latch and top buttons: Run toggles, Pause opens the menu and hides the controls, Resume brings them back', async () => {
    const tap = async sel => { const r = await ev(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); await touch('touchStart', [[r[0], r[1], 1]]); await touch('touchEnd', []); await sleep(150); };
    await tap('#t-run'); assert.ok(await ev(() => __game.input.down('ShiftLeft')), 'run on'); await tap('#t-run'); assert.ok(!(await ev(() => __game.input.down('ShiftLeft'))), 'run off');
    await tap('#t-top button[aria-label="Pause"]'); await sleep(300); assert.equal(await ev(() => __game.ctx.mode), 'paused'); assert.ok(await ev(() => document.querySelector('#touch').classList.contains('hidden')));
    await P.tap('text=Resume'); await sleep(300); assert.equal(await ev(() => __game.ctx.mode), 'play'); assert.ok(!(await ev(() => document.querySelector('#touch').classList.contains('hidden')))); });

  await step('driving: the stick becomes throttle and steering, Brake and Horn appear, Exit works', async () => {
    const au = await ev(() => ({ x: __game.ctx.auto.x, z: __game.ctx.auto.z })); await ev(([a]) => { __game.player.teleport(a.x + 2, a.z + 1); __game.fastForward(0.3); }, [au]);
    const tapUse = async () => { const r = await ev(() => { const b = document.querySelector('#t-use').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await touch('touchStart', [[r[0], r[1], 1]]); await touch('touchEnd', []); await sleep(300); await ev(() => __game.fastForward(0.2)); };
    await tapUse(); assert.ok(await ev(() => __game.ctx.auto.driving), 'entered'); await ev(() => __game.fastForward(0.1));
    const ui = await ev(() => ({ horn: getComputedStyle(document.querySelector('#t-horn')).display, jump: document.querySelector('#t-jump b').textContent, use: document.querySelector('#t-use b').textContent, run: getComputedStyle(document.querySelector('#t-run')).display })); assert.deepEqual(ui, { horn: 'grid', jump: 'Brake', use: 'Exit', run: 'none' });
    const a = await ev(() => ({ x: __game.ctx.auto.x, z: __game.ctx.auto.z })); await touch('touchStart', [[120, 300, 1]]); await touch('touchMove', [[120, 250, 1]]);
    const vmax = await ev(() => { let m = 0; for (let i = 0; i < 8; i++) { __game.fastForward(0.25); m = Math.max(m, __game.ctx.auto.v); } return m; }); await touch('touchEnd', []);
    const b = await ev(() => ({ x: __game.ctx.auto.x, z: __game.ctx.auto.z })); assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > 3 && vmax > 1, `drove ${Math.hypot(b.x - a.x, b.z - a.z)} peak ${vmax}`);
    await ev(() => __game.fastForward(4)); await tapUse(); assert.ok(!(await ev(() => __game.ctx.auto.driving)), 'exited'); });
  await step('no console errors on the phone session', async () => { const e = g.errors.filter(x => !/GL Driver|ReadPixels/.test(x)); assert.equal(e.length, 0, e.slice(0, 3).join(' || ')); });
});

/* layout: nothing important overlaps anything else, at every device size, idle and with a toast and objective showing */
for (const [name, [w, h]] of Object.entries(VIEWPORTS)) {
  await session(w, h, async ({ P, ev }) => {
    await step(`HUD layout ${name}: controls and HUD are inside the screen and do not overlap each other`, async () => {
      await ev(() => { __game.ui.toast('Evening rush at the station. Move with the left thumb, drag the right side of the screen to look.'); __game.ui.objective('Talk to Kamla Aaji', 'Aaji Niwas chawl, Ranade Nagar'); __game.ui.prompt('Talk to the vendor'); });
      await sleep(500); if (SHOTS) await P.screenshot({ path: `${SHOTS}/touch_${name.split(' ')[0]}.png` });
      const rects = await ev(() => { const q = (s, n = s) => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return [n, { left: r.left, right: r.right, top: r.top, bottom: r.bottom }]; };
        return [q('.chip', 'chip'), q('#mini', 'minimap'), q('#objective', 'objective'), q('.toast', 'toast'), q('#prompt', 'prompt'), q('#t-top', 'topButtons'), q('#t-jump', 'jump'), q('#t-use', 'use'), q('#t-run', 'run'), q('#t-ghost', 'stick')].filter(Boolean); });
      const bad = [], names = rects.map(r => r[0]); for (const [n, r] of rects) if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1) bad.push('offscreen:' + n);
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const pair = [rects[i][0], rects[j][0]].sort().join('+'); if (['prompt+toast'].includes(pair)) continue; if (overlap(rects[i][1], rects[j][1])) bad.push(pair); }
      assert.equal(bad.length, 0, bad.join(' ; ')); });
    await step(`${name}: touch targets are at least 44 px`, async () => {
      const small = await ev(() => [...document.querySelectorAll('#touch button')].filter(b => getComputedStyle(b).display !== 'none').map(b => [b.getAttribute('aria-label'), Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)]).filter(x => x[1] < 44)); assert.deepEqual(small, []); });
  });
}
const bad = results.filter(r => r[0] !== 'ok'); console.log(`\n${results.length - bad.length}/${results.length} passed`); process.exit(bad.length ? 1 : 0);
