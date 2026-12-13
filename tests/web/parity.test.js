// Run: node --test tests/web
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const M2 = require('../../docs/m002.js');

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, '../../content/fixtures/m002_golden.json'), 'utf8'));
const auditSet = M2.generate(500, 500, 999);

golden.forEach((g, i) => test(`matches C# golden case ${i} (${g.residents}/${g.visitors} weighted=${g.weighted})`, () => {
  const d = M2.generate(g.residents, g.visitors, 7);
  const m = M2.train(d, g.weighted ? M2.balancedWeights(d) : null);
  const a = M2.audit(m, auditSet);
  assert.ok(Math.abs(m.w1 - g.w1) < 1e-6 && Math.abs(m.w2 - g.w2) < 1e-6 && Math.abs(m.bias - g.bias) < 1e-6, `weights ${m.w1},${m.w2},${m.bias}`);
  assert.ok(Math.abs(a.groups[0].accuracy - g.residentsAcc) < 1e-9, 'residents accuracy');
  assert.ok(Math.abs(a.groups[1].accuracy - g.visitorsAcc) < 1e-9, 'visitors accuracy');
}));

test('too-small groups are reported, not scored', () => {
  const m = M2.train(M2.generate(100, 100, 1));
  const r = M2.audit(m, M2.generate(200, 10, 3));
  assert.deepStrictEqual(r.tooSmall, [1]);
  assert.strictEqual(r.flagged, false);
  assert.strictEqual(r.worstGroup, null);
});
