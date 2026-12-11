import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, WorldView } from '@/sim/types';
import { leaderOf } from './_flock';

/** 이 몫(최대 체력의) 아래로 떨어지면 무너진다 */
const DOWN_AT = 0.4;
/** 무더기로 누워 있는 시간 */
const PILE_FOR = 2.6;
/** 무더기가 들여보내는 몫 */
const PILE_TAKES = 0.2;
/** 다시 서는 횟수의 끝 */
const MAX_RISE = 2;
/** 무더기에서 몸을 추스르는 시간(제자리에서 솟아오르는 몸짓) */
const RISE_FOR = 0.4;

/** 일으켜 줄 대장: 같은 무리의 산 대장이되 저 자신은 아니다 */
function raiser(e: Enemy, world: WorldView): Enemy | null {
  const l = leaderOf(e, world);
  return l !== null && l !== e ? l : null;
}

/**
 * 뼈닭. 대장이 서 있는 동안은 체력이 40% 아래로 떨어지면 쓰러지는 대신 무더기로 눕고, 2.6초 뒤 가득 차서 다시 선다(두 번까지).
 * 무더기는 피해를 5분의 1만 받는다. 그 사이 대장이 쓰러지면 회복 없이 그 자리에서 일어난다.
 * 대장인 뼈닭과 무리 없는 뼈닭은 눕지 않는다. 40% 위에서 한 방에 보내도 눕지 못한다.
 * e.data: pd_down 1 이면 무더기, pd_t 무너진 때, pd_lid 일으켜 줄 대장의 id, pd_risen 다시 선 횟수, pd_up 추스르기가 끝나는 때.
 */
export default defineEnemy({
  id: 'ppyeodak',
  name: { ko: '뼈닭' },
  blurb: { ko: '대장이 서 있으면 다시 선다. 살은 없다.' },
  lore: [{ ko: '일으켜 세우는 쪽이 대장이라는 것만 안다.' }, { ko: '크게 한 번 맞으면 일어날 틈도 없다.' }],
  tier: 'grunt',
  look: {
    body: 'bone',
    size: 32,
    palette: { body: P.bone, comb: P.cinnabar },
    comb: 'single',
    tail: 'bone',
    eye: 'hollow',
    beak: 'broken',
    pattern: 'bone',
    gait: 0.7,
  },
  hp: 28,
  speed: 84,
  radius: 13,
  mass: 0.8,
  touch: 9,
  xp: 3,
  move: { kind: 'chase' },
  // 썩을 살이 없다
  resist: { poison: 0.5 },
  guard(e, damage) {
    return e.anim === 'burrow' ? damage * PILE_TAKES : damage;
  },
  onHurt(e, ctx) {
    const d = e.data;
    if (e.hp <= 0 || e.hp > e.maxHp * DOWN_AT || d.pd_down === 1 || (d.pd_risen ?? 0) >= MAX_RISE) return;
    const l = raiser(e, ctx.world);
    if (l === null) return;
    d.pd_down = 1;
    d.pd_t = ctx.time;
    d.pd_lid = l.id;
    ctx.stop(e);
    ctx.setAnim(e, 'burrow');
    ctx.fx('dust', e.x, e.y, { s: 0.9 });
  },
  onTick(e, ctx) {
    const d = e.data;
    if (d.pd_down !== 1) {
      if (ctx.time < (d.pd_up ?? 0)) {
        ctx.stop(e);
        ctx.setAnim(e, 'spawn');
      }
      return;
    }
    const l = ctx.world.getEnemy(d.pd_lid ?? -1);
    const kept = l !== null && !l.dead && l.leader;
    if (kept && ctx.time - (d.pd_t ?? 0) < PILE_FOR) {
      ctx.stop(e);
      ctx.setAnim(e, 'burrow');
      return;
    }
    d.pd_down = 0;
    d.pd_up = ctx.time + RISE_FOR;
    ctx.stop(e);
    ctx.setAnim(e, 'spawn');
    if (!kept) {
      // 일으켜 줄 대장이 먼저 쓰러졌다: 회복 없이 그대로 선다
      ctx.fx('dust', e.x, e.y, { s: 0.6 });
      return;
    }
    ctx.heal(e, e.maxHp);
    d.pd_risen = (d.pd_risen ?? 0) + 1;
    ctx.fx('ring', e.x, e.y, { c: P.dawnHot, s: 30 });
  },
});
