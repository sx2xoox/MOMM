import { free } from '@/content/enemies/_flock';
import { defineAffix } from '@/sim/registry';

/** 다시 뛰기까지(초) */
const AGAIN = 1.4;
/** 옆으로 뛰는 힘. impulse 는 모두 v / 5 만큼 가니 70 을 뛴다 */
const HOP = 350;

/**
 * 약삭빠른. 맞으면 표적 방향에 수직인 쪽(좌우는 무작위)으로 70 을 뛴다. 1.4초에 한 번.
 * 연사는 첫 발만 맞고 나머지가 빗나간다. 넓게 치는 연장이 답이다.
 * 걷거나 서 있을 때만 뛴다: 전조 · 공격 · 울음 중에 자리를 옮기면 바닥에 깐 전조가 거짓말이 된다.
 * onHurt 는 피해의 출처를 모르므로 화상 · 중독 틱에도 뛴다(1.4초에 한 번은 같다).
 */
export default defineAffix({
  id: 'yaksakppareun',
  name: { ko: '약삭빠른' },
  desc: { ko: '맞으면 옆으로 뛴다.' },
  minDepth: 12,
  onHurt(e, ctx) {
    if (e.dead || e.hp <= 0 || !free(e)) return;
    if (ctx.time - (e.data.ys_t ?? -Infinity) < AGAIN) return;
    e.data.ys_t = ctx.time;
    const a = ctx.aim(e) + (ctx.rng.chance(0.5) ? Math.PI / 2 : -Math.PI / 2);
    ctx.impulse(e, Math.cos(a), Math.sin(a), HOP);
    ctx.fx('feathers', e.x, e.y, { n: 2 });
  },
});
