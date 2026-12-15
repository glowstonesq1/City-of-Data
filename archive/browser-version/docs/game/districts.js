/* Two new districts that extend the Ranade Nagar slice (see D-14):
   Girni Wada  – east, along Market Rd and a new Mill Rd: brick mills, a data co-op, a bus depot, a rail halt.
   Sagar Kinara – south, Ranade Rd runs on to a seafront: fish market, promenade, jetty, lighthouse, tall flats.
   Called from world.js before plots are built, so everything here merges into the same batched geometry. */
import * as THREE from 'three';
import { makeRng, paint, lerp, makeCanvas, canvasTexture } from './util.js';
import { instanceModel } from './models.js';

export const DISTRICTS = {
  ranade: { id: 'ranade', name: 'Ranade Nagar', x0: -127, x1: 127, z0: -97, z1: 148 },
  girni: { id: 'girni', name: 'Girni Wada', x0: 127, x1: 330, z0: -62, z1: 148 },
  kinara: { id: 'kinara', name: 'Sagar Kinara', x0: -127, x1: 330, z0: 148, z1: 330 },
};
export function districtAt(x, z) { if (z >= 148) return DISTRICTS.kinara; if (x >= 127) return DISTRICTS.girni; return DISTRICTS.ranade; }

const TINT_CHAWL = ['#f4b942', '#e07a5f', '#81b29a', '#f2cc8f', '#d4a5a5', '#a8c5da', '#c9ada7', '#e9c46a', '#9bc1bc', '#e5989b'];
const TINT_APT = ['#e6e1d8', '#cfd8dc', '#d7ccc8', '#c5cae9', '#ffe0b2', '#dfe7d2'];
const AWN = ['#c0392b', '#2e7d5b', '#e0a100', '#1f5fa8', '#7b4a8c'];

export function buildDistricts(W) {
  const { bx, cy, sp, planeXZ, place, boxG } = W.helpers, X = W.helpers.extra, M = W.mats, B = W.B, G = W.G, r = makeRng(31337), T = W.T;
  const add = W.addCollider, plots = W.plots, signQuad = W.signQuad;
  const white = 0xf2efe6, yel = 0xf2c200, stripe = (x, z, w, d, col = white) => bx(M.marking, x, 0.04, z, w, 0.02, d, col);
  const walkCollider = (x0, x1, z0, z1, y1, tag) => { const c = add(x0, x1, z0, z1, 0, y1, tag); c.walk = true; return c; };
  const pavingW = (x0, x1, z0, z1, y = 0.045) => planeXZ(M.paving, x0, x1, z0, z1, y, 3);
  W.anchors.districts = DISTRICTS;

  /* ============ ground ============ */
  planeXZ(M.ground, 140, 340, -110, 340, -0.02, 16);
  planeXZ(M.ground, -140, 140, 160, 340, -0.02, 16);

  /* ============ roads (extending the three originals + Mill Rd + the promenade) ============ */
  planeXZ(M.asphalt, 128, 221, -20, -8, 0.02, 10);           // Station Rd east
  planeXZ(M.asphalt, 128, 330, 34, 46, 0.025, 10);           // Market Rd east
  planeXZ(M.asphalt, 209, 221, -8, 148, 0.022, 10);          // Mill Rd
  planeXZ(M.asphalt, -6, 6, 148, 270, 0.02, 10);             // Ranade Rd south
  planeXZ(M.asphalt, -126, 130, 270, 282, 0.021, 10);        // promenade road
  W.roadRects.push([128, 221, -20, -8], [128, 330, 34, 46], [209, 221, -8, 148], [-6, 6, 148, 270], [-126, 130, 270, 282]);
  for (let x = 128; x < 209; x += 6) stripe(x, -14, 2.6, 0.14, yel);
  for (let x = 128; x < 328; x += 6) { if (x > 205 && x < 226) continue; stripe(x, 40, 2.6, 0.14, yel); }
  for (let z = -4; z < 146; z += 6) { if (z > 28 && z < 52) continue; stripe(215, z, 0.14, 2.6, yel); }
  for (let z = 150; z < 268; z += 6) stripe(0, z, 0.14, 2.6, yel);
  for (let x = -122; x < 128; x += 6) { if (Math.abs(x) < 8) continue; stripe(x, 276, 2.6, 0.14, yel); }
  // zebra crossings
  for (const zc of [196, 258]) for (let x = -5.5; x <= 5.5; x += 1.1) stripe(x, zc, 0.55, 3);
  for (const xc of [175]) for (let z = 34.8; z <= 45.4; z += 1.1) stripe(xc, z, 3, 0.55);
  for (const zc of [20, 62, 100]) for (let x = 209.6; x <= 220.4; x += 1.1) stripe(x, zc, 0.55, 3);
  // curbs
  for (const [x0, x1, z0, z1] of [[128, 221, -20.15, -19.85], [128, 209, -8.15, -7.85], [128, 330, 33.85, 34.15], [128, 330, 45.85, 46.15], [-126, 130, 269.85, 270.15], [-126, 130, 281.85, 282.15]]) bx(M.concrete, (x0 + x1) / 2, 0.06, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0, 0xcfc8b8);

  /* ============ footpaths and the walking graph ============ */
  const L = G.line, node = G.nodeAt, link = G.link, xz = (...p) => p;
  L([xz(126, -21.5), xz(150, -21.5), xz(175, -21.5), xz(200, -21.5), xz(222.5, -21.5)]);                       // Station Rd north footpath
  L([xz(126, -6.5), xz(150, -6.5), xz(175, -6.5), xz(200, -6.5), xz(207.5, -6.5)]);                            // south footpath
  L([xz(222.5, -21.5), xz(222.5, -6.5), xz(222.5, 14), xz(222.5, 32.5)]); L([xz(207.5, -6.5), xz(207.5, 14), xz(207.5, 32.5)]);
  L([xz(126, 32.5), xz(150, 32.5), xz(175, 32.5), xz(185, 32.5), xz(200, 32.5), xz(207.5, 32.5)]); L([xz(222.5, 32.5), xz(250, 32.5), xz(280, 32.5), xz(300, 32.5), xz(326, 32.5)]);
  L([xz(126, 47.5), xz(150, 47.5), xz(175, 47.5), xz(200, 47.5), xz(207.5, 47.5)]); L([xz(222.5, 47.5), xz(250, 47.5), xz(290, 47.5), xz(326, 47.5)]);
  const spineE = [[207.5, [-6.5, 14, 20, 32.5, 47.5, 62, 100, 125, 146]], [222.5, [-21.5, -6.5, 14, 20, 32.5, 47.5, 62, 100, 125, 146]]];
  for (const [x, zs] of spineE) for (let i = 0; i + 1 < zs.length; i++) { if (zs[i] === 32.5 && zs[i + 1] === 47.5) continue; link(node(x, zs[i]), node(x, zs[i + 1])); if (x === 207.5 || x === 222.5) { const w = 3; planeXZ(M.paving, x - w / 2, x + w / 2, zs[i], zs[i + 1], 0.045, 3); } }
  G.cross(xz(207.5, 32.5), xz(207.5, 47.5)); G.cross(xz(222.5, 32.5), xz(222.5, 47.5)); G.cross(xz(175, 32.5), xz(175, 47.5));
  G.cross(xz(207.5, 20), xz(222.5, 20)); G.cross(xz(207.5, 62), xz(222.5, 62)); G.cross(xz(207.5, 100), xz(222.5, 100));
  // forecourt of the Girni Road halt, then the platform itself
  L([xz(222.5, -21.5), xz(229, -24), xz(229, -30)], { nodraw: true }); L([xz(229, -30), xz(240, -30), xz(276, -30), xz(316, -30)], { nodraw: true });
  // side lanes through the blocks
  L([xz(150, 32.5), xz(150, 14.5), xz(175, 14.5), xz(200, 14.5), xz(207.5, 14.5)], { w: 3.4 }); L([xz(185, 32.5), xz(185, 14.5)], { w: 3 });
  L([xz(222.5, 14.5), xz(250, 14.5), xz(285, 14.5), xz(320, 14.5)], { w: 3.4 }); L([xz(250, 32.5), xz(250, 14.5)], { w: 3 }); L([xz(300, 32.5), xz(300, 14.5)], { w: 3 });
  L([xz(222.5, 100), xz(250, 100), xz(290, 100), xz(322, 100)], { w: 3.4 }); L([xz(222.5, 125), xz(250, 125), xz(290, 125), xz(322, 125)], { w: 3.4 }); L([xz(290, 47.5), xz(290, 100)], { w: 3 }); L([xz(250, 47.5), xz(250, 100)], { w: 3 });
  L([xz(207.5, 100), xz(180, 100), xz(150, 100), xz(135, 100)], { w: 3.4 }); L([xz(207.5, 125), xz(180, 125), xz(150, 125), xz(135, 125)], { w: 3.4 });
  // Ranade Rd south
  const RZ = [140, 148, 170, 175, 196, 220, 258, 270];
  L(RZ.map(z => xz(-7.5, z))); L(RZ.map(z => xz(7.5, z)));
  G.cross(xz(-7.5, 196), xz(7.5, 196)); G.cross(xz(-7.5, 258), xz(7.5, 258));
  // promenade: footpaths both sides of the road + the walk by the sea + jetty
  L([xz(-120, 268), xz(-90, 268), xz(-60, 268), xz(-30, 268), xz(-7.5, 268)]); L([xz(7.5, 268), xz(30, 268), xz(60, 268), xz(90, 268), xz(125, 268)]);
  L([xz(-7.5, 270), xz(-7.5, 268)], { nodraw: true }); L([xz(7.5, 270), xz(7.5, 268)], { nodraw: true });
  L([xz(-120, 284), xz(-90, 284), xz(-60, 284), xz(-30, 284), xz(-8, 284), xz(0, 284), xz(8, 284), xz(30, 284), xz(60, 284), xz(90, 284), xz(125, 284)], { w: 3 });
  L([xz(0, 284), xz(0, 296), xz(0, 310), xz(0, 322)], { nodraw: true });
  G.cross(xz(-60, 268), xz(-60, 284)); G.cross(xz(60, 268), xz(60, 284)); G.cross(xz(-30, 268), xz(-30, 284));
  L([xz(-60, 268), xz(-60, 240), xz(-60, 222)], { w: 3.4 }); L([xz(60, 268), xz(60, 222)], { w: 3.4 });
  // lane to the Kinara Road halt
  L([xz(7.5, 175), xz(26, 175), xz(40, 175), xz(70, 175), xz(105, 175)], { w: 3 });

  /* ============ small kit ============ */
  const palm = (x, z, s = 1) => {
    cy(M.flat, x, 3.2 * s, z, 0.1 * s, 0.2 * s, 6.4 * s, 0x6b5a3e, 6);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; B.add(M.foliage, paint(place(new THREE.BoxGeometry(3.2 * s, 0.05, 0.55 * s), x + Math.cos(a) * 1.3 * s, 6.3 * s, z + Math.sin(a) * 1.3 * s, -a, 0, -0.35), 0x3f7d3a)); }
    sp(M.flat, x, 6.2 * s, z, 0.22 * s, 0x5a4331); add(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 0, 4, 'tree'); W.trees.push({ x, z });
  };
  function row(x0, x1, z0, z1, front, style, o = {}) {
    let x = x0; const out = [];
    while (x < x1 - 5) {
      let w = r.range(o.wmin || 8.5, o.wmax || 13); if (x + w > x1 - 4) w = x1 - x;
      const p = { x0: x, x1: x + w, z0, z1, front, style, floors: r.int(o.fmin || 2, o.fmax || 3), shop: o.shop !== false && !!front, variant: r.int(0, 2), tint: r.pick(style === 'chawl' ? TINT_CHAWL : TINT_APT), awning: r.chance(0.55) ? r.pick(AWN) : null, tank: r.chance(0.5) };
      plots.push(p); out.push(p); x += w + (r.chance(o.gap || 0.12) ? 3.2 : 0.2);
    } return out;
  }
  function col(z0, z1, x0, x1, front, style, o = {}) {
    let z = z0; const out = [];
    while (z < z1 - 5) {
      let d = r.range(o.wmin || 8.5, o.wmax || 12); if (z + d > z1 - 4) d = z1 - z;
      const p = { x0, x1, z0: z, z1: z + d, front, style, floors: r.int(o.fmin || 2, o.fmax || 3), shop: o.shop !== false && !!front, variant: r.int(0, 2), tint: r.pick(style === 'chawl' ? TINT_CHAWL : TINT_APT), awning: r.chance(0.55) ? r.pick(AWN) : null, tank: r.chance(0.5) };
      plots.push(p); out.push(p); z += d + (r.chance(0.1) ? 3.2 : 0.2);
    } return out;
  }
  const explicit = (x0, x1, z0, z1, front, style, floors, sign, tint, extra = {}) => { const p = { x0, x1, z0, z1, front, style, floors, shop: true, variant: 1, tint, awning: extra.awning ?? null, sign, named: true, tank: false, ...extra }; plots.push(p); return p; };
  const label = (list, at, name, axis = 'x') => { let b = null, bd = 1e9; for (const p of list) { if (p.sign) continue; const c = axis === 'x' ? (p.x0 + p.x1) / 2 : (p.z0 + p.z1) / 2, d = Math.abs(c - at); if (d < bd) { bd = d; b = p; } } if (b) { b.sign = name; b.shop = true; b.named = true; } return b; };

  /* ============ GIRNI WADA ============ */
  const gN1 = row(132, 205, -4, 10, 'N', 'apt', { fmin: 3, fmax: 5 }), gN2 = row(132, 205, 19, 30, 'S', 'apt', { fmin: 2, fmax: 4 }), gN0 = row(132, 205, -37, -24, 'S', 'apt', { fmin: 3, fmax: 5 });
  const gS1 = row(132, 205, 50, 66, 'N', 'chawl', { fmin: 2, fmax: 4 }), gS2 = row(132, 205, 104, 118, 'S', 'apt', { fmin: 3, fmax: 6, shop: false }), gS3 = row(132, 205, 128, 146, null, 'apt', { fmin: 3, fmax: 6, shop: false });
  const eastHomes = col(68, 98, 188, 203, 'E', 'apt', { fmin: 3, fmax: 4 });
  label(gN1, 160, 'COPY CENTRE'); label(gN2, 170, 'BHEL & CHAAT'); label(gS1, 150, 'TEXTILE MART'); label(gN2, 140, 'KIRANA STORES'); label(gS1, 190, 'ELECTRICALS');
  W.anchors.millTerrace = explicit(188, 203, 70, 90, 'E', 'apt', 5, 'MILL TERRACE', '#e9d8b0', { awning: '#7b4a8c' });
  const data = explicit(228, 258, 8, 30, 'S', 'apt', 5, 'GIRNI DATA CO-OP', '#cfe3e8', { awning: '#2e7d5b' });
  const seth = explicit(226, 248, 76, 94, 'W', 'chawl', 3, 'SETH TRADING', '#c9ada7', { awning: '#b3261e' });
  const canteen = explicit(262, 282, 12, 30, 'S', 'chawl', 2, 'MILL CANTEEN', '#f2cc8f', { awning: '#e0a100' });
  const depot = explicit(228, 262, 50, 72, 'N', 'apt', 2, 'CITY BUS DEPOT', '#c5cae9', { awning: '#b3261e' });
  const hub = explicit(268, 300, 50, 74, 'N', 'apt', 2, 'LOGISTICS HUB', '#dfe7d2', { awning: '#1f5fa8' });
  explicit(304, 326, 50, 68, 'N', 'chawl', 3, 'TEXTILE MART', '#e5989b', { awning: '#2e7d5b' });
  W.anchors.data = data; W.anchors.seth = seth; W.anchors.depot = depot; W.anchors.canteen = canteen; W.anchors.logHub = hub;
  // brick mills with sawtooth roofs and chimneys, north of Market Rd
  const BRICK = 0x9a4a38;
  const prismG = (w, h, d) => { const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(w, h)]); const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(-w / 2, 0, -d / 2); return g; };
  function millBlock(x0, x1, z0, z1, h) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    bx(M.wall, cx, h / 2, cz, w, h, d, BRICK, 0, [6, 6]);
    for (let i = 0; i < Math.floor(w / 6); i++) B.add(M.flat, paint(place(prismG(6, 2.2, d - 0.4), x0 + 3 + i * 6, h, cz), 0x6b3a2e));
    for (let i = 0; i < Math.floor(w / 4); i++) for (const zz of [z0 - 0.02, z1 + 0.02]) bx(M.flat, x0 + 2 + i * 4, 3.2, zz, 1.6, 2.2, 0.06, 0x23313a);
    add(x0, x1, z0, z1, 0, h + 2, 'bld').walk = false;
  }
  millBlock(286, 328, 4, 30, 8); millBlock(262 - 0, 284, -4, 10, 7); millBlock(232, 260, -4, 6, 7);
  for (const [x, z] of [[300, 6], [316, 8], [248, -2]]) { cy(M.flat, x, 13, z, 0.9, 1.4, 26, 0x8a3f30, 12); cy(M.flat, x, 25.4, z, 1.05, 0.9, 1.2, 0x2a2a2a, 12); add(x - 1.4, x + 1.4, z - 1.4, z + 1.4, 0, 26, 'chimney'); }
  // bus depot yard with parked buses; depot gate; Girni gardens
  { const bus = (x, z, ry = 0, col = 0xb3261e) => { bx(M.flat, x, 1.7, z, 2.6, 2.8, 10, col, ry); bx(M.flat, x, 2.5, z, 2.62, 0.9, 9.6, 0x6a8da8, ry); bx(M.flat, x, 0.5, z, 2.6, 0.5, 9.8, 0x222222, ry); add(x - 1.4, x + 1.4, z - 5.1, z + 5.1, 0, 3.2, 'bus'); };
    pavingW(228, 262, 74, 100, 0.047); for (let i = 0; i < 4; i++) bus(234 + i * 7, 88, 0, i % 2 ? 0xb3261e : 0x1f5fa8); }
  planeXZ(M.grass, 230, 326, 100, 146, 0.03, 12); for (let i = 0; i < 16; i++) X.tree(236 + r() * 86, 104 + r() * 38, 0.9 + r() * 0.3); for (let i = 0; i < 4; i++) X.bench(250 + i * 20, 120, 0);
  // Mill Rd furniture
  for (let z = 4; z < 146; z += 20) { X.lamp(206.2, z + 6, Math.PI / 2); X.lamp(223.8, z + 16, -Math.PI / 2); }
  for (let x = 134; x < 205; x += 20) { X.lamp(x, -22.8, 0); X.lamp(x + 10, -6.2, Math.PI); X.lamp(x, 31.6, 0); X.lamp(x + 10, 48.4, Math.PI); }
  for (let x = 232; x < 326; x += 20) { X.lamp(x, 31.6, 0); X.lamp(x + 10, 48.4, Math.PI); }
  for (let x = 134; x < 205; x += 14) { X.tree(x, -22.2, 1); X.tree(x + 7, -6.2, 0.9); X.tree(x, 32.2, 0.9); X.tree(x + 7, 47.8, 1); }
  for (const [x, z] of [[160, 33.4], [194, 46.4], [240, 33.4], [270, 46.4], [300, 33.4]]) X.stall(x, z, 2.6, 1.1, r.pick([0xc0392b, 0x2e7d5b, 0xe0a100, 0x1f5fa8]), 0, [0xd33, 0xfc3, 0x7bb342, 0xe07b00]);
  X.shelter(168, 47.2, Math.PI, 'BUS STOP'); X.shelter(236, 32.2, 0); X.shelter(45.5, 86, Math.PI / 2);
  // east fence closing off the rail-land north of the new district
  for (const [x0, x1, z0, z1] of [[130, 333, -64, -62], [330, 333, -64, 34]]) { add(x0, x1, z0, z1, 0, 6, 'edge'); }
  bx(M.wall, 230, 1.6, -62.5, 200, 3.2, 0.6, 0x8a8f94, 0, [6, 6]);

  /* ---- Girni Road halt: platform, canopy, rails, a parked coach ---- */
  function halt(x0, x1, zc, signName, dir) {      // platform centred on zc; rails on the `dir` side (+1 south, -1 north)
    const len = x1 - x0, cx = (x0 + x1) / 2, PY = 0.45, zr = zc + dir * 7;
    bx(M.concrete, cx, PY / 2, zc, len, PY, 8, 0xffffff, 0, [4, 4]); bx(M.marking, cx, PY + 0.01, zc + dir * 3.3, len, 0.02, 0.3, yel); walkCollider(x0, x1, zc - 4, zc + 4, PY, 'platform');
    planeXZ(M.ballast, x0 - 6, x1 + 40, zr - 3.2, zr + 3.2, 0.03, 4); for (const o of [-0.72, 0.72]) bx(M.metal, (x0 + x1 + 34) / 2, 0.14, zr + o, len + 46, 0.12, 0.1, 0x7b8088); for (let x = x0 - 6; x < x1 + 40; x += 0.9) bx(M.flat, x, 0.08, zr, 0.25, 0.08, 2.2, 0x4a3a2c);
    add(x0 - 6, x1 + 40, zr - 3, zr + 3, 0, 1.4, 'trackfence');
    const cw = x1 - x0 - 16; bx(M.flat, cx, 4.6, zc - dir * 1.2, cw, 0.18, 5, 0x5a6670); for (let x = x0 + 8; x <= x1 - 8; x += 8) cy(M.metal, x, 2.3, zc - dir * 3, 0.1, 0.1, 4.6, 0x8a8f94, 6);
    for (let x = x0 + 12; x <= x1 - 12; x += 14) X.bench(x, zc - dir * 2.5, 0);
    for (const x of [x0 + 10, x1 - 10]) { signQuad(signName, x, 3.9, zc - dir * 3.6, 5, 0.9, dir > 0 ? 0 : Math.PI); }
    // a parked coach on the track (the halt is served, not simulated: see D-14)
    for (let k = 0; k < 2; k++) { const x = x1 + 6 + k * 12; bx(M.flat, x, 2.4, zr, 11, 3.5, 3, 0xe4dfcf); bx(M.flat, x, 4.2, zr, 11, 0.3, 3.1, 0x4a5056); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) bx(M.flat, x - 4.5 + i * 1.8, 2.8, zr + s * 1.52, 1.2, 1.1, 0.04, 0x2a3a46); add(x - 5.5, x + 5.5, zr - 1.5, zr + 1.5, 0, 4.2, 'coach'); }
  }
  pavingW(222, 322, -26, -8.5, 0.046); pavingW(222, 238, -44, -26, 0.046);
  halt(236, 316, -30, 'GIRNI ROAD', -1);
  W.anchors.girniHalt = { x: 229, z: -24 };
  bx(M.flat, 229, 2, -40, 8, 4, 6, 0xd9c7a0); add(225, 233, -43, -37, 0, 4, 'bld');

  /* ============ SAGAR KINARA ============ */
  const kW = col(150, 222, -24, -10, 'E', 'chawl', { fmin: 2, fmax: 4 }), kE = [...col(150, 166, 10, 24, 'W', 'apt', { fmin: 3, fmax: 5 }), ...col(186, 198, 10, 24, 'W', 'apt', { fmin: 3, fmax: 5 }), ...col(212, 222, 10, 24, 'W', 'apt', { fmin: 3, fmax: 4 })];
  label(kE, 158, 'SAGAR CAFE', 'z'); label(kW, 160, 'ICE & COLD STORE', 'z'); label(kW, 200, 'FRESH CATCH', 'z'); label(kE, 215, 'BHEL & CHAAT', 'z');
  const estate = explicit(10, 24, 198, 212, 'W', 'apt', 3, 'CHITNIS ESTATES', '#dfe7d2', { awning: '#1f5fa8' });
  const kBlocks = [...row(30, 114, 226, 262, 'S', 'apt', { fmin: 8, fmax: 14, wmin: 14, wmax: 20, shop: true, gap: 0.3 })];
  const seaView = explicit(30, 52, 226, 262, 'S', 'apt', 14, 'SEA VIEW APTS', '#e6e1d8', { awning: '#2e7d5b' });
  for (let i = kBlocks.length - 1; i >= 0; i--) if (kBlocks[i].x0 < 54) plots.splice(plots.indexOf(kBlocks[i]), 1);
  row(30, 112, 190, 214, null, 'apt', { fmin: 4, fmax: 8, shop: false, wmin: 12, wmax: 18, gap: 0.4 });
  row(-112, -30, 172, 214, null, 'chawl', { fmin: 2, fmax: 4, shop: false, wmin: 9, wmax: 14 }); row(-112, -30, 150, 166, null, 'chawl', { fmin: 2, fmax: 3, shop: false });
  W.anchors.estate = estate; W.anchors.seaView = seaView; 
  // Ranade Rd south furniture
  for (let z = 150; z <= 262; z += 20) { X.lamp(-8.6, z + 6, Math.PI / 2); X.lamp(8.6, z + 16, -Math.PI / 2); }
  for (let z = 154; z < 262; z += 18) { X.tree(-8.3, z, 0.9); X.tree(8.3, z + 9, 0.9); }
  /* ---- Kinara Road halt ---- */
  halt(30, 110, 176, 'KINARA ROAD', 1); W.anchors.kinaraHalt = { x: 26, z: 176 };
  // promenade, sea wall, palms, lamps, benches, bhel carts
  pavingW(-126, 130, 282, 296, 0.047); bx(M.concrete, 2, 0.6, 296.8, 256, 1.2, 0.8, 0xcfc8b8); add(-126, -3.4, 296.2, 297.4, 0, 1.3, 'seawall'); add(3.4, 130, 296.2, 297.4, 0, 1.3, 'seawall');
  for (let x = -120; x < 128; x += 18) { X.lamp(x, 283.6, Math.PI); if (Math.abs(x) > 12) palm(x + 9, 290.5, 1 + r() * 0.3); }
  for (let x = -112; x < 128; x += 24) { if (Math.abs(x) < 12) continue; X.bench(x, 294.4, 0); X.bin(x + 5, 293.5); }
  for (const [x, z, c] of [[22, 287, 0xe0a100], [-30, 287, 0xc0392b], [70, 287, 0x2e7d5b]]) { X.stall(x, z, 2.4, 1.2, c, 0, [0xe07b00, 0xfc3, 0x7bb342]); }
  X.shelter(14, 272.2, Math.PI, 'BUS STOP');
  // the sea (a reflective plane with slowly moving ripples) and a collider so nobody walks into it
  const sc = makeCanvas(256, 256), sg = sc.getContext('2d'); sg.fillStyle = '#2b6174'; sg.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { sg.strokeStyle = `rgba(255,255,255,${0.04 + r() * 0.08})`; sg.lineWidth = 1 + r() * 2; sg.beginPath(); const y = r() * 256, x = r() * 256; sg.moveTo(x, y); sg.quadraticCurveTo(x + 18, y - 4, x + 40, y); sg.stroke(); }
  const stex = canvasTexture(sc); stex.repeat.set(24, 8);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(520, 70).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: stex, roughness: 0.12, metalness: 0.15, color: 0x9fc6d0 })); sea.position.set(95, 0.02, 332); sea.receiveShadow = true; W.scene.add(sea); W.sea = sea;
  W.updaters.push(dt => { stex.offset.x += dt * 0.004; stex.offset.y -= dt * 0.002; });
  add(-130, -2.6, 298, 340, 0, 4, 'sea').noCam = true; add(2.6, 333, 298, 340, 0, 4, 'sea').noCam = true;
  // jetty and lighthouse on the axis of Ranade Rd
  bx(M.flat, 0, 0.35, 311, 5, 0.2, 26, 0x7a5532); walkCollider(-2.5, 2.5, 296, 324, 0.45, 'deck'); add(-2.9, -2.5, 297, 324, 0, 1.2, 'rail'); add(2.5, 2.9, 297, 324, 0, 1.2, 'rail');
  for (const s of [-1, 1]) for (let z = 298; z <= 322; z += 4) { cy(M.flat, s * 2.7, 0.7, z, 0.06, 0.06, 1.4, 0x5b3d22, 5); cy(M.flat, s * 2.7, -0.4, z, 0.14, 0.14, 1.4, 0x3d2a18, 6); }
  bx(M.flat, 0, 0.9, 322.8, 5.4, 0.1, 0.1, 0x5b3d22);
  { const lx = 0, lz = 327, lh = W.models.lighthouse;
    if (lh) for (const p of instanceModel(lh, lx, lz)) B.add(p.glow ? M.glow : M.flat, p.geo);   // modelled in Sculta: assets/models/lighthouse.sculta
    else { for (let i = 0; i < 6; i++) cy(M.flat, lx, 1.6 + i * 2.4, lz, 1.7 - i * 0.14, 1.85 - i * 0.14, 2.4, i % 2 ? 0xb3261e : 0xf2efe6, 14); cy(M.flat, lx, 15.1, lz, 1.6, 1.3, 0.5, 0x2a2a2a, 14); B.add(M.glow, paint(place(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 12), lx, 16.2, lz), 0xfff2c8)); cy(M.flat, lx, 17.4, lz, 0.05, 1.3, 1.2, 0x2a2a2a, 12); }
    add(lx - 2.1, lx + 2.1, lz - 2.1, lz + 2.1, 0, 18, 'lighthouse'); W.lamps.push({ x: lx, y: 16.2, z: lz }); }
  // moored boats and the fish landing
  const boat = (x, z, ry, col, big = 1) => { bx(M.flat, x, 0.1, z, 2.6 * big, 0.9, 7.5 * big, col, ry); bx(M.flat, x, 0.65, z, 2.2 * big, 0.2, 7 * big, 0xe8d8c0, ry); bx(M.flat, x - Math.sin(ry) * 1.2, 1.4, z - Math.cos(ry) * 1.2, 1.4 * big, 1.2, 1.8 * big, 0xf2efe6, ry); cy(M.flat, x, 3, z, 0.05, 0.05, 4.4, 0x5b3d22, 5); add(x - 1.3, x + 1.3, z - 3.5, z + 3.5, 0, 1.2, 'boat').noCam = true; };
  [[-92, 308, 0.1, 0x1f5fa8], [-76, 316, -0.15, 0xc0392b], [-58, 309, 0.05, 0x2e7d5b], [-40, 318, 0.2, 0xe0a100], [-24, 311, -0.1, 0x1f5fa8], [26, 312, 0.1, 0xc0392b], [44, 320, -0.1, 0x2e7d5b], [66, 310, 0.15, 0xe0a100], [90, 316, 0, 0x1f5fa8]].forEach(([x, z, ry, c]) => boat(x, z, ry, c, 1 + r() * 0.3));
  // steps down to the landing in front of the fish market (visual only; the sea collider keeps people out)
  bx(M.concrete, -62, 0.25, 295.2, 40, 0.5, 1.6, 0xb9b2a4);
  // fish market: open shed on the landing side
  { pavingW(-112, -20, 232, 268, 0.05); planeXZ(M.concrete, -112, -20, 232, 268, 0.052, 6, 0xcfd8dc);
    for (let i = 0; i < 7; i++) { const x = -104 + i * 12.5; X.stall(x, 244, 4, 1.4, i % 2 ? 0x1f5fa8 : 0xf2efe6, 0, [0xb0c4de, 0x7fa6c9, 0xd9a05b, 0xe8d8c0]); X.stall(x + 3, 258, 4, 1.4, i % 2 ? 0xf2efe6 : 0x1f5fa8, 0, [0xb0c4de, 0xd9a05b, 0x7fa6c9]); X.crate(x - 2.6, 250.5, 2, 0x8fb3c7); X.drum(x + 5.3, 250.5, 0x1f5fa8); }
    for (const x of [-112, -20]) for (const z of [232, 268]) cy(M.flat, x, 3, z, 0.12, 0.12, 6, 0x6b5a3e, 6);
    bx(M.flat, -66, 6.1, 232, 94, 0.15, 0.6, 0x1f5fa8); signQuad('FISH MARKET', -66, 5.2, 231.8, 8, 1.2, 0);
    W.anchors.fishScale = { x: -62, z: 251 }; bx(M.metal, -62, 0.85, 249.6, 1.4, 0.1, 0.8, 0x888888); cy(M.metal, -62, 0.45, 249.6, 0.06, 0.06, 0.9, 0x555555, 6); add(-62.8, -61.2, 249.2, 250, 0, 1, 'scale'); }
  // west & east edges of the seafront are closed by buildings/trees; the south-east beach is blocked

  /* ============ the job board by the chai tapri ============ */
  W.anchors.board = { x: -19.6, z: -2.4 };
  { const { x, z } = W.anchors.board; cy(M.flat, x - 0.9, 1.15, z, 0.05, 0.05, 2.3, 0x4a3a2a, 5); cy(M.flat, x + 0.9, 1.15, z, 0.05, 0.05, 2.3, 0x4a3a2a, 5); bx(M.flat, x, 1.6, z, 2.1, 1.2, 0.08, 0x7a5532);
    for (let i = 0; i < 7; i++) bx(M.flat, x - 0.8 + (i % 4) * 0.5, 1.35 + Math.floor(i / 4) * 0.5, z + 0.06, 0.34, 0.4, 0.02, [0xfff3c4, 0xf4b942, 0xe9c9c9, 0xbfd9e8][i % 4]);
    signQuad('JOB BOARD', x, 2.55, z + 0.06, 1.8, 0.4, 0); add(x - 1, x + 1, z - 0.15, z + 0.15, 0, 2.3, 'board'); }

  /* ============ minimap ============ */
  W.mapDraw.push(g => {
    g.fillStyle = '#3c4b52'; for (const [x0, x1, z0, z1] of [[128, 221, -20, -8], [128, 330, 34, 46], [209, 221, -8, 148], [-6, 6, 148, 270], [-126, 130, 270, 282]]) g.fillRect(x0, z0, x1 - x0, z1 - z0);
    g.fillStyle = '#4a5c63'; for (const [x0, x1, z] of [[128, 221, -22], [128, 209, -8], [128, 330, 32], [128, 330, 46], [-126, 130, 268], [-126, 130, 282]]) g.fillRect(x0, z, x1 - x0, 2);
    g.fillRect(207, -6, 2, 154); g.fillRect(221, -6, 2, 154); g.fillRect(-8, 148, 2, 122); g.fillRect(6, 148, 2, 122);
    g.fillStyle = '#556a55'; g.fillRect(230, 100, 96, 46); g.fillStyle = '#6b7b80'; g.fillRect(236, -34, 80, 8); g.fillStyle = '#6b7b80'; g.fillRect(30, 172, 80, 8); g.fillRect(-112, 232, 92, 36);
    g.fillStyle = '#8a9a9f'; g.fillRect(-126, 282, 256, 14);
    g.fillStyle = '#1d4a5a'; g.fillRect(-130, 298, 460, 40); g.fillStyle = '#7a5532'; g.fillRect(-2.5, 296, 5, 28);
    g.strokeStyle = '#2f5058'; g.lineWidth = 1.4;
  });
}
