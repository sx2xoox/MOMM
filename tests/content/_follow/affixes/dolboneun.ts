import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

const REACH = 160;
const EVERY = 1;
const SHARE = 0.05;

/**
 * 돌보는. 1초마다 둘레의 다친 닭을 최대 체력의 5%씩 낫게 한다. 저 자신은 낫게 하지 않는다.
 * EnemyCtx 에는 ctx.every 가 없어서 시계를 e.data 에 둔다.
 */
export default defineAffix({
  id: 'follow-dolboneun',
  name: { ko: '돌보는' },
  desc: { ko: '둘레의 닭을 조금씩 낫게 한다.' },
  aura: { kind: 'glow', color: P.dawn },
  onTick(e, ctx) {
    e.data.mend = (e.data.mend ?? EVERY) - ctx.dt;
    if (e.data.mend > 0) return;
    e.data.mend = EVERY;
    for (const o of ctx.world.enemiesInCircle(e.x, e.y, REACH)) {
      if (o === e || o.dead || o.hp >= o.maxHp) continue;
      ctx.heal(o, o.maxHp * SHARE);
    }
    ctx.fx('ring', e.x, e.y, { s: REACH, c: P.dawn });
  },
});
