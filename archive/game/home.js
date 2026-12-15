/* Homes: four furnished interiors (one per tier), entered through the front door of your building.
   Interiors are built once, far outside the city bounds, with real colliders so the camera and player behave as outdoors.
   The bed ends the day (see career.sleepNow), the wardrobe is the tailor's wardrobe, the table opens your accounts. */
import * as THREE from 'three';
import { HOMES } from './economy.js';

const CX = 640, CZ = 0, H = 3.1;

export function initHome(ctx) {
  const { scene, W, ui, player, weather } = ctx;
  const rooms = {}; let inside = null, from = null;
  const mats = {}; const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })); };
  const light = new THREE.PointLight(0xffe0b0, 0, 22, 1.4); light.position.set(CX, 2.6, CZ); scene.add(light);
  const fill = new THREE.PointLight(0xfff0d8, 0, 14, 1.2); scene.add(fill);

  function posterTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 360; const g = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g, t };
  }
  function paintPoster(p) {
    const { g, c, t } = p; g.fillStyle = '#f3ead2'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#7a5532'; g.fillRect(0, 0, c.width, 6); g.fillStyle = '#2b2118'; g.font = 'bold 26px Georgia, serif'; g.fillText('Things I have done here', 20, 44);
    g.font = '19px Georgia, serif'; const mem = (ctx.state && ctx.state.career.memories) || []; const rows = mem.slice(-8);
    if (!rows.length) { g.fillStyle = '#7a6a55'; g.fillText('Nothing yet. Give it a few days.', 20, 90); }
    rows.forEach((m, i) => { g.fillStyle = '#b3261e'; g.fillText(`Day ${m.day}`, 20, 90 + i * 31); g.fillStyle = '#2b2118'; g.fillText(m.text.slice(0, 40), 100, 90 + i * 31); });
    t.needsUpdate = true;
  }

  function build(tier) {
    const [w, d] = HOMES[tier].size, grp = new THREE.Group(), R = { tier, w, d, group: grp, items: {} };
    const x0 = CX - w / 2, x1 = CX + w / 2, z0 = CZ - d / 2, z1 = CZ + d / 2;
    const wallC = [0xdcc9a5, 0xe9e1cf, 0xe6e3da, 0xf1efe9][tier], floorC = [0x8f8f86, 0xa9794a, 0xd8d2c4, 0xe7e3dc][tier], dado = [0x6fa39a, 0xb8a98a, 0xc9d3d6, 0xd8d2c4][tier];
    const bx = (x, y, z, sx, sy, sz, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), o.m || mat(c, o.mo)); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; grp.add(m); return m; };
    const col = (ax0, ax1, az0, az1, h, tag = 'furn') => W.addCollider(ax0, ax1, az0, az1, 0, h, tag);
    const solid = (x, y, z, sx, sy, sz, c, tag = 'furn', o) => { const m = bx(x, y, z, sx, sy, sz, c, o); col(x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2, y + sy / 2, tag); return m; };
    bx(CX, -0.05, CZ, w + 1, 0.1, d + 1, floorC); bx(CX, H + 0.05, CZ, w + 0.6, 0.1, d + 0.6, 0xf4f1ea);
    const T = 0.3;
    // walls (with a door gap in the south wall) + colliders; the dado band is a cosmetic strip
    const wall = (ax, ay, az, sx, sz) => { bx(ax, H / 2, az, sx, H, sz, wallC); bx(ax, 0.55, az, sx + 0.02, 1.1, sz + 0.02, dado); col(ax - sx / 2, ax + sx / 2, az - sz / 2, az + sz / 2, H + 0.5, 'iwall'); };
    wall(CX, 0, z0 - T / 2, w + 2 * T, T); wall(x0 - T / 2, 0, CZ, T, d); wall(x1 + T / 2, 0, CZ, T, d);
    const gap = 1.5; wall((x0 - T + CX - gap / 2) / 2, 0, z1 + T / 2, CX - gap / 2 - (x0 - T), T); wall((x1 + T + CX + gap / 2) / 2, 0, z1 + T / 2, x1 + T - (CX + gap / 2), T);
    bx(CX, H - 0.3, z1 + T / 2, gap + 0.2, 0.6, T, wallC);
    R.exit = { x: CX, z: z1 - 0.9 }; R.doorOut = { x: CX, z: z1 + 0.7 };
    // door mat + frame
    bx(CX, 0.01, z1 - 0.5, 1.2, 0.02, 0.7, 0x7a2a22);
    // window on the east wall (sky colour follows the real time of day)
    const winM = new THREE.MeshBasicMaterial({ color: 0x9fc1d1 }); R.win = winM;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.3), winM); win.position.set(x1 - 0.02, 1.85, CZ - d * 0.18); win.rotation.y = -Math.PI / 2; grp.add(win);
    bx(x1 - 0.06, 1.85, CZ - d * 0.18, 0.08, 1.4, 1.7, 0x4a3a2a); bx(x1 - 0.03, 1.85, CZ - d * 0.18, 0.03, 1.3, 0.05, 0x4a3a2a);
    // bed (head against the west wall)
    const bedZ = tier === 0 ? z0 + 1.1 : z0 + 1.6, bedX = x0 + 1.2; R.bed = { x: bedX + 0.9, z: bedZ };
    if (tier === 0) { solid(bedX, 0.35, bedZ, 2.0, 0.7, 1.0, 0x7a5532); bx(bedX + 0.05, 0.75, bedZ, 1.9, 0.12, 0.9, 0xc9b27a); bx(bedX - 0.8, 0.9, bedZ, 0.35, 0.18, 0.7, 0xf2efe6); }
    else { solid(bedX, 0.3, bedZ, tier === 3 ? 2.4 : 2.1, 0.6, tier === 3 ? 2.2 : 1.7, 0x6b4a2e); bx(bedX + 0.05, 0.68, bedZ, tier === 3 ? 2.3 : 2, 0.2, tier === 3 ? 2.1 : 1.6, [0, 0xbfd9e8, 0xe9c9c9, 0xf2efe6][tier]); bx(bedX - 0.9, 0.85, bedZ, 0.4, 0.2, tier === 3 ? 1.4 : 1, 0xf2efe6); }
    // wardrobe against the north wall
    const wx = x1 - 1.4; R.wardrobe = { x: wx, z: z0 + 1.2 };
    solid(wx, 1.05, z0 + 0.4, 1.3, 2.1, 0.55, 0x6b4423, 'wardrobe'); bx(wx, 1.05, z0 + 0.69, 0.02, 1.9, 0.02, 0x2a1a0e); bx(wx - 0.3, 1.05, z0 + 0.69, 0.1, 0.14, 0.04, 0xd9b44a); bx(wx + 0.3, 1.05, z0 + 0.69, 0.1, 0.14, 0.04, 0xd9b44a);
    // table (accounts) + chair
    const tx = tier === 0 ? CX - 0.2 : x0 + w * 0.35, tz = tier === 0 ? z1 - 1.1 : CZ + d * 0.22; R.table = { x: tx, z: tz };
    solid(tx, 0.4, tz, 1.3, 0.8, 0.7, 0x8a6a42, 'table'); bx(tx, 0.85, tz, 0.5, 0.04, 0.35, 0xf3ead2); bx(tx + 0.4, 0.88, tz, 0.15, 0.12, 0.15, 0x1f5fa8);
    bx(tx, 0.45, tz + 0.7, 0.45, 0.06, 0.45, 0x5b3d22);
    // wall of memories
    const post = posterTexture(); R.poster = post; const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.12), new THREE.MeshBasicMaterial({ map: post.t })); pm.position.set(CX + (tier ? 0.6 : -0.6), 1.9, z0 + 0.02); grp.add(pm); bx(pm.position.x, 1.9, z0 + 0.0, 1.72, 1.24, 0.03, 0x4a3a2a);
    if (tier === 0) {   // chawl room: steel trunk, stove shelf, hanging bulb, a calendar
      solid(x0 + 0.5, 0.3, CZ + 0.4, 0.9, 0.6, 0.5, 0x5a6a74); solid(x1 - 0.5, 0.45, z1 - 1.4, 0.8, 0.9, 0.6, 0x8a7a62); bx(x1 - 0.5, 1.0, z1 - 1.4, 0.35, 0.12, 0.3, 0xb0b0b0);
      bx(CX, H - 0.6, CZ, 0.03, 1.2, 0.03, 0x222222); bx(CX, H - 1.25, CZ, 0.16, 0.22, 0.16, 0xfff0c0, { m: new THREE.MeshBasicMaterial({ color: 0xfff0c0 }) });
    }
    if (tier >= 1) {    // sofa and a small TV
      const sx = x1 - 1.6, sz = z1 - 1.4; solid(sx, 0.35, sz, 2.0, 0.7, 0.9, [0, 0x3a6a78, 0x6a4a78, 0x2f4f3f][tier]); bx(sx, 0.85, sz + 0.35, 2.0, 0.6, 0.2, [0, 0x3a6a78, 0x6a4a78, 0x2f4f3f][tier]);
      solid(CX + 0.2, 0.5, z1 - 0.8, 1.2, 1, 0.4, 0x4a3a2a); bx(CX + 0.2, 1.2, z1 - 0.8, 0.9, 0.55, 0.06, 0x111418);
    }
    if (tier >= 2) {    // dining table + cricket-ball shelf + balcony light
      solid(CX - 0.4, 0.4, CZ - 0.4, 1.8, 0.8, 1.0, 0x8a6a42, 'table'); for (const dx of [-0.6, 0.6]) for (const dz of [-0.7, 0.7]) bx(CX - 0.4 + dx, 0.45, CZ - 0.4 + dz, 0.4, 0.06, 0.4, 0x5b3d22);
      solid(x0 + 0.5, 0.9, CZ + 1.4, 0.4, 1.8, 1.6, 0x6b4423); for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(0xb3261e)); s.position.set(x0 + 0.5, 1.6 - (i % 2) * 0.5, CZ + 1.0 + i * 0.3); grp.add(s); }
    }
    if (tier === 3) {   // a wall-sized window onto the sea
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 160; const g = sc.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#f2a76b'); gr.addColorStop(0.55, '#f6d6a2'); gr.addColorStop(0.56, '#2b6174'); gr.addColorStop(1, '#10303a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 160);
      g.fillStyle = '#fff3'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 512, 92 + Math.random() * 60, 20 + Math.random() * 40, 1.5); g.fillStyle = '#1a1a1a'; g.fillRect(250, 55, 7, 38); g.fillStyle = '#b3261e'; g.fillRect(249, 62, 9, 6); g.fillRect(380, 84, 26, 5);
      const tx2 = new THREE.CanvasTexture(sc); tx2.colorSpace = THREE.SRGBColorSpace; const sw = new THREE.Mesh(new THREE.PlaneGeometry(w - 2, 2.2), new THREE.MeshBasicMaterial({ map: tx2 })); sw.position.set(CX - 0.5, 1.6, z0 + 0.03); grp.add(sw); bx(CX - 0.5, 1.6, z0 + 0.0, w - 1.8, 2.34, 0.04, 0x3a3a3a);
      pm.position.set(x0 + 1.3, 1.9, z0 + 0.02);
      const plant = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), mat(0x3f7d3a)); plant.position.set(x1 - 0.9, 1.1, z0 + 0.9); grp.add(plant); solid(x1 - 0.9, 0.35, z0 + 0.9, 0.5, 0.7, 0.5, 0x8a6a42);
    }
    // interior partition for 1BHK and 2BHK: a half wall with a doorway
    if (tier === 1 || tier === 2) { const px = x0 + (tier === 1 ? 3.0 : 3.6); solid(px, H / 2, z0 + (d * 0.3) / 2, 0.15, H, d * 0.3, wallC, 'iwall'); }
    grp.visible = false; scene.add(grp); R.light = [CX, 2.6, CZ]; rooms[tier] = R; R.bounds = { x0: x0 - 0.1, x1: x1 + 0.1, z0: z0 - 0.1, z1: z1 + 1.6 }; R.camBox = { x0: x0 + 0.3, x1: x1 - 0.3, z0: z0 + 0.3, z1: z1 - 0.35, y1: H - 0.25 }; return R;
  }
  const room = t => rooms[t] || build(t);

  async function enter(tier, fromPos, doorPos) {
    if (inside || ctx.mode === 'ui') return; ctx.mode = 'ui'; ctx.input.enabled = false; if (document.pointerLockElement) document.exitPointerLock();
    await ui.fadeTo(1, 300); const R = room(tier); paintPoster(R.poster); R.group.visible = true; from = fromPos || { x: player.pos.x, z: player.pos.z }; inside = R;
    ctx.indoors = { tier, R }; W.room = R.bounds; W.camBox = R.camBox; light.intensity = 1.9; light.position.set(...R.light); fill.intensity = 0.9; fill.position.set(CX, 2.4, CZ + R.d * 0.3);
    if (ctx.state.career.visited) ctx.state.career.visited['home' + tier] = 1;
    player.mode = 'walk'; player.teleport(R.exit.x, R.exit.z, 0); player.yaw = 0; player.facing = Math.PI; player.pitch = 0.3; ctx.mode = 'play'; ctx.input.enabled = true; await ui.fadeTo(0, 400);
    ui.toast(`${HOMES[tier].name}. Bed to sleep, wardrobe to change, table for your accounts.`);
  }
  async function exit() {
    if (!inside || ctx.mode === 'ui') return; ctx.mode = 'ui'; ctx.input.enabled = false; await ui.fadeTo(1, 300); inside.group.visible = false; const t = inside.tier; inside = null; ctx.indoors = null; W.room = null; W.camBox = null; light.intensity = 0; fill.intensity = 0;
    const out = from || { x: 0, z: -29 }; player.teleport(out.x, out.z); player.yaw = Math.PI; player.facing = 0; ctx.mode = 'play'; ctx.input.enabled = true; ctx.save(); await ui.fadeTo(0, 400); void t;
  }
  ctx.home = { enter, exit, get inside() { return inside; }, rooms, CX, CZ };

  return {
    onStart() { if (inside) { inside.group.visible = false; inside = null; ctx.indoors = null; W.room = null; W.camBox = null; light.intensity = 0; fill.intensity = 0; } },
    update(ctx, dt) {
      const day = weather.night; if (inside && inside.win) inside.win.color.setRGB(0.62 - day * 0.5, 0.76 - day * 0.58, 0.82 - day * 0.5);
      weather.indoors = !!inside;
      if (!inside) return; const R = inside, P = player.pos;
      ctx.interact.push({ x: R.exit.x, z: R.exit.z + 0.4, r: 1.6, label: 'Step outside', prio: 1, act: () => exit() });
      ctx.interact.push({ x: R.bed.x, z: R.bed.z + 1.1, r: 2.1, label: 'Sleep until morning', act: () => ctx.career.sleepNow() });
      ctx.interact.push({ x: R.wardrobe.x, z: R.wardrobe.z, r: 2, label: 'Open the wardrobe', act: () => ctx.openWardrobe() });
      ctx.interact.push({ x: R.table.x, z: R.table.z, r: 2, label: 'Check your accounts and plans', act: () => ctx.openPhone(null, 'wallet') });
      void P; void dt;
    },
  };
}
