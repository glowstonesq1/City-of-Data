/* Hard-surface props modelled in Sculta (assets/models/*.sculta), built to docs/assets/*.glb by scripts/build-models.mjs.
   bakeGltf() turns a glTF scene into plain vertex-coloured geometry that merges into the city's batches (one draw call per
   material, not one per prop). Colours come from each glTF material's base colour; a material with emissive light goes to the
   'glow' batch. loadModels() never throws: a missing or broken file just means the caller uses its procedural fallback. */
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const MODEL_FILES = { lighthouse: '../assets/lighthouse.glb' };

/** Pure (no DOM): glTF root -> [{ glow, geo }] with position, normal, uv, color only, transforms baked in. */
export function bakeGltf(root) {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const c = new THREE.Color(1, 1, 1);
    c.copy(mat && mat.color ? mat.color : c);
    const glow = !!(mat && mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.01 && mat.emissiveIntensity > 0);
    if (glow) c.copy(mat.emissive);
    const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    out.push({ glow, geo: g });
  });
  return out;
}

/** -> { lighthouse: { parts, size:[x,y,z] }, ... }. Failures are skipped with one console.warn each. */
export async function loadModels(files = MODEL_FILES, base = import.meta.url) {
  const loader = new GLTFLoader(), res = {};
  await Promise.all(Object.entries(files).map(async ([name, rel]) => {
    try {
      const gltf = await loader.loadAsync(new URL(rel, base).href);
      const parts = bakeGltf(gltf.scene), box = new THREE.Box3().setFromObject(gltf.scene), s = box.getSize(new THREE.Vector3());
      if (parts.length) res[name] = { parts, size: [s.x, s.y, s.z], minY: box.min.y };
    } catch (err) { console.warn('model "' + name + '" not loaded, using the procedural version:', err.message || err); }
  }));
  return res;
}

/** Fresh geometry clones moved to (x, z) on the ground and turned by ry, ready for Batches.add(mat, geo). */
export function instanceModel(model, x, z, ry = 0) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, -model.minY, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
  return model.parts.map(p => ({ glow: p.glow, geo: p.geo.clone().applyMatrix4(m) }));
}
