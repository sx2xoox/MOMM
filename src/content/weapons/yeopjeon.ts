import { defineWeapon } from '@/sim/registry';
import { coinBase } from '../projectiles/p-coin';

/**
 * 엽전 꾸러미. 던진 엽전이 맞은 닭에서 둘레의 닭으로 튄다. 닭이 모여 있을수록 값이 난다.
 * 튀는 일은 탄(p.coin)이 한다. 연장은 첫 닢과 남은 튐 수만 정한다.
 */
export default defineWeapon({
  id: 'yeopjeon',
  name: { ko: '엽전 꾸러미' },
  desc: { ko: '던진 엽전이 튕겨 다닌다.' },
  detail: [{ ko: '피해 7 · 닭 둘에게 더 튄다' }, { ko: '튈 때마다 피해 80%' }, { ko: '1초에 2번 · 사거리 460' }],
  element: 'phys',
  icon: { motif: 'yeopjeon' },
  held: 'yeopjeon',
  rate: 2,
  levels: [
    { desc: { ko: '엽전이 대장닭을 먼저 찾아 튄다.' } },
    { desc: { ko: '두 번 더 튄다.' } },
    { desc: { ko: '튈수록 엽전이 더 아파진다.' } },
    { desc: { ko: '세 번째에는 엽전 셋을 한꺼번에 던진다.' } },
  ],
  awaken: {
    requires: 'pandon',
    name: { ko: '판돈 꾸러미' },
    desc: { ko: '엽전에 쓰러진 닭에서 엽전이 흩어진다.' },
  },
  unlock: 'ach.gugyeong',
  fire(ctx, ev) {
    const lv = ctx.level;
    const three = lv >= 5 && ev.shot % 3 === 0;
    ctx.volley({
      proj: 'p.coin',
      angle: ev.angle,
      speed: 760,
      damage: coinBase(lv),
      range: 460,
      knockback: 50,
      count: three ? 3 : 1,
      spread: three ? 0.24 : 0,
      args: [lv >= 3 ? 4 : 2, -1, -1, 0],
    });
  },
});
