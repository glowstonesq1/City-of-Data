// JS port of src/CityOfData.Core/VendorBias.cs for the web demo.
// C# is the source of truth; tests/web/parity.test.js checks this file against content/fixtures/m002_golden.json.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.M2 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NOISE = 0.05;

  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generate(residents, visitors, seed) {
    const next = mulberry32(seed), out = [];
    for (let g = 0; g < 2; g++) {
      const n = g === 0 ? residents : visitors;
      for (let i = 0; i < n; i++) {
        const f1 = next(), f2 = next(), noise = next();
        let label = (g === 0 ? f1 : f2) > 0.5 ? 1 : 0;
        if (noise < NOISE) label = 1 - label;
        out.push({ f1, f2, group: g, label });
      }
    }
    return out;
  }

  function balancedWeights(data) {
    const counts = {}; data.forEach(c => counts[c.group] = (counts[c.group] || 0) + 1);
    const k = Object.keys(counts).length;
    return data.map(c => data.length / (k * counts[c.group]));
  }

  const prob = (m, c) => 1 / (1 + Math.exp(-(m.w1 * c.f1 + m.w2 * c.f2 + m.bias)));
  const predict = (m, c) => prob(m, c) >= 0.5 ? 1 : 0;

  function train(data, weights, epochs = 2000, lr = 1.0) {
    if (!data.length) throw new Error('no training data');
    if (weights && weights.length !== data.length) throw new Error('weights length must match data');
    const m = { w1: 0, w2: 0, bias: 0 };
    let total = data.length;
    if (weights) { total = 0; for (const w of weights) total += w; }
    for (let e = 0; e < epochs; e++) {
      let g1 = 0, g2 = 0, gb = 0;
      for (let i = 0; i < data.length; i++) {
        const c = data[i];
        const err = (prob(m, c) - c.label) * (weights ? weights[i] : 1.0);
        g1 += err * c.f1; g2 += err * c.f2; gb += err;
      }
      m.w1 -= lr * g1 / total; m.w2 -= lr * g2 / total; m.bias -= lr * gb / total;
    }
    return m;
  }

  function audit(m, test, minGroupSize = 30, gapThreshold = 0.10) {
    if (!test.length) throw new Error('no test data');
    const acc = items => items.filter(c => predict(m, c) === c.label).length / items.length;
    const r = { overall: acc(test), groups: [], tooSmall: [], maxGap: 0, worstGroup: null, flagged: false };
    [0, 1].forEach(g => {
      const items = test.filter(c => c.group === g);
      if (!items.length) return;
      if (items.length < minGroupSize) { r.tooSmall.push(g); return; }
      r.groups.push({ group: g, count: items.length, accuracy: acc(items) });
    });
    if (r.groups.length >= 2) {
      const worst = r.groups.reduce((a, b) => b.accuracy < a.accuracy ? b : a);
      r.worstGroup = worst.group;
      r.maxGap = Math.max(...r.groups.map(s => s.accuracy)) - worst.accuracy;
      r.flagged = r.maxGap > gapThreshold;
    }
    return r;
  }

  return { generate, balancedWeights, train, predict, audit };
});
