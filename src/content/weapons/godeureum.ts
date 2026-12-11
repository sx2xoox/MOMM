import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { CHILL, icicleBase } from '../projectiles/p-icicle';
import { gate, hasStatus } from './_lib';

/** 각성: 언 닭을 찾는 거리 · 같은 닭에 다시 떨어지기까지 */
const DROP_SEEK = 800;
const DROP_EVERY = 4;
const DROP_CHILL: StatusApply[] = [{ id: 'chill', power: 0.5, duration: 3 }];

/**
 * 고드름. 서리 창이 줄 선 닭을 꿰뚫고, 세 번 맞힌 닭은 언다. 언 닭에게 세고, 언 닭을 꿰뚫은 창은 갈라진다(탄 p.icicle).
 * 각성하면 누가 얼렸든 언 닭 머리 위로 고드름이 떨어진다(0.35초 전조 뒤 한 번).
 */
export default defineWeapon({
  id: 'godeureum',
  name: { ko: '고드름' },
  desc: { ko: '서리 창. 닭을 꿰뚫고, 거푸 맞으면 언다.' },
  detail: [{ ko: '피해 14 · 닭 셋을 꿰뚫는다' }, { ko: '서리 34%. 다 차면 1.6초 빙결' }, { ko: '1초에 1.5번 · 사거리 620' }],
  element: 'frost',
  icon: { motif: 'godeureum' },
  held: 'godeureum',
  rate: 1.5,
  levels: [
    { desc: { ko: '얼어붙은 닭을 맞히면 훨씬 아프다.' } },
    { desc: { ko: '창이 끝까지 꿰뚫고 벽에 서리를 남긴다.' } },
    { desc: { ko: '언 닭을 꿰뚫은 창은 셋으로 갈라진다.' } },
    { desc: { ko: '창이 두 줄로 나간다.' } },
  ],
  awaken: {
    requires: 'eoreumkkeul',
    name: { ko: '처마 고드름' },
    desc: { ko: '언 닭 머리 위로 고드름이 떨어진다.' },
  },
  unlock: 'ach.sagyeong',
  fire(ctx, ev) {
    const lv = ctx.level;
    const far = lv >= 3;
    ctx.volley({
      proj: 'p.icicle',
      angle: ev.angle,
      speed: 900,
      damage: icicleBase(lv),
      element: 'frost',
      range: far ? 820 : 620,
      pierce: far ? 99 : 3,
      knockback: 40,
      count: lv >= 5 ? 2 : 1,
      spread: 0,
      status: CHILL,
      args: [lv, 0],
    });
  },
  update(ctx) {
    if (!ctx.awakened || !ctx.every('drop', 0.1)) return;
    const pl = ctx.player;
    for (const e of ctx.enemiesIn(pl.x, pl.y, DROP_SEEK)) {
      if (e.dead || !hasStatus(e, 'freeze') || !gate(ctx, 'drop', e.id, DROP_EVERY)) continue;
      ctx.zone({
        x: e.x,
        y: e.y,
        shape: { kind: 'circle', r: 50 },
        visual: 'frost',
        color: P.ice,
        delay: 0.35,
        duration: 0,
        damage: 30,
        element: 'frost',
        status: DROP_CHILL,
      });
      ctx.fx('snow', e.x, e.y, { n: 10 });
    }
  },
});
