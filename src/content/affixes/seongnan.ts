import { free } from '@/content/enemies/_flock';
import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 체력이 이 비율 아래로 내려가면 성이 난다 */
const ANGRY_AT = 0.5;
/** 성난 동안의 걸음 배율 */
const RUSH = 1.5;

/**
 * 성난. 다치면 사납게 달려든다: 체력이 절반 아래면 걸음새를 버리고 표적에게 곧장 온다(뒷걸음치던 닭도 온다).
 * 걷거나 서 있을 때만 걸음을 덮어쓴다. 공격은 그대로다. 제자리 닭(static)은 그대로 둔다.
 */
export default defineAffix({
  id: 'seongnan',
  name: { ko: '성난' },
  desc: { ko: '다치면 사납게 달려든다.' },
  aura: { kind: 'flame', color: P.vermilion },
  minDepth: 8,
  onTick(e, ctx) {
    if (e.hp >= e.maxHp * ANGRY_AT) return;
    if (e.data.sn_on !== 1) {
      e.data.sn_on = 1;
      ctx.fx('ring', e.x, e.y, { s: 40, c: P.vermilion });
    }
    if (e.def.move.kind === 'static' || !free(e)) return;
    const t = ctx.target(e);
    if (t !== null) ctx.moveToward(e, t.x, t.y, RUSH);
  },
});
