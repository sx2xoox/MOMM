import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { cloud } from '../projectiles/p-puff';
import { due, mine } from './_lib';

/** 4단계: 세 번째는 고리 연기. 각성: 네 번째는 연기 범(고리와 겹치면 범이 먼저) */
const RING_EVERY = 3;
const CAT_EVERY = 4;
/** 연기 범이 구름을 흘리는 간격 */
const CAT_TRAIL = 0.5;
const POISON3: StatusApply[] = [{ id: 'poison', power: 0.6, stacks: 3, duration: 4 }];

interface PipeMem {
  catAt?: number;
}

/**
 * 담뱃대. 연기 뭉치(p.puff)가 느려지며 160쯤 나아가다 멈춘 자리에 머무는 구름을 깐다. 구름 셈은 p-puff 의 cloud 에 있다.
 * 2단계 더 넓게 번진다 · 3단계 연기 속의 닭은 느려진다 · 4단계 세 번째는 멀리 지나가는 고리 연기 ·
 * 5단계 구름이 걷힐 때 쌓인 독이 한 번에 문다(예약을 update 의 due 가 부른다).
 * 각성(썩은 달걀): 네 번째 연기는 범이 되어 닭을 쫓고, 지나간 길에 0.5초마다 작은 구름을 흘린다.
 * 혼자 있는 닭에게(구름 하나 반에 걸쳐, 10초 싸움 평균) 1초에 20 → 23 → 27 → 32 → 45.
 */
export default defineWeapon({
  id: 'dambaetdae',
  name: { ko: '담뱃대' },
  desc: { ko: '연기 뭉치가 퍼지며 머문다.' },
  detail: [{ ko: '연기는 4초 · 0.5초마다 피해 3' }, { ko: '안의 닭은 중독이 겹친다' }, { ko: '1초에 0.9번' }],
  element: 'poison',
  icon: { motif: 'dambaetdae' },
  held: 'dambaetdae',
  rate: 0.9,
  levels: [
    { desc: { ko: '연기가 더 넓게 퍼진다.' } },
    { desc: { ko: '연기 속의 닭은 느려진다.' } },
    { desc: { ko: '세 번째는 고리 연기다. 멀리 지나간다.' } },
    { desc: { ko: '연기가 걷힐 때 쌓인 독이 한 번에 문다.' } },
  ],
  awaken: {
    requires: 'sseogeundalgyal',
    name: { ko: '연기 범' },
    desc: { ko: '네 번째 연기는 범이 되어 닭을 쫓는다.' },
  },
  update(ctx) {
    due(ctx);
    if (!ctx.awakened) return;
    const m = ctx.mem as PipeMem;
    if (ctx.time < (m.catAt ?? 0)) return;
    m.catAt = ctx.time + CAT_TRAIL;
    for (const cat of mine(ctx, 'p.smokecat')) cloud(ctx, cat.x, cat.y, true);
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    if (ctx.awakened && ev.shot % CAT_EVERY === 0) {
      ctx.shoot({ proj: 'p.smokecat', angle: ev.angle, speed: 150, damage: 12, element: 'poison', life: 5, knockback: 60, status: POISON3 });
      return;
    }
    if (lv >= 4 && ev.shot % RING_EVERY === 0) {
      ctx.volley({ proj: 'p.smokering', angle: ev.angle, speed: 300, damage: 14, element: 'poison', range: 460, knockback: 40, status: POISON3 });
      return;
    }
    ctx.volley({ proj: 'p.puff', angle: ev.angle, speed: 420, damage: 5, element: 'poison', life: 0.8, knockback: 30, args: [lv] });
  },
});
