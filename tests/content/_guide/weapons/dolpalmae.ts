import { defineWeapon } from '@/sim/registry';

/** 돌팔매. 단계가 오르면 세지고 빨라지고 두 알을 던진다. 각성하면 꿰뚫는다. */
export default defineWeapon({
  id: 'guide-dolpalmae',
  name: { ko: '돌팔매' },
  desc: { ko: '돌을 휘둘러 던진다. 맞은 닭이 밀려난다.' },
  detail: [{ ko: '피해 9 · 1초에 2.4발' }, { ko: '사거리 480' }],
  element: 'phys',
  icon: { motif: 'gonggi' },
  held: 'dolpalmae',
  rate: 2.4,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '더 빨리 던진다.' } },
    { desc: { ko: '돌 두 알이 나란히 나간다.' } },
    { desc: { ko: '피해가 더 늘고 더 멀리 민다.' } },
  ],
  awaken: {
    requires: 'guide-mo',
    name: { ko: '차돌팔매' },
    desc: { ko: '차돌이 닭 둘을 더 꿰뚫는다.' },
  },
  // 1단계 값은 rate 와 같아야 한다 (고르기 화면은 rate 를 보여 준다)
  rateAt: (level) => (level >= 3 ? 3 : 2.4),
  fire(ctx, ev) {
    const lv = ctx.level;
    ctx.volley({
      proj: 'guide-p.dol',
      angle: ev.angle,
      speed: 560,
      damage: lv >= 5 ? 14 : lv >= 2 ? 11 : 9,
      range: 480,
      knockback: lv >= 5 ? 160 : 110,
      pierce: ctx.awakened ? 2 : 0,
      count: lv >= 4 ? 2 : 1,
      spread: 0,
    });
  },
});
