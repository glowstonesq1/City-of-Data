import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { makeRng, paint, clamp, lerp, dist2, segBox, makeCanvas, canvasTexture } from './util.js';
import { makeTextures } from './textures.js';
import { buildStation } from './station.js';
import { buildDistricts } from './districts.js';
import { STORY_SIGNS } from './textures.js';
import { facadeParts, skylineTowers } from './facade.js';

/** The whole city: the original Ranade Nagar slice plus Girni Wada (east) and Sagar Kinara (south). */
export const BOUNDS = { x0: -127, x1: 330, z0: -97, z1: 330 };
/* Left-hand traffic. Lane centres. */
export const LANES = {
  stE: -17, stW: -11,            // Station Rd eastbound / westbound (z)
  raS: 3, raN: -3,               // Ranade Rd southbound / northbound (x)
  mkE: 37, mkW: 43,              // Market Rd eastbound / westbound (z)
};
export const IX = { x: 0, z: 40 };   // signalised junction

const CELL = 8;
const cellKey = (i, j) => i * 4096 + j;

class Batches {
  constructor(scene) { this.map = new Map(); this.scene = scene; }
  add(mat, geo, m) {
    if (m) geo.applyMatrix4(m);
    if (!geo.attributes.color) paint(geo, 0xffffff);
    if (geo.attributes.uv1) geo.deleteAttribute('uv1');
    let b = this.map.get(mat); if (!b) this.map.set(mat, b = []); b.push(geo);
  }
  /* One mesh per (material, CELL x CELL m ground cell). A single mesh per material had a bounding sphere around the whole city, so
     frustum culling could never reject it and every frame drew all ~800k triangles wherever you looked. Geometry goes to the cell
     holding its bounding-box centre; very large pieces (ground planes) simply land in one cell with a big sphere and stay visible. */
  flush(CELL = 96) {
    const out = [], box = new THREE.Box3(), c = new THREE.Vector3();
    for (const [mat, list] of this.map) {
      const cells = new Map();
      for (const g of list) { g.computeBoundingBox(); box.copy(g.boundingBox).getCenter(c); const key = Math.floor(c.x / CELL) + ',' + Math.floor(c.z / CELL); let a = cells.get(key); if (!a) cells.set(key, a = []); a.push(g); }
      for (const part of cells.values()) {
        const anyFlat = part.some(x => !x.index), g = mergeGeometries(part.map(x => anyFlat && x.index ? x.toNonIndexed() : x), false);
        if (!g) { console.warn('merge failed', mat.name); continue; }
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mat); m.castShadow = mat.userData.noShadow ? false : true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
        this.scene.add(m); out.push(m);
      }
    }
    this.map.clear(); return out;
  }
}

export function buildWorld(scene, models = {}) {
  const rng = makeRng(20241);
  const T = makeTextures(rng);
  const W = { scene, T, colliders: [], ramps: [], grid: new Map(), anchors: {}, plots: [], lamps: [], poles: [], signalHeads: [], bounds: BOUNDS, models, shelters: [], trees: [], updaters: [], mapDraw: [], room: null };
  const B = new Batches(scene), D = new Batches(scene);   // D: optional surface detail (facade dressing); its meshes are hidden on the Low graphics profile

  /* ---------------- materials ---------------- */
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0, vertexColors: true }, o));
  const M = {};
  M.asphalt = std({ map: T.asphalt, roughness: 0.9, color: 0xffffff }); M.paving = std({ map: T.paving, roughness: 0.85 });
  M.ground = std({ map: T.ground, roughness: 1 }); M.grass = std({ map: T.grass, roughness: 1 }); M.ballast = std({ map: T.ballast, roughness: 1 });
  M.concrete = std({ map: T.concrete, roughness: 0.9 }); M.wall = std({ map: T.wall });
  M.chawl = std({ map: T.chawl.map, emissiveMap: T.chawl.emi, emissive: 0xffffff, emissiveIntensity: 0 });
  M.apt = std({ map: T.apt.map, emissiveMap: T.apt.emi, emissive: 0xffffff, emissiveIntensity: 0 });
  M.shop = T.shop.map((s, i) => std({ map: s.map, emissiveMap: s.emi, emissive: 0xffffff, emissiveIntensity: 0 }));
  M.signs = std({ map: T.signs.map, emissiveMap: T.signs.map, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6 });
  M.coach = std({ map: T.coach.map, emissiveMap: T.coach.emi, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55, metalness: 0.2 });
  M.flat = std({ roughness: 0.8 }); M.metal = std({ roughness: 0.4, metalness: 0.65 }); M.shiny = std({ roughness: 0.25, metalness: 0.2 });
  M.marking = std({ roughness: 0.7 });
  M.foliage = std({ roughness: 0.9 }); M.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  Object.values(M).flat().forEach(m => { if (m.map) m.map.needsUpdate = true; });
  W.mats = M;

  /* ---------------- geometry helpers ---------------- */
  const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const place = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { e.set(rx, ry, rz, 'YXZ'); q.setFromEuler(e); tmp.compose(v3.set(x, y, z), q, one); g.applyMatrix4(tmp); return g; };
  const colorOf = c => new THREE.Color(c);
  function boxG(w, h, d, uvTile) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (uvTile) {
      const uv = g.attributes.uv, [tw, th] = uvTile;
      for (let i = 0; i < uv.count; i++) {
        const f = Math.floor(i / 4); let su, sv;
        if (f < 2) { su = d / tw; sv = h / th; } else if (f < 4) { su = w / tw; sv = d / tw; } else { su = w / tw; sv = h / th; }
        uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      }
    }
    return g;
  }
  const bx = (mat, x, y, z, w, h, d, col = 0xffffff, ry = 0, tile) => B.add(mat, paint(place(boxG(w, h, d, tile), x, y, z, ry), col));
  const cy = (mat, x, y, z, rt, rb, h, col = 0xffffff, seg = 10) => B.add(mat, paint(place(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z), col));
  const sp = (mat, x, y, z, r, col = 0xffffff, sy = 1) => B.add(mat, paint(place(new THREE.SphereGeometry(r, 10, 8).scale(1, sy, 1), x, y, z), col));
  function planeXZ(mat, x0, x1, z0, z1, y, tile = 8, col = 0xffffff) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / tile, uv.getY(i) * (z1 - z0) / tile);
    B.add(mat, paint(place(g, (x0 + x1) / 2, y, (z0 + z1) / 2), col));
  }
  const dbx = (mat, x, y, z, w, h, d, col = 0xffffff, ry = 0) => D.add(mat, paint(place(boxG(w, h, d), x, y, z, ry), col));
  W.B = B; W.helpers = { bx, cy, sp, planeXZ, place, boxG };

  /* ---------------- colliders / ground ---------------- */
  function addCollider(x0, x1, z0, z1, y0, y1, tag) {
    const c = { x0, x1, z0, z1, y0, y1, tag }; W.colliders.push(c);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = cellKey(i + 200, j + 200); let a = W.grid.get(k); if (!a) W.grid.set(k, a = []); a.push(c);
    }
    return c;
  }
  W.addCollider = addCollider;
  function nearColliders(x, z, r) {
    const out = new Set();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const a = W.grid.get(cellKey(i + 200, j + 200)); if (a) a.forEach(c => out.add(c)); }
    return out;
  }
  W.nearColliders = nearColliders;
  const STEP = 0.55;
  /** Walkable surface height under (x,z) reachable from feet height `fy`. */
  W.groundAt = (x, z, fy) => {
    let best = 0;
    for (const c of nearColliders(x, z, 0.3)) if (c.walk && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && c.y1 <= fy + STEP && c.y1 > best) best = c.y1;
    for (const r of W.ramps) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) {
      const t = r.axis === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0); const y = lerp(r.a, r.b, clamp(t, 0, 1));
      if (y <= fy + STEP + 0.4 && y > best) best = y;
    }
    return best;
  };
  /** Push a circle out of solid colliders. Returns new {x,z}. */
  W.resolve = (x, z, r, fy, h = 1.7) => {
    for (let it = 0; it < 3; it++) for (const c of nearColliders(x, z, r + 1)) {
      if (c.noBlock || c.y1 <= fy + STEP || c.y0 >= fy + h) continue;
      const cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; z += dz * k; }
      else { const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, bm = c.z1 - z, m = Math.min(l, rr, t, bm); if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r; }
    }
    const L = x > 400 ? W.room : W.bounds;   // x > 400 is the home-interior zone; only the room you are in clamps there, so nothing in the city is ever dragged inside
    return L ? { x: clamp(x, L.x0 + r, L.x1 - r), z: clamp(z, L.z0 + r, L.z1 - r) } : { x, z };
  };
  /** Camera ray vs solids: returns fraction [0,1] of segment before first hit. */
  W.rayFraction = (ox, oy, oz, dx, dy, dz) => {
    let best = 1; const mx = ox + dx / 2, mz = oz + dz / 2, rad = Math.hypot(dx, dz) / 2 + 1;
    for (const c of nearColliders(mx, mz, rad)) { if (c.noCam) continue; const t = segBox(ox, oy, oz, dx, dy, dz, c); if (t !== null && t < best) best = t; }
    return best;
  };

  /* ---------------- base ground, roads ---------------- */
  planeXZ(M.ground, -140, 140, -110, 160, -0.02, 16);
  planeXZ(M.asphalt, -128, 128, -20, -8, 0.02, 10);                    // Station Rd
  planeXZ(M.asphalt, -6, 6, -8, 148, 0.02, 10);                         // Ranade Rd
  planeXZ(M.asphalt, -128, 128, 34, 46, 0.025, 10);                     // Market Rd (slightly above to win z-fight at the junction)
  W.roadRects = [[-128, 128, -20, -8], [-6, 6, -8, 148], [-128, 128, 34, 46]];
  const white = 0xf2efe6, yel = 0xf2c200;
  const stripe = (x, z, w, d, col = white) => bx(M.marking, x, 0.04, z, w, 0.02, d, col);
  // lane dashes
  for (let x = -126; x < 126; x += 6) { if (Math.abs(x) < 8) continue; stripe(x, -14, 2.6, 0.14, yel); }
  for (let x = -126; x < 126; x += 6) { if (Math.abs(x) < 8) continue; stripe(x, 40, 2.6, 0.14, yel); }
  for (let z = -4; z < 146; z += 6) { if (z > 24 && z < 56) continue; stripe(0, z, 0.14, 2.6, yel); }
  // zebra crossings: stripes run parallel to the traffic they stop
  W.zebras = [];
  for (const zc of [29, 51]) for (let x = -5.5; x <= 5.5; x += 1.1) stripe(x, zc, 0.55, 3);                // across Ranade Rd (traffic along z)
  for (const xc of [-11, 11]) for (let z = 34.8; z <= 45.4; z += 1.1) stripe(xc, z, 3, 0.55);              // across Market Rd (traffic along x)
  for (const xc of [-16, 16]) for (let z = -19.4; z <= -8.6; z += 1.1) stripe(xc, z, 3, 0.55);             // across Station Rd
  for (let x = -5.5; x <= 5.5; x += 1.1) stripe(x, -4, 0.55, 3);                                          // mouth of Ranade at Station Rd
  stripe(3, 26, 6, 0.4); stripe(-3, 54, 6, 0.4); stripe(-14, 37, 0.4, 6); stripe(14, 43, 0.4, 6);        // stop lines
  W.stops = { south: { x: LANES.raS, z: 26 }, north: { x: LANES.raN, z: 54 }, east: { x: -14, z: LANES.mkE }, west: { x: 14, z: LANES.mkW } };

  /* ---------------- footpaths (also the walking graph) ---------------- */
  const nodes = [], edges = [];
  const nodeAt = (x, z, kind = 'walk') => {
    for (const n of nodes) if (Math.abs(n.x - x) < 0.6 && Math.abs(n.z - z) < 0.6) return n;
    const n = { id: nodes.length, x, z, adj: [], kind }; nodes.push(n); return n;
  };
  const link = (a, b, cross = false, draw = true) => { if (a === b || a.adj.some(e => e.to === b.id)) return; a.adj.push({ to: b.id, cross }); b.adj.push({ to: a.id, cross }); edges.push([a, b, cross]); };
  const line = (pts, opts = {}) => {
    let prev = null;
    for (const [x, z] of pts) { const n = nodeAt(x, z); if (prev) { link(prev, n); if (!opts.nodraw) { const dx = Math.abs(n.x - prev.x), dz = Math.abs(n.z - prev.z); const w = opts.w || 3; if (dz < 0.01) planeXZ(M.paving, Math.min(prev.x, n.x), Math.max(prev.x, n.x), prev.z - w / 2, prev.z + w / 2, 0.045, 3); else planeXZ(M.paving, prev.x - w / 2, prev.x + w / 2, Math.min(prev.z, n.z), Math.max(prev.z, n.z), 0.045, 3); } } prev = n; }
  };
  const X1 = [-126, -100, -75, -60, -50, -30, -16], X2 = [16, 30, 41, 50, 75, 100, 126];
  line([...X1.map(x => [x, -21.5]), [0, -21.5], ...X2.map(x => [x, -21.5])]);                          // Station Rd north footpath
  line([...X1.map(x => [x, -6.5]), [-7.5, -6.5]]); line([[7.5, -6.5], ...X2.map(x => [x, -6.5])]);       // south footpath (cut by Ranade)
  line([[-7.5, -6.5], [-7.5, -4], [-7.5, 14.5], [-7.5, 28], [-7.5, 32.5]]); line([[7.5, -6.5], [7.5, -4], [7.5, 14.5], [7.5, 28], [7.5, 32.5]]);
  line([[-7.5, 47.5], [-7.5, 52], [-7.5, 61.8], [-7.5, 75.3], [-7.5, 88.8], [-7.5, 100], [-7.5, 140]]); line([[7.5, 47.5], [7.5, 52], [7.5, 75], [7.5, 100], [7.5, 140]]);
  line([...X1.map(x => [x, 32.5]), [-11, 32.5], [-7.5, 32.5]]); line([[7.5, 32.5], [11, 32.5], ...X2.map(x => [x, 32.5])]);
  line([...X1.map(x => [x, 47.5]), [-11, 47.5], [-7.5, 47.5]]); line([[7.5, 47.5], [11, 47.5], ...X2.map(x => [x, 47.5])]);
  const cross = (a, b, zebra = true) => { const A = nodeAt(...a), Bn = nodeAt(...b); link(A, Bn, true); };
  cross([-16, -21.5], [-16, -6.5]); cross([16, -21.5], [16, -6.5]); cross([-7.5, -4], [7.5, -4]);
  cross([-7.5, 28], [7.5, 28]); cross([-7.5, 52], [7.5, 52]); cross([-11, 32.5], [-11, 47.5]); cross([11, 32.5], [11, 47.5]);
  // forecourt, station hall, platform
  line([[-16, -21.5], [-16, -28], [0, -28], [16, -28], [16, -21.5]], { nodraw: true }); line([[0, -21.5], [0, -28], [0, -37], [0, -46], [0, -48]], { nodraw: true });
  line([[-40, -28], [-16, -28]], { nodraw: true }); line([[16, -28], [30, -28], [30, -24]], { nodraw: true });
  line([[-52, -48], [-30, -48], [-12, -48], [0, -48], [12, -48], [30, -48], [52, -48]], { nodraw: true });
  // lanes & gullies
  line([[-100, 14.5], [-75, 14.5], [-50, 14.5], [-30, 14.5], [-12, 14.5], [-7.5, 14.5]], { w: 4 }); line([[7.5, 14.5], [12, 14.5], [30, 14.5], [55, 14.5], [80, 14.5], [105, 14.5]], { w: 4 });
  line([[-30, 32.5], [-30, 14.5]], { w: 3 }); line([[30, 32.5], [30, 14.5]], { w: 3 }); line([[-75, 32.5], [-75, 14.5]], { w: 3 }); line([[75, 32.5], [75, 14.5]], { w: 3 });
  line([[-60, 47.5], [-60, 62], [-60, 76], [-60, 90], [-60, 104]], { w: 3.4 }); line([[-120, 61.8], [-90, 61.8], [-60, 61.8], [-30, 61.8], [-12, 61.8], [-7.5, 61.8]], { w: 3.4 });
  line([[-120, 75.3], [-90, 75.3], [-60, 75.3], [-30, 75.3], [-12, 75.3], [-7.5, 75.3]], { w: 3.4 }); line([[-120, 88.8], [-90, 88.8], [-60, 88.8], [-30, 88.8], [-12, 88.8], [-7.5, 88.8]], { w: 3.4 });
  line([[41, 47.5], [41, 60], [41, 75], [41, 90]], { w: 6 }); line([[41, 90], [60, 100], [85, 100], [100, 115], [85, 130], [60, 120], [45, 105], [41, 90]], { nodraw: true });
  line([[7.5, 100], [20, 100], [41, 100]], { w: 3.4 });
  W.G = { nodeAt, link, line, cross };
  W.graph = {
    nodes, edges, nearest(x, z, filter) { let b = null, bd = 1e9; for (const n of nodes) { if (filter && !filter(n)) continue; const d = dist2(x, z, n.x, n.z); if (d < bd) { bd = d; b = n; } } return b; },
  };
  // curbs + plaza
  planeXZ(M.paving, -40, 40, -34, -22.5, 0.047, 3);
  for (const [x0, x1, z0, z1] of [[-128, 128, -20.15, -19.85], [-128, 128, -8.15, -7.85], [-128, 128, 33.85, 34.15], [-128, 128, 45.85, 46.15]]) bx(M.concrete, (x0 + x1) / 2, 0.06, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0, 0xcfc8b8);

  /* ---------------- buildings ---------------- */
  const TINT_CHAWL = ['#f4b942', '#e07a5f', '#81b29a', '#f2cc8f', '#d4a5a5', '#a8c5da', '#c9ada7', '#e9c46a', '#9bc1bc', '#e5989b'];
  const TINT_APT = ['#e6e1d8', '#cfd8dc', '#d7ccc8', '#c5cae9', '#ffe0b2', '#dfe7d2'];
  const AWN = ['#c0392b', '#2e7d5b', '#e0a100', '#1f5fa8', '#7b4a8c'];
  const plots = W.plots;
  function rowX(x0, x1, z0, z1, front, style, o = {}) {
    let x = x0; const list = [];
    while (x < x1 - 5) {
      let w = rng.range(o.wmin || 8.5, o.wmax || 13); if (x + w > x1 - 4) w = x1 - x;
      const skipLot = (o.skip || []).find(s => x < s[1] && x + w > s[0]);
      if (skipLot) { x = skipLot[1]; continue; }
      const p = { x0: x, x1: x + w, z0, z1, front, style, floors: rng.int(o.fmin || 2, o.fmax || 3), shop: o.shop !== false && front, variant: rng.int(0, 2), tint: rng.pick(style === 'chawl' ? TINT_CHAWL : TINT_APT), awning: rng.chance(0.55) ? rng.pick(AWN) : null, tank: rng.chance(0.5), sign: null };
      plots.push(p); list.push(p); x += w + (rng.chance(o.gap || 0.12) ? 3.2 : 0.2);
    }
    return list;
  }
  function colZ(z0, z1, x0, x1, front, style, o = {}) {
    let z = z0; const list = [];
    while (z < z1 - 5) {
      let d = rng.range(o.wmin || 8.5, o.wmax || 12); if (z + d > z1 - 4) d = z1 - z;
      const p = { x0, x1, z0: z, z1: z + d, front, style, floors: rng.int(o.fmin || 2, o.fmax || 3), shop: o.shop !== false && front, variant: rng.int(0, 2), tint: rng.pick(style === 'chawl' ? TINT_CHAWL : TINT_APT), awning: rng.chance(0.55) ? rng.pick(AWN) : null, tank: rng.chance(0.5), sign: null };
      plots.push(p); list.push(p); z += d + (rng.chance(0.1) ? 3.2 : 0.2);
    }
    return list;
  }
  const label = (list, nearX, name, axis = 'x') => { let b = null, bd = 1e9; for (const p of list) { const c = axis === 'x' ? (p.x0 + p.x1) / 2 : (p.z0 + p.z1) / 2; const d = Math.abs(c - nearX); if (d < bd) { bd = d; b = p; } } if (b) { b.sign = name; b.shop = true; b.named = true; } return b; };
  const rowNW = rowX(-127, -42, -37, -24, 'S', 'apt', { fmin: 3, fmax: 5 }), rowNE = rowX(42, 127, -37, -24, 'S', 'apt', { fmin: 3, fmax: 5 });
  const rowAW = rowX(-127, -10, -4, 10, 'N', 'chawl', { fmin: 2, fmax: 4, skip: [[-22, -10]] }), rowAE = rowX(10, 96, -4, 10, 'N', 'apt', { fmin: 3, fmax: 5 });
  const rowBW = rowX(-127, -10, 19, 30, 'S', 'chawl', { fmin: 2, fmax: 3 }), rowBE = rowX(10, 96, 19, 30, 'S', 'apt', { fmin: 2, fmax: 4 });
  const chawlRows = [50, 63.7, 77.2, 90.7].map((z, i) => [...rowX(-127, -62, z, z + 10, i === 0 ? 'N' : null, 'chawl', { fmin: 2, fmax: 4, shop: i === 0, wmin: 9, wmax: 14 }), ...rowX(-58, -10, z, z + 10, i === 0 ? 'N' : null, 'chawl', { fmin: 2, fmax: 4, shop: i === 0, wmin: 9, wmax: 14 })]);
  const lane1 = colZ(50, 82, 24, 38, 'E', 'apt', { fmin: 2, fmax: 3, wmin: 8, wmax: 11 }), lane2 = colZ(50, 82, 44, 58, 'W', 'chawl', { fmin: 2, fmax: 3, wmin: 8, wmax: 11 });
  const rowCE = rowX(10, 24, 50, 82, 'N', 'apt', { fmin: 2, fmax: 3 });
  rowX(58, 127, 50, 66, 'N', 'apt', { fmin: 3, fmax: 5 });
  rowX(10, 46, 104, 118, 'S', 'apt', { fmin: 3, fmax: 6, shop: false }); rowX(10, 46, 122, 146, null, 'apt', { fmin: 4, fmax: 7, shop: false });
  rowX(-127, -10, 106, 122, null, 'apt', { fmin: 4, fmax: 8, shop: false, wmin: 14, wmax: 20, gap: 0.4 }); rowX(-127, -10, 126, 146, null, 'apt', { fmin: 3, fmax: 7, shop: false, wmin: 14, wmax: 20, gap: 0.4 });
  colZ(84, 146, 112, 126, null, 'apt', { fmin: 3, fmax: 6, shop: false }); rowX(48, 112, 143, 146.5, null, 'apt', { fmin: 2, fmax: 4, shop: false });
  // tall tower
  plots.push({ x0: 100, x1: 124, z0: -4, z1: 18, front: 'N', style: 'apt', floors: 16, shop: true, variant: 1, tint: '#d9dde0', awning: '#1f5fa8', tank: false, sign: 'ELECTRONICS', named: true });
  // named shops / delivery destinations
  label(rowAE, 40, 'DR. MEHTA CLINIC'); label(rowBW, -70, 'SATHE ACCOUNTING'); label(rowBE, 60, 'GUPTA HARDWARE');
  const tailor = label(rowAW, -34, 'KISHOR TAILORS'); label(rowNW, -70, 'SHIVNERI ROAD'); label(rowNE, 70, 'PHARMACY'); label(rowAE, 70, 'SWEET MART'); label(rowAW, -80, 'KIRANA STORES');
  label(rowBW, -26, 'AAJI NIWAS'); label(rowAE, 55, 'RANADE HEIGHTS'); label(rowAE, 20, 'BAKERY'); label(rowBE, 30, 'UDUPI CAFE'); label(rowBW, -40, 'GENERAL STORE'); label(rowBE, 85, 'JUICE CENTER'); label(rowAW, -60, 'MEDICAL'); label(rowAW, -110, 'STATIONERS');
  const press = label(lane2, 62, 'DESHMUKH PRESS', 'z'); label(lane1, 55, 'BOOK STALL', 'z'); label(lane1, 70, 'FLOWERS', 'z'); label(lane2, 52, 'TEA & SNACKS', 'z');
  label(chawlRows[0], -30, 'FRESH FRUITS'); label(chawlRows[0], -90, 'HARDWARE'); label(chawlRows[0], -50, 'LAUNDRY');
  const doorOf = p => p.front === 'N' ? { x: (p.x0 + p.x1) / 2, z: p.z0 - 1.6 } : p.front === 'S' ? { x: (p.x0 + p.x1) / 2, z: p.z1 + 1.6 } : p.front === 'E' ? { x: p.x1 + 1.6, z: (p.z0 + p.z1) / 2 } : { x: p.x0 - 1.6, z: (p.z0 + p.z1) / 2 };
  W.doorOf = doorOf;
  const named = name => plots.find(p => p.sign === name);
  W.anchors.tailor = doorOf(tailor);
  // a chawl room (delivery target): second row, facing the gully
  const joshi = chawlRows[1].find(p => p.x0 > -50 && p.x1 < -14) || chawlRows[1][chawlRows[1].length - 1];
  joshi.sign = 'SAHYADRI CHAWL'; joshi.shop = false; joshi.named = true; joshi.front = 'N'; joshi.shop = true; joshi.floors = 3;
  // rooftop-access chawl
  const roofChawl = chawlRows[2].find(p => p.x0 > -50 && p.x1 < -14) || chawlRows[2][0]; roofChawl.floors = 2; roofChawl.roofAccess = true;
  W.anchors.roofChawl = roofChawl;

  const signQuad = (name, cx, cy, cz, w, h, ry) => {
    const c = T.signs.cells[name]; if (!c) return;
    const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(c.u0, c.u1, uv.getX(i)), lerp(c.v0, c.v1, uv.getY(i)));
    B.add(M.signs, paint(place(g, cx, cy, cz, ry), 0xffffff));
  };
  W.signQuad = signQuad;
  function buildPlot(p) {
    const gh = p.shop ? 3.6 : 3.4, h = gh + (p.floors - 1) * 3.4, w = p.x1 - p.x0, d = p.z1 - p.z0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
    p.h = h;
    const mat = p.style === 'chawl' ? M.chawl : M.apt;
    B.add(mat, paint(place(boxG(w, h, d, [12, 6.8]), cx, h / 2, cz), colorOf(p.tint)));
    // roof cap + parapet
    bx(M.concrete, cx, h + 0.12, cz, w + 0.3, 0.24, d + 0.3, 0x8a857b);
    if (p.tank) { const tx = p.x0 + w * rng.range(0.25, 0.75), tz = p.z0 + d * rng.range(0.25, 0.75); cy(M.flat, tx, h + 1.05, tz, 0.9, 0.9, 1.6, 0x1c1f22, 10); cy(M.flat, tx, h + 1.95, tz, 0.95, 0.2, 0.3, 0x1c1f22, 10); }
    if (p.style === 'apt' && rng.chance(0.5)) { cy(M.metal, p.x0 + 1, h + 1.6, p.z0 + 1, 0.04, 0.04, 3, 0x888888, 5); }
    for (const q of facadeParts(p, gh)) dbx(M[q.m], q.x, q.y, q.z, q.w, q.h, q.d, q.c, q.ry);   // balconies, AC units, laundry, drainpipes, rooftop clutter (facade.js)
    const k = p.front; if (!k) { addCollider(p.x0, p.x1, p.z0, p.z1, 0, h, 'bld'); return; }
    const off = 0.04;
    if (p.shop) {
      const sw = (k === 'N' || k === 'S') ? w : d, fx = k === 'N' || k === 'S' ? cx : (k === 'E' ? p.x1 + off : p.x0 - off), fz = k === 'N' ? p.z0 - off : k === 'S' ? p.z1 + off : cz;
      const ry = k === 'S' ? 0 : k === 'N' ? Math.PI : k === 'E' ? Math.PI / 2 : -Math.PI / 2;
      const g = new THREE.PlaneGeometry(sw, gh); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sw / 6, uv.getY(i));
      B.add(M.shop[p.variant], paint(place(g, fx, gh / 2, fz, ry), 0xffffff));
      const nm = p.sign || rng.pick(T.signs.names.filter(n => !['SAHYADRI CHAWL', 'SHIVNERI ROAD', ...STORY_SIGNS].includes(n)));
      const sx = k === 'E' ? fx + 0.05 : k === 'W' ? fx - 0.05 : fx, sz = k === 'N' ? fz - 0.06 : k === 'S' ? fz + 0.06 : fz;
      signQuad(nm, sx, gh - 0.46, sz, Math.min(sw - 1, 5.2), 0.78, ry);
      if (p.awning) { const aw = sw - 0.6, g2 = boxG(aw, 0.08, 1.3); const nx = k === 'E' ? 1 : k === 'W' ? -1 : 0, nz = k === 'S' ? 1 : k === 'N' ? -1 : 0; const gg = (k === 'E' || k === 'W') ? boxG(1.3, 0.08, aw) : g2; B.add(M.flat, paint(place(gg, fx + nx * 0.7, gh - 0.95, fz + nz * 0.7, 0, nz * 0.28, -nx * 0.28), colorOf(p.awning))); }
    }
    addCollider(p.x0, p.x1, p.z0, p.z1, 0, h, 'bld');
    // door anchor for deliveries
    p.door = doorOf(p);
  }
  W.buildPlot = buildPlot;

  /* ---------------- trees, lamps, poles, props ---------------- */
  const tree = (x, z, s = 1) => {
    cy(M.flat, x, 1.4 * s, z, 0.14 * s, 0.22 * s, 2.8 * s, 0x5a4331, 7);
    for (let i = 0; i < 6; i++) sp(M.foliage, x + (rng() - 0.5) * 2.2 * s, (3.6 + rng() * 1.6) * s, z + (rng() - 0.5) * 2.2 * s, (1.3 + rng() * 0.7) * s, rng.pick([0x3f7d3a, 0x4a8a3f, 0x356b34, 0x5a9a44]), 0.8);
    addCollider(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0, 3, 'tree'); W.trees.push({ x, z });
  };
  const lamp = (x, z, ry = 0) => {
    cy(M.metal, x, 3.3, z, 0.07, 0.1, 6.6, 0x3a3f44, 6);
    const ax = x + Math.sin(ry) * 1.1, az = z + Math.cos(ry) * 1.1;
    bx(M.metal, (x + ax) / 2, 6.55, (z + az) / 2, Math.abs(ax - x) + 0.1, 0.1, Math.abs(az - z) + 0.1, 0x3a3f44);
    B.add(M.glow, paint(place(new THREE.BoxGeometry(0.5, 0.14, 0.3), ax, 6.45, az, ry), 0xfff2c8));
    W.lamps.push({ x: ax, y: 6.4, z: az }); addCollider(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 0, 6.6, 'pole');
  };
  const pole = (x, z) => { cy(M.flat, x, 4, z, 0.1, 0.14, 8, 0x6b6762, 6); bx(M.flat, x, 7.4, z, 1.8, 0.1, 0.1, 0x4a3a2a); W.poles.push({ x, z }); addCollider(x - 0.14, x + 0.14, z - 0.14, z + 0.14, 0, 8, 'pole'); };
  for (let x = -120; x <= 120; x += 20) { lamp(x, -22.8, 0); lamp(x + 10, -6.2, Math.PI); lamp(x, 31.6, 0); lamp(x + 10, 48.4, Math.PI); }
  for (let z = 0; z <= 140; z += 20) { lamp(-8.6, z + 6, Math.PI / 2); lamp(8.6, z + 16, -Math.PI / 2); }
  for (let x = -120; x <= 120; x += 24) { pole(x + 5, -21.6); pole(x + 5, -6.4); pole(x + 5, 33.2); pole(x + 5, 47); }
  for (let z = 0; z <= 140; z += 24) { pole(-8.4, z + 12); pole(8.4, z + 12); }
  for (let x = -112; x <= 112; x += 14) { if (Math.abs(x) < 8) continue; tree(x, -22.2, 1); tree(x + 7, -6.2, 0.9); if (x > -112) { tree(x, 32.2, 0.9); tree(x + 7, 47.8, 1); } }
  for (let z = 4; z < 140; z += 18) { if (z > 28 && z < 52) continue; tree(-8.3, z, 0.9); tree(8.3, z + 9, 0.9); }
  // overhead cables
  const cab = []; const addWire = (a, b, sag = 0.7, y = 7.3) => { for (let k = 0; k < 8; k++) { const t0 = k / 8, t1 = (k + 1) / 8, f = t => [lerp(a.x, b.x, t), y - sag * 4 * t * (1 - t), lerp(a.z, b.z, t)]; cab.push(...f(t0), ...f(t1)); } };
  const poleByLine = {}; W.poles.forEach(p => { const k = Math.abs(p.z + 21.6) < 0.5 ? 'a' : Math.abs(p.z + 6.4) < 0.5 ? 'b' : Math.abs(p.z - 33.2) < 0.5 ? 'c' : Math.abs(p.z - 47) < 0.5 ? 'd' : Math.abs(p.x + 8.4) < 0.5 ? 'e' : 'f'; (poleByLine[k] = poleByLine[k] || []).push(p); });
  for (const k in poleByLine) { const arr = poleByLine[k].sort((a, b) => a.x - b.x || a.z - b.z); for (let i = 0; i + 1 < arr.length; i++) { addWire(arr[i], arr[i + 1], 0.6, 7.3); addWire(arr[i], arr[i + 1], 0.8, 7.05); } }
  (poleByLine.a || []).forEach(p => { const q2 = (poleByLine.b || []).find(o => Math.abs(o.x - p.x) < 0.5); if (q2) addWire(p, q2, 1.3, 7.2); });
  (poleByLine.c || []).forEach(p => { const q2 = (poleByLine.d || []).find(o => Math.abs(o.x - p.x) < 0.5); if (q2) addWire(p, q2, 1.3, 7.2); });
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cab, 3));
  W.cables = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x121212 })); scene.add(W.cables);

  /* ---------------- street-life props ---------------- */
  const crate = (x, z, n = 1, col = 0x9a7040) => { for (let i = 0; i < n; i++) bx(M.flat, x, 0.25 + i * 0.5, z, 0.7, 0.5, 0.5, col, i * 0.3); addCollider(x - 0.4, x + 0.4, z - 0.3, z + 0.3, 0, 0.5 * n, 'crate'); };
  const bench = (x, z, ry = 0) => { bx(M.flat, x, 0.45, z, 1.6, 0.08, 0.5, 0x7a5532, ry); bx(M.flat, x, 0.7, z - 0.22, 1.6, 0.4, 0.06, 0x7a5532, ry); const c = Math.cos(ry), s = Math.sin(ry); bx(M.flat, x + c * 0.7, 0.22, z - s * 0.7, 0.08, 0.44, 0.4, 0x5b3d22, ry); bx(M.flat, x - c * 0.7, 0.22, z + s * 0.7, 0.08, 0.44, 0.4, 0x5b3d22, ry); addCollider(x - 0.85 * Math.abs(c) - 0.3 * Math.abs(s), x + 0.85 * Math.abs(c) + 0.3 * Math.abs(s), z - 0.85 * Math.abs(s) - 0.3 * Math.abs(c), z + 0.85 * Math.abs(s) + 0.3 * Math.abs(c), 0, 0.45, 'bench'); };
  const bin = (x, z, col = 0x2e7d5b) => { cy(M.flat, x, 0.45, z, 0.28, 0.24, 0.9, col, 10); addCollider(x - 0.28, x + 0.28, z - 0.28, z + 0.28, 0, 0.9, 'bin'); };
  const drum = (x, z, col = 0x1f5fa8) => { cy(M.flat, x, 0.5, z, 0.32, 0.32, 1, col, 12); addCollider(x - 0.32, x + 0.32, z - 0.32, z + 0.32, 0, 1, 'drum'); };
  const stall = (x, z, w, d, tarp, ry = 0, goods = [0xd33, 0xfc3, 0x7bb342]) => {
    // simple market stall: counter + goods + tilted tarp roof on poles
    const c = Math.cos(ry), s = Math.sin(ry);
    bx(M.flat, x, 0.5, z, w, 1, d, 0x7a5532, ry);
    for (let i = 0; i < 6; i++) sp(M.flat, x + c * (i - 2.5) * (w / 7), 1.12, z - s * (i - 2.5) * (w / 7), 0.22, goods[i % goods.length], 0.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = x + c * sx * w / 2 - s * sz * d / 2, pz = z - s * sx * w / 2 + c * sz * d / 2; cy(M.flat, px, 1.25, pz, 0.035, 0.035, 2.5, 0x5b3d22, 5); }
    bx(M.flat, x, 2.55, z, w + 0.6, 0.06, d + 0.8, tarp, ry); addCollider(x - Math.max(w, d) / 2, x + Math.max(w, d) / 2, z - Math.max(w, d) / 2, z + Math.max(w, d) / 2, 0, 1, 'stall');
    W.shelters.push({ x, z });
  };
  const scooter = (x, z, ry, col = 0xb3261e) => {
    bx(M.flat, x, 0.5, z, 0.45, 0.4, 1.5, col, ry); bx(M.flat, x, 0.8, z, 0.4, 0.12, 0.8, 0x222, ry); const c = Math.cos(ry), s = Math.sin(ry);
    cy(M.flat, x + s * 0.7, 0.3, z + c * 0.7, 0.3, 0.3, 0.14, 0x1a1a1a, 10); cy(M.flat, x - s * 0.7, 0.3, z - c * 0.7, 0.3, 0.3, 0.14, 0x1a1a1a, 10);
    addCollider(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 0, 1, 'scooter');
  };
  const shelter = (x, z, ry = 0, sign = 'BUS STOP') => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const o of [-1.6, 1.6]) cy(M.metal, x + c * o, 1.3, z - s * o, 0.05, 0.05, 2.6, 0xb3261e, 6);
    bx(M.flat, x, 2.65, z, 3.8, 0.1, 1.5, 0xb3261e, ry); bx(M.flat, x - s * 0.7, 1.3, z - c * 0.7, 3.4, 2.2, 0.05, 0xbfd9e8, ry); bx(M.flat, x, 0.5, z - c * 0.5, 2.4, 0.1, 0.5, 0x7a5532, ry);
    W.shelters.push({ x, z });
  };
  W.helpers.extra = { tree, lamp, pole, crate, bench, bin, drum, stall, scooter, shelter };

  // station forecourt & roadside life
  shelter(-45, -7.2, 0); shelter(45, -22.5, Math.PI);
  bench(-44, -6.2, 0); bench(44, -21.6, 0);
  bin(-38, -6.3); bin(-24, -22.3); bin(26, -22.3); bin(12, -6.2); bin(-52, 33); bin(52, 46.5);
  for (const [x, z] of [[-34, 33.4], [-20, 33.4], [24, 33.4], [38, 33.4], [-26, 46.4], [18, 46.4]]) stall(x, z, 2.6, 1.1, rng.pick([0xc0392b, 0x2e7d5b, 0xe0a100, 0x1f5fa8]), 0, [0xd33, 0xfc3, 0x7bb342, 0xe07b00]);
  // market lane stalls (x=41)
  for (let z = 52; z < 80; z += 4.2) { stall(38.9, z, 1.1, 2.6, rng.pick([0xc0392b, 0x2e7d5b, 0xe0a100, 0x1f5fa8, 0x7b4a8c]), 0, [0xd33, 0xfc3, 0x7bb342, 0xe07b00, 0x8e24aa]); stall(43.1, z + 2.1, 1.1, 2.6, rng.pick([0xc0392b, 0x2e7d5b, 0xe0a100]), 0, [0xfc3, 0x7bb342, 0xd33]); }
  W.anchors.vadapav = { x: -16, z: -27.5 }; W.anchors.hub = { x: 22, z: -28 }; W.anchors.chai = { x: -16, z: -1 }; W.anchors.mechanic = { x: -12, z: 1 };
  // vada pav cart
  { const { x, z } = W.anchors.vadapav; bx(M.flat, x, 0.55, z, 2.2, 1.1, 1.2, 0xe0a100); bx(M.flat, x, 1.18, z, 2.3, 0.1, 1.3, 0x7a5532); bx(M.flat, x, 2.75, z, 2.9, 0.08, 1.9, 0xc0392b); for (const sx of [-1.35, 1.35]) for (const sz of [-0.8, 0.8]) cy(M.flat, x + sx, 1.4, z + sz, 0.035, 0.035, 2.8, 0x4a3a2a, 5);
    cy(M.metal, x - 0.5, 1.45, z, 0.35, 0.35, 0.3, 0x6a6a6a, 12); for (let i = 0; i < 4; i++) sp(M.flat, x + 0.2 + i * 0.22, 1.32, z + 0.1, 0.1, 0xd9a05b, 0.7);
    signQuad('VADA PAV', x, 2.45, z + 0.99, 2.2, 0.5, 0); addCollider(x - 1.15, x + 1.15, z - 0.65, z + 0.65, 0, 1.2, 'cart'); W.shelters.push({ x, z }); }
  // hub (tiffin kitchen)
  { const { x, z } = W.anchors.hub; bx(M.flat, x, 0.5, z, 3.2, 1, 1.3, 0x8a8f94); for (let i = 0; i < 6; i++) cy(M.metal, x - 1.2 + i * 0.48, 1.18, z, 0.2, 0.2, 0.36, 0xc7ccd1, 10); bx(M.flat, x, 2.8, z, 3.8, 0.08, 2.1, 0xffffff); for (const sx of [-1.8, 1.8]) for (const sz of [-0.95, 0.95]) cy(M.flat, x + sx, 1.4, z + sz, 0.035, 0.035, 2.8, 0x4a3a2a, 5);
    signQuad('TIFFIN KITCHEN', x, 2.45, z + 1.04, 3, 0.55, 0); addCollider(x - 1.7, x + 1.7, z - 0.7, z + 0.7, 0, 1, 'hub'); W.shelters.push({ x, z }); }
  // chai tapri + benches + parked scooters
  { const { x, z } = W.anchors.chai; bx(M.flat, x, 0.5, z, 2.4, 1, 1.1, 0x2e7d5b); bx(M.flat, x, 2.35, z, 3, 0.1, 2.2, 0x1f5fa8); for (const sx of [-1.4, 1.4]) cy(M.flat, x + sx, 1.2, z + 0.9, 0.04, 0.04, 2.4, 0x4a3a2a, 5);
    cy(M.metal, x - 0.6, 1.2, z, 0.2, 0.17, 0.4, 0xc7ccd1, 10); cy(M.metal, x + 0.1, 1.2, z, 0.2, 0.17, 0.4, 0xc7ccd1, 10); signQuad('CHAI', x, 2.1, z + 1.0, 1.8, 0.5, 0); addCollider(x - 1.2, x + 1.2, z - 0.55, z + 0.55, 0, 1, 'tapri'); W.shelters.push({ x, z });
    bench(x - 3, z + 2, 0.2); bench(x + 3, z + 2, -0.2); }
  scooter(-12, 3.5, 0.5, 0xb3261e); scooter(-9.5, 4.8, -0.3, 0x1f5fa8); scooter(-14, 6, 1.2, 0x2b2b2b);
  // tailor shop: wardrobe + mannequin
  { const { x, z } = W.anchors.tailor; W.anchors.wardrobe = { x: x + 1.8, z: z + 0 };
    const wx = x + 1.8, wz = z - 0.4; bx(M.flat, wx, 1.05, wz, 1.3, 2.1, 0.55, 0x6b4423); bx(M.flat, wx, 1.05, wz + 0.29, 0.02, 1.9, 0.02, 0x2a1a0e); bx(M.flat, wx - 0.3, 1.05, wz + 0.29, 0.1, 0.14, 0.04, 0xd9b44a); bx(M.flat, wx + 0.3, 1.05, wz + 0.29, 0.1, 0.14, 0.04, 0xd9b44a);
    cy(M.flat, x - 1.6, 0.9, z + 0.2, 0.17, 0.12, 1.1, 0xe8d8c0, 10); sp(M.flat, x - 1.6, 1.62, z + 0.2, 0.12, 0xe8d8c0); cy(M.flat, x - 1.6, 0.4, z + 0.2, 0.3, 0.3, 0.04, 0x333, 10); addCollider(wx - 0.7, wx + 0.7, wz - 0.3, wz + 0.3, 0, 2.1, 'wardrobe'); }
  // street shrine (small mandir) on the east lane
  { const x = 62, z = 14.5; bx(M.concrete, x, 0.4, z, 4, 0.8, 4, 0xe8d9b8); bx(M.flat, x, 1.9, z, 2.6, 2.2, 2.6, 0xf4b942); cy(M.flat, x, 3.6, z, 0.05, 1.6, 1.4, 0xe07a5f, 8); sp(M.flat, x, 4.5, z, 0.25, 0xd9b44a); for (let i = 0; i < 10; i++) sp(M.flat, x - 1.1 + i * 0.25, 2.9, z + 1.35, 0.1, i % 2 ? 0xf59e0b : 0xe65100); addCollider(x - 2, x + 2, z - 2, z + 2, 0, 3, 'shrine'); }
  // auto stand + parked autos
  W.anchors.autoStand = { x: -26, z: -27 };
  // water drums, crates in gullies
  for (let i = 0; i < 14; i++) { const gz = [61.8, 75.3, 88.8][i % 3]; const gx = -110 + i * 7.5; if (rng.chance(0.6)) drum(gx, gz + 1.2, rng.pick([0x1f5fa8, 0x2e7d5b, 0xb3261e])); if (rng.chance(0.5)) crate(gx + 2, gz - 1.2, rng.int(1, 3)); }
  for (let i = 0; i < 6; i++) scooter(-100 + i * 18, 14.5 + rng.pick([-1, 1]) * 1.9, Math.PI / 2, rng.pick([0xb3261e, 0x1f5fa8, 0x2b2b2b, 0xe0a100]));

  /* ---------------- maidan (playground) ---------------- */
  planeXZ(M.grass, 48, 124, 84, 142, 0.03, 12);
  { const px = 86, pz = 113; planeXZ(M.paving, px - 1.5, px + 1.5, pz - 11, pz + 11, 0.05, 3, 0xcfc28a); W.anchors.maidan = { x: px, z: pz };
    for (const dz of [-10, 10]) { for (let i = 0; i < 3; i++) cy(M.flat, px - 0.4 + i * 0.4, 0.4, pz + dz, 0.025, 0.025, 0.8, 0xe8e0d0, 5); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; tree(86 + Math.cos(a) * 36, 113 + Math.sin(a) * 26, 0.9 + rng() * 0.3); }
    for (let x = 48; x <= 124; x += 4) { bx(M.flat, x, 0.5, 84.2, 0.08, 1, 0.08, 0x4a3a2a); } bx(M.metal, 86, 1.05, 84.2, 76, 0.05, 0.05, 0x777777); }
  addCollider(47.5, 124, 83.5, 84.5, 0, 1.2, 'fence'); addCollider(123.5, 127, 84, 143, 0, 8, 'fence');

  /* ---------------- boundary and invisible walls ---------------- */
  buildDistricts(W);
  for (const [x0, x1, z0, z1] of [[-130, -127, -100, 340], [BOUNDS.x1, BOUNDS.x1 + 3, -100, 340], [-130, BOUNDS.x1 + 3, BOUNDS.z1, BOUNDS.z1 + 3], [-130, BOUNDS.x1 + 3, -100, -97], [127, 130, -100, -22]]) addCollider(x0, x1, z0, z1, 0, 30, 'edge');

  /* ---------------- station, rails, bridge, trains ---------------- */
  W.station = buildStation(W, { B, M, T, bx, cy, sp, planeXZ, place, boxG, paint, addCollider, signQuad });

  /* ---------------- build plots ---------------- */
  plots.forEach(buildPlot);
  // rooftop access for the chawl: external stair ramp + roof terrace colliders
  { const p = roofChawl, h = p.h || 3.6 + 3.4; const sx = p.x0 + 1, z1 = p.z1; // stair runs along the gully-side wall
    const run = 12; W.ramps.push({ x0: p.x0 + 0.5, x1: p.x0 + 0.5 + run, z0: z1 + 0.2, z1: z1 + 1.8, axis: 'x', a: 0, b: h });
    const g = new THREE.BoxGeometry(run, 0.2, 1.6); g.translate(run / 2, 0, 0); // visual stair as sloped slab
    const slope = Math.atan2(h, run); const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x0 + 0.5 + run / 2, h / 2, z1 + 1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, slope)), new THREE.Vector3(1, 1, 1));
    const g2 = new THREE.BoxGeometry(Math.hypot(run, h), 0.2, 1.6); g2.applyMatrix4(m); B.add(M.concrete, paint(g2, 0xb9b2a4));
    for (let i = 0; i < 14; i++) { const t = i / 13; bx(M.flat, p.x0 + 0.5 + run * t, h * t + 0.05, z1 + 1, 0.12, 0.1, 1.6, 0x8a857b); }
    addCollider(p.x0 + 0.4, p.x0 + 0.6 + run, z1 + 0.15, z1 + 0.25, 0, h + 1.1, 'stairwall'); addCollider(p.x0 + 0.4, p.x0 + 0.6 + run, z1 + 1.75, z1 + 1.85, 0, h + 1.1, 'stairwall');
    W.colliders.filter(c => c.tag === 'bld' && Math.abs(c.x0 - p.x0) < 0.01 && Math.abs(c.z0 - p.z0) < 0.01).forEach(c => { c.walk = true; });
    W.anchors.roof = { x: p.x0 + 4, z: (p.z0 + p.z1) / 2, y: h + 0.24 }; }
  plots.forEach(p => { if (p.walkRoof) { } });
  // building roofs are walkable if low enough to step onto: mark via y1 (groundAt checks fy)
  W.colliders.forEach(c => { if (c.tag === 'bld') c.walk = true; });

  /* ---------------- traffic signal poles at the junction ---------------- */
  const sigPole = (x, z, axis, ry) => {
    cy(M.metal, x, 2.2, z, 0.07, 0.08, 4.4, 0x2a2e32, 6); addCollider(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 0, 4.4, 'pole');
    const head = {}; const mk = (dy, col) => { const m = new THREE.MeshStandardMaterial({ color: 0x151515, emissive: col, emissiveIntensity: 0.05, roughness: 0.4 }); const s = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), m); s.position.set(x + Math.sin(ry) * 0.12, 4.0 + dy, z + Math.cos(ry) * 0.12); scene.add(s); return m; };
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 })); box.position.set(x, 4.0, z); box.rotation.y = ry; scene.add(box); box.castShadow = true;
    W.signalHeads.push({ axis, r: mk(0.3, 0xff2a1a), y: mk(0, 0xffb300), g: mk(-0.3, 0x22ff66), x, z });
  };
  sigPole(-7.5, 31.5, 'EW', 0); sigPole(7.5, 31.5, 'NS', 0); sigPole(7.5, 48.5, 'EW', Math.PI); sigPole(-7.5, 48.5, 'NS', Math.PI);
  W.anchors.signalBox = { x: 9.6, z: 32.4 }; bx(M.metal, 9.6, 0.75, 32.4, 0.7, 1.5, 0.5, 0x5a6670); addCollider(9.25, 9.95, 32.15, 32.65, 0, 1.5, 'sigbox');
  W.setSignal = (ns, ew) => { for (const h of W.signalHeads) { const s = h.axis === 'NS' ? ns : ew; h.r.emissiveIntensity = s === 'r' ? 2.2 : 0.05; h.y.emissiveIntensity = s === 'y' ? 2.2 : 0.05; h.g.emissiveIntensity = s === 'g' ? 2.2 : 0.05; } };
  W.setSignal('g', 'r');

  /* ---------------- lamp glow (night) ---------------- */
  { const gc = makeCanvas(64, 64), g = gc.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,230,170,1)'); gr.addColorStop(0.3, 'rgba(255,200,120,0.45)'); gr.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const gt = canvasTexture(gc, { repeat: false });
    const pos = new Float32Array(W.lamps.length * 3); W.lamps.forEach((l, i) => { pos[i * 3] = l.x; pos[i * 3 + 1] = l.y; pos[i * 3 + 2] = l.z; });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    W.glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: gt, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true })); scene.add(W.glow);
    const pools = []; W.lamps.forEach(l => { const g2 = new THREE.CircleGeometry(4.2, 16); g2.rotateX(-Math.PI / 2); g2.translate(l.x, 0.06, l.z); pools.push(g2); });
    W.pools = new THREE.Mesh(mergeGeometries(pools), new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(W.pools); }

  /* ---------------- puddles (visible when wet) ---------------- */
  { const pm = new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0, envMapIntensity: 1.6, depthWrite: false });
    const geos = []; const addP = (x, z, r) => { const g = new THREE.CircleGeometry(r, 18); g.rotateX(-Math.PI / 2); g.scale(1, 1, rng.range(0.5, 0.9)); g.rotateY(rng() * 3); g.translate(x, 0.05, z); geos.push(g); };
    for (let i = 0; i < 60; i++) { const side = rng(); if (side < 0.4) addP(rng.range(-120, 120), rng.pick([-17.5, -10.5, -14]), rng.range(0.8, 2.2)); else if (side < 0.7) addP(rng.pick([-5, -2, 2, 5]), rng.range(-6, 140), rng.range(0.8, 2)); else addP(rng.range(-120, 120), rng.pick([36, 41, 44]), rng.range(0.8, 2)); }
    for (let i = 0; i < 14; i++) addP(rng.range(-110, -14), rng.pick([61.8, 75.3, 88.8, 14.5]), rng.range(0.6, 1.4)); for (let i = 0; i < 10; i++) addP(rng.range(52, 120), rng.range(90, 135), rng.range(1, 2.4));
    for (let i = 0; i < 46; i++) { const q = rng(); if (q < 0.35) addP(rng.range(135, 320), rng.pick([-17.5, -10.5, 36, 41, 44]), rng.range(0.8, 2.2)); else if (q < 0.6) addP(rng.pick([212, 215, 218]), rng.range(-6, 145), rng.range(0.8, 2)); else addP(rng.pick([-5, -2, 2, 5]), rng.range(150, 268), rng.range(0.8, 2)); }
    for (let i = 0; i < 14; i++) addP(rng.range(-110, 120), rng.range(284, 295), rng.range(0.8, 2));
    W.puddles = new THREE.Mesh(mergeGeometries(geos), pm); W.puddles.renderOrder = 2; scene.add(W.puddles); }
  /* gutter water flow */
  { const fc = makeCanvas(128, 16), g = fc.getContext('2d'); g.fillStyle = '#4a6f86'; g.fillRect(0, 0, 128, 16); g.fillStyle = 'rgba(255,255,255,0.55)'; for (let i = 0; i < 6; i++) g.fillRect(i * 22 + 4, 5, 12, 3);
    const ft = canvasTexture(fc); ft.repeat.set(40, 1); W.flowTex = ft;
    const fm = new THREE.MeshStandardMaterial({ map: ft, transparent: true, opacity: 0, roughness: 0.1, depthWrite: false }); const fg = [];
    for (const [x0, x1, z] of [[-128, 128, -19.7], [-128, 128, -8.3], [-128, 128, 34.3], [-128, 128, 45.7]]) { const g2 = new THREE.PlaneGeometry(x1 - x0, 0.35); g2.rotateX(-Math.PI / 2); g2.translate((x0 + x1) / 2, 0.05, z); const uv = g2.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 5, uv.getY(i)); fg.push(g2); }
    W.flow = new THREE.Mesh(mergeGeometries(fg), fm); scene.add(W.flow); }

  /* distant skyline + far ground: only visible through the fog on clear days, gives the streets scale (skylineTowers in facade.js) */
  planeXZ(M.ground, -700, 900, -520, BOUNDS.z1 - 36, -0.1, 40, 0x7a766c); planeXZ(M.flat, -700, 900, BOUNDS.z1 - 36, 700, -0.12, 40, 0x35525a);
  for (const t of skylineTowers(BOUNDS)) {
    B.add(M.apt, paint(place(boxG(t.w, t.h, t.d, [12, 6.8]), t.x, t.h / 2, t.z), colorOf(t.c)));
    if (t.step > 0) B.add(M.apt, paint(place(boxG(t.w * 0.66, t.step, t.d * 0.66, [12, 6.8]), t.x, t.h + t.step / 2, t.z), colorOf(t.c).multiplyScalar(0.92)));
  }
  W.meshes = B.flush(); W.detailMeshes = D.flush();
  W.update = (dt, env) => {
    const n = env.night, wet = env.wet;
    for (const m of [M.chawl, M.apt, ...M.shop, M.signs, M.coach]) m.emissiveIntensity = n * (m === M.signs ? 0.85 : 1.2);
    for (const m of [M.asphalt, M.paving, M.concrete, M.ground]) { m.roughness = lerp(m === M.asphalt ? 0.9 : 0.88, m === M.asphalt ? 0.28 : 0.5, wet); const k = lerp(1, 0.68, wet); m.color.setRGB(k, k, k * 1.02); }
    M.marking.roughness = lerp(0.7, 0.35, wet);
    W.glow.material.opacity = n * 0.9; W.pools.material.opacity = n * 0.55; W.puddles.material.opacity = clamp((wet - 0.25) * 1.6, 0, 0.82);
    W.flow.material.opacity = clamp((wet - 0.3) * 1.5, 0, 0.7); W.flowTex.offset.x -= dt * 0.6 * (0.3 + wet);
    for (const f of W.updaters) f(dt, env);
  };
  return W;
}
