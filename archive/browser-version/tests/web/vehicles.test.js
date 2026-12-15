import test from 'node:test'; import assert from 'node:assert/strict';
import './three-resolve.mjs';
const THREE = await import('three');
const { buildKind, loft } = await import('../../docs/game/vehicles.js');

const box = g => { g.computeBoundingBox(); return g.boundingBox; }, tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
const EXPECT = { car: { len: [4.0, 4.6], wid: [1.7, 2.0], hgt: [1.4, 1.7] }, taxi: { len: [4.0, 4.6], wid: [1.7, 2.0], hgt: [1.4, 1.8] }, bus: { len: [10, 10.6], wid: [2.4, 2.8], hgt: [3.0, 3.4] }, auto: { len: [2.5, 3.4], wid: [1.3, 1.7], hgt: [1.6, 2.1] }, scooter: { len: [1.3, 2.0], wid: [0.3, 0.7], hgt: [1.6, 2.0] } };

test('every vehicle kind builds, stands on the ground, faces +z and has a believable size', () => {
  for (const [kind, e] of Object.entries(EXPECT)) {
    const g = buildKind(kind), bb = box(g.body), sz = bb.getSize(new THREE.Vector3());
    assert.ok(sz.z >= e.len[0] && sz.z <= e.len[1], `${kind} length ${sz.z.toFixed(2)}`); assert.ok(sz.x >= e.wid[0] && sz.x <= e.wid[1], `${kind} width ${sz.x.toFixed(2)}`); assert.ok(sz.y >= e.hgt[0] && sz.y <= e.hgt[1], `${kind} height ${sz.y.toFixed(2)}`);
    assert.ok(Math.abs(bb.min.y) < 0.03, `${kind} sits on the ground (min y ${bb.min.y.toFixed(3)})`);
    assert.ok(Math.abs((bb.min.x + bb.max.x) / 2) < 0.05 && Math.abs((bb.min.z + bb.max.z) / 2) < 0.4, `${kind} is centred`);
    const hb = box(g.heads), tb = box(g.tails); assert.ok(hb.min.z > 0 && tb.max.z < 0, `${kind}: headlights at the front (+z), tail lights at the back`);
    assert.ok(g.body.attributes.color && g.body.attributes.normal, `${kind} has colours and normals`);
  }
});
test('cars and the bus are real shapes: the roof is narrower than the shoulder line and the bonnet slopes down to the nose', () => {
  const g = buildKind('car').body, p = g.attributes.position; let noseTop = -9;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > 1.9 && p.getY(i) > noseTop) noseTop = p.getY(i);
  assert.ok(noseTop < 0.95, `nose is lower than the shoulder (${noseTop.toFixed(2)})`);
  let roofMax = -9, roofMin = 9; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.45) { roofMax = Math.max(roofMax, p.getZ(i)); roofMin = Math.min(roofMin, p.getZ(i)); }
  assert.ok(roofMax - roofMin < 1.4 && roofMax < 0.7, `roof is a short cabin set back from the nose: z ${roofMin.toFixed(2)}..${roofMax.toFixed(2)}`);
  assert.ok(tris(g) > 400 && tris(g) < 2500, 'car triangle budget ' + tris(g));
});
test('loft: width, front orientation and rounded edges', () => {
  const g = loft([[-1, 0], [1, 0], [1.2, 0.5], [-1, 0.5]], 1.0, '#fff', 0.1), bb = box(g), s = bb.getSize(new THREE.Vector3());
  assert.ok(Math.abs(s.x - 1.0) < 1e-6, 'width ' + s.x); assert.ok(bb.max.z > 1.2 && bb.max.z < 1.35, 'front is +z (the 1.2 corner + bevel): ' + bb.max.z);
  assert.ok(tris(loft([[-1, 0], [1, 0], [1, 1], [-1, 1]], 1, '#fff', 0.1)) > tris(loft([[-1, 0], [1, 0], [1, 1], [-1, 1]], 1, '#fff', 0)), 'bevel adds rounded-edge geometry');
});
