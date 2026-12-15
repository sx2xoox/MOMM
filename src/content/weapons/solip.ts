import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { heldFor } from './_lib';

const poison = (power: number): StatusApply[] => [{ id: 'poison', power, stacks: 1, duration: 3 }];
/** 중독 세기: 1단계 0.4 · 2단계 0.5 · 5단계 0.6 */
const POISON = [poison(0.4), poison(0.5), poison(0.6)] as const;

/**
 * 솔잎 다발. 1초에 아홉 발씩 쏟아지는 바늘. 한 닭에 줄기를 대고 있어야 중독이 다 찬다.
 * 쉬지 않고 쏘면(heldFor) 2단계부터 바늘이 한 줄로 모이고, 각성하면 바늘 줄이 늘어난다.
 */
export default defineWeapon({
  id: 'solip',
  name: { ko: '솔잎 다발' },
  desc: { ko: '아주 빠르게 쏟아지는 바늘.' },
  detail: [{ ko: '피해 2 · 1초에 9발' }, { ko: '맞을 때마다 중독 1겹. 20겹까지' }, { ko: '사거리 400' }],
  element: 'poison',
  icon: { motif: 'solip' },
  held: 'solip',
  rate: 9,
  levels: [
    { desc: { ko: '쏠수록 바늘이 한 줄로 모인다.' } },
    { desc: { ko: '두 번에 한 번은 바늘이 둘씩 나간다.' } },
    { desc: { ko: '중독이 스무 겹 찬 닭은 독이 터진다.' } },
    { desc: { ko: '바늘이 늘 둘씩 나간다.' } },
  ],
  awaken: {
    requires: 'hwimori',
    name: { ko: '솔잎 소나기' },
    desc: { ko: '쉬지 않고 쏘면 바늘 줄이 늘어난다.' },
  },
  unlock: 'ach.seoreungogae',
  fire(ctx, ev) {
    const lv = ctx.level;
    const held = heldFor(ctx);
    let count = lv >= 5 ? 2 : lv >= 3 && ev.shot % 2 === 0 ? 2 : 1;
    if (ctx.awakened) count += Math.min(3, Math.floor(held / 1.5));
    ctx.volley({
      proj: 'p.needle',
      angle: ev.angle,
      speed: 820,
      damage: 2,
      element: 'poison',
      range: 400,
      knockback: 10,
      jitter: lv >= 2 ? Math.max(0.02, 0.09 - 0.07 * Math.min(1, held / 1.5)) : 0.09,
      count,
      status: POISON[lv >= 5 ? 2 : lv >= 2 ? 1 : 0],
      args: [lv],
    });
  },
  update(ctx) {
    // 쉬지 않고 쏜 시간은 틱마다 세야 쌓인다
    heldFor(ctx);
  },
});
