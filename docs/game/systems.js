/* Registers gameplay systems on the shared context. Each system: { update(ctx, dt), onStart?(ctx), menu?(ctx, dt) } */
import { initTraffic } from './traffic.js';
import { initNPCs } from './npc.js';
import { initLife } from './life.js';
import { initActivities } from './activities.js';

export function initSystems(ctx) {
  const traffic = initTraffic(ctx), npc = initNPCs(ctx); npc.init();
  const life = initLife(ctx), acts = initActivities(ctx);
  ctx.life = life;
  ctx.systems.push(npc, traffic, life, acts);
}
