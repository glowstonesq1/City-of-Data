import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { paint, lerp, clamp } from './util.js';

/** Railway: station building, island + side platforms, tracks, footbridge, trains on a timetable. */
export function buildStation(W, h) {
  const { B, M, T, bx, cy, sp, planeXZ, place, boxG, addCollider, signQuad } = h;
  const scene = W.scene;
  const P1 = { z0: -52, z1: -44 }, P2 = { z0: -68, z1: -60 }, TRK1 = -56, TRK2 = -72, PY = 0.45;

  /* station building: sandstone with red-brick bands, clock tower, passage in the middle */
  const wallM = M.wall, sand = 0xd9c7a0, brick = 0x9a4a38;
  bx(wallM, -15, 4.5, -39, 18, 9, 10, sand, 0, [6, 6]); bx(wallM, 15, 4.5, -39, 18, 9, 10, sand, 0, [6, 6]);
  bx(wallM, 0, 7.5, -39, 12, 3, 10, sand, 0, [6, 6]);                                   // lintel over the passage
  for (const s of [-1, 1]) { bx(M.flat, s * 15, 3.7, -33.9, 18.2, 0.5, 0.3, brick); bx(M.flat, s * 15, 8.8, -33.9, 18.4, 0.5, 0.5, brick); }
  bx(M.flat, 0, 9.2, -39, 25, 0.6, 11, 0x8a4a38);                                       // cornice/roof
  bx(wallM, 0, 12.5, -39, 6.5, 6, 6.5, 0xe2d2ae, 0, [6, 6]); bx(M.flat, 0, 15.8, -39, 7.4, 0.6, 7.4, brick);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; sp(M.flat, Math.cos(a) * 2.4, 16.6, -39 + Math.sin(a) * 2.4, 0.01); }
  B.add(M.flat, paint(place(new THREE.ConeGeometry(4.2, 3.2, 4).rotateY(Math.PI / 4), 0, 17.6, -39), 0x7a3a2a));
  for (const s of [-1, 1]) B.add(M.flat, paint(place(new THREE.ConeGeometry(2.2, 2.6, 8), s * 22.6, 10.5, -34.8), 0x7a3a2a));
  // clock face
  { const cc = document.createElement('canvas'); cc.width = cc.height = 128; const g = cc.getContext('2d'); g.fillStyle = '#f6f1e2'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 6; g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 24); g.moveTo(64, 64); g.lineTo(92, 74); g.stroke();
    const t = new THREE.CanvasTexture(cc); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.CircleGeometry(2, 24), new THREE.MeshBasicMaterial({ map: t })); m.position.set(0, 12.6, -35.7); scene.add(m); }
  signQuad('SHIVNERI ROAD', 0, 8.3, -33.85, 10, 1.4, 0);
  // arches (dark recesses) on the facade wings
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { bx(M.flat, s * (10 + i * 5.2), 2.2, -33.88, 2.6, 3.8, 0.1, 0x2a2018); bx(M.flat, s * (10 + i * 5.2), 4.4, -33.88, 2.6, 0.6, 0.12, 0x2a2018); }
  bx(M.concrete, 0, 0.03, -39, 12, 0.02, 10, 0xb9b2a4);
  addCollider(-24, -6, -44, -34, 0, 9, 'station'); addCollider(6, 24, -44, -34, 0, 9, 'station'); addCollider(-6, 6, -44, -34, 4.6, 9.2, 'lintel').noBlock = true;
  addCollider(-3.5, 3.5, -42, -36, 9.2, 18, 'tower').noBlock = true;

  /* platforms, tracks */
  const plat = (z0, z1) => { bx(M.concrete, 0, PY / 2, (z0 + z1) / 2, 120, PY, z1 - z0, 0xffffff, 0, [4, 4]); bx(M.marking, 0, PY + 0.01, z0 + (z0 === P1.z0 ? 0.35 : 0.35), 120, 0.02, 0.3, 0xf2c200); bx(M.marking, 0, PY + 0.01, z1 - 0.35, 120, 0.02, 0.3, 0xf2c200); const c = addCollider(-60, 60, z0, z1, 0, PY, 'platform'); c.walk = true; };
  plat(P1.z0, P1.z1); plat(P2.z0, P2.z1);
  const trackBed = z => { planeXZ(M.ballast, -128, 128, z - 3.4, z + 3.4, 0.03, 4); for (const o of [-0.72, 0.72]) bx(M.metal, 0, 0.14, z + o, 256, 0.12, 0.1, 0x7b8088); for (let x = -127; x < 127; x += 0.9) bx(M.flat, x, 0.08, z, 0.25, 0.08, 2.2, 0x4a3a2c); };
  trackBed(TRK1); trackBed(TRK2); planeXZ(M.ground, -128, 128, -97, -78, 0.0, 16);
  // barriers so nobody walks onto the live tracks
  for (const [x0, x1, z0, z1] of [[-128, 128, -60, -52], [-128, 128, -78, -69.2], [-128, 128, -97, -78], [60, 128, -52, -44], [-128, -60, -52, -44], [60, 128, -68, -60], [-128, -60, -68, -60], [-128, -6, -44.6, -44], [6, 128, -44.6, -44]]) { const c = addCollider(x0, x1, z0, z1, 0, 4, 'rail'); c.noCam = true; }
  // fence along the south side + boundary wall behind
  bx(M.flat, 0, 1.2, -78.5, 256, 2.4, 0.3, 0x8a8f94); for (const s of [-1, 1]) bx(M.flat, s * 67, 0.9, -44.3, 122, 1.8, 0.16, 0x6c7176);
  // canopies + columns + lights
  const canopy = (z0, z1) => { bx(M.flat, -7.5, 4.9, (z0 + z1) / 2, 75, 0.16, z1 - z0 + 1.2, 0x6f8793); for (let x = -42; x <= 28; x += 10) for (const z of [z0 + 1.2, z1 - 1.2]) { cy(M.flat, x, 2.4, z, 0.1, 0.1, 4.8, 0x4d5459, 6); addCollider(x - 0.12, x + 0.12, z - 0.12, z + 0.12, 0, 4.8, 'col'); } for (let x = -40; x <= 26; x += 8) { B.add(M.glow, paint(place(new THREE.BoxGeometry(1.2, 0.08, 0.2), x, 4.6, (z0 + z1) / 2), 0xfff2d0)); W.lamps.push({ x, y: 4.6, z: (z0 + z1) / 2 }); } };
  canopy(P1.z0, P1.z1); canopy(P2.z0, P2.z1);
  const board = (x, z, ry) => { cy(M.metal, x, 1.4, z, 0.04, 0.04, 2.8, 0x333, 5); signQuad('SHIVNERI ROAD', x, 2.7, z + Math.sign(Math.cos(ry)) * 0.04, 2.2, 0.35, ry); signQuad('SHIVNERI ROAD', x, 2.7, z - Math.sign(Math.cos(ry)) * 0.04, 2.2, 0.35, ry + Math.PI); };
  board(-18, (P1.z0 + P1.z1) / 2, 0); board(18, (P1.z0 + P1.z1) / 2, 0); board(-18, (P2.z0 + P2.z1) / 2, 0); board(18, (P2.z0 + P2.z1) / 2, 0);
  for (const z of [(P1.z0 + P1.z1) / 2 + 1.5, (P2.z0 + P2.z1) / 2 + 1.5]) for (const x of [-30, -8, 12]) { bx(M.flat, x, PY + 0.45, z, 1.8, 0.08, 0.5, 0x7a5532); bx(M.flat, x, PY + 0.2, z, 0.1, 0.4, 0.4, 0x4a3a2a); addCollider(x - 0.9, x + 0.9, z - 0.3, z + 0.3, 0, PY + 0.5, 'bench'); }

  /* footbridge at x=34 */
  const bx0 = 32.5, bx1 = 35.5, DY = 6.2;
  bx(M.concrete, 34, DY - 0.15, -52.25, 3, 0.3, 32.5, 0xffffff, 0, [4, 4]);
  const deck = addCollider(bx0, bx1, -68.5, -36, DY - 0.3, DY, 'deck'); deck.walk = true; deck.noCam = true;
  for (const side of [bx0 + 0.08, bx1 - 0.08]) { const east = side > 34; for (const [z0, z1] of east ? [[-68.5, -51.2], [-46.8, -36]] : [[-68.5, -36]]) { bx(M.flat, side, DY + 0.55, (z0 + z1) / 2, 0.1, 1.1, z1 - z0, 0x9aa2a8); const c = addCollider(side - 0.06, side + 0.06, z0, z1, DY, DY + 1.2, 'rail'); c.noCam = true; } }
  bx(M.flat, 34, DY + 3.1, -52.25, 3.6, 0.12, 32.8, 0x7e8f98); for (const z of [-67.5, -37]) for (const s of [bx0, bx1]) cy(M.flat, s, DY + 1.55, z, 0.06, 0.06, 3.1, 0x4d5459, 6);
  for (const z of [-40, -53, -59, -71]) for (const s of [bx0 + 0.3, bx1 - 0.3]) { cy(M.concrete, s, DY / 2, z, 0.28, 0.32, DY, 0xb9b2a4, 8); addCollider(s - 0.3, s + 0.3, z - 0.3, z + 0.3, 0, DY, 'pillar').noCam = true; }
  // forecourt stair ramp (visual: sloped slab + steps) and platform ramps
  const stairs = (axis, a0, a1, b0, b1, ya, yb, wx0, wx1, wz0, wz1) => { /* slab */ const len = axis === 'z' ? Math.abs(wz1 - wz0) : Math.abs(wx1 - wx0), hh = Math.abs(ya - yb), L = Math.hypot(len, hh), g = new THREE.BoxGeometry(axis === 'z' ? 3 : L, 0.3, axis === 'z' ? L : 3); const slope = Math.atan2(hh, len);
    const cx = (wx0 + wx1) / 2, cz = (wz0 + wz1) / 2, cyy = (ya + yb) / 2 - 0.15;
    const e = new THREE.Euler(axis === 'z' ? (ya > yb ? -slope : slope) * (wz1 > wz0 ? 1 : 1) : 0, 0, axis === 'x' ? (ya > yb ? -slope : slope) : 0); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(cx, cyy, cz), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1))); B.add(M.concrete, paint(g, 0xb9b2a4));
    const n = 16; for (let i = 0; i <= n; i++) { const t = i / n; const y = lerp(ya, yb, t); if (axis === 'z') bx(M.flat, (wx0 + wx1) / 2, y + 0.03, lerp(wz0, wz1, t), 3, 0.06, 0.12, 0x8a857b); else bx(M.flat, lerp(wx0, wx1, t), y + 0.03, (wz0 + wz1) / 2, 0.12, 0.06, 3, 0x8a857b); } };
  // forecourt ramp: top (y=DY) at z=-36, bottom (y=0) at z=-22, running along +z
  W.ramps.push({ x0: bx0, x1: bx1, z0: -36, z1: -22, axis: 'z', a: DY, b: 0 }); stairs('z', 0, 0, 0, 0, DY, 0, bx0, bx1, -36, -22);
  for (const s of [bx0 - 0.1, bx1 + 0.1]) { const c = addCollider(s - 0.1, s + 0.1, -36, -22, 0, 7, 'stairwall'); c.noCam = true; bx(M.flat, s, 1.8, -29, 0.12, 3.6, 14, 0x9aa2a8); }
  W.ramps.push({ x0: bx1, x1: 48, z0: -51, z1: -47, axis: 'x', a: DY, b: PY }); stairs('x', 0, 0, 0, 0, DY, PY, bx1, 48, -49, -49);
  W.ramps.push({ x0: bx1, x1: 48, z0: -67.5, z1: -63.5, axis: 'x', a: DY, b: PY }); { const g = []; } stairs('x', 0, 0, 0, 0, DY, PY, bx1, 48, -65.5, -65.5);
  W.anchors.bridgeTop = { x: 34, z: -52, y: DY };

  /* trains */
  const coachLen = 8, N = 9, gap = 0.25;
  const mkTrain = () => {
    const body = [], sides = [], glow = [];
    for (let i = 0; i < N; i++) {
      const cx = (i - (N - 1) / 2) * (coachLen + gap);
      body.push(paint(place(new THREE.BoxGeometry(coachLen, 3.5, 3), cx, 2.35, 0), 0xe4dfcf), paint(place(new THREE.BoxGeometry(coachLen, 0.3, 3.1), cx, 4.2, 0), 0x4a5056), paint(place(new THREE.BoxGeometry(coachLen - 0.4, 0.5, 2.6), cx, 0.65, 0), 0x2a2d30));
      for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(coachLen, 3.4); sides.push(paint(place(g, cx, 2.35, s * 1.505, s > 0 ? 0 : Math.PI), 0xffffff)); }
    }
    for (const s of [-1, 1]) for (const z of [-0.9, 0.9]) glow.push(paint(place(new THREE.BoxGeometry(0.1, 0.3, 0.4), s * (N * (coachLen + gap) / 2 - 0.1), 1.6, z), s > 0 ? 0xfff6d8 : 0xff3322));
    const grp = new THREE.Group();
    const m1 = new THREE.Mesh(mergeGeometries(body.map(g => g.index ? g : g.toNonIndexed())), M.flat); const m2 = new THREE.Mesh(mergeGeometries(sides), M.coach); const m3 = new THREE.Mesh(mergeGeometries(glow), M.glow);
    [m1, m2, m3].forEach(m => { m.castShadow = m !== m3; m.receiveShadow = true; grp.add(m); });
    scene.add(grp); return grp;
  };
  const trains = [{ z: TRK1, dir: 1, t: 4, state: 'approach', mesh: mkTrain(), x: -400 }, { z: TRK2, dir: -1, t: -14, state: 'idle', mesh: mkTrain(), x: 400 }];
  const D = 240, TA = 22, TD = 22, DWELL = 16;
  const station = { trains, spots: [], P1, P2, PY, listeners: [] };
  trains.forEach(tr => { tr.mesh.position.set(tr.x, 0, tr.z); tr.idle = 8; });
  station.update = dt => {
    for (const tr of trains) {
      tr.t += dt;
      if (tr.state === 'idle') { if (tr.t > 0) { tr.state = 'approach'; tr.t = 0; } tr.x = tr.dir * -400; }
      else if (tr.state === 'approach') { const u = clamp(tr.t / TA, 0, 1); tr.x = tr.dir * (-D * (1 - u) * (1 - u)); tr.speed = tr.dir * (2 * D / TA) * (1 - u); if (u >= 1) { tr.state = 'dwell'; tr.t = 0; station.listeners.forEach(f => f('stopped', tr)); } }
      else if (tr.state === 'dwell') { tr.x = 0; tr.speed = 0; if (tr.t > DWELL) { tr.state = 'depart'; tr.t = 0; station.listeners.forEach(f => f('departing', tr)); } }
      else if (tr.state === 'depart') { const u = clamp(tr.t / TD, 0, 1); tr.x = tr.dir * D * u * u; tr.speed = tr.dir * (2 * D / TD) * u; if (u >= 1) { tr.state = 'idle'; tr.t = -(10 + Math.random() * 20); } }
      tr.mesh.position.x = tr.x; tr.mesh.visible = Math.abs(tr.x) < 330;
      tr.doorsOpen = tr.state === 'dwell';
    }
  };
  station.nearestTrainSpeed = (x, z) => { let best = 0, bd = 1e9; for (const tr of trains) { const d = Math.hypot(tr.x - x, tr.z - z); if (d < bd) { bd = d; best = Math.abs(tr.speed || 0); } } return { dist: bd, speed: best }; };
  // standing spots on platforms (by door)
  for (let i = 0; i < N; i++) { const x = (i - (N - 1) / 2) * (coachLen + gap); station.spots.push({ x: x + 2, z: P1.z0 + 1.2, plat: 1 }, { x: x - 2, z: P2.z1 - 1.2, plat: 2 }); }
  return station;
}
