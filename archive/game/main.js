import * as THREE from 'three';
import { buildWorld, BOUNDS } from './world.js';
import { Weather } from './weather.js';
import { buildHumanoid, animate, randomLook, ARCHETYPES, LOCKED } from './character.js';
import { Input, Player } from './player.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { loadSave, writeSave, clearSave, freshState } from './save.js';
import { makeRng, clamp, dist2 } from './util.js';
import { initSystems } from './systems.js';
import { loadModels } from './models.js';
import { initTouch } from './touch.js';
import { PROFILES, ORDER, detectProfile, DynRes, pixelRatioFor, parseSetting } from './quality.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
const weather = new Weather(scene, renderer);
const W = buildWorld(scene, await loadModels());
const input = new Input(canvas), ui = new UI(), sound = new Sound();
const player = new Player(scene, W, camera, input);
ui.buildMapImage(W, BOUNDS, W.station);

/* ---------------- shared context ---------------- */
const ctx = {
  THREE, scene, camera, W, weather, player, input, ui, sound, renderer, state: null, mode: 'boot', t: 0, interact: [], bubbles: [], markers: [], systems: [],
  save() { if (ctx.state && ctx.mode !== 'menu') { ctx.state.pos = { x: player.pos.x, z: player.pos.z }; ctx.state.time = weather.time; writeSave(ctx.state); } },
  say(id, name, text, pos, ttl = 4) { ctx.bubbles.push({ id, name, text, pos, ttl }); },
  earn(n, why) { ctx.state.rupees += n; sound.coin(); ui.toast(`+₹${n}${why ? ' · ' + why : ''}`, 'good'); },
  spend(n) { if (ctx.state.rupees < n) { ui.toast('Not enough rupees.', 'bad'); sound.bad(); return false; } ctx.state.rupees -= n; sound.coin(); return true; },
  rng: makeRng(2024),
};
const heroLook = look => buildHumanoid(look);

/* ---------------- resize ---------------- */
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ---------------- start / creator ---------------- */
let previewSpin = 0;
function openStart() {
  ctx.mode = 'menu'; ui.show(false); input.enabled = false; weather.frozen = true; weather.time = 17.6; weather.rainTarget = 0.4;
  const saved = loadSave();
  const look = saved ? { ...saved.look } : { ...ARCHETYPES[0].look };
  let name = saved ? saved.name : '';
  const state = { look };
  player.mode = 'walk'; player.teleport(-4, -30); player.facing = 0; player.setHuman(heroLook(look));
  ui.openCreator({
    mode: 'start', look, name, unlocked: saved ? saved.unlocked : [], rupees: 0,
    onChange: l => { player.setHuman(heroLook(l)); },
    onName: n => { name = n; }, onSound: () => sound.click(), toast: m => ui.toast(m),
    onRandom: l => { Object.assign(l, randomLook(ctx.rng)); },
    onContinue: saved ? () => begin(saved) : null,
    onEnter: (l, n) => { sound.start(); begin(freshState({ ...l }, n)); },
  });
  if (saved) $continueHint(saved);
}
function $continueHint() { /* Continue button is rendered by the creator when a save exists */ }

async function begin(state) {
  sound.start(); sound.click();
  await ui.fadeTo(1, 350);
  ctx.state = state; ui.closeAll(); ui.show(true);
  player.setHuman(heroLook(state.look)); weather.frozen = false; weather.time = state.time ?? 17.95;
  const sp = state.pos || { x: 0, z: -29 };
  player.teleport(sp.x, sp.z); player.mode = 'walk'; player.yaw = state.pos ? Math.PI : 0; player.facing = 0; player.pitch = 0.25; ctx.mode = 'play'; input.enabled = true;
  if (!state.pos) { player.yaw = Math.PI; player.facing = 0; }
  ctx.systems.forEach(s => s.onStart && s.onStart(ctx));
  await ui.fadeTo(0, 600);
  if (!state.seen.welcome) { state.seen.welcome = 1; ui.toast('Evening rush at the station. ' + (ctx.touch.on ? 'Move with the left thumb, drag the right side of the screen to look. Nothing is compulsory.' : 'Click the screen to look with the mouse (arrow keys work too). Nothing is compulsory.') + ''); }
  ctx.save();
}

/* ---------------- pause / phone ---------------- */
function openPause() {
  if (ctx.mode !== 'play') return; ctx.mode = 'paused'; input.enabled = false; if (document.pointerLockElement) document.exitPointerLock();
  const s = ui.modal(`<h2>Paused</h2><p class="small">Your game is saved automatically on this device only.</p><div class="menu">
    <button data-a="resume">Resume</button><button data-a="phone">Open phone / journal</button><button data-a="mute">${sound.muted ? 'Sound: off — turn on' : 'Sound: on — turn off'}</button>
    <button data-a="gfx">Graphics: ${ctx.setting === 'auto' ? 'Auto (' + ctx.profile.id + ')' : ctx.setting} — change</button>${ctx.touch.on && navigator.vibrate ? `<button data-a="haptic">Vibration: ${ctx.touch.haptics ? 'on — turn off' : 'off — turn on'}</button>` : ''}<button data-a="save">Save now</button><button data-a="menu">Main menu</button></div>`, 'pause');
  s.onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; sound.click();
    if (a === 'resume') resume(); if (a === 'phone') { ui.close('pause'); ctx.openPhone(); } if (a === 'mute') { sound.setMuted(!sound.muted); openPauseRefresh(); }
    if (a === 'gfx') { setQuality(nextSetting(ctx.setting), true); openPauseRefresh(); } if (a === 'haptic') { ctx.touch.hapticsOn(!ctx.touch.haptics); try { localStorage.setItem('cityofdata.haptics', ctx.touch.haptics ? '1' : '0'); } catch { } openPauseRefresh(); } if (a === 'save') { ctx.save(); ui.toast('Saved.', 'good'); } if (a === 'menu') { ctx.save(); location.reload(); } };
  ctx.save();
}
function openPauseRefresh() { ui.close('pause'); ctx.mode = 'play'; openPause(); }
function resume() { ui.closeAll(); ctx.mode = 'play'; input.enabled = true; }
ctx.resume = resume; ctx.openPause = openPause;
/* ---------------- graphics profiles ----------------
   Setting = what the player chose: auto | high | medium | low (saved; ?q= overrides it, which the tests use for repeatable pictures).
   Auto starts from the device guess (quality.js) and then adapts to the measured frame time: render scale first, a lower profile last.
   Only pixels and shadows change. Simulation, collisions and NPCs do not read the profile. */
const coarse = matchMedia('(pointer: coarse)').matches;
const deviceGuess = () => detectProfile({ touch: coarse, dpr: devicePixelRatio, cores: navigator.hardwareConcurrency || 4, memoryGB: navigator.deviceMemory || 4, width: innerWidth, height: innerHeight });
let setting = parseSetting(new URLSearchParams(location.search).get('q') || localStorage.getItem('cityofdata.q'));
const dyn = new DynRes(PROFILES.high);
function applyProfile(id) {
  const p = PROFILES[id], sh = weather.sun.shadow, sc = sh.camera;
  ctx.profile = p; ctx.quality = id; dyn.set(p);
  weather.sun.castShadow = p.shadowHalf > 0;
  for (const m of W.detailMeshes || []) { m.visible = p.detail > 0; m.castShadow = p.detail > 1; }
  if (p.shadowHalf > 0) { sc.left = sc.bottom = -p.shadowHalf; sc.right = sc.top = p.shadowHalf; sc.updateProjectionMatrix(); if (sh.mapSize.x !== p.shadowMap) { sh.mapSize.set(p.shadowMap, p.shadowMap); if (sh.map) { sh.map.dispose(); sh.map = null; } } }
  applyRes();
}
function applyRes() { renderer.setPixelRatio(pixelRatioFor(ctx.profile, devicePixelRatio, ctx.setting === 'auto' ? dyn.scale : 1)); resize(); }
function setQuality(s, silent) { ctx.setting = setting = parseSetting(s); try { localStorage.setItem('cityofdata.q', setting); } catch { } applyProfile(setting === 'auto' ? deviceGuess() : setting); if (!silent) ui.toast('Graphics: ' + (setting === 'auto' ? 'Auto (' + ctx.profile.id + ')' : setting)); }
ctx.setQuality = setQuality; ctx.setting = setting; ctx.dyn = dyn; setQuality(setting, true);
const nextSetting = s => ({ auto: 'high', high: 'medium', medium: 'low', low: 'auto' }[s]);
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && ctx.mode === 'play' && !ctx.suppressPause) setTimeout(() => { if (ctx.mode === 'play' && !document.pointerLockElement && ctx.lockWasOn) openPause(); }, 30); ctx.lockWasOn = !!document.pointerLockElement; });
addEventListener('keydown', e => {
  if (e.code === 'Escape') { if (ctx.mode === 'play') openPause(); else if (ctx.mode === 'paused' || ctx.mode === 'phone' || ctx.mode === 'ui') resume(); else if (ctx.mode === 'wardrobe') ctx.closeWardrobe && ctx.closeWardrobe(); }
  if (e.code === 'KeyP' && (ctx.mode === 'play' || ctx.mode === 'phone')) { if (ctx.mode === 'phone') resume(); else ctx.openPhone(); }
});

/* ---------------- interaction ---------------- */
const nowActive = { cur: null };
function pickInteract() {
  let best = null, bs = 1e9; const px = player.pos.x, pz = player.pos.z;
  for (const it of ctx.interact) { const d = Math.hypot(it.x - px, it.z - pz); if (d > (it.r || 2.4)) continue; if (it.y !== undefined && Math.abs(it.y - player.pos.y) > 3) continue; const s = d - (it.prio || 0); if (s < bs) { bs = s; best = it; } }
  nowActive.cur = best; ctx.best = best;
  ui.prompt(best ? `<kbd>E</kbd> ${best.label}` : null);
  if (best && input.hit('KeyE') && !player.lock) { sound.click(); best.act(ctx); }
}

/* ---------------- bubbles to screen ---------------- */
const tmpV = new THREE.Vector3();
function projectBubbles(dt) {
  const items = [];
  ctx.bubbles = ctx.bubbles.filter(b => (b.ttl -= dt) > 0);
  for (const b of ctx.bubbles) { const p = typeof b.pos === 'function' ? b.pos() : b.pos; tmpV.set(p.x, p.y, p.z).project(camera); if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.1 || Math.abs(tmpV.y) > 1.1) continue; const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d > 24) continue; items.push({ id: b.id, name: b.name, text: b.text, sx: (tmpV.x * 0.5 + 0.5) * innerWidth, sy: (-tmpV.y * 0.5 + 0.5) * innerHeight }); }
  ui.setBubbles(items);
}

function stepWorld(sdt) {
  const raining = weather.rain > 0.2;
  player.update(sdt, ctx.t, raining);
  W.station.update(sdt);
  for (const s of ctx.systems) s.update(ctx, sdt);
  weather.update(sdt, player.pos);
  W.update(sdt, weather.env);
}
/** Test hook: advance the simulation without rendering (headless CI is slow; real play is 60 fps). */
function fastForward(sec, step = 0.1) { for (let t = 0; t < sec; t += step) { ctx.t += step; ctx.interact.length = 0; ctx.markers.length = 0; stepWorld(step); input.endFrame(); } }

/* ---------------- main loop ---------------- */
const wxWord = r => r < 0.08 ? 'Dry' : r < 0.3 ? 'Drizzle' : r < 0.65 ? 'Rain' : 'Downpour';
let last = performance.now(), autosave = 0, frames = 0, slow = 0, probe = 0;
Object.assign(window, { __game: { THREE, scene, camera, W, weather, renderer, ctx, player, ui, sound, input, begin, openStart, freshState, ARCHETYPES, fastForward } });
function frame(now) {
  const rawMs = now - last; let dt = Math.min(0.05, rawMs / 1000); last = now; frames++;
  const sdt = ctx.mode === 'paused' || ctx.mode === 'phone' || ctx.mode === 'ui' ? 0 : dt; // world pauses while a menu is open
  ctx.t += sdt;
  if (ctx.mode === 'menu') {
    previewSpin += dt; const h = player.human; if (h) { h.root.rotation.y = Math.sin(previewSpin * 0.6) * 0.5; animate(h, dt, 'idle', 0, previewSpin); }
    // full-body portrait framing. The creator covers part of the screen (a 370 px panel on the left, or on phones a sheet over the bottom 56%), so the camera backs off until the
    // character fills ~80% of what is left visible, and aims so they sit in the middle of that free area.
    const aspect = innerWidth / innerHeight, MFOV = 38, tanH = Math.tan(MFOV * Math.PI / 360), wide = innerWidth > 760, sheet = wide ? 0 : 0.56;
    const MD = Math.max(3.8, 2.1 / (0.8 * (1 - sheet)) / (2 * tanH)), shift = wide ? (370 / innerWidth) * tanH * aspect * MD : 0;
    camera.position.set(-4, 1.25, -30 + MD); camera.lookAt(-4 - shift, 1.0 - sheet * tanH * MD, -30); camera.fov = MFOV; camera.aspect = aspect; camera.updateProjectionMatrix(); ctx.menuCam = true;
    weather.update(dt, new THREE.Vector3(-4, 0, -29)); W.update(dt, weather.env); W.station.update(dt); ctx.systems.forEach(s => s.menu && s.menu(ctx, dt));
  } else {
    if (ctx.menuCam) { ctx.menuCam = false; camera.fov = player.fov = 58; camera.updateProjectionMatrix(); }
    ctx.interact.length = 0; ctx.markers.length = 0;
    if (sdt > 0) stepWorld(sdt);
    ctx.touch.update();
    if (ctx.mode === 'play') pickInteract();
    if (ctx.mode === 'wardrobe') { const p = player.pos, off = innerWidth > 760 ? 0.9 : 0; player.facing = Math.PI; camera.position.set(p.x + 0.5, p.y + 1.45, p.z - 3.4); camera.lookAt(p.x + off, p.y + 1.25, p.z); }
    ui.stats(ctx.timeLabel ? ctx.timeLabel() : weather.hourStr(), wxWord(weather.rain), ctx.state.rupees);
    ui.drawMini(player.pos, player.yaw, ctx.markers, true);
    projectBubbles(sdt);
    const ns = W.station.nearestTrainSpeed(player.pos.x, player.pos.z);
    sound.update(weather.rain, clamp(1 - Math.abs(player.pos.z - 40) / 60, 0, 1) * 0.7 + clamp(1 - Math.abs(player.pos.z + 14) / 30, 0, 1) * 0.7, clamp(1 - ns.dist / 70, 0, 1) * clamp(ns.speed / 10, 0, 1));
    if (ctx.setting === 'auto' && ctx.mode === 'play') {
      const before = dyn.scale; dyn.update(rawMs);
      if (dyn.dropProfile) { const i = ORDER.indexOf(ctx.profile.id); if (i < ORDER.length - 1) { applyProfile(ORDER[i + 1]); ui.toast('Graphics lowered to ' + ctx.profile.id + ' for smoother play. Change it in Pause.'); } }
      else if (dyn.scale !== before) applyRes();
    }
    autosave += dt; if (autosave > 15) { autosave = 0; ctx.save(); }
  }
  input.endFrame();
  renderer.render(scene, camera);
}
player.listeners.push((ev, a) => { if (ev === 'step') { sound.step(a); if (weather.wet > 0.5 && Math.random() < 0.25) sound.splash(); } if (ev === 'jump') sound.tone(300, 0.12, 'sine', 0.05, 200); if (ev === 'land') sound.burst(0.1, 200, 0.12, 'lowpass'); });
weather.listeners.push(ev => { if (ev === 'thunder') sound.thunder(); });
addEventListener('beforeunload', () => ctx.save());
addEventListener('pointerdown', () => { if (ctx.mode !== 'menu') sound.start(); }, { once: false });

initSystems(ctx);
initTouch(ctx); ctx.touch.hapticsOn(localStorage.getItem('cityofdata.haptics') !== '0');
openStart();
renderer.setAnimationLoop(frame);
