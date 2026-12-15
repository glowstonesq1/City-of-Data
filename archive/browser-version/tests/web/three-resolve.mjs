// Lets Node tests `import 'three'` and get the exact vendored build the browser loads (no node_modules in this repo).
import { register } from 'node:module';
const vendor = new URL('../../docs/vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(vendor)}, shortCircuit: true } : n(s, c); }`));
