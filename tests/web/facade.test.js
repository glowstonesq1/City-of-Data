import test from 'node:test'; import assert from 'node:assert/strict';
import { facadeParts, skylineTowers, frame, BAY, FLOOR } from '../../docs/game/facade.js';

const plot = (o = {}) => ({ x0: 10, x1: 22, z0: 19, z1: 30, front: 'S', style: 'apt', floors: 4, shop: true, tank: false, ...o });
const GH = 3.6, H = (p, gh = GH) => gh + (p.floors - 1) * FLOOR;
// outward distance of a part's centre from the facade plane, along the street normal
const outward = (p, q) => { const F = frame(p); return (q.x - F.fx) * F.nx + (q.z - F.fz) * F.nz; };

test('frame: S/N/E/W put the outward normal and facade on the right sides', () => {
  for (const [k, nx, nz] of [['S', 0, 1], ['N', 0, -1], ['E', 1, 0], ['W', -1, 0]]) { const F = frame(plot({ front: k })); assert.equal(F.nx, nx); assert.equal(F.nz, nz); }
  assert.equal(frame(plot({ front: null })), null);
});
test('same plot -> same parts; moving the plot changes them (seeded from position, not from call order)', () => {
  const a = facadeParts(plot(), GH), b = facadeParts(plot(), GH); assert.deepEqual(a, b);
  const c = facadeParts(plot({ x0: 40, x1: 52 }), GH); assert.notDeepEqual(a.map(q => q.m + q.w + q.h), c.map(q => q.m + q.w + q.h));
});
test('on every side the dressing hangs on the street side of the wall, never behind or inside the building', () => {
  for (const front of ['N', 'S', 'E', 'W']) for (const style of ['chawl', 'apt']) {
    const p = plot({ front, style, x1: front === 'E' || front === 'W' ? 18 : 22, z1: front === 'E' || front === 'W' ? 30 : 30 }), parts = facadeParts(p, GH).filter(q => q.y < H(p) - 0.5);
    assert.ok(parts.length > 8, `${front}/${style}: dressed (${parts.length})`);
    for (const q of parts) { const o = outward(p, q); assert.ok(o > -0.01 && o < 1.8, `${front}/${style} ${q.m} outward ${o.toFixed(2)}`); }
  }
});
test('floors: nothing on the ground floor except pipes and signs, one dressing band per upper floor, nothing above the roof line except rooftop items', () => {
  const p = plot({ floors: 5, style: 'chawl' }), parts = facadeParts(p, GH), top = H(p);
  const ledges = parts.filter(q => q.m === 'concrete' && q.h === 0.16 && q.d === 0.56); assert.equal(ledges.length, p.floors - 1);
  for (const q of parts.filter(q => q.y < top)) assert.ok(q.y - q.h / 2 >= 0 && q.y + q.h / 2 <= top + 0.01 || q.h > top - 1, `part within the wall height: y=${q.y} h=${q.h}`);
  const blade = q => q.m === 'flat' && q.w === 0.06, pipe = q => q.m === 'metal' && q.h > 5;                       // the two things allowed down at street level
  const lowest = Math.min(...parts.filter(q => !blade(q) && !pipe(q) && q.y < top).map(q => q.y - q.h / 2)); assert.ok(lowest >= GH - 0.1, `balcony level starts above the shopfront: ${lowest}`);
});
test('balconies and railings are real geometry that projects out: apt balcony slabs are 1.2 m deep, chawl verandahs 0.56 m', () => {
  const apt = facadeParts(plot({ style: 'apt', floors: 6, x1: 34 }), GH), chawl = facadeParts(plot({ style: 'chawl', floors: 6 }), GH);
  assert.ok(apt.some(q => q.d === 1.2 && q.m === 'concrete'), 'apt has balcony slabs'); assert.ok(chawl.some(q => q.d === 0.56 && q.m === 'concrete'), 'chawl has a verandah');
  assert.ok(chawl.some(q => q.m === 'flat' && q.d === 0.03 && q.h > 0.5), 'chawl bays get washing hung on the rail (at least one in six floors)');
});
test('bays follow the 3 m texture grid: balcony centres sit on bay centres', () => {
  const p = plot({ style: 'apt', floors: 6, x0: 0, x1: 12, front: 'S' }), F = frame(p), slabs = facadeParts(p, GH).filter(q => q.d === 1.2 && q.m === 'concrete');
  assert.ok(slabs.length > 3);
  for (const q of slabs) { const a = q.x - F.fx + 6, bay = (a - BAY / 2) / BAY; assert.ok(Math.abs(bay - Math.round(bay)) < 1e-6, `centre ${a} is not a bay centre`); }
});
test('plots with no street front still get a roofline, and nothing is generated on a wall', () => {
  const parts = facadeParts(plot({ front: null, floors: 5, style: 'chawl', shop: false }), 3.4); assert.ok(parts.every(q => q.y > 3.4 * 4), 'rooftop only');
});
test('skyline: outside the playable bounds, deterministic, plausible heights, on all four sides but the sea', () => {
  const B = { x0: -127, x1: 330, z0: -97, z1: 330 }, a = skylineTowers(B), b = skylineTowers(B); assert.deepEqual(a, b); assert.ok(a.length > 50 && a.length < 160, 'count ' + a.length);
  for (const t of a) { assert.ok(t.h >= 34 && t.h <= 140, 'height ' + t.h); const inside = t.x + t.w / 2 > B.x0 && t.x - t.w / 2 < B.x1 && t.z + t.d / 2 > B.z0 && t.z - t.d / 2 < B.z1; assert.ok(!inside, `tower at ${t.x | 0},${t.z | 0} overlaps the playable area`); }
  assert.ok(a.some(t => t.z < B.z0) && a.some(t => t.x < B.x0) && a.some(t => t.x > B.x1) && a.some(t => t.z > B.z1), 'all sides');
  assert.ok(a.every(t => t.z < B.z1 + 0 || t.z > B.z1 + 150), 'nothing between the seafront and the far shore (that is open water)');
  assert.notDeepEqual(skylineTowers(B, 1), a);
});
