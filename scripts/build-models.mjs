#!/usr/bin/env node
// Rebuilds docs/assets/*.glb from assets/models/*.sculta with Sculta (https://github.com/wrong-nebula/sculta, WASM build from npm).
// The GLBs are committed, so players and CI never need this. Run it only after editing a .sculta file:
//   node scripts/build-models.mjs            (uses `sculta` on PATH, else `npx -y -p sculta-3d sculta`)
import { readdirSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), src = path.join(root, 'assets/models'), out = path.join(root, 'docs/assets');
mkdirSync(out, { recursive: true });
const onPath = spawnSync('sculta', ['--version']).status === 0;
let failed = 0;
for (const f of readdirSync(src).filter(f => f.endsWith('.sculta'))) {
  const name = f.replace(/\.sculta$/, ''), args = ['eval', '--scene', '--strict', '--out', path.join(out, name + '.glb'), path.join(src, f)];
  const r = onPath ? spawnSync('sculta', args, { encoding: 'utf8' }) : spawnSync('npx', ['-y', '-p', 'sculta-3d', 'sculta', ...args], { encoding: 'utf8' });
  const head = (r.stdout || '').split('\n')[0];
  if (r.status !== 0 || !head.startsWith('OK')) { failed++; console.error(`FAIL ${name}: ${(r.stdout || '') + (r.stderr || '')}`); } else console.log(`ok   ${name}.glb  ${head}`);
}
if (!existsSync(out)) process.exit(2); process.exit(failed ? 1 : 0);
