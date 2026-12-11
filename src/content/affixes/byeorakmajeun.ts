import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 벼락: 붙고 2초 뒤부터 4.5초마다, 표적이 520 안에 있으면 그 발밑에 0.8초 전조 뒤 한 번 12 */
const BOLT = Object.freeze({ first: 2, every: 4.5, reach: 520, radius: 56, delay: 0.8, damage: 12 });

/**
 * 벼락 맞은. 밤손님 발밑에 벼락을 부른다. 벼락을 부를 때 닭 머리 위에 불꽃이 튄다.
 * 깔린 자리에 내려치니 서 있지만 않으면 안 맞는다. 표적이 멀면(520 밖) 그 차례는 거른다.
 */
export default defineAffix({
  id: 'byeorakmajeun',
  name: { ko: '벼락 맞은' },
  desc: { ko: '밤손님 발밑에 벼락을 부른다.' },
  aura: { kind: 'spark', color: P.dawn },
  minDepth: 24,
  onSpawn(e, ctx) {
    e.data.bm_t = ctx.time + BOLT.first;
  },
  onTick(e, ctx) {
    const at = e.data.bm_t ?? ctx.time + BOLT.first;
    if (ctx.time < at) return;
    e.data.bm_t = ctx.time + BOLT.every;
    // 벼락이 떨어질 밤손님까지 잰다(분신에게 눈길이 끌려 있어도 재는 곳과 떨어지는 곳이 같게)
    const t = ctx.target(e);
    if (t === null || Math.hypot(t.x - e.x, t.y - e.y) > BOLT.reach) return;
    ctx.zone(e, {
      x: t.x,
      y: t.y,
      shape: { kind: 'circle', r: BOLT.radius },
      visual: 'shock',
      color: P.dawn,
      element: 'shock',
      delay: BOLT.delay,
      duration: 0,
      damage: BOLT.damage,
    });
    ctx.fx('spark', e.x, e.y - e.radius * 2, { n: 6, c: P.dawn });
  },
});
