import { defineWeapon } from '@/sim/registry';
import { fireflyBase } from '../projectiles/p-firefly';
import { extraShots, mine } from './_lib';

const FIREFLY = 'p.firefly';

/**
 * 반딧불 호롱. 겨누는 연장이 아니다. 불빛을 풀어 두면 둘레 300 안의 닭에게 달려들고, 닭이 없으면 곁에 모여 맴돈다.
 * 닭이 없을 때 눌러 두어 떼를 모으고, 무리 속으로 걸어 들어가면 한꺼번에 흩어진다. 움직임은 탄(p.firefly)의 update 가 한다.
 */
export default defineWeapon({
  id: 'banditbul',
  name: { ko: '반딧불 호롱' },
  desc: { ko: '작은 불빛 여럿이 따라붙는다.' },
  detail: [{ ko: '불빛 하나에 피해 6 · 1초에 4마리' }, { ko: '둘레 300 안의 닭에게 달려든다' }, { ko: '닭이 없으면 곁에 10마리까지 모인다' }],
  element: 'moon',
  icon: { motif: 'banditbul' },
  held: 'banditbul',
  rate: 4,
  levels: [
    { desc: { ko: '곁에 16마리까지 모이고 오래 머문다.' } },
    { desc: { ko: '우는 닭에게는 멀리서도 날아간다.' } },
    { desc: { ko: '불빛이 닿으면 번쩍여 둘레도 친다.' } },
    { desc: { ko: '불빛 다섯이 닿은 닭은 잠깐 멈춘다.' } },
  ],
  awaken: {
    requires: 'saebyeokdal',
    name: { ko: '꺼지지 않는 호롱' },
    desc: { ko: '불빛이 꺼지지 않고 곁으로 돌아온다.' },
  },
  unlock: 'ach.sijin',
  fire(ctx, ev) {
    const lv = ctx.level;
    const cap = lv >= 2 ? 16 : 10;
    // 각성한 불빛은 물어도 꺼지지 않는다. 남의 기기의 복제본도 맞은 척하다 꺼지지 않게 꿰뚫기를 넉넉히 준다
    const keep = ctx.awakened ? 99 : 0;
    let live = mine(ctx, FIREFLY).length;
    // 다발 스탯은 한 번에 풀어 놓는 수로 받는다(한도는 그대로)
    for (let i = 0; i <= extraShots(ctx) && live < cap; i++, live++) {
      ctx.shoot({
        proj: FIREFLY,
        angle: ev.angle + ctx.rng.range(-0.6, 0.6),
        speed: 330,
        damage: fireflyBase(lv),
        element: 'moon',
        life: lv >= 2 ? 8 : 5,
        pierce: keep,
        knockback: 20,
        args: [ctx.rng.range(0, 6.28), lv, ctx.awakened ? 1 : 0, 0],
      });
    }
  },
});
