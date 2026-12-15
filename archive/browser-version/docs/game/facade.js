/* Facade and roofline dressing: real projecting geometry (ledges, balconies, railings, AC units, drainpipes, blade signs, laundry, rooftop clutter)
   so a building catches light and casts shadow instead of being a textured box. Pure: no three.js, no DOM. It returns a list of boxes in world
   coordinates, world.js turns them into merged geometry. Seeded per plot (from its position), so the layout never depends on the order other
   things were generated in, and the same city always dresses the same way (tested in tests/web/facade.test.js).

   Layout rules come from the facade texture: bays are 3 m wide, counted from the left edge as seen from outside, and floors are 3.4 m. */
import { makeRng } from './rng.js';

export const BAY = 3, FLOOR = 3.4;
const LAUNDRY = [0xd33a2f, 0x2f7bd3, 0xf2c200, 0x3aa65a, 0xe58bb5, 0xf4efe6, 0xe07a1f];
const POTS = [0xb5603a, 0x9c4f2f];
const BLADE = [0xc0392b, 0x1f5fa8, 0x2e7d5b, 0xe0a100, 0x7b4a8c, 0xf4efe6];
const AC = [0xdfe2e4, 0xd0d4d6, 0xe8e6df];

/** side -> where the facade is, which way "outside" points, and the rotation that turns a box's local +z toward the street. */
export function frame(p) {
  const k = p.front, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
  if (k === 'S') return { ry: 0, fx: cx, fz: p.z1, sw: p.x1 - p.x0, nx: 0, nz: 1 };
  if (k === 'N') return { ry: Math.PI, fx: cx, fz: p.z0, sw: p.x1 - p.x0, nx: 0, nz: -1 };
  if (k === 'E') return { ry: Math.PI / 2, fx: p.x1, fz: cz, sw: p.z1 - p.z0, nx: 1, nz: 0 };
  if (k === 'W') return { ry: -Math.PI / 2, fx: p.x0, fz: cz, sw: p.z1 - p.z0, nx: -1, nz: 0 };
  return null;
}

/**
 * @param p   plot: { x0,x1,z0,z1, front, style:'chawl'|'apt', floors, shop, tank, h }
 * @param gh  ground-floor height (3.6 with a shopfront, 3.4 without)
 * @returns   [{ m:'concrete'|'metal'|'flat', x,y,z, w,h,d, ry, c }]  (box centre, size, yaw, 0xRRGGBB)
 */
export function facadeParts(p, gh) {
  const out = [], seed = (Math.round(p.x0 * 10) * 73856093) ^ (Math.round(p.z0 * 10) * 19349663) ^ (p.floors * 83492791);
  const rng = makeRng(seed >>> 0), h = p.h ?? (gh + (p.floors - 1) * FLOOR), cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
  const F = frame(p);

  if (F) {
    const { ry, fx, fz, sw } = F, c = Math.cos(ry), s = Math.sin(ry);
    // local (a along the facade to the viewer's right, y up, o outward from the wall) -> world
    const put = (m, a, y, o, w, hh, d, col, yaw = 0) => out.push({ m, x: fx + a * c + o * s, y, z: fz - a * s + o * c, w, h: hh, d, ry: ry + yaw, c: col });
    const nb = Math.max(1, Math.floor(sw / BAY)), bayA = b => -sw / 2 + BAY / 2 + b * BAY;
    for (let k = 1; k < p.floors; k++) {
      const yf = p.shop ? gh + (k - 1) * FLOOR : k * FLOOR;           // top of the floor below = bottom of this storey
      if (p.style === 'chawl') {
        put('concrete', 0, yf + 0.02, 0.28, sw + 0.2, 0.16, 0.56, 0xd9d0bf);                       // continuous verandah slab
        put('metal', 0, yf + 0.98, 0.54, sw + 0.1, 0.05, 0.05, 0x2a2a2a);                          // railing: top rail ...
        put('metal', 0, yf + 0.52, 0.54, sw + 0.1, 0.03, 0.03, 0x2a2a2a);                          // ... mid rail
        put('metal', 0, yf + 0.3, 0.54, sw + 0.1, 0.5, 0.012, 0x3a3f44);                           // ... and a thin grille panel so it reads as a railing from afar
        for (let b = 0; b < nb; b++) {
          const a = bayA(b);
          if (rng.chance(0.34)) { const n = rng.int(2, 3); for (let i = 0; i < n; i++) put('flat', a - 0.7 + i * 0.62 + rng.range(-0.05, 0.05), yf + 0.62, 0.5, 0.46, rng.range(0.55, 0.85), 0.03, rng.pick(LAUNDRY)); }   // washing on the rail
          else if (rng.chance(0.3)) { put('flat', a + rng.range(-0.6, 0.6), yf + 0.22, 0.32, 0.28, 0.28, 0.28, rng.pick(POTS)); put('flat', a + 0.0, yf + 0.5, 0.32, 0.4, 0.34, 0.4, 0x3f7d3a, Math.PI / 4); }   // potted plant
          if (rng.chance(0.14)) put('flat', a + rng.range(-0.5, 0.5), yf + 1.0, 0.2, 0.7, 0.5, 0.34, rng.pick(AC));                                   // window AC above the slab
        }
      } else {
        put('concrete', 0, yf + 0.02, 0.07, sw + 0.1, 0.16, 0.14, 0xc9ccce);                       // floor band
        for (let b = 0; b < nb; b++) {
          const a = bayA(b);
          if (rng.chance(0.5)) {                                                                    // balcony: slab, glass rail, side rails, top rail
            put('concrete', a, yf + 0.02, 0.6, 2.5, 0.18, 1.2, 0xc9ccce);
            put('flat', a, yf + 0.65, 1.17, 2.5, 0.9, 0.03, 0xa9cbdc);
            put('metal', a, yf + 1.12, 1.17, 2.52, 0.05, 0.07, 0x4a4f52);
            put('flat', a - 1.24, yf + 0.65, 0.62, 0.03, 0.9, 1.12, 0xa9cbdc); put('flat', a + 1.24, yf + 0.65, 0.62, 0.03, 0.9, 1.12, 0xa9cbdc);
            if (rng.chance(0.45)) put('flat', a + rng.range(-0.8, 0.8), yf + 0.36, 0.38, 0.72, 0.52, 0.36, rng.pick(AC));
            else if (rng.chance(0.3)) put('flat', a + rng.range(-0.7, 0.7), yf + 0.55, 0.9, 0.4, 0.3, 0.4, 0x3f7d3a, Math.PI / 4);
          } else if (rng.chance(0.4)) { put('flat', a + rng.range(-0.4, 0.4), yf + 1.0, 0.2, 0.74, 0.5, 0.36, rng.pick(AC)); put('flat', a, yf + 1.0, 0.39, 0.5, 0.3, 0.02, 0x555a5e); }   // wall AC and its grille
        }
      }
    }
    if (rng.chance(0.55)) put('metal', rng.chance(0.5) ? -sw / 2 + 0.3 : sw / 2 - 0.3, h / 2, 0.08, 0.09, h - 0.3, 0.09, 0x5a5f62);                       // drainpipe
    if (p.shop && rng.chance(0.4)) put('flat', rng.range(-sw / 2 + 1, sw / 2 - 1), 3.0, 0.5, 0.06, 1.3, 0.8, rng.pick(BLADE));                              // projecting blade sign above the shop
  }

  // roofline (all plots, street-facing or not): lean-to shed on chawls, dishes, a second tank, an aerial
  const rx = () => p.x0 + (p.x1 - p.x0) * rng.range(0.2, 0.8), rz = () => p.z0 + (p.z1 - p.z0) * rng.range(0.2, 0.8);
  const at = (m, x, y, z, w, hh, d, col, yaw = 0) => out.push({ m, x, y, z, w, h: hh, d, ry: yaw, c: col });
  if (p.style === 'chawl' && rng.chance(0.4)) { const x = rx(), z = rz(), yaw = rng.pick([0, Math.PI / 2]); at('flat', x, h + 0.9, z, 2.6, 0.05, 1.8, rng.pick([0x2f6fb0, 0x6b7f8c, 0x8a5a3c]), yaw); for (const [dx, dz] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) at('flat', x + dx * Math.cos(yaw) + dz * Math.sin(yaw), h + 0.45, z - dx * Math.sin(yaw) + dz * Math.cos(yaw), 0.06, 0.9, 0.06, 0x5b3d22); }
  if (rng.chance(0.45)) { const x = rx(), z = rz(); at('metal', x, h + 0.55, z, 0.7, 0.05, 0.7, 0xd8dcde, 0.6); at('metal', x, h + 0.3, z, 0.05, 0.5, 0.05, 0x666a6d); }
  if (rng.chance(0.3)) { const x = rx(), z = rz(); at('metal', x, h + 1.6, z, 0.04, 3.2, 0.04, 0x888888); at('metal', x, h + 2.6, z, 0.9, 0.03, 0.03, 0x888888); at('metal', x, h + 3.0, z, 0.6, 0.03, 0.03, 0x888888); }
  return out;
}

/**
 * Distant skyline: towers outside the playable bounds on the north, west and east edges, and a far shore across the bay to the south.
 * They are only seen through the fog (clear weather, long streets), which is what gives the streets a sense of scale and place.
 * Own seeded RNG: adding or removing a tower never changes anything else in the world.
 * @returns [{ x, z, w, d, h, c, step }]   centre x/z, footprint, height, tint, and a stepped crown (second, narrower block) if step > 0
 */
export function skylineTowers(bounds, seed = 4417) {
  const rng = makeRng(seed), out = [], TINT = [0xb9c0c6, 0xc9c2b4, 0xa9b4bd, 0xd2cdc3, 0x9ea8b2, 0xbfb6a8];
  const tower = (x, z, hMin, hMax) => { const h = rng.range(hMin, hMax); out.push({ x, z, w: rng.range(16, 34), d: rng.range(16, 30), h, c: rng.pick(TINT), step: rng.chance(0.45) ? rng.range(0.12, 0.25) * h : 0 }); };
  const { x0, x1, z0, z1 } = bounds;
  for (let x = x0 - 90; x < x1 + 140; x += rng.range(28, 44)) tower(x, z0 - rng.range(45, 170), 38, 120);                       // north
  for (let z = z0 - 40; z < z1 - 20; z += rng.range(32, 50)) { tower(x0 - rng.range(45, 160), z, 34, 105); tower(x1 + rng.range(45, 160), z, 34, 105); }   // west, east
  for (let x = x0 - 150; x < x1 + 200; x += rng.range(34, 56)) tower(x, z1 + rng.range(190, 300), 45, 140);                        // far shore across the bay
  return out;
}
