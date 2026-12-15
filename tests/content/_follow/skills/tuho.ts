import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy } from '@/sim/types';

const REACH = 520;
const STRIKE_R = 46;

/** 울고 있거나 무리를 이끄는 닭인가 */
const isMark = (e: Enemy): boolean => e.leader || e.anim === 'crow' || e.crow > 0;

/** 투호. 가장 가까운 울음닭이나 대장닭 둘레에 살 셋을 던져 꽂는다. 살은 조금 뒤에 차례로 떨어진다. */
export default defineSkill({
  id: 'follow-tuho',
  name: { ko: '투호' },
  desc: { ko: '울음닭이나 대장닭 둘레에 살 셋을 꽂는다.' },
  detail: [{ ko: '살 3대 · 한 대에 피해 16' }, { ko: '0.6초 뒤부터 떨어진다 · 재사용 6초' }],
  element: 'phys',
  icon: { motif: 'tuho', tint: P.celadon },
  cooldown: 6,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '살이 더 빨리 떨어진다.' } },
    { desc: { ko: '더 넓게 친다.' } },
    { desc: { ko: '살이 5대가 된다.' } },
  ],
  cast(ctx) {
    const t = ctx.nearestEnemy(undefined, undefined, REACH, isMark);
    if (t === null) {
      // 노릴 닭이 없으면 재사용을 거의 다 돌려준다. skillId 를 빼면 다른 재주까지 돌려준다
      ctx.refund(5, ctx.source.id);
      return;
    }
    const lv = ctx.level;
    const arrows = lv >= 5 ? 5 : 3;
    const first = lv >= 3 ? 0.4 : 0.6;
    for (let i = 0; i < arrows; i++) {
      const a = ctx.rng.angle();
      const d = i === 0 ? 0 : ctx.rng.range(30, 60);
      ctx.zone({
        x: t.x + Math.cos(a) * d,
        y: t.y + Math.sin(a) * d,
        shape: { kind: 'circle', r: lv >= 4 ? STRIKE_R * 1.3 : STRIKE_R },
        visual: 'slam',
        color: P.celadon,
        delay: first + 0.15 * i,
        duration: 0,
        damage: lv >= 2 ? 20 : 16,
        knockback: 80,
      });
    }
  },
});
