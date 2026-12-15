/* Vehicle geometry: merged, vertex coloured, front is +z, origin on the ground at the centre. Built once per kind and shared by every vehicle.
   Cars and the bus are lofted from a side profile (so the bonnet, windscreen rake and roofline are real shapes with rounded edges), not stacked boxes. */
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { paint } from './util.js';

const col = h => new THREE.Color(h);
function part(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return paint(g, col(color)); }
const bx = (w, h, d, c, x, y, z, rx, ry, rz) => part(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
const cyl = (r, h, c, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12) => part(new THREE.CylinderGeometry(r, r, h, seg), c, x, y, z, rx, ry, rz);
const sph = (r, c, x, y, z) => part(new THREE.SphereGeometry(r, 10, 8), c, x, y, z);
const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g));
const WHITE = '#ffffff', GLASS = '#1d2a33';

/** A tyre with hubcap and a dark arch disc just outside the body, so wheels sit in the body instead of being cylinders stuck on it. */
function wheel(x, y, z, r = 0.32, w = 0.22, o = {}) {
  const out = [cyl(r, w, '#161616', x, y, z, 0, 0, Math.PI / 2, 16)], side = Math.sign(x) || 1;
  if (o.hub !== false) out.push(cyl(r * 0.56, w + 0.02, '#b8bcc0', x, y, z, 0, 0, Math.PI / 2, 12));
  if (o.arch) out.push(cyl(r * 1.1, 0.04, '#0b0c0d', side * o.arch, y + r * 0.12, z, 0, 0, Math.PI / 2, 16));
  return out;
}

/** Extrude a closed side profile [[z, y], ...] (front is +z) across `width` metres of x, with rounded (bevelled) edges. The bevel grows the outline by `bevel`. */
export function loft(profile, width, color, bevel = 0.08) {
  const s = new THREE.Shape(); profile.forEach(([z, y], i) => i ? s.lineTo(-z, y) : s.moveTo(-z, y)); s.closePath();
  const depth = Math.max(0.01, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -depth / 2); g.rotateY(Math.PI / 2);   // shape x = -z_car; extrusion axis becomes x
  return paint(g, col(color));
}
/** A slanted pillar between two profile points, on side `sx`. */
function pillar(sx, [z0, y0], [z1, y1], c, t = 0.07) {
  const L = Math.hypot(z1 - z0, y1 - y0), th = Math.atan2(z1 - z0, y1 - y0);
  return bx(t, L, t * 1.1, c, sx, (y0 + y1) / 2, (z0 + z1) / 2, th, 0, 0);
}

function buildCar(taxi) {
  const b = [], t = [], h = [], body = taxi ? '#f2b90f' : WHITE, trim = taxi ? '#15171a' : '#2a2d31';
  b.push(loft([[-2.0, 0.36], [1.98, 0.36], [2.04, 0.55], [2.02, 0.76], [1.4, 0.88], [0.98, 0.98], [-0.98, 0.98], [-1.6, 0.94], [-2.02, 0.88], [-2.05, 0.6]], 1.72, body, 0.08));      // lower body: bonnet, wings, boot
  b.push(loft([[-2.02, 0.36], [1.99, 0.36], [2.05, 0.56], [-2.05, 0.56]], 1.75, trim, 0.04));                                                                                        // sill / lower trim (black on a taxi)
  b.push(loft([[-1.0, 0.96], [-0.62, 1.46], [0.42, 1.46], [0.94, 0.96]], 1.56, GLASS, 0.03));                                                                                         // glasshouse
  b.push(loft([[-0.68, 1.43], [0.48, 1.43], [0.5, 1.5], [-0.7, 1.5]], 1.5, body, 0.04));                                                                                              // roof panel
  for (const sx of [-0.79, 0.79]) b.push(pillar(sx, [-1.0, 0.97], [-0.64, 1.46], body), pillar(sx, [0.94, 0.97], [0.44, 1.46], body));                                                 // C and A pillars
  b.push(bx(0.95, 0.17, 0.05, '#1a1c1f', 0, 0.62, 2.07), bx(1.62, 0.1, 0.14, '#c9cdd0', 0, 0.44, 2.09), bx(1.62, 0.1, 0.14, '#c9cdd0', 0, 0.44, -2.1));                              // grille, chrome bumpers
  for (const [x, z] of [[0.83, 1.3], [-0.83, 1.3], [0.83, -1.3], [-0.83, -1.3]]) b.push(...wheel(x, 0.32, z, 0.32, 0.22, { arch: Math.abs(x) + 0.04 }));
  if (taxi) b.push(bx(0.5, 0.14, 0.2, '#f6f1d8', 0, 1.6, -0.1));
  h.push(sph(0.11, '#fff6d8', 0.62, 0.72, 2.0), sph(0.11, '#fff6d8', -0.62, 0.72, 2.0));
  t.push(bx(0.34, 0.12, 0.06, '#ff2a1a', 0.6, 0.78, -2.07), bx(0.34, 0.12, 0.06, '#ff2a1a', -0.6, 0.78, -2.07));
  return { b, t, h };
}
function buildBus() {
  const b = [], t = [], h = [];
  b.push(loft([[-4.95, 0.55], [4.9, 0.55], [5.0, 0.9], [5.0, 2.55], [4.7, 3.0], [-4.8, 3.02], [-5.0, 2.8], [-5.0, 0.9]], 2.4, '#b3261e', 0.12));                                  // body, rounded
  b.push(loft([[-4.95, 0.5], [4.9, 0.5], [4.95, 0.9], [-4.98, 0.9]], 2.46, '#15171a', 0.06));                                                                                       // skirt
  b.push(loft([[-4.4, 1.78], [4.5, 1.78], [4.55, 2.62], [-4.4, 2.62]], 2.5, GLASS, 0.03));                                                                                          // window band
  b.push(loft([[-5.0, 1.25], [5.0, 1.25], [5.0, 1.45], [-5.0, 1.45]], 2.52, '#e9e4d4', 0.03), loft([[-4.7, 2.98], [4.6, 2.98], [4.6, 3.12], [-4.7, 3.12]], 2.3, '#e9e4d4', 0.04));   // cream stripe, roof cap
  b.push(bx(2.0, 0.34, 0.05, '#ffb300', 0, 2.85, 5.14), bx(1.9, 0.78, 0.05, GLASS, 0, 2.15, 5.14), bx(2.3, 0.38, 0.22, '#222', 0, 0.58, 5.12), bx(2.3, 0.38, 0.22, '#222', 0, 0.58, -5.1));
  for (const z of [-3.2, 3.4]) for (const s of [-1, 1]) b.push(...wheel(s * 1.1, 0.5, z, 0.5, 0.3, { arch: 1.24 }));
  h.push(bx(0.4, 0.22, 0.06, '#fff6d8', 0.85, 0.85, 5.16), bx(0.4, 0.22, 0.06, '#fff6d8', -0.85, 0.85, 5.16)); t.push(bx(0.4, 0.22, 0.06, '#ff2a1a', 0.85, 0.85, -5.1), bx(0.4, 0.22, 0.06, '#ff2a1a', -0.85, 0.85, -5.1));
  return { b, t, h };
}

export function buildKind(kind, o = {}) {
  let b = [], t = [], h = [];
  if (kind === 'car' || kind === 'taxi') ({ b, t, h } = buildCar(kind === 'taxi'));
  else if (kind === 'bus') ({ b, t, h } = buildBus());
  else if (kind === 'auto') {
    const can = o.canopy || '#f2b90f', low = o.low || '#15171a';
    b.push(bx(1.3, 0.5, 2.3, low, 0, 0.55, -0.2), bx(1.1, 0.16, 0.9, low, 0, 0.78, 0.85), bx(1.4, 0.09, 2.0, can, 0, 1.78, -0.15), bx(1.3, 0.35, 0.9, '#4a1a16', 0, 0.98, -0.65), bx(1.3, 0.3, 0.1, '#4a1a16', 0, 1.2, -1.1),
      bx(1.12, 0.55, 0.05, GLASS, 0, 1.28, 0.9, -0.35), cyl(0.03, 1.0, '#222', 0.6, 1.3, 0.85), cyl(0.03, 1.0, '#222', -0.6, 1.3, 0.85), cyl(0.03, 1.0, '#222', 0.62, 1.3, -1.05), cyl(0.03, 1.0, '#222', -0.62, 1.3, -1.05),
      ...wheel(0, 0.27, 1.2, 0.27, 0.16), ...wheel(0.62, 0.27, -0.75, 0.27, 0.16), ...wheel(-0.62, 0.27, -0.75, 0.27, 0.16), bx(0.36, 0.5, 0.26, '#b8a77a', 0, 1.12, 0.45), sph(0.11, '#8a5a36', 0, 1.5, 0.46), bx(0.7, 0.04, 0.04, '#222', 0, 1.05, 0.95));
    h.push(bx(0.2, 0.16, 0.06, '#fff6d8', 0, 0.82, 1.3)); t.push(bx(0.2, 0.1, 0.05, '#ff2a1a', 0.5, 0.85, -1.36), bx(0.2, 0.1, 0.05, '#ff2a1a', -0.5, 0.85, -1.36));
  } else { // scooter + rider
    b.push(bx(0.42, 0.4, 1.3, WHITE, 0, 0.6, -0.1), bx(0.38, 0.1, 0.55, '#1a1a1a', 0, 0.86, -0.3), cyl(0.025, 0.7, '#333', 0, 0.8, 0.62, -0.3), ...wheel(0, 0.27, 0.62, 0.27, 0.12, { hub: false }), ...wheel(0, 0.27, -0.55, 0.27, 0.12, { hub: false }),
      bx(0.34, 0.55, 0.24, '#3f6fb5', 0, 1.2, -0.25), sph(0.11, '#8a5a36', 0, 1.65, -0.22), sph(0.125, '#2b2b2b', 0, 1.7, -0.22), bx(0.5, 0.05, 0.05, '#222', 0, 1.08, 0.38), bx(0.12, 0.45, 0.14, '#2a2e3a', 0.12, 0.88, -0.05), bx(0.12, 0.45, 0.14, '#2a2e3a', -0.12, 0.88, -0.05));
    h.push(bx(0.14, 0.1, 0.05, '#fff6d8', 0, 0.98, 0.7)); t.push(bx(0.14, 0.06, 0.05, '#ff2a1a', 0, 0.75, -0.72));
  }
  return { body: merge(b), tails: merge(t), heads: merge(h) };
}
const GEOS = {};
export const geoFor = (k, o) => { const key = k + (o ? JSON.stringify(o) : ''); return GEOS[key] || (GEOS[key] = buildKind(k, o)); };
