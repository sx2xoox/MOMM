import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';

const HOT: StatusApply[] = [{ id: 'burn', power: 5, duration: 3 }];

/** 새총. 연장의 기본형: 곧고 빠른 한 발. 단계가 오르면 꿰뚫고, 겹쳐 쏘고, 튕긴다. */
export default defineWeapon({
  id: 'saechong',
  name: { ko: '새총' },
  desc: { ko: '조약돌 한 발. 빠르고 곧다.' },
  detail: [{ ko: '피해 7 · 1초에 3.2발' }, { ko: '사거리 520' }],
  element: 'phys',
  icon: { motif: 'saechong' },
  held: 'saechong',
  rate: 3.2,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '조약돌이 닭 하나를 꿰뚫는다.' } },
    { desc: { ko: '세 번째 발마다 두 알이 나간다.' } },
    { desc: { ko: '피해가 더 늘고 벽에 한 번 튕긴다.' } },
  ],
  awaken: {
    requires: 'bonghwa',
    name: { ko: '불새총' },
    desc: { ko: '달군 조약돌이 나간다. 맞힌 닭이 불탄다.' },
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const hot = ctx.awakened;
    ctx.volley({
      proj: 'p.pebble',
      angle: ev.angle,
      speed: 640,
      damage: lv >= 5 ? 12 : lv >= 2 ? 9 : 7,
      element: hot ? 'fire' : 'phys',
      range: 520,
      pierce: lv >= 3 ? 1 : 0,
      bounce: lv >= 5 ? 1 : 0,
      knockback: 70,
      count: lv >= 4 && ev.shot % 3 === 0 ? 2 : 1,
      status: hot ? HOT : undefined,
    });
  },
});
