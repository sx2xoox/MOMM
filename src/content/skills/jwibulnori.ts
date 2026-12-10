import { TAU } from '@/core/math';
import { defineSkill } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';

const SINGE: StatusApply[] = [{ id: 'burn', power: 4, duration: 2.5, chance: 0.35 }];

/** 쥐불놀이. 불 깡통이 밤손님 둘레를 돌며 닿는 닭을 태운다. 재주의 기본형이다. */
export default defineSkill({
  id: 'jwibulnori',
  name: { ko: '쥐불놀이' },
  desc: { ko: '불 깡통이 둘레를 돌며 닭을 태운다.' },
  detail: [{ ko: '피해 5 · 3초 동안 돈다' }, { ko: '화상 초당 4 · 재사용 6초' }],
  element: 'fire',
  suit: 'fire',
  icon: { motif: 'jwibulnori' },
  cooldown: 6,
  levels: [
    { desc: { ko: '깡통이 하나 더 돈다.' } },
    { desc: { ko: '더 오래 돈다.' } },
    { desc: { ko: '더 크게, 더 넓게 돈다.' } },
    { desc: { ko: '깡통이 셋이 된다.' } },
  ],
  awaken: {
    requires: 'sutbul',
    name: { ko: '달집태우기' },
    desc: { ko: '다 돌고 난 깡통이 그 자리에서 터진다.' },
  },
  cast(ctx) {
    const lv = ctx.level;
    const cans = lv >= 5 ? 3 : lv >= 2 ? 2 : 1;
    // 조준하는 쪽에서 돌기 시작한다
    const start = ctx.player.aim;
    for (let i = 0; i < cans; i++) {
      ctx.shoot({
        proj: 'p.firecan',
        angle: 0,
        speed: 0,
        damage: 5,
        element: 'fire',
        life: lv >= 3 ? 4.2 : 3,
        size: lv >= 4 ? 1.3 : 1,
        knockback: 50,
        status: SINGE,
        args: [start + (i / cans) * TAU],
      });
    }
    ctx.fx('ember', ctx.player.x, ctx.player.y, { n: 6 });
  },
});
