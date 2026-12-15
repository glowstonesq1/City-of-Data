import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './three-resolve.mjs';
const THREE = await import('three');
const { GLTFLoader } = await import('../../docs/vendor/GLTFLoader.js');
const { bakeGltf, instanceModel, loadModels } = await import('../../docs/game/models.js');

const load = file => new Promise((res, rej) => {
  const b = readFileSync(new URL('../../docs/assets/' + file, import.meta.url));
  new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej);
});

test('lighthouse GLB bakes to upright, vertex-coloured, mergeable geometry', async () => {
  const gltf = await load('lighthouse.glb');
  const parts = bakeGltf(gltf.scene);
  assert.equal(parts.length, 9, 'six bands, gallery, lantern, roof');
  const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
  const s = box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(s.y - 18.1) < 0.05, 'height is the Sculta Z extent on three Y: ' + s.y);
  assert.ok(Math.abs(s.x - 4) < 0.05 && Math.abs(s.z - 4) < 0.05, 'footprint 4 m across');
  assert.ok(Math.abs(box.min.y) < 1e-6, 'stands on y = 0');
  for (const p of parts) assert.deepEqual(Object.keys(p.geo.attributes).sort(), ['color', 'normal', 'position', 'uv']);
  const glow = parts.filter(p => p.glow); assert.equal(glow.length, 1, 'only the lantern emits light');
  const red = parts.filter(p => { const c = p.geo.attributes.color; return c.getX(0) > 0.3 && c.getY(0) < 0.1; });
  assert.equal(red.length, 3, 'three red bands');
});

test('instanceModel moves clones and leaves the source untouched', async () => {
  const parts = bakeGltf((await load('lighthouse.glb')).scene);
  const m = { parts, minY: 0 };
  const a = instanceModel(m, 100, 50, 0), b = instanceModel(m, -7, 3, Math.PI / 2);
  a[0].geo.computeBoundingBox(); const cx = (a[0].geo.boundingBox.min.x + a[0].geo.boundingBox.max.x) / 2;
  assert.ok(Math.abs(cx - 100) < 0.5, 'placed at x=100: ' + cx);
  assert.notEqual(a[0].geo, parts[0].geo); assert.notEqual(a[0].geo, b[0].geo);
  parts[0].geo.computeBoundingBox(); assert.ok(Math.abs(parts[0].geo.boundingBox.max.x) < 3, 'source geometry not mutated');
});

test('bakeGltf applies node transforms (needed for any future prop built with group/inst)', () => {
  const root = new THREE.Group(), kid = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
  kid.position.set(10, 2, -3); kid.rotation.y = Math.PI / 2; kid.scale.set(2, 1, 1); root.add(kid);
  const [p] = bakeGltf(root); p.geo.computeBoundingBox(); const b = p.geo.boundingBox;
  assert.ok(Math.abs((b.min.x + b.max.x) / 2 - 10) < 1e-6 && Math.abs((b.min.z + b.max.z) / 2 + 3) < 1e-6, 'moved to the node position');
  assert.ok(Math.abs(b.max.z - b.min.z - 2) < 1e-6 && Math.abs(b.max.x - b.min.x - 1) < 1e-6, 'x-stretch turned onto z by the 90 degree rotation');
});

test('loadModels never throws: a missing or unreadable file just leaves that prop to its procedural fallback', async () => {
  const warn = console.warn, seen = []; console.warn = (...a) => seen.push(a.join(' '));
  try { const m = await loadModels({ nope: './does-not-exist.glb' }, import.meta.url); assert.deepEqual(Object.keys(m), []); } finally { console.warn = warn; }
  assert.equal(seen.length, 1); assert.match(seen[0], /nope/);
});
