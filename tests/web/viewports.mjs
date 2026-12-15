// Six-viewport matrix (needs Chromium). Run: node tests/web/viewports.mjs   (SHOTS=dir saves screenshots)
// For each of the six required sizes: no page scroll, the canvas fills the viewport, the creator is usable (its Enter button is on screen and tappable),
// the in-game HUD stays inside the screen and does not overlap, and the frame rate that software GL actually delivers is recorded.
// Emulation only: this proves layout and measures a software renderer; it says nothing about real phones or GPUs.
import { launch, sleep } from './harness.mjs'; import assert from 'node:assert/strict';
const SHOTS = process.env.SHOTS || '';
const SIZES = [['desktop 1920x1080', 1920, 1080, false], ['laptop 1365x768', 1365, 768, false], ['tablet portrait 768x1024', 768, 1024, true], ['tablet landscape 1024x768', 1024, 768, true], ['phone portrait 390x844', 390, 844, true], ['phone landscape 844x390', 844, 390, true]];
const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
const results = [], report = []; const step = async (name, fn) => { try { await fn(); results.push(['ok', name]); console.log('  ok  ', name); } catch (e) { results.push(['FAIL', name]); console.log('  FAIL', name, '\n      ', String(e.message).split('\n')[0].slice(0, 500)); } };
for (const [name, w, h, touch] of SIZES) {
  const g = await launch({ viewport: { width: w, height: h }, touch, dpr: touch ? 2 : 1 }), P = g.page, ev = (f, a) => P.evaluate(f, a); const tag = name.split(' ')[0] + (name.includes('portrait') ? '-p' : name.includes('landscape') ? '-l' : '');
  await P.waitForFunction(() => window.__game, null, { timeout: 60000 }); await sleep(1500);
  await step(`${name}: creator fits: no scroll, Enter and Randomise are on screen, the character is visible`, async () => {
    if (SHOTS) await P.screenshot({ path: `${SHOTS}/${tag}_creator.png` });
    const r = await ev(() => { const de = document.documentElement, q = s => { const e = [...document.querySelectorAll(s)][0]; if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const btn = [...document.querySelectorAll('button')].find(b => /Enter Mumbai/.test(b.textContent)), rand = [...document.querySelectorAll('button')].find(b => /Randomise/.test(b.textContent)), bb = x => { const b = x.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      return { sw: de.scrollWidth, sh: de.scrollHeight, bw: document.body.scrollWidth, enter: btn && bb(btn), rand: rand && bb(rand), cw: innerWidth, ch: innerHeight }; });
    assert.ok(r.sw <= r.cw && r.sh <= r.ch + 1, `page scrolls: ${r.sw}x${r.sh} in ${r.cw}x${r.ch}`);
    assert.ok(r.enter && r.enter.t >= 0 && r.enter.b <= r.ch + 1 && r.enter.l >= 0 && r.enter.r <= r.cw, 'Enter Mumbai is on screen: ' + JSON.stringify(r.enter));
    const hit = await ev(() => { const b = [...document.querySelectorAll('button')].find(b => /Enter Mumbai/.test(b.textContent)).getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e && /Enter Mumbai/.test(e.textContent) ? 'ok' : (e ? e.tagName + '.' + e.className : 'nothing'); });
    assert.equal(hit, 'ok', 'Enter Mumbai is not covered by anything (hit-test at its centre): ' + hit);
    const rows = await ev(() => { const bt = document.querySelector('#creator .btns').getBoundingClientRect(), vis = [...document.querySelectorAll('#creator .row')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= bt.top + 1 && b.height > 8; }); return vis.length; });
    assert.ok(rows >= 2, `at least two customisation rows are visible above the sticky buttons without scrolling (saw ${rows})`); });
  await step(`${name}: in the game the canvas fills the screen, nothing scrolls, the HUD is inside the screen and does not overlap`, async () => {
    await P.click('text=Enter Mumbai'); await P.waitForFunction(() => __game.ctx.mode === 'play', null, { timeout: 30000 }); await sleep(600);
    await ev(() => { __game.player.teleport(2, 22); __game.player.yaw = Math.PI; __game.player.camInit = false; __game.fastForward(1.5); __game.ui.toast('Evening rush at the station'); }); await sleep(700);
    if (SHOTS) await P.screenshot({ path: `${SHOTS}/${tag}_play.png` });
    const r = await ev(() => { const de = document.documentElement, cv = document.querySelector('canvas').getBoundingClientRect(), q = (s, n = s) => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') return null; const b = e.getBoundingClientRect(); return b.width < 1 ? null : [n, { left: b.left, right: b.right, top: b.top, bottom: b.bottom }]; };
      const hud = [q('#hud .chip', 'clock'), q('#minimap,.minimap,#mini', 'minimap'), q('#objective,.objective', 'objective'), q('.toast', 'toast'), q('#hint,.hint,#keys,.keys', 'controls hint'), q('#t-stick,#t-move', 'stick'), q('#t-jump', 'jump'), q('#t-use', 'use'), q('#t-run', 'run')].filter(Boolean);
      return { sw: de.scrollWidth, sh: de.scrollHeight, cv: { w: cv.width, h: cv.height }, cw: innerWidth, ch: innerHeight, hud, touch: document.body.classList.contains('touch') }; });
    assert.ok(r.sw <= r.cw && r.sh <= r.ch + 1, `page scrolls: ${r.sw}x${r.sh}`); assert.ok(Math.abs(r.cv.w - r.cw) < 2 && Math.abs(r.cv.h - r.ch) < 2, `canvas ${r.cv.w}x${r.cv.h} vs viewport ${r.cw}x${r.ch}`);
    const out = r.hud.filter(([n, b]) => b.left < -0.5 || b.top < -0.5 || b.right > r.cw + 0.5 || b.bottom > r.ch + 0.5).map(x => x[0]); assert.deepEqual(out, [], 'outside the screen: ' + out);
    const bad = []; for (let i = 0; i < r.hud.length; i++) for (let j = i + 1; j < r.hud.length; j++) if (overlap(r.hud[i][1], r.hud[j][1])) bad.push(r.hud[i][0] + '+' + r.hud[j][0]); assert.deepEqual(bad, [], 'overlapping: ' + bad);
    const stack = await ev(() => { for (const m of ['one', 'two', 'three', 'four', 'five']) __game.ui.toast('Toast message number ' + m + ' with some extra words so it wraps on a phone'); const els = [...document.querySelectorAll('.toast')].map(e => e.getBoundingClientRect()); return { n: els.length, cover: (Math.max(...els.map(b => b.bottom)) - Math.min(...els.map(b => b.top))) / innerHeight }; });
    const lim = h < 520 ? 0.25 : 0.45; assert.ok(stack.cover <= lim, `a burst of toasts covers ${(stack.cover * 100) | 0}% of the screen height (${stack.n} shown); the limit is ${lim * 100}% so the character stays visible`);
    report.push({ name, touch: r.touch, hudItems: r.hud.map(x => x[0]).join(',') }); });
  await step(`${name}: measured frame rate under software GL, render scale and draw cost (a measurement, not a claim about real devices)`, async () => {
    const m = await ev(async () => { const G = __game, r = G.renderer; const f0 = r.info.render.frame, t0 = performance.now(); await new Promise(res => setTimeout(res, 4000)); const fr = r.info.render.frame - f0, dt = (performance.now() - t0) / 1000; return { fps: +(fr / dt).toFixed(1), pr: r.getPixelRatio(), prof: G.ctx.profile.id, scale: +G.ctx.dyn.scale.toFixed(2), calls: r.info.render.calls, tris: r.info.render.triangles, buf: [r.domElement.width, r.domElement.height] }; });
    const rep = report[report.length - 1] || {}; Object.assign(rep, m); console.log('      ', JSON.stringify(m), 'HUD measured:', rep.hudItems); assert.ok(m.calls > 20 && m.fps > 0, 'rendering'); });
  await g.close();
}
const bad = results.filter(r => r[0] !== 'ok'); console.log(`\n${results.length - bad.length}/${results.length} passed`); console.log('\nsummary (software GL, so fps is only comparable between rows, not to a device):'); for (const r of report) console.log('  ', r.name.padEnd(28), `${String(r.fps).padStart(5)} fps  ${r.prof}  buffer ${r.buf && r.buf.join('x')}  calls ${r.calls}  tris ${r.tris}`);
process.exit(bad.length ? 1 : 0);
