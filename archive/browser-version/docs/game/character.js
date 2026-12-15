import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { paint, makeCanvas, canvasTexture, clamp, lerp } from './util.js';

/* ---------- Customisation options ---------- */
export const OPT = {
  skin: ['#f3d2b3', '#e6b88f', '#cf9a6b', '#b07a4c', '#8a5a36', '#5e3b24'],
  hairColor: ['#15110e', '#3b2a1d', '#6a4a2e', '#8d8d8d', '#dcdcdc', '#7a2b1c'],
  palette: ['#f4efe6', '#1f2a44', '#b3261e', '#e0a100', '#2e7d5b', '#3f6fb5', '#7b4a8c', '#d96b2b', '#2b2b2b', '#e8a0b4', '#8aa6a3', '#6b4423'],
  hairStyle: ['Bald', 'Short', 'Side part', 'Long', 'Bun', 'Ponytail', 'Curly', 'Topi'],
  facial: ['None', 'Stubble', 'Moustache', 'Big moustache', 'Beard'],
  top: ['T-shirt', 'Checked shirt', 'Kurta', 'Shirt', 'Saree', 'Hoodie'],
  bottom: ['Jeans', 'Trousers', 'Shorts', 'Pyjama', 'Skirt'],
  shoes: ['Sneakers', 'Chappals', 'Formal', 'Barefoot'],
  acc: ['None', 'Glasses', 'Cap', 'Backpack', 'Umbrella', 'Scarf'],
  body: ['Slim', 'Average', 'Broad'],
  age: ['Young', 'Adult', 'Elder'],
};
/** Options that cost rupees to unlock at the clothing store (index -> price). Everything else starts unlocked. */
export const LOCKED = {
  'top:2': 150,        // Kurta
  'top:4': 150,        // Saree
  'acc:2': 80,         // Cap
  'acc:4': 120,        // Umbrella
  'hairStyle:7': 60,   // Topi
  'topColor:3': 40, 'topColor:7': 40,
};

export const ARCHETYPES = [
  { id: 'student_m', name: 'Aarav', role: 'College student', look: { skin: 2, hairStyle: 2, hairColor: 0, facial: 0, top: 0, topColor: 5, bottom: 0, bottomColor: 1, shoes: 0, acc: 3, body: 0, age: 0 } },
  { id: 'student_f', name: 'Ira', role: 'College student', look: { skin: 1, hairStyle: 5, hairColor: 1, facial: 0, top: 3, topColor: 9, bottom: 0, bottomColor: 1, shoes: 0, acc: 1, body: 0, age: 0 } },
  { id: 'pro', name: 'Kabir', role: 'Office-goer', look: { skin: 3, hairStyle: 2, hairColor: 0, facial: 1, top: 3, topColor: 0, bottom: 1, bottomColor: 8, shoes: 2, acc: 1, body: 1, age: 1 } },
  { id: 'uncle', name: 'Prakash Kaka', role: 'Mumbai uncle', look: { skin: 3, hairStyle: 1, hairColor: 3, facial: 3, top: 1, topColor: 7, bottom: 1, bottomColor: 11, shoes: 1, acc: 4, body: 2, age: 2 } },
  { id: 'grandma', name: 'Aaji', role: 'Grandmother', look: { skin: 3, hairStyle: 4, hairColor: 4, facial: 0, top: 4, topColor: 2, bottom: 4, bottomColor: 2, shoes: 1, acc: 1, body: 1, age: 2 } },
];
/** Rows shown in the creator, in order. */
export const ROWS = [
  ['skin', 'Skin tone', 'swatch'], ['hairStyle', 'Hair', 'list'], ['hairColor', 'Hair colour', 'swatch'], ['facial', 'Facial hair', 'list'],
  ['top', 'Top', 'list'], ['topColor', 'Top colour', 'swatch'], ['bottom', 'Bottom', 'list'], ['bottomColor', 'Bottom colour', 'swatch'],
  ['shoes', 'Footwear', 'list'], ['acc', 'Accessory', 'list'], ['body', 'Build', 'list'], ['age', 'Age', 'list'],
];
export const COUNTS = { skin: 6, hairStyle: 8, hairColor: 6, facial: 5, top: 6, topColor: 12, bottom: 5, bottomColor: 12, shoes: 4, acc: 6, body: 3, age: 3 };

export function randomLook(rng, over = {}) {
  const l = { skin: rng.int(0, 5), hairStyle: rng.pick([1, 1, 2, 3, 4, 5, 6]), hairColor: rng.pick([0, 0, 0, 1, 1, 2, 3]), facial: rng.pick([0, 0, 0, 1, 2, 4]),
    top: rng.pick([0, 0, 1, 2, 3, 3, 5]), topColor: rng.int(0, 11), bottom: rng.pick([0, 1, 1, 2, 3]), bottomColor: rng.pick([1, 8, 11, 5, 0, 4]),
    shoes: rng.pick([0, 1, 1, 2]), acc: rng.pick([0, 0, 0, 1, 3]), body: rng.int(0, 2), age: rng.pick([0, 1, 1, 2]) };
  return Object.assign(l, over);
}

/* ---------- Geometry helpers ---------- */
const C = hex => new THREE.Color(hex);
/* Tessellation scale for the humanoid being built: 1 for the player and the creator preview, lower for NPCs, which are seen at street distance (see buildHumanoid). */
let LOD = 1; const sg = n => Math.max(5, Math.round(n * LOD));
function geo(g, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
  g.applyMatrix4(m); return paint(g, color);
}
const sphere = (r, color, o) => geo(new THREE.SphereGeometry(r, sg(14), sg(10)), color, o);
const cyl = (rt, rb, h, color, o, seg = 12) => geo(new THREE.CylinderGeometry(rt, rb, h, sg(seg)), color, o);
const box = (w, h, d, color, o) => geo(new THREE.BoxGeometry(w, h, d), color, o);
const merge = list => mergeGeometries(list.map(g => g.index ? g : g.toNonIndexed()), false);

let plaidTex = null;
function plaid() {
  if (plaidTex) return plaidTex;
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(70,70,90,0.55)'; for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 5, 64); g.fillRect(0, i, 64, 5); }
  g.fillStyle = 'rgba(160,160,190,0.7)'; for (let i = 8; i < 64; i += 16) { g.fillRect(i, 0, 2, 64); g.fillRect(0, i, 64, 2); }
  plaidTex = canvasTexture(c); plaidTex.repeat.set(3, 3); return plaidTex;
}
const matPlain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
let matPlaid = null;
const getPlaid = () => matPlaid || (matPlaid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, map: plaid() }));

/* ---------- Humanoid ---------- */
export function buildHumanoid(look, detail = 1) {
  const prev = LOD; LOD = detail; try { return buildHumanoidInner(look); } finally { LOD = prev; }
}
function buildHumanoidInner(look) {
  const skin = C(OPT.skin[look.skin]), hair = C(OPT.hairColor[look.hairColor]);
  const topC = C(OPT.palette[look.topColor]), botC = C(OPT.palette[look.bottomColor]);
  const accC = C(OPT.palette[(look.topColor + 5) % 12]);
  const gx = [0.9, 1.0, 1.2][look.body], elder = look.age === 2, young = look.age === 0;
  const H = young ? 1.0 : elder ? 0.95 : 1.03;
  const topName = OPT.top[look.top], botName = OPT.bottom[look.bottom];
  const longSleeve = ['Kurta', 'Shirt', 'Hoodie'].includes(topName);
  const patterned = topName === 'Checked shirt';

  /* torso (shirt + pelvis) */
  const tors = [];
  tors.push(cyl(0.19 * gx, 0.165 * gx, 0.6, topC, { p: [0, 1.16, 0] }, 14));
  if (look.body === 2) tors.push(sphere(0.2, topC, { p: [0, 1.0, 0.07], s: [1.05, 0.9, 0.9] }));         // belly
  tors.push(sphere(0.062, topC, { p: [-0.2 * gx, 1.43, 0] }), sphere(0.062, topC, { p: [0.2 * gx, 1.43, 0] }));
  tors.push(cyl(0.05, 0.055, 0.1, skin, { p: [0, 1.52, 0] }));
  if (topName === 'Kurta') tors.push(cyl(0.18 * gx, 0.24 * gx, 0.42, topC, { p: [0, 0.76, 0] }, 14));
  if (topName === 'Saree') {
    tors.push(cyl(0.2 * gx, 0.34 * gx, 0.66, topC, { p: [0, 0.6, 0] }, 16));
    tors.push(cyl(0.17 * gx, 0.2 * gx, 0.05, accC, { p: [0, 0.95, 0] }, 16));
    tors.push(box(0.1, 0.55, 0.38 * gx, accC, { p: [-0.12 * gx, 1.15, 0], r: [0, 0, 0.15] }));           // pallu over shoulder
  }
  if (topName === 'Hoodie') tors.push(cyl(0.12, 0.16, 0.08, topC, { p: [0, 1.5, -0.07] }));
  if (botName !== 'Skirt' && topName !== 'Saree') tors.push(sphere(0.17 * gx, botC, { p: [0, 0.88, 0], s: [1.05, 0.7, 0.85] }));
  if (botName === 'Skirt') tors.push(cyl(0.19 * gx, 0.3 * gx, 0.48, botC, { p: [0, 0.68, 0] }, 16));
  if (look.acc === 3) { tors.push(box(0.3 * gx, 0.38, 0.14, accC, { p: [0, 1.2, -0.2] }), box(0.26 * gx, 0.14, 0.05, accC.clone().multiplyScalar(0.7), { p: [0, 1.12, -0.29] })); }
  const torsoGeo = merge(tors);

  /* head */
  const hd = [];
  const hy = 0.14;
  hd.push(sphere(0.125, skin, { p: [0, hy, 0], s: [1, 1.1, 1.02] }));
  hd.push(sphere(0.028, skin, { p: [0, hy - 0.01, 0.125] }));                                           // nose
  hd.push(sphere(0.02, '#f2efe8', { p: [-0.045, hy + 0.018, 0.113], s: [1.15, 0.7, 0.5] }), sphere(0.02, '#f2efe8', { p: [0.045, hy + 0.018, 0.113], s: [1.15, 0.7, 0.5] }));
  hd.push(sphere(0.0105, '#2a1a12', { p: [-0.045, hy + 0.018, 0.12], s: [1, 1, 0.5] }), sphere(0.0105, '#2a1a12', { p: [0.045, hy + 0.018, 0.12], s: [1, 1, 0.5] }));
  hd.push(box(0.05, 0.01, 0.01, hair.clone().multiplyScalar(0.8), { p: [-0.045, hy + 0.05, 0.121], r: [0, 0, 0.1] }), box(0.05, 0.01, 0.01, hair.clone().multiplyScalar(0.8), { p: [0.045, hy + 0.05, 0.121], r: [0, 0, -0.1] }));
  hd.push(box(0.045, 0.008, 0.01, '#7a2b2b', { p: [0, hy - 0.06, 0.122] }));                          // mouth
  hd.push(sphere(0.026, skin, { p: [-0.125, hy, 0], s: [0.5, 1, 0.8] }), sphere(0.026, skin, { p: [0.125, hy, 0], s: [0.5, 1, 0.8] }));
  const hs = OPT.hairStyle[look.hairStyle];
  const cap = (r = 0.136, ph = 0.58) => geo(new THREE.SphereGeometry(r, sg(18), sg(12), 0, Math.PI * 2, 0, Math.PI * ph), hair, { p: [0, hy + 0.015, -0.014], r: [-0.5, 0, 0], s: [1.01, 1.1, 1.06] });
  if (hs === 'Short' || hs === 'Side part' || hs === 'Topi') hd.push(cap(0.135, hs === 'Topi' ? 0.5 : 0.58));
  if (hs === 'Side part') hd.push(sphere(0.06, hair, { p: [0.07, hy + 0.12, 0.05], s: [1.1, 0.6, 1] }));
  if (hs === 'Long') { hd.push(cap(0.138, 0.62)); hd.push(cyl(0.115, 0.09, 0.38, hair, { p: [0, hy - 0.12, -0.07] })); }
  if (hs === 'Bun') { hd.push(cap(0.137, 0.6)); hd.push(sphere(0.07, hair, { p: [0, hy + 0.15, -0.09] })); }
  if (hs === 'Ponytail') { hd.push(cap(0.137, 0.62)); hd.push(sphere(0.045, hair, { p: [0, hy + 0.06, -0.15] })); hd.push(cyl(0.04, 0.02, 0.3, hair, { p: [0, hy - 0.08, -0.17], r: [0.25, 0, 0] })); }
  if (hs === 'Curly') { hd.push(cap(0.14, 0.58)); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; hd.push(sphere(0.05, hair, { p: [Math.sin(a) * 0.115, hy + 0.1 + (i % 2) * 0.03, Math.cos(a) * 0.1 - 0.01] })); } }
  if (hs === 'Topi' || look.acc === 2) {
    const col = hs === 'Topi' ? C('#f5f1e6') : accC;
    hd.push(cyl(0.128, 0.138, 0.075, col, { p: [0, hy + 0.12, 0] }, 16));
    if (look.acc === 2 && hs !== 'Topi') hd.push(box(0.16, 0.012, 0.11, col, { p: [0, hy + 0.09, 0.13] }));
  }
  const fn = OPT.facial[look.facial], dark = hair.clone().lerp(C('#111111'), 0.25);
  if (fn === 'Stubble') hd.push(geo(new THREE.SphereGeometry(0.127, sg(14), sg(8), 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.35), skin.clone().multiplyScalar(0.72), { p: [0, hy, 0.004], s: [1, 1.1, 1.02] }));
  if (fn === 'Moustache') hd.push(box(0.09, 0.017, 0.02, dark, { p: [0, hy - 0.042, 0.127] }));
  if (fn === 'Big moustache') {
    hd.push(box(0.1, 0.024, 0.026, dark, { p: [0, hy - 0.04, 0.128] }));
    hd.push(box(0.06, 0.02, 0.022, dark, { p: [-0.075, hy - 0.03, 0.12], r: [0, 0.3, 0.45] }), box(0.06, 0.02, 0.022, dark, { p: [0.075, hy - 0.03, 0.12], r: [0, -0.3, -0.45] }));
  }
  if (fn === 'Beard') { hd.push(geo(new THREE.SphereGeometry(0.133, sg(14), sg(8), 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.4), dark, { p: [0, hy - 0.005, 0.006], s: [1.02, 1.12, 1.05] })); hd.push(box(0.09, 0.017, 0.02, dark, { p: [0, hy - 0.042, 0.13] })); }
  if (look.acc === 1) {
    const gl = '#232323';
    hd.push(geo(new THREE.TorusGeometry(0.037, 0.005, 6, 16), gl, { p: [-0.047, hy + 0.025, 0.135] }), geo(new THREE.TorusGeometry(0.037, 0.005, 6, 16), gl, { p: [0.047, hy + 0.025, 0.135] }), box(0.03, 0.005, 0.005, gl, { p: [0, hy + 0.03, 0.137] }));
  }
  if (look.acc === 5) hd.push(geo(new THREE.TorusGeometry(0.1, 0.038, 8, 16), accC, { p: [0, -0.02, 0], r: [Math.PI / 2, 0, 0] }));
  const headGeo = merge(hd);

  /* arms */
  const armSkin = longSleeve ? topC : skin;
  const mkArm = side => {
    const a = [];
    a.push(cyl(0.052 * gx, 0.046 * gx, 0.3, topName === 'Saree' || topName === 'T-shirt' || longSleeve ? topC : skin, { p: [0, -0.15, 0] }, 10));
    a.push(cyl(0.046, 0.038, 0.27, armSkin, { p: [0, -0.43, 0] }, 10));
    a.push(sphere(0.043, skin, { p: [0, -0.59, 0.01] }));
    return merge(a);
  };
  const armGeo = mkArm();

  /* legs */
  const longLeg = botName !== 'Shorts';
  const shoeName = OPT.shoes[look.shoes];
  const mkLeg = () => {
    const l = [];
    l.push(cyl(0.092 * gx, 0.072 * gx, 0.43, botName === 'Skirt' ? skin : botC, { p: [0, -0.21, 0] }, 10));
    l.push(cyl(0.07 * gx, 0.055, 0.42, (longLeg && botName !== 'Skirt') ? botC : skin, { p: [0, -0.63, 0] }, 10));
    if (shoeName === 'Barefoot') l.push(box(0.1, 0.06, 0.24, skin, { p: [0, -0.8, 0.05] }));
    else if (shoeName === 'Chappals') { l.push(box(0.1, 0.03, 0.25, '#5b3a22', { p: [0, -0.815, 0.05] })); l.push(box(0.1, 0.05, 0.1, skin, { p: [0, -0.78, 0.07] })); }
    else if (shoeName === 'Formal') l.push(box(0.1, 0.07, 0.27, '#171512', { p: [0, -0.795, 0.06] }));
    else { l.push(box(0.105, 0.07, 0.27, accC.clone().lerp(C('#ffffff'), 0.5), { p: [0, -0.795, 0.06] })); l.push(box(0.11, 0.02, 0.28, '#f4f4f4', { p: [0, -0.825, 0.06] })); }
    return merge(l);
  };
  const legGeo = mkLeg();

  /* assemble: body (bob/sit) -> pelvis (legs) + spine (lean) -> torso, neck/head, arms */
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const LEG = 1.08;                                                             // legs are 8% longer than authored: with the smaller head this gives realistic proportions (head about 1/6.5 of height)
  const hip = new THREE.Group(); hip.position.y = 0.86 * LEG; body.add(hip);     // pelvis: legs hang from here
  const spine = new THREE.Group(); spine.position.y = 0.86; body.add(spine);    // upper body: leans / stoops
  const mat = patterned ? getPlaid() : matPlain;
  const mk = (g, m) => { const me = new THREE.Mesh(g, m); me.castShadow = true; return me; };
  const torso = mk(torsoGeo, mat); torso.position.y = -0.86; spine.add(torso);   // torso geometry authored at absolute heights
  const head = mk(headGeo, matPlain); head.scale.setScalar(1.02); head.position.y = 0; const neck = new THREE.Group(); neck.position.y = 1.5 - 0.86; spine.add(neck); neck.add(head);
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.225 * gx, 1.42 - 0.86, 0); armR.position.set(0.225 * gx, 1.42 - 0.86, 0); spine.add(armL, armR);
  armL.add(mk(armGeo, mat)); armR.add(mk(armGeo.clone(), mat));
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.095 * gx, 0, 0); legR.position.set(0.095 * gx, 0, 0); hip.add(legL, legR);
  legL.add(mk(legGeo, matPlain)); legR.add(mk(legGeo.clone(), matPlain)); legL.scale.y = legR.scale.y = LEG;

  /* umbrella (open for rain, furled otherwise) */
  let umbOpen = null, umbShut = null;
  if (look.acc === 4) {
    const col = accC.clone().multiplyScalar(0.5);
    umbOpen = new THREE.Group();
    umbOpen.add(mk(merge([cyl(0.012, 0.012, 0.95, '#222', { p: [0, 0.3, 0] }, 6), geo(new THREE.ConeGeometry(0.62, 0.22, 14, 1, true), col, { p: [0, 0.82, 0] }), cyl(0.01, 0.01, 0.06, '#222', { p: [0, 0.96, 0] }, 6)]), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })));
    umbShut = new THREE.Group();
    umbShut.add(mk(merge([cyl(0.012, 0.012, 0.7, '#222', { p: [0, 0.1, 0.0] }, 6), cyl(0.045, 0.01, 0.55, col, { p: [0, 0.2, 0] }, 8)]), matPlain));
    umbOpen.position.set(0, -0.55, 0.12); umbShut.position.set(0, -0.58, 0.04); umbShut.rotation.x = -1.2; umbOpen.visible = false;
    armR.add(umbOpen, umbShut);
  }
  root.userData = { H };
  const h = { root, body, hip, spine, torso, neck, head, armL, armR, legL, legR, umbOpen, umbShut, look, H, phase: Math.random() * 6, hold: null, sit: 0, stoop: elder ? 0.16 : 0 };
  root.scale.setScalar(H);
  return h;
}

/** Procedural animation. state: idle|walk|run|jump|fall|interact|sit|drive|work|sip|hammer|throw|bat|wave|point|cheer */
export function animate(h, dt, state, speed, t = performance.now() / 1000, raining = false) {
  const k = clamp(speed / 8, 0, 1);
  const set = (limb, x = 0, z = 0) => { limb.rotation.x = x; limb.rotation.z = z; };
  let bob = 0, lean = 0, sit = 0;
  const target = { aL: 0, aR: 0, lL: 0, lR: 0, aLz: 0.06, aRz: -0.06 };
  const umb = !!h.umbOpen;
  if (state === 'walk' || state === 'run') {
    h.phase += dt * (3.4 + speed * 1.55);
    const A = lerp(0.45, 1.0, k), s = Math.sin(h.phase);
    target.lL = -s * A; target.lR = s * A; target.aL = s * A * 0.85; target.aR = -s * A * 0.85;
    bob = Math.abs(Math.cos(h.phase)) * lerp(0.025, 0.07, k); lean = lerp(0.03, 0.2, k);
  } else if (state === 'jump') { target.lL = -0.9; target.lR = 0.35; target.aL = -2.2; target.aR = -2.0; target.aLz = 0.5; target.aRz = -0.5; lean = 0.1; }
  else if (state === 'fall') { target.lL = -0.35; target.lR = 0.2; target.aL = -1.2; target.aR = -1.0; target.aLz = 0.7; target.aRz = -0.7; }
  else if (state === 'sit' || state === 'drive') { sit = 1; target.lL = target.lR = -1.5; target.aL = -1.1; target.aR = -1.1; if (state === 'drive') { target.aL = -1.35; target.aR = -1.35; } }
  else if (state === 'interact') { target.aR = -1.35 + Math.sin(t * 8) * 0.08; }
  else if (state === 'work') { target.aL = -0.9 + Math.sin(t * 3.1) * 0.35; target.aR = -0.9 + Math.sin(t * 3.1 + 1.8) * 0.35; lean = 0.12; }
  else if (state === 'sip') { const c = (Math.sin(t * 0.9) + 1) / 2; target.aR = -lerp(0.3, 2.0, c > 0.6 ? 1 : 0); }
  else if (state === 'hammer') { target.aR = -1.2 + Math.sin(t * 7) * 0.6; target.aL = -0.5; lean = 0.25; }
  else if (state === 'throw') { const c = t * 2 % 1; target.aR = c < 0.5 ? 0.9 : -2.6; }
  else if (state === 'bat') { const c = t * 1.3 % 1; target.aR = target.aL = c < 0.7 ? 0.5 : -1.6; }
  else if (state === 'wave') { target.aR = -2.7; target.aRz = -0.4 + Math.sin(t * 9) * 0.35; }
  else if (state === 'point') { target.aR = -1.55; target.aRz = -0.05; }
  else if (state === 'cheer') { target.aL = target.aR = -2.8; target.aLz = 0.35; target.aRz = -0.35; bob = Math.abs(Math.sin(t * 8)) * 0.05; }
  else { /* idle */
    const b = Math.sin(t * 1.7 + h.phase) * 0.02; target.aL = b; target.aR = -b; h.torso.scale.y = 1 + Math.sin(t * 1.7) * 0.006;
  }
  if (umb && state !== 'drive' && state !== 'sit') { target.aR = -0.55; }
  const f = 1 - Math.exp(-18 * dt);
  const lerpR = (limb, a, z) => { limb.rotation.x += (a - limb.rotation.x) * f; limb.rotation.z += (z - limb.rotation.z) * f; };
  lerpR(h.legL, target.lL, 0); lerpR(h.legR, target.lR, 0); lerpR(h.armL, target.aL, target.aLz); lerpR(h.armR, target.aR, target.aRz);
  h.sit += (sit - h.sit) * (1 - Math.exp(-14 * dt));
  h.body.position.y = -h.sit * 0.3 + bob;
  const leanT = lean + h.stoop;
  h.spine.rotation.x += (leanT - h.spine.rotation.x) * f;
  h.neck.rotation.x = -h.spine.rotation.x * 0.7;
  if (h.umbOpen) { h.umbOpen.visible = raining; h.umbShut.visible = !raining; }
}
