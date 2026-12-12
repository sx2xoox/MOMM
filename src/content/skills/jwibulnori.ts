import { TAU } from '@/core/math';
import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';

const SINGE: StatusApply[] = [{ id: 'burn', power: 4, duration: 2.5, chance: 0.35 }];
// 3단계: 불이 잘 붙는다(깡통이 많아 불은 늘 붙어 있으니 세기는 조금 낮다)
const SINGE_HOT: StatusApply[] = [{ id: 'burn', power: 3, duration: 2.5, chance: 0.5 }];

/**
 * 쥐불놀이. 불 깡통이 밤손님 둘레를 돌며 닿는 닭을 태운다. 재주의 기본형이다.
 * 돌리는 것이 1단계, 다 돈 깡통을 닭에게 던지는 것이 4단계(p.firecan 의 onExpire → p.firetoss), 비기는 떨어진 자리의 달집이다.
 * 깡통은 몸 둘레를 돌아서, 닭 속으로 파고들수록 많이 태운다.
 */
export default defineSkill({
  id: 'jwibulnori',
  name: { ko: '쥐불놀이' },
  desc: { ko: '불 깡통이 둘레를 돌며 닭을 태운다.' },
  detail: [{ ko: '피해 5 · 3초 동안 돈다' }, { ko: '화상 초당 4 · 재사용 6초' }],
  element: 'fire',
  suit: 'fire',
  icon: { motif: 'jwibul', tint: P.wisp },
  cooldown: 6,
  levels: [
    { desc: { ko: '깡통이 하나 더 돈다.' } },
    { desc: { ko: '더 오래 돌고 불이 잘 붙는다.' } },
    { desc: { ko: '다 돈 깡통을 가까운 닭에게 던진다.' } },
    { desc: { ko: '깡통이 셋이 된다.' } },
  ],
  awaken: {
    requires: 'deulbul',
    name: { ko: '달집태우기' },
    desc: { ko: '던진 깡통이 떨어진 자리에 달집이 탄다.' },
  },
  cast(ctx) {
    const lv = ctx.level;
    const cans = lv >= 5 ? 3 : lv >= 2 ? 2 : 1;
    // 조준하는 쪽에서 돌기 시작한다. 둘이면 마주 보고, 셋이면 고르게 돈다
    const start = ctx.player.aim;
    for (let i = 0; i < cans; i++) {
      ctx.shoot({
        proj: 'p.firecan',
        angle: 0,
        speed: 0,
        damage: 5,
        element: 'fire',
        life: lv >= 3 ? 3.5 : 3,
        knockback: 50,
        status: lv >= 3 ? SINGE_HOT : SINGE,
        args: [start + (i / cans) * TAU],
      });
    }
    ctx.fx('ember', ctx.player.x, ctx.player.y, { n: 6, c: P.wisp });
  },
});
