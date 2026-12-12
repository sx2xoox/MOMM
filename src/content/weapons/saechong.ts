import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';

/** 각성: 네 번째 발마다 굵은 돌. 피해 ×3.4, 크기 ×1.8, 닭 넷을 더 꿰뚫고 잠깐 기절시킨다 */
const BIG_EVERY = 4;
const BIG_MUL = 3.4;
const STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.35 }];

/**
 * 새총. 톡톡 끊어 맞히는 한 알. 연장의 기본형이다.
 * 2단계 꿰뚫기 · 3단계 셋째 발마다 두 알 · 4단계 같은 닭을 거푸 맞히면 덤(p.pebble 의 onHit) · 5단계 더 세고 빠르고 튕긴다.
 * 각성(장구): 톡, 톡, 톡, 쿵. 셋째 발의 두 알과 넷째 발의 굵은 돌이 엇박으로 돈다.
 * 혼자 있는 닭에게 1초에 22.4 → 25.6 → 34.1 → 44.4 → 49.9.
 */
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
    { desc: { ko: '조약돌이 닭 하나를 꿰뚫는다.' } },
    { desc: { ko: '세 번째 발마다 두 알이 나간다.' } },
    { desc: { ko: '같은 닭을 거푸 맞히면 더 아프다.' } },
    { desc: { ko: '더 세고 빠르다. 벽에 한 번 튕긴다.' } },
  ],
  awaken: {
    requires: 'janggu',
    name: { ko: '장단 새총' },
    desc: { ko: '네 번째 발은 굵은 돌이 나간다.' },
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const big = ctx.awakened && ev.shot % BIG_EVERY === 0;
    const damage = lv >= 5 ? 9 : lv >= 2 ? 8 : 7;
    ctx.volley({
      proj: 'p.pebble',
      angle: ev.angle,
      speed: lv >= 5 ? 760 : 640,
      damage: big ? damage * BIG_MUL : damage,
      range: 520,
      pierce: (lv >= 2 ? 1 : 0) + (big ? 4 : 0),
      bounce: lv >= 5 ? 1 : 0,
      knockback: big ? 260 : 70,
      count: lv >= 3 && ev.shot % 3 === 0 ? 2 : 1,
      spread: 0,
      size: big ? 1.8 : 1,
      status: big ? STUN : undefined,
      args: [0, big ? 1 : 0],
    });
    if (big) ctx.fx('shake', ev.x, ev.y, { s: 0.12 });
  },
});
