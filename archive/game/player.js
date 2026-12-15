import * as THREE from 'three';
import { clamp, damp, dampAng, angNorm, lerp } from './util.js';
import { animate } from './character.js';

/* Keyboard + mouse input. Pointer lock when available; drag-to-look and arrow keys as fallback (also used by the automated playtest). */
export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pressed = new Set(); this.virtual = new Set(); this.stick = { x: 0, y: 0 }; this.autoRun = false; this.dx = 0; this.dy = 0; this.drag = false; this.enabled = false; this.canvas = canvas;
    addEventListener('keydown', e => { if (!this.enabled && e.code !== 'Escape') return; if (e.target.tagName === 'INPUT') return; if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.virtual.clear(); this.stick.x = this.stick.y = 0; });
    canvas.addEventListener('mousedown', e => { if (!this.enabled) return; this.drag = true; if (!document.pointerLockElement && canvas.requestPointerLock) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch { } } });
    addEventListener('mouseup', () => { this.drag = false; });
    addEventListener('mousemove', e => { if (!this.enabled) return; if (document.pointerLockElement === canvas || this.drag) { this.dx += e.movementX; this.dy += e.movementY; } });
  }
  down(c) { return this.keys.has(c) || this.virtual.has(c); }
  hit(c) { return this.pressed.has(c); }
  /** Keyboard axis, plus the touch stick on the movement keys (so every consumer of axis() gets analog input for free). */
  axis(neg, pos) { let v = (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0); if (neg === 'KeyA' && pos === 'KeyD') v += this.stick.x; else if (neg === 'KeyS' && pos === 'KeyW') v += this.stick.y; return clamp(v, -1, 1); }
  /** On-screen buttons act like keys. They respect the same enabled flag as the keyboard, and press() gives the one-frame edge hit() needs. */
  press(c) { if (!this.enabled && c !== 'Escape') return; this.virtual.add(c); this.pressed.add(c); }
  release(c) { this.virtual.delete(c); }
  look(dx, dy) { if (this.enabled) { this.dx += dx; this.dy += dy; } }
  endFrame() { this.pressed.clear(); this.dx = this.dy = 0; }
}

export const CAM_WALK = 3.3;   // over-the-shoulder follow distance on foot (metres); the spring arm shortens it in narrow streets
const GRAV = 26, JUMP_V = 8.4, WALK = 3.6, RUN = 7.4, RADIUS = 0.38;

export class Player {
  constructor(scene, W, camera, input) {
    this.scene = scene; this.W = W; this.camera = camera; this.input = input;
    this.pos = new THREE.Vector3(0, 0, -26); this.vy = 0; this.grounded = true; this.coyote = 0; this.jumpBuf = 0;
    this.vel = new THREE.Vector2(); this.speed = 0; this.facing = 0; this.state = 'idle';
    this.yaw = Math.PI; this.pitch = 0.17; this.dist = CAM_WALK; this.distT = CAM_WALK; this.shoulder = 0.62; this.shoulderNow = 0; this.fov = 58; this.camPos = new THREE.Vector3(); this.camInit = false;
    this.human = null; this.mode = 'walk'; this.vehicle = null; this.lock = false; this.override = null; this.noclip = false;
    this.stepT = 0; this.listeners = [];
  }
  emit(ev, a) { this.listeners.forEach(f => f(ev, a)); }
  setHuman(h) { if (this.human) this.scene.remove(this.human.root); this.human = h; this.scene.add(h.root); h.root.position.copy(this.pos); h.root.rotation.y = this.facing; }
  teleport(x, z, y) { this.pos.set(x, y ?? this.W.groundAt(x, z, 50), z); this.vy = 0; this.grounded = true; this.camInit = false; if (this.human) this.human.root.position.copy(this.pos); }

  update(dt, t, raining) {
    const I = this.input, W = this.W;
    // camera look
    const k = 0.0042;
    this.yaw -= I.dx * k + I.axis('ArrowLeft', 'ArrowRight') * 1.9 * dt;
    this.pitch = clamp(this.pitch + I.dy * k + I.axis('ArrowUp', 'ArrowDown') * 1.2 * dt, -0.25, 1.15);
    this.distT = clamp(this.distT, 1.8, 9);

    if (this.mode === 'walk') this.walk(dt, t, raining); else if (this.mode === 'drive') this.seated(dt, t);
    this.updateCamera(dt);
  }

  walk(dt, t, raining) {
    const I = this.input, W = this.W, locked = this.lock || this.override;
    let ix = locked ? 0 : I.axis('KeyA', 'KeyD'), iz = locked ? 0 : I.axis('KeyS', 'KeyW');
    const sprint = !locked && (I.down('ShiftLeft') || I.down('ShiftRight') || I.autoRun);
    // camera-relative: forward = away from camera
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx;
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix; // right = (-fz, fx): facing north (-z) right is east (+x)
    const len = Math.hypot(mx, mz);
    const target = len > 0.01 ? (sprint ? RUN : WALK) * Math.min(1, len) : 0;   // a half-pushed stick walks at half speed; keys always give len >= 1
    if (len > 0.01) { mx /= len; mz /= len; }
    const acc = this.grounded ? 14 : 5;
    const tvx = mx * target, tvz = mz * target;
    this.vel.x = damp(this.vel.x, tvx, acc, dt); this.vel.y = damp(this.vel.y, tvz, acc, dt);
    if (this.override) { this.vel.set(0, 0); }
    const sp = Math.hypot(this.vel.x, this.vel.y);
    // horizontal move with collision, in two substeps to avoid tunnelling at sprint
    const n = sp * dt > 0.3 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const nx = this.pos.x + this.vel.x * dt / n, nz = this.pos.z + this.vel.y * dt / n;
      const r = W.resolve(nx, nz, RADIUS, this.pos.y);
      this.pos.x = r.x; this.pos.z = r.z;
    }
    // vertical
    this.jumpBuf = Math.max(0, this.jumpBuf - dt); this.coyote = Math.max(0, this.coyote - dt);
    if (!locked && I.hit('Space')) this.jumpBuf = 0.14;
    const g = W.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.grounded) {
      this.coyote = 0.12;
      if (g < this.pos.y - 0.02 - (this.pos.y - g > 0.6 ? 0 : 0.5)) { /* stepped off a ledge */ }
      if (g < this.pos.y - 0.3) { this.grounded = false; this.vy = 0; }
      else this.pos.y = damp(this.pos.y, g, 30, dt), Math.abs(this.pos.y - g) < 0.01 && (this.pos.y = g);
    }
    if (this.jumpBuf > 0 && (this.grounded || this.coyote > 0)) { this.vy = JUMP_V; this.grounded = false; this.coyote = 0; this.jumpBuf = 0; this.emit('jump'); }
    if (!this.grounded) {
      this.vy -= GRAV * dt; this.pos.y += this.vy * dt;
      const g2 = W.groundAt(this.pos.x, this.pos.z, this.pos.y - this.vy * dt);
      if (this.vy <= 0 && this.pos.y <= g2) { this.pos.y = g2; if (this.vy < -7) this.emit('land', -this.vy); this.vy = 0; this.grounded = true; }
      if (this.pos.y < -5) { this.pos.y = 0; this.grounded = true; this.vy = 0; }
    }
    // facing + animation
    this.speed = sp;
    if (sp > 0.4) this.facing = dampAng(this.facing, Math.atan2(this.vel.x, this.vel.y), 14, dt);
    if (this.override && this.override.face !== undefined) this.facing = dampAng(this.facing, this.override.face, 10, dt);
    let st = 'idle';
    if (!this.grounded) st = this.vy > 0 ? 'jump' : 'fall';
    else if (sp > 5.2) st = 'run'; else if (sp > 0.5) st = 'walk';
    if (this.override && this.override.anim && st === 'idle') st = this.override.anim;
    this.state = st;
    const h = this.human; h.root.position.copy(this.pos); h.root.rotation.y = this.facing;
    animate(h, dt, st, sp, t, raining);
    if (this.grounded && sp > 1) { this.stepT += dt * (2.2 + sp * 0.55); if (this.stepT > 1) { this.stepT = 0; this.emit('step', sp); } }
  }

  seated(dt, t) { const h = this.human; h.root.position.copy(this.pos); animate(h, dt, 'drive', 0, t); }

  updateCamera(dt) {
    const W = this.W, cam = this.camera, drive = this.mode === 'drive', indoors = !!W.camBox;
    this.dist = damp(this.dist, this.distT, 8, dt);
    // over-the-shoulder: the aim point sits to the right of the character so the character stands left of centre and the street is visible past them.
    // The offset is cut back (ray test) when a wall is on the right, and removed in vehicles and interiors.
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), rx = cy, rz = -sy;                  // camera-right on the ground plane
    const sTarget = drive || indoors ? 0 : this.shoulder, hy = this.pos.y + (drive ? 1.7 : 1.55);
    const fr = sTarget > 0 ? W.rayFraction(this.pos.x, hy, this.pos.z, rx * sTarget, 0, rz * sTarget) : 1;
    this.shoulderNow = damp(this.shoulderNow, sTarget * clamp(fr * 0.85, 0, 1), 7, dt);
    const tx = this.pos.x + rx * this.shoulderNow, ty = hy, tz = this.pos.z + rz * this.shoulderNow;
    const cp = Math.cos(this.pitch), dx = sy * cp, dy = Math.sin(this.pitch), dz = cy * cp;
    const D = this.dist, ox = dx * D, oy = dy * D, oz = dz * D;
    // spring arm: shorten if a solid is in the way (start slightly in front of target to avoid clipping own roof)
    const f = W.rayFraction(tx, ty, tz, ox, oy, oz);
    const use = clamp(f * 0.92, 0.12, 1);
    let px = tx + ox * use, py = ty + oy * use, pz = tz + oz * use;
    const cb = W.camBox; if (cb) { px = clamp(px, cb.x0, cb.x1); pz = clamp(pz, cb.z0, cb.z1); py = Math.min(py, cb.y1); }   // indoors the camera stays inside the room
    const gy = W.groundAt(px, pz, 80) + 0.35; if (py < gy) py = gy;
    if (!this.camInit) { this.camPos.set(px, py, pz); this.camInit = true; }
    // camera pulls in fast (never clip), eases out slowly
    const pull = f < 1 ? 28 : 9;
    this.camPos.x = damp(this.camPos.x, px, pull, dt); this.camPos.y = damp(this.camPos.y, py, pull, dt); this.camPos.z = damp(this.camPos.z, pz, pull, dt);
    cam.position.copy(this.camPos); cam.lookAt(tx, ty - 0.1, tz);
    // field of view: wider on tall portrait screens (a narrow view hides the street) and a little wider at a sprint for speed
    const a = cam.aspect || 1.6, base = a < 1.2 ? clamp(58 + (1.2 - a) * 28, 58, 78) : 58, want = base + (this.speed > 5.8 && this.mode === 'walk' ? 5 : 0);
    this.fov = damp(this.fov, want, 5, dt); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
