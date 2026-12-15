/* Rendering quality: profiles, device detection and a dynamic-resolution controller. Pure (no DOM, no three.js) so it is unit-tested.
   The simulation never reads any of this: lowering graphics changes pixels and shadows only, not gameplay. */

/** pixelCap: max devicePixelRatio. shadowHalf: half-width in metres of the sun's shadow box (0 = no shadows). shadowMap: texels. minScale: lowest dynamic render scale. targetMs: frame budget the controller aims for. */
/* detail: 2 = facade dressing drawn and casting shadows, 1 = drawn without shadows, 0 = hidden.
   npcRange: how far away (m) pedestrians are drawn; npcShadows: whether they cast shadows. Each pedestrian is 6 meshes, drawn twice when shadowed, so this is the biggest draw-call lever. */
export const PROFILES = {
  high: { id: 'high', pixelCap: 2, shadowHalf: 55, shadowMap: 2048, minScale: 0.7, targetMs: 1000 / 58, detail: 2, npcRange: 95, npcShadows: true },
  medium: { id: 'medium', pixelCap: 1.5, shadowHalf: 38, shadowMap: 1024, minScale: 0.6, targetMs: 1000 / 40, detail: 1, npcRange: 70, npcShadows: false },
  low: { id: 'low', pixelCap: 1, shadowHalf: 0, shadowMap: 512, minScale: 0.5, targetMs: 1000 / 28, detail: 0, npcRange: 45, npcShadows: false },
};
export const ORDER = ['high', 'medium', 'low'];

/** First guess for 'auto' from what the browser reports. Deliberately conservative on touch devices: a phone that is
 *  wrong on 'high' is unplayable, a phone that is wrong on 'medium' just looks a little softer. The controller below corrects either way. */
export function detectProfile({ touch = false, dpr = 1, cores = 4, memoryGB = 4, width = 1920, height = 1080 } = {}) {
  const px = width * height * dpr * dpr;
  if (touch) {
    if (cores <= 4 || memoryGB <= 3 || px > 3.2e6 && cores < 8) return 'low';
    return 'medium';
  }
  if (cores <= 2 || memoryGB <= 2) return 'low';
  if (cores <= 4 && px > 4e6) return 'medium';
  return 'high';
}

/** Dynamic resolution. Feed it the real (unclamped) frame time in ms; read `.scale` (0..1 of the profile's pixel ratio)
 *  and `.dropProfile` (true once, when even the lowest scale cannot hold the budget for `patience` seconds). */
export class DynRes {
  constructor(profile) { this.set(profile); }
  set(profile) { this.p = profile; this.scale = 1; this.ema = profile.targetMs; this.acc = 0; this.atMin = 0; this.dropProfile = false; }
  update(frameMs, dt = frameMs / 1000, patience = 4) {
    if (!(frameMs > 0) || frameMs > 1000) return this.scale;              // tab switch or breakpoint: not a performance signal
    this.ema += (frameMs - this.ema) * 0.1; this.acc += dt; this.dropProfile = false;
    if (this.acc < 0.5) return this.scale;
    this.acc = 0; const t = this.p.targetMs;
    if (this.ema > t * 1.15 && this.scale > this.p.minScale) { this.scale = Math.max(this.p.minScale, +(this.scale - 0.1).toFixed(2)); this.atMin = 0; }
    else if (this.ema > t * 1.15) { this.atMin += 0.5; if (this.atMin >= patience) { this.dropProfile = true; this.atMin = 0; } }
    else { this.atMin = 0; if (this.ema < t * 0.8 && this.scale < 1) this.scale = Math.min(1, +(this.scale + 0.05).toFixed(2)); }
    return this.scale;
  }
}

/** Effective pixel ratio for setPixelRatio(): device ratio capped by the profile, times the dynamic scale. */
export const pixelRatioFor = (profile, dpr, scale) => Math.max(0.5, Math.min(dpr, profile.pixelCap) * scale);

/** Parses ?q=high|medium|low|auto from a query string or a saved setting; anything else means auto. */
export function parseSetting(v) { return v === 'high' || v === 'medium' || v === 'low' ? v : 'auto'; }
