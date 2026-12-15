import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { capped } from './_lib';

const WISP = 'p.wisp';
const BURN: StatusApply[] = [{ id: 'burn', power: 2, duration: 3 }];
const BURN4: StatusApply[] = [{ id: 'burn', power: 4, duration: 3 }];

/**
 * 도깨비불 등. 느린 불덩이를 놓아 보내면 닭을 쫓아가 태운다. 벽과 소품을 지나가니 모퉁이 뒤로도 보낼 수 있다.
 * 4단계부터 우는 닭부터 쫓고, 5단계에는 쓰러뜨린 불덩이가 커져서 또 간다(탄 p.wisp 가 한다).
 * 각성하면 불타다 쓰러진 닭(누가 붙인 불이든)에서 불덩이가 하나 나온다. 1초에 여섯까지.
 */
export default defineWeapon({
  id: 'dokkaebibul',
  name: { ko: '도깨비불 등' },
  desc: { ko: '느린 불덩이가 닭을 쫓아간다.' },
  detail: [{ ko: '피해 16 · 화상 3초' }, { ko: '1초에 1.3개 · 2.6초 동안 쫓는다' }, { ko: '벽과 소품을 지나간다' }],
  element: 'fire',
  icon: { motif: 'dokkaebibul' },
  held: 'dokkaebibul',
  rate: 1.3,
  levels: [
    { desc: { ko: '불덩이가 닭 하나를 지나 다음 닭도 친다.' } },
    { desc: { ko: '불덩이가 둘씩 나간다.' } },
    { desc: { ko: '우는 닭이 있으면 그 닭부터 쫓는다.' } },
    { desc: { ko: '닭을 쓰러뜨린 불덩이는 커져서 또 간다.' } },
  ],
  awaken: {
    requires: 'honbul',
    name: { ko: '혼불 등' },
    desc: { ko: '불타다 쓰러진 닭에서 도깨비불이 나온다.' },
  },
  unlock: 'ach.moksuin',
  fire(ctx, ev) {
    const lv = ctx.level;
    const two = lv >= 3;
    ctx.volley({
      proj: WISP,
      angle: ev.angle,
      speed: 250,
      damage: lv >= 5 ? 15 : two ? 12 : lv >= 2 ? 18 : 16,
      element: 'fire',
      life: 2.6,
      pierce: lv >= 2 ? 1 : 0,
      knockback: 30,
      count: two ? 2 : 1,
      spread: two ? 0.5 : 0,
      status: lv >= 5 ? BURN4 : BURN,
      args: [lv, ctx.awakened ? 1 : 0, 0, -1],
    });
  },
  hooks: {
    onKill(ctx, ev) {
      if (!ctx.awakened || !ev.statuses.includes('burn') || !capped(ctx, 'lit', 6)) return;
      ctx.shoot({
        proj: WISP,
        x: ev.x,
        y: ev.y,
        angle: ctx.rng.angle(),
        speed: 250,
        damage: 9,
        element: 'fire',
        life: 2.6,
        pierce: 1,
        knockback: 30,
        status: BURN4,
        args: [ctx.level, 1, 0, -1],
      });
      ctx.fx('ember', ev.x, ev.y, { n: 10, c: P.wisp });
    },
  },
});
