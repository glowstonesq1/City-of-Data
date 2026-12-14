/* Registers gameplay systems on the shared context. Each system: { update(ctx, dt), onStart?(ctx), menu?(ctx, dt) } */
import { initTraffic } from './traffic.js';
import { initNPCs } from './npc.js';
import { initLife } from './life.js';
import { initActivities } from './activities.js';
import { initHome } from './home.js';
import { initCareer } from './career.js';
import { initStory } from './storyrt.js';
import { initGigs } from './gigsrt.js';
import { initBiz } from './bizrt.js';

export function initSystems(ctx) {
  const traffic = initTraffic(ctx), npc = initNPCs(ctx); npc.init();
  const life = initLife(ctx), acts = initActivities(ctx);
  ctx.life = life;
  const home = initHome(ctx), career = initCareer(ctx), story = initStory(ctx), gigs = initGigs(ctx), biz = initBiz(ctx);
  ctx.systems.push(npc, traffic, life, acts, home, career, story, gigs, biz);
}
