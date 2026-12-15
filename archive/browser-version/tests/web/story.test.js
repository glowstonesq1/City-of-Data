import test from 'node:test'; import assert from 'node:assert/strict';
import { newStory, validate, availableFor, applyChoice, resolveBranch, computeEnding, condMet, pending, beatById } from '../../docs/game/story.js';
import { BEATS, CAST, ENDINGS, CHAPTERS } from '../../docs/game/storydata.js';
import { migrate, freshState } from '../../docs/game/save.js';

const X = (o = {}) => ({ day: 1, cash: 0, rank: 0, home: 0, bizCount: 0, hasShop: false, ...o });

test('story data validates: unique ids, real speakers, no flag nobody sets, no soft-locks', () => { assert.deepEqual(validate(), []); assert.ok(BEATS.length >= 20); for (const c of CAST) assert.ok(BEATS.some(b => b.who === c), `${c} has no beats`); });
test('validator actually catches mistakes (mutation check)', () => {
  const real = beatById('a2_chai'); const sav = real.when; real.when = { flags: ['nobody_sets_this'] }; assert.ok(validate().some(p => p.includes('nobody_sets_this'))); real.when = sav;
  const b = beatById('c1_cart'); const sc = b.choices; b.choices = sc.filter(c => c.cost || c.req); assert.ok(validate().some(p => p.includes('soft-lock'))); b.choices = sc; assert.deepEqual(validate(), []);
});
test('conditions: day, gigs, rank, cash, flags, rep, beats', () => {
  const S = newStory(); assert.ok(condMet({}, S, X())); assert.ok(!condMet({ day: 3 }, S, X({ day: 2 }))); assert.ok(condMet({ day: 3 }, S, X({ day: 3 })));
  assert.ok(!condMet({ gigs: 2 }, S, X())); S.gigs = 2; assert.ok(condMet({ gigs: 2 }, S, X())); assert.ok(!condMet({ rank: 2 }, S, X({ rank: 1 }))); assert.ok(!condMet({ cash: 10 }, S, X()));
  assert.ok(!condMet({ flags: ['a'] }, S, X())); S.flags.a = true; assert.ok(condMet({ flags: ['a'] }, S, X())); assert.ok(!condMet({ not: ['a'] }, S, X()));
  assert.ok(!condMet({ rep: { civic: 2 } }, S, X())); S.rep.civic = 2; assert.ok(condMet({ rep: { civic: 2 } }, S, X())); assert.ok(!condMet({ beats: ['q'] }, S, X())); S.done.q = 1; assert.ok(condMet({ beats: ['q'] }, S, X()));
});
test('the first conversation is Aaji, nothing else is waiting yet, and her choices set the right flags', () => {
  const S = newStory(), x = X(); assert.deepEqual(Object.keys(pending(S, x)), ['Kamla Aaji']); const a = availableFor(S, x, 'Kamla Aaji')[0]; assert.equal(a.id, 'a1_aaji');
  const r = applyChoice(S, a, 0, x); assert.ok(r.ok && S.flags.has_room && S.flags.pays_rent && S.rep.trust === 1 && S.done.a1_aaji); assert.equal(availableFor(S, x, 'Kamla Aaji').length, 0);
  assert.ok(availableFor(S, x, 'Chotu Kaka').length === 1);
});
test('costs are enforced, deducted, and a failed choice changes nothing', () => {
  const S = newStory(); S.flags.has_room = true; const b = beatById('a2_chai'); const poor = applyChoice(S, b, 0, X({ cash: 5 })); assert.ok(!poor.ok); assert.ok(!S.done.a2_chai && !S.flags.board_known);
  const ok = applyChoice(S, b, 0, X({ cash: 50 })); assert.ok(ok.ok); assert.equal(ok.out.cash, -10); assert.ok(S.flags.chai_friend);
});
test('"not today" defers: the beat stays available; a real choice closes it', () => {
  const S = newStory(); S.flags.has_room = true; S.gigs = 2; const b = beatById('b1_dabba'); const x = X(); assert.ok(availableFor(S, x, 'Dnyaneshwar').includes(b));
  applyChoice(S, b, 2, x); assert.ok(availableFor(S, x, 'Dnyaneshwar').includes(b)); const r = applyChoice(S, b, 0, x); assert.equal(r.out.act, 'dabba'); assert.ok(!availableFor(S, x, 'Dnyaneshwar').includes(b)); assert.equal(S.rep.route, 2);
});
test('a requirement-gated choice is refused until earned (haggling needs trust)', () => {
  const S = newStory(); const b = beatById('c1_cart'); S.flags.done_stall = true; assert.ok(!applyChoice(S, b, 1, X({ cash: 5000 })).ok); S.rep.trust = 1; const r = applyChoice(S, b, 1, X({ cash: 5000 })); assert.ok(r.ok && r.out.give.includes('biz:cart@maidan') && r.out.cash === -700);
});
test('the maidan vote branches on your civic score', () => {
  const lose = newStory(), win = newStory(); win.rep.civic = 7; const b = beatById('f2_vote'); const xs = X({ day: 12 });
  assert.ok(resolveBranch(win, b, xs).out && win.flags.maidan_saved && !win.flags.maidan_lost); resolveBranch(lose, b, xs); assert.ok(lose.flags.maidan_lost && !lose.flags.maidan_saved);
});

/* Every ending is reachable by some way of playing, and different choices lead to different endings. */
function play(score, o = {}) {
  const S = newStory(); let bizCount = o.biz ? 1 : 0; const x = day => X({ day, cash: 99999, rank: Math.min(5, Math.floor(day / 2)), home: 0, bizCount, hasShop: !!o.shop });
  S.flags.done_dabba = S.flags.done_signal = S.flags.done_stall = S.flags.v_girni = S.flags.v_kinara = true;
  for (let day = 1; day <= 40; day++) {
    S.gigs += 3; let progressed = true; const skipped = new Set();
    while (progressed) { progressed = false; for (const who of CAST) { for (const b of availableFor(S, x(day), who)) {
      if (skipped.has(b.id)) continue;
      if (b.branches) { resolveBranch(S, b, x(day)); progressed = true; continue; }
      const order = b.choices.map((c, i) => i).sort((p, q) => score(b, b.choices[q]) - score(b, b.choices[p]));
      for (const i of order) { const r = applyChoice(S, b, i, x(day)); if (r.ok) { if (r.out.give.some(g => g.startsWith('biz:'))) bizCount = 1; if (b.choices[i].defer) skipped.add(b.id); else progressed = !b.repeat; break; } }
    } } }
    if (S.ending) break;
  }
  return S;
}
const repScore = w => (b, c) => { let s = 0; for (const a in (c.fx && c.fx.rep) || {}) s += (w[a] || 0) * c.fx.rep[a]; if (c.defer) s -= 100; return s; };
test('five different ways of playing reach five different endings', () => {
  const owner = play(repScore({ trade: 3, trust: 1, route: -1, civic: -1 }), { biz: true, shop: true }), routes = play(repScore({ route: 3, trust: 1, trade: -1, civic: -1 })), anchor = play(repScore({ civic: 3, trust: 1, route: -1, trade: -1 }));
  const quick = play((b, c) => (c.fx && c.fx.flags && c.fx.flags.includes('shortcut')) ? 100 : (b.id === 'e2_fallout' && c.t.startsWith('Blame')) ? 50 : repScore({ trust: -1 })(b, c));
  const mild = play((b, c) => -Object.values((c.fx && c.fx.rep) || {}).reduce((s, v) => s + Math.abs(v), 0) + (c.defer && b.ch < 7 ? 5 : 0) - (c.fx && c.fx.flags && c.fx.flags.includes('shortcut') ? 50 : 0));
  assert.equal(owner.ending, 'owner'); assert.equal(routes.ending, 'routes'); assert.equal(anchor.ending, 'anchor'); assert.equal(quick.ending, 'quick'); assert.equal(mild.ending, 'mumbaikar');
  for (const k of Object.keys(ENDINGS)) assert.ok(ENDINGS[k].title && ENDINGS[k].text.length > 40);
});
test('redeeming a shortcut removes the "quick money" ending', () => { const S = newStory(); S.flags.shortcut = true; S.rep.trust = -3; assert.equal(computeEnding(S, X()), 'quick'); S.flags.redeemed = true; S.rep.trust = 0; assert.notEqual(computeEnding(S, X()), 'quick'); });
test('story tone check: no beat text mentions crime-glamour words', () => { const bad = /\b(gang|bhai log|don\b|smuggl|gun|drugs|bribe)/i; for (const b of BEATS) assert.ok(![...b.text, ...(b.choices || []).map(c => c.t)].some(t => bad.test(t)), b.id); });
test('chapters are all used', () => { for (const c of CHAPTERS) assert.ok(BEATS.some(b => b.ch === c.id), `chapter ${c.id}`); });

test('save migration: v1 saves keep progress and gain a career; garbage is rejected', () => {
  const v1 = { v: 1, look: { skin: 1 }, name: 'Asha', rupees: 321, unlocked: ['top:2'], collected: [1], done: { dabba: 1 }, stats: { steps: 5, rides: 2, delivered: 5 }, pos: { x: 1, z: 2 }, time: 9, layer: 'student', seen: { welcome: 1 } };
  const m = migrate(v1); assert.equal(m.v, 2); assert.equal(m.rupees, 321); assert.equal(m.name, 'Asha'); assert.deepEqual(m.unlocked, ['top:2']); assert.equal(m.career.homeTier, 0); assert.equal(m.career.day, 1); assert.ok(m.career.story.rep.trust === 0);
  assert.equal(migrate(null), null); assert.equal(migrate({ v: 9 }), null); assert.equal(migrate('x'), null);
  const f = freshState({ skin: 1 }, 'Raj', 5); f.career.story.rep.civic = 3; f.career.biz.push({ id: 'x' }); const again = migrate(JSON.parse(JSON.stringify(f))); assert.equal(again.career.story.rep.civic, 3); assert.equal(again.career.biz.length, 1); assert.equal(again.career.seed, 5);
});
