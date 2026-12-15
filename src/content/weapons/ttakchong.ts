import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { due, later } from './_lib';

/** 5단계: 당긴 뒤 이만큼 있다가 한 번 더 터진다 */
const AGAIN = 0.14;

/** 딱총 알 한 묶음. 피해는 알마다 4 로 단계가 올라도 같다(단계는 알 수와 붙어 쏘기로 자란다) */
function burst(ctx: PlayerCtx, angle: number, count: number, spread: number): void {
  ctx.volley({
    proj: 'p.cap',
    angle,
    speed: 700,
    damage: 4,
    range: 230,
    knockback: 110,
    count,
    spread,
    jitter: 0.05,
    args: [ctx.level, ctx.awakened ? 1 : 0],
  });
}

/**
 * 딱총. 바짝 붙어 퍼붓는다. 한 번 당기면 여러 알이 부채꼴로 퍼진다.
 * 2단계 붙어 쏘면 덤과 밀어내기(p.cap) · 3단계 8알 · 4단계 쓰러뜨린 알은 뚫고 나간다(p.cap) · 5단계 0.14초 뒤 한 번 더.
 * 각성(화약 주머니): 알이 사라지는 자리에서 터지며 불을 붙인다(p.cap).
 * 혼자 있는 닭에게(다 맞았을 때) 1초에 28.8 → 28.8(붙으면 36) → 38.4 → 38.4 → 62.4.
 */
export default defineWeapon({
  id: 'ttakchong',
  name: { ko: '딱총' },
  desc: { ko: '가까이서 여러 알이 퍼진다.' },
  detail: [{ ko: '한 번에 6알 · 알마다 피해 4' }, { ko: '1초에 1.2번 · 사거리 230' }],
  element: 'phys',
  icon: { motif: 'ttakchong' },
  held: 'ttakchong',
  rate: 1.2,
  levels: [
    { desc: { ko: '바짝 붙어 쏘면 닭이 나가떨어진다.' } },
    { desc: { ko: '한 번에 8알이 나간다.' } },
    { desc: { ko: '닭을 쓰러뜨린 알은 뚫고 나간다.' } },
    { desc: { ko: '한 번 당기면 두 번 터진다.' } },
  ],
  awaken: {
    requires: 'hwayak',
    name: { ko: '화약 딱총' },
    desc: { ko: '알이 터지며 닭에 불을 붙인다.' },
  },
  update(ctx) {
    due(ctx);
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    burst(ctx, ev.angle, lv >= 3 ? 8 : 6, 0.56);
    ctx.fx('shake', ev.x, ev.y, { s: 0.1 });
    if (lv < 5) return;
    // 두 번째 터짐은 발사 횟수에 넣지 않는다. 그때 겨눈 쪽으로 나간다
    later(ctx, AGAIN, (c) => {
      const pl = c.player;
      burst(c, pl.aim, 5, 0.3);
      c.fx('sfx', pl.x, pl.y, { str: 'ttakchong' });
    });
  },
});
