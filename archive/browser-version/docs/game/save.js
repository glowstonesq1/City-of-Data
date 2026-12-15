/* Local-first save: appearance, progress, rupees, unlocks, position, story and career. Nothing leaves the device (D-07).
   v1 saves (the first Mumbai Unlocked slice) load and are upgraded in place; see migrate(). */
import { newStory } from './story.js';
const KEY = 'cityofdata.mumbai.v1';
export const SAVE_VERSION = 2;
export const freshCareer = (seed = (Date.now() % 1e9) | 0) => ({ seed, day: 1, homeTier: 0, owed: 0, biz: [], mail: [], ledger: [], story: newStory(), gig: null, board: null, rides: { train: 0, bus: 0, taxi: 0 }, ownAuto: false, earned: 0, lastClosed: 0, visited: {}, rainSeen: 0, memories: [] });
export const freshState = (look, name, seed) => ({ look, name, rupees: 60, unlocked: [], collected: [], done: {}, stats: { steps: 0, rides: 0, delivered: 0 }, pos: null, time: 17.95, layer: 'everyday', seen: {}, career: freshCareer(seed), v: SAVE_VERSION });
/** Upgrade any known save to the current shape without losing progress. Returns null for unknown or corrupt data. */
export function migrate(s) {
  if (!s || typeof s !== 'object' || (s.v !== 1 && s.v !== 2)) return null;
  const base = freshState(s.look, s.name, s.career && s.career.seed), out = { ...base, ...s, v: SAVE_VERSION };
  out.career = { ...base.career, ...(s.career || {}) }; const st = out.career.story || {};
  out.career.story = { ...newStory(), ...st, flags: { ...(st.flags || {}) }, done: { ...(st.done || {}) }, rep: { ...newStory().rep, ...(st.rep || {}) }, log: st.log || [] };
  out.career.rides = { ...base.career.rides, ...(out.career.rides || {}) }; out.career.visited = out.career.visited || {};
  for (const k of ['biz', 'mail', 'ledger', 'memories']) if (!Array.isArray(out.career[k])) out.career[k] = [];
  return out;
}
export function loadSave() { try { return migrate(JSON.parse(localStorage.getItem(KEY))); } catch { return null; } }
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: SAVE_VERSION, saved: Date.now() })); return true; } catch { return false; } }
export function clearSave() { try { localStorage.removeItem(KEY); } catch { } }
