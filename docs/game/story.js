/* Pure story engine: conditions, choices, consequences, endings and a validator for the data. No DOM, no three.js.
   Tested in tests/web/story.test.js. The caller (career.js) applies the returned world effects (cash, gifts, acts). */
import { BEATS, CAST, SYSTEM_FLAGS, CHAPTERS } from './storydata.js';

export const AXES = ['trade', 'route', 'civic', 'trust'];
export const newStory = () => ({ flags: {}, done: {}, rep: { trade: 0, route: 0, civic: 0, trust: 0 }, xp: 0, gigs: 0, ending: null, log: [] });
export const beatById = id => BEATS.find(b => b.id === id);

/** x = { day, cash, rank (index), home (tier), bizCount } — world facts the story can look at. */
export function condMet(c, S, x) {
  if (!c) return true;
  if (c.day !== undefined && x.day < c.day) return false;
  if (c.gigs !== undefined && S.gigs < c.gigs) return false;
  if (c.rank !== undefined && x.rank < c.rank) return false;
  if (c.cash !== undefined && x.cash < c.cash) return false;
  if (c.home !== undefined && x.home < c.home) return false;
  if (c.biz !== undefined && (x.bizCount || 0) < c.biz) return false;
  if (c.flags && !c.flags.every(f => S.flags[f])) return false;
  if (c.not && c.not.some(f => S.flags[f])) return false;
  if (c.beats && !c.beats.every(b => S.done[b])) return false;
  if (c.rep) for (const a in c.rep) if ((S.rep[a] || 0) < c.rep[a]) return false;
  return true;
}
const isDone = (S, b) => !!S.done[b.id] && !b.repeat;
/** Beats this person could talk about right now, earliest chapter first. */
export function availableFor(S, x, who) { return BEATS.filter(b => b.who === who && !isDone(S, b) && condMet(b.when, S, x)).sort((a, b) => a.ch - b.ch); }
/** Count of waiting beats per NPC, for "!" markers. */
export function pending(S, x) { const out = {}; for (const b of BEATS) if (!isDone(S, b) && !(b.repeat && S.done[b.id]) && condMet(b.when, S, x)) out[b.who] = (out[b.who] || 0) + 1; return out; }

function applyFx(S, fx = {}) {
  const out = { cash: fx.cash || 0, give: fx.give || [], act: fx.act || null, mail: fx.mail || null, clearOwed: !!fx.clearOwed };
  for (const f of fx.flags || []) S.flags[f] = true;
  for (const a in fx.rep || {}) S.rep[a] = (S.rep[a] || 0) + fx.rep[a];
  S.xp += fx.xp || 0; return out;
}
/** Take a choice. Returns { ok, reason?, out, beat } — out.cash is net (costs already subtracted). */
export function applyChoice(S, beat, idx, x) {
  const ch = beat.choices && beat.choices[idx]; if (!ch) return { ok: false, reason: 'No such choice.' };
  if (ch.cost && x.cash < ch.cost) return { ok: false, reason: `You need ₹${ch.cost}.` };
  if (ch.req && !condMet(ch.req, S, x)) return { ok: false, reason: 'You are not ready for that one yet.' };
  const out = applyFx(S, ch.fx); out.cash -= ch.cost || 0; if (ch.act) out.act = ch.act;
  if (!ch.defer) S.done[beat.id] = (S.done[beat.id] || 0) + 1;
  S.log.push({ id: beat.id, choice: idx, day: x.day });
  if (beat.ending) { S.ending = computeEnding(S, { ...x, cash: x.cash + out.cash }); out.ending = S.ending; }
  return { ok: true, out, beat };
}
/** Beats with `branches` have no choice: the first matching branch plays. */
export function resolveBranch(S, beat, x) {
  const br = beat.branches.find(b => condMet(b.when, S, x)); const out = applyFx(S, br.fx); S.done[beat.id] = 1; S.log.push({ id: beat.id, branch: beat.branches.indexOf(br), day: x.day }); return { text: br.text, out };
}

/** Which epilogue the neighbourhood tells. A sharper shortcut beats everything unless you made amends. */
export function computeEnding(S, x) {
  const r = S.rep, f = S.flags;
  if (f.shortcut && !f.redeemed && r.trust <= 0) return 'quick';
  const score = { owner: r.trade + ((x.bizCount || 0) >= 1 ? 2 : 0) + (x.hasShop ? 3 : 0) + (f.partner ? 2 : 0), routes: r.route + (f.mentor_tech ? 2 : 0) + (f.routekit ? 1 : 0) + (f.mandal ? 1 : 0), anchor: r.civic + (f.maidan_saved ? 3 : 0) + (f.open_prices ? 1 : 0) };
  const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return top[1] >= 7 ? top[0] : 'mumbaikar';
}

/* ---------- validator (used by the test suite and available to tooling) ---------- */
export function validate() {
  const problems = [], ids = new Set(), setBy = new Set(SYSTEM_FLAGS);
  const effects = b => [...(b.choices || []).map(c => c.fx || {}), ...(b.branches || []).map(c => c.fx || {})];
  for (const b of BEATS) { for (const fx of effects(b)) for (const f of fx.flags || []) setBy.add(f); }
  for (const b of BEATS) {
    if (ids.has(b.id)) problems.push(`duplicate id ${b.id}`); ids.add(b.id);
    if (!CAST.includes(b.who)) problems.push(`${b.id}: unknown speaker ${b.who}`);
    if (!CHAPTERS.some(c => c.id === b.ch)) problems.push(`${b.id}: unknown chapter ${b.ch}`);
    if (!b.text || !b.text.length) problems.push(`${b.id}: no text`);
    if (!b.choices && !b.branches) problems.push(`${b.id}: needs choices or branches`);
    if (b.choices && !b.choices.length) problems.push(`${b.id}: empty choices`);
    if (b.choices && !b.choices.some(c => !c.cost && !c.req)) problems.push(`${b.id}: needs at least one choice that is always available (no soft-lock)`);
    if (b.branches && !b.branches.some(c => !c.when || !Object.keys(c.when).length)) problems.push(`${b.id}: branches need a default`);
    for (const f of (b.when && b.when.flags) || []) if (!setBy.has(f)) problems.push(`${b.id}: waits on flag ${f} that nothing sets`);
    for (const f of (b.when && b.when.not) || []) if (!setBy.has(f)) problems.push(`${b.id}: excludes flag ${f} that nothing sets`);
    for (const d of (b.when && b.when.beats) || []) if (!BEATS.some(o => o.id === d)) problems.push(`${b.id}: waits on beat ${d} that does not exist`);
    for (const c of b.choices || []) if (!c.t) problems.push(`${b.id}: choice without text`);
  }
  return problems;
}
