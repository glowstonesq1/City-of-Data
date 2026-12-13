/* Local-first save: appearance, progress, rupees, unlocks, position. Nothing leaves the device (D-07). */
const KEY = 'cityofdata.mumbai.v1';
export function loadSave() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch { return null; } }
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: 1, saved: Date.now() })); return true; } catch { return false; } }
export function clearSave() { try { localStorage.removeItem(KEY); } catch { } }
export const freshState = (look, name) => ({ look, name, rupees: 60, unlocked: [], collected: [], done: {}, stats: { steps: 0, rides: 0, delivered: 0 }, pos: null, time: 17.95, layer: 'everyday', seen: {} });
