import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 마지막으로 맞은 뒤 이만큼(초) 지나야 아물기 시작한다 */
const REST = 2.5;
/** 초당 아무는 몫 (최대 체력 비율) */
const REGEN = 0.04;
/** 아무는 동안 연출 간격(초) */
const FX_EVERY = 0.5;

/**
 * 끈질긴. 가만두면 상처가 아문다: 2.5초 동안 맞지 않으면 초당 최대 체력의 4%씩.
 * 상태이상 피해도 맞은 것으로 친다. 쉬지 않고 쏘면 없는 것과 같다.
 */
export default defineAffix({
  id: 'kkeunjilgin',
  name: { ko: '끈질긴' },
  desc: { ko: '가만두면 상처가 아문다.' },
  aura: { kind: 'glow', color: P.henCream },
  minDepth: 5,
  onHurt(e, ctx) {
    e.data.kj_t = ctx.time;
  },
  onTick(e, ctx) {
    if (e.hp >= e.maxHp) return;
    if (ctx.time - (e.data.kj_t ?? -Infinity) <= REST) return;
    ctx.heal(e, e.maxHp * REGEN * ctx.dt);
    if (ctx.time >= (e.data.kj_fx ?? 0)) {
      e.data.kj_fx = ctx.time + FX_EVERY;
      ctx.fx('heal', e.x, e.y, { c: P.henCream });
    }
  },
});
