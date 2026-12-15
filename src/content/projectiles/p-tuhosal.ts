import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { alive, ar } from '../skills/_lib';

/** 투호가 ctx.mem 에 적는 것 */
export interface TuhoMem {
  /** 독 삼은 닭의 id */
  pot?: number;
  /** 그 닭에 들어간 살 수 */
  n?: number;
  /** 독 삼은 닭의 마지막 자리 */
  px?: number;
  py?: number;
}

/** 살이 들어갔다고 보는 거리: 닭 반지름 + 이것 */
const SLACK = 16;
/** 독 한 겹의 세기. 스무 겹(엔진 한도)이면 살까지 쳐서 초당 19 남짓: 혼자 우두머리를 초당 20 넘게 녹이지 않는다 */
export const POWER = 0.8;
/** 비기: 넘친 독이 젖는 둘레 */
const SPILL = 130;

/**
 * 투호의 살. 0.55초 날아가 떨어진다. args[0] = 독 삼은 닭의 id.
 * 떨어진 자리가 그 닭 몸 둘레 16 안이면 들어간 것이다: 독이 한 겹 쌓이고, 들어간 살을 센다(mem.n).
 */
export default defineProjectile({
  id: 'p.tuhosal',
  look: { shape: 'arrow', color: P.venom, core: P.white, trail: 'line' },
  radius: 5,
  motion: { kind: 'lob', airtime: 0.55 },
  ghost: true,
  onExpire(p, ctx) {
    const e = alive(ctx, p.args[0] ?? -1);
    if (e === null || Math.hypot(e.x - p.x, e.y - p.y) > e.radius + SLACK) {
      ctx.fx('dust', p.x, p.y, { s: 0.5 });
      return;
    }
    const lv = ctx.level;
    const m = ctx.mem as TuhoMem;
    // 들어간 살은 지금 독 삼은 닭일 때만 센다(사이에 독을 바꿨으면 피해만 준다)
    const n = m.pot === e.id ? (m.n = (m.n ?? 0) + 1) : 0;
    const dur = lv >= 5 ? 8 : 5;
    // 3단계: 다섯째 살마다 굵은 살
    const thick = lv >= 3 && n > 0 && n % 5 === 0;
    const status: StatusApply[] = [{ id: 'poison', power: POWER, duration: dur, stacks: thick ? 3 : 1 }];
    if (thick) status.push({ id: 'stun', power: 1, duration: 0.4 });
    if (lv >= 5) status.push({ id: 'slow', power: 0.25, duration: 2 });
    ctx.hit(e, { damage: thick ? 20 : 5, element: 'poison', status });
    ctx.fx('spark', e.x, e.y, { n: thick ? 6 : 3, c: P.venom });
    if (thick) ctx.fx('sfx', e.x, e.y, { str: 'hit_hard' });
    // 비기: 열째 살부터 다섯 개마다 독이 넘친다
    if (!ctx.awakened || n < 10 || n % 5 !== 0 || e.dead) return;
    const s = e.statuses.poison?.stacks ?? 0;
    const r = ar(ctx, SPILL);
    // 젖은 독은 다음 넘침(살 다섯 개, 4초 남짓)보다 먼저 걷힌다: 옆 닭까지 스무 겹으로 불지 않는다
    const wet: StatusApply = { id: 'poison', power: POWER, duration: 3, stacks: Math.max(2, Math.floor(s / 2)) };
    for (const o of ctx.enemiesIn(e.x, e.y, r).slice()) {
      if (o === e || o.dead) continue;
      ctx.applyStatus(o, wet);
      ctx.hit(o, { damage: 10, element: 'poison' });
    }
    ctx.fx('ring', e.x, e.y, { s: r, c: P.venom });
  },
});
