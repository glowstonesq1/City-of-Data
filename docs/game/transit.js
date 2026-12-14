/* Pure public/private transport rules: where you can board, what it costs, when it runs. No DOM, no three.js.
   Tested in tests/web/transit.test.js. This is a priced, timetabled fast-travel layer (see D-14): only the home
   station's trains are simulated bodies; the other halts are boarding points. */
export const MODES = {
  train: { name: 'Local train', base: 5, perM: 0.012, speed: 15, from: 5, to: 24, stops: 'rail' },
  bus:   { name: 'BEST bus',    base: 8, perM: 0.009, speed: 6.5, from: 5.5, to: 23, stops: 'bus' },
  taxi:  { name: 'Kaali-peeli taxi', base: 40, perM: 0.09, speed: 9, from: 0, to: 24, stops: 'bus' },
};
/** Boarding points. rail/bus tell which networks serve them. x,z are world coordinates of the stop. */
export const STOPS = {
  shivneri: { name: 'Shivneri Road station', short: 'Station',     rail: true,  bus: true,  x: 0,   z: -29 },
  ranade:   { name: 'Ranade Chawl bus stop', short: 'Chawls',      rail: false, bus: true,  x: -45, z: -8.4 },
  maidan:   { name: 'Maidan gate',           short: 'Maidan',      rail: false, bus: true,  x: 41,  z: 86 },
  girni:    { name: 'Girni Road halt',       short: 'Girni Wada',  rail: true,  bus: true,  x: 214, z: -26 },
  kinara:   { name: 'Kinara Road halt',      short: 'Sagar Kinara', rail: true, bus: true,  x: 26,  z: 175 },
};
const straight = (a, b) => Math.hypot(STOPS[a].x - STOPS[b].x, STOPS[a].z - STOPS[b].z);
/** Road/rail distance is longer than the crow flies. */
export const routeLen = (a, b, mode) => straight(a, b) * (mode === 'train' ? 1.05 : 1.3);

/** Can you travel from a to b by mode at clock hour h (0-24)? Returns {ok, fare, minutes, reason}. */
export function quote(a, b, mode, h) {
  const M = MODES[mode], A = STOPS[a], B = STOPS[b];
  if (!M || !A || !B) return { ok: false, reason: 'Unknown route.' };
  if (a === b) return { ok: false, reason: 'You are already here.' };
  if (!A[M.stops] || !B[M.stops]) return { ok: false, reason: `${M.name} does not serve ${!A[M.stops] ? A.short : B.short}.` };
  if (h < M.from || h >= M.to) return { ok: false, reason: `${M.name} is not running now (runs ${fmtH(M.from)}–${fmtH(M.to)}).` };
  const d = routeLen(a, b, mode), peak = (h >= 8 && h < 11) || (h >= 17 && h < 20) ? 1 : 0;
  const fare = Math.round(M.base + M.perM * d) * (mode === 'taxi' && h >= 23 ? 1.5 : 1);
  const minutes = Math.round(d / M.speed / 60 * 10 + 4 + (mode === 'train' ? 0 : peak * 6));
  return { ok: true, fare: Math.round(fare), minutes, mode, d };
}
export const fmtH = h => { const hh = Math.floor(h) % 24; return `${String(hh).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`; };
/** Cheapest working option between two stops. */
export function bestQuote(a, b, h) { return Object.keys(MODES).map(m => quote(a, b, m, h)).filter(q => q.ok).sort((x, y) => x.fare - y.fare)[0] || null; }
/** Nearest stop to a world position, within maxDist (default 14 m). */
export function stopNear(x, z, maxDist = 14) { let best = null, bd = maxDist; for (const [id, s] of Object.entries(STOPS)) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = id; } } return best; }
