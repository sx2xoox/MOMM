import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { ar } from '../skills/_lib';

/** 딱지치기가 ctx.mem 에 적는 것. flip = 뒤집힌 닭 id → 바로 설 때(ctx.time) */
export interface TtakjiMem {
  flip?: Record<number, number>;
  /** 이 길목에서 친 딱지 수(넷째마다 왕딱지) */
  n?: number;
  /** 넘겨먹기: 0.5초 창이 닫히는 때와 그 안에서 넘긴 수 */
  chainT?: number;
  chainN?: number;
}

/** 딴 딱지가 내리치는 피해에 더하는 몫과 그 끝 */
export const WON_STEP = 0.2;
export const WON_CAP = 60;

/**
 * 딱지에 맞은 닭이 뒤집혀 있는 시간(초). 0 이면 버틴다.
 * 졸개는 잘 넘어가고, 큰 닭은 덜 넘어가고, 정예는 체력이 절반 아래일 때만 넘어간다(왕딱지면 상관없다).
 * 기절을 받지 않는 닭, 기절 틈(lockImmune) 중인 우두머리 · 정예는 넘어가지 않는다.
 */
export function flipTime(e: Enemy, level: number, king: boolean): number {
  if (e.def.immune !== undefined && e.def.immune.includes('stun')) return 0;
  const elite = e.def.tier === 'elite' || e.elite;
  if ((e.boss !== null || elite) && e.lockImmune > 0) return 0;
  // 우두머리는 엔진이 0.35초로 자른다
  if (e.boss !== null) return 0.35;
  if (elite) return king ? 0.9 : e.hp < e.maxHp * 0.5 ? 0.6 : 0;
  if (e.def.tier === 'heavy') return king ? 1.5 : level >= 3 ? 0.9 : 0.6;
  return level >= 3 ? 1.5 : 1.1;
}

/**
 * 둘레 r 을 내리친다. 뒤집힌 닭은 기절과 저주(받는 피해 +25%)가 같은 시간 동안 걸리고 mem.flip 에 적힌다.
 * 적는 것은 치기 전이다: 이 한 방에 쓰러진 닭도 뒤집힌 채 쓰러진 것이라 딴 딱지로 센다.
 * tMul 은 뒤집히는 시간 배율(넘겨먹기 0.8). 맞힌 수를 돌려준다.
 */
export function slam(ctx: PlayerCtx, x: number, y: number, r: number, damage: number, tMul: number, king: boolean): number {
  const m = ctx.mem as TtakjiMem;
  const flips = (m.flip ??= {});
  const dur = ctx.stat('duration');
  // ctx.hit 이 부른 훅(넘겨먹기)이 이 손잡이의 enemiesIn 을 다시 쓰니 먼저 떠 둔다
  const hit = ctx.enemiesIn(x, y, r).slice();
  for (const e of hit) {
    if (e.dead) continue;
    const t = flipTime(e, ctx.level, king) * tMul;
    if (t > 0) {
      flips[e.id] = ctx.time + t * dur;
      ctx.hit(e, {
        damage,
        element: 'shock',
        status: [
          { id: 'stun', power: 1, duration: t },
          { id: 'curse', power: 0.25, duration: t },
        ],
      });
    } else {
      ctx.hit(e, { damage, element: 'shock' });
    }
  }
  ctx.fx('ring', x, y, { s: r, c: P.violet });
  ctx.fx('dust', x, y, { s: r / 40 });
  ctx.fx('sfx', x, y, { str: 'bak' });
  if (king) ctx.fx('shake', x, y, { s: 0.3 });
  return hit.length;
}

/**
 * 딱지치기의 딱지. 0.35초 날아가 떨어지며 둘레를 내리친다. args[0] = 0 보통 · 1 왕딱지(5단계 넷째 장).
 * 3단계부터 둘레 60 → 78, 왕딱지는 둘레 × 1.5 · 피해 × 2.5. 딴 딱지 한 장마다 피해 +0.2(60장까지).
 */
export default defineProjectile({
  id: 'p.ttakji',
  look: { shape: 'ttakji', color: P.violet, core: P.white, spin: 14 },
  radius: 10,
  motion: { kind: 'lob', airtime: 0.35 },
  ghost: true,
  onExpire(p, ctx) {
    const king = p.args[0] === 1;
    const lv = ctx.level;
    const won = lv >= 2 ? Math.min(ctx.counter('won'), WON_CAP) : 0;
    const base = (lv >= 3 ? 78 : 60) * (king ? 1.5 : 1);
    const damage = (6 + WON_STEP * won) * (king ? 2.5 : 1);
    slam(ctx, p.x, p.y, ar(ctx, base), damage, 1, king);
  },
});
