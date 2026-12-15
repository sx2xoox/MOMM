import { defineWeapon } from '@/sim/registry';
import { aimAt, capped, due, extraShots } from '@/content/weapons/_lib';
import { puddle } from '../projectiles/p-inkblob';

/**
 * 먹물통 (docs/plan/arsenal.md). 겨눈 자리에 먹물을 던져 웅덩이를 칠한다. 던지는 연장의 본보기.
 * 웅덩이 자리는 mark('pud'), 마를 때의 솟구침은 later 로 예약한다(update 첫 줄의 due 가 부른다).
 */
export default defineWeapon({
  id: 'verify-meokmul',
  name: { ko: '먹물통' },
  desc: { ko: '뿌린 자리에 먹물이 고인다.' },
  detail: [{ ko: '떨어질 때 피해 7 · 웅덩이는 3초' }, { ko: '웅덩이는 1초에 피해 5 · 둔화' }, { ko: '1초에 1.4번' }],
  element: 'shadow',
  icon: { motif: 'meokmul' },
  held: 'meokmul',
  rate: 1.4,
  levels: [
    { desc: { ko: '웅덩이가 넓어지고 오래 남는다.' } },
    { desc: { ko: '먹물에 젖은 닭은 저주에 걸린다.' } },
    { desc: { ko: '웅덩이 위에 또 뿌리면 먹물이 튄다.' } },
    { desc: { ko: '웅덩이가 마를 때 한 번 솟구친다.' } },
  ],
  awaken: {
    requires: 'verify-sal',
    name: { ko: '부적 먹물' },
    desc: { ko: '저주 걸린 닭이 쓰러지면 먹물이 고인다.' },
  },
  fire(ctx, ev) {
    const pt = aimAt(ctx, 60, 380);
    const args = [ctx.level, ctx.awakened ? 1 : 0, 0];
    ctx.shoot({ proj: 'verify-p.inkblob', angle: ev.angle, speed: 1, damage: 0, element: 'shadow', tx: pt.x, ty: pt.y, args });
    // 다발: 덤 발은 겨눈 자리 둘레 60 에 흩어 던진다
    for (let i = 0; i < extraShots(ctx); i++) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(0, 60);
      ctx.shoot({ proj: 'verify-p.inkblob', angle: ev.angle, speed: 1, damage: 0, element: 'shadow', tx: pt.x + Math.cos(a) * d, ty: pt.y + Math.sin(a) * d, args });
    }
  },
  update(ctx) {
    due(ctx);
  },
  hooks: {
    onKill(ctx, ev) {
      if (!ctx.awakened || !ev.statuses.includes('curse') || !capped(ctx, 'cur', 6)) return;
      puddle(ctx, ev.x, ev.y, false);
    },
  },
});
