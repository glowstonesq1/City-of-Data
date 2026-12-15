/* Pure maths for touch controls (no DOM), unit-tested. */

/** Floating-stick reading from the finger offset (px, screen coordinates: +y is down). Returns x right, y forward (up on screen),
 *  mag 0..1 after a dead zone, and a re-based origin so a long drag drags the stick with it instead of running out of range. */
export function stickFrom(dx, dy, radius, dead = 0.14) {
  const d = Math.hypot(dx, dy); if (d < 1e-6) return { x: 0, y: 0, mag: 0, ox: 0, oy: 0 };
  const raw = Math.min(1, d / radius), mag = raw <= dead ? 0 : (raw - dead) / (1 - dead), ux = dx / d, uy = dy / d;
  const over = Math.max(0, d - radius);                           // distance beyond the rim: move the origin that far toward the finger
  return { x: ux * mag, y: -uy * mag, mag, ox: ux * over, oy: uy * over };
}

/** Which part of the screen a new touch belongs to. The movement stick lives in the lower-left; everything else looks around. */
export function zoneOf(x, y, w, h) { const portrait = h > w; return x < w * (portrait ? 0.5 : 0.42) && y > h * (portrait ? 0.4 : 0.3) ? 'move' : 'look'; }

/** Camera-look delta in the same units the mouse produces (the player multiplies by 0.0042 rad/px). Slightly faster on touch because swipes are short. */
export const lookGain = 1.35;
export const lookFrom = (dx, dy) => ({ dx: dx * lookGain, dy: dy * lookGain });

/** While driving, the stick stands in for W/A/S/D. Hysteresis-free on purpose: a stick is analogue, the car is not. */
export function driveKeys(s, th = 0.38) { const k = []; if (s.y > th) k.push('KeyW'); if (s.y < -th) k.push('KeyS'); if (s.x > th) k.push('KeyD'); if (s.x < -th) k.push('KeyA'); return k; }

/** Pushing the stick nearly to the rim means "run". */
export const runs = s => s.mag > 0.92;
