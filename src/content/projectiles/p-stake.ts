import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, PlayerCtx, Projectile, StatusApply } from '@/sim/types';
import { alive, ar, massOf } from '../weapons/_lib';

/** 둘째 닭부터 꿸 때마다 꿰인 닭끼리 부딪치는 피해(2단계) */
const CLASH = 8;
/** 벽에 박을 때 */
const SLAM = 24;
/** 5단계: 벽에 박힌 닭들이 터지는 둘레와 한 마리 몫(꿰인 수는 여덟까지 센다) */
const BURST_R = 90;
const BURST_PER = 12;
const BURST_COUNT = 8;
/** 사거리 끝에서 내려놓을 때의 짧은 기절 */
const DROP: StatusApply = { id: 'stun', power: 1, duration: 0.3 };
/** 3단계: 큰 닭에 박힌 말뚝이 발을 묶는다 */
const PIN: StatusApply[] = [{ id: 'slow', power: 0.4, duration: 2.5 }];

/** 말뚝 하나와 거기 꿰인 닭들. proj 는 풀에서 다시 쓰이므로 pid 가 같을 때만 그 말뚝이다 */
export interface Skewer {
  proj: Projectile;
  pid: number;
  ids: number[];
}

/** 말뚝의 꼬치 목록(연장의 mem.sk). 말뚝의 update 가 0.05초마다 이것을 보고 꿰인 닭을 끈다 */
export function skewers(ctx: PlayerCtx): Record<number, Skewer> {
  const m = ctx.mem as { sk?: Record<number, Skewer> };
  return (m.sk ??= {});
}

/** 박힐 때의 덧피해: 10 · 3단계 18 · 5단계 30 */
const embed = (level: number): number => (level >= 5 ? 30 : level >= 3 ? 18 : 10);

/** 끌고 갈 수 있는 닭인가. 우두머리는 늘 못 끈다. 각성하면 정예도 무거운 닭도 끈다 */
function draggable(e: Enemy, awakened: boolean): boolean {
  if (e.boss !== null) return false;
  return awakened || (!e.elite && massOf(e) <= 2);
}

/**
 * 말뚝. 닭을 꿰어 말뚝 끝에 붙여 밀고 가다가 벽에 박는다.
 * args = [꿸 수 있는 수(꿰뚫기 스탯 포함), 단계, 각성이면 1, 0].
 * 끌 수 있는 닭은 자리가 남으면 꿰고 지나간다(onHit 이 false, 꿰뚫기 수를 쓰지 않는다). 자리가 없으면 맞히기만 하고 지나간다.
 * 끌 수 없는 닭에게는 박힌다: 덧피해를 주고 p.pierce = 0 으로 그 자리에서 끝난다(각성 뒤의 우두머리는 덧피해만 주고 지나간다).
 * 사라질 때 진행 방향 바로 앞이 벽이나 단단한 소품이면 꿰인 닭을 박는다(피해 24 · 기절). 아니면 잠깐 굳혀 내려놓는다.
 */
export default defineProjectile({
  id: 'p.stake',
  look: { shape: 'arrow', scale: 2.2, color: P.celadon, core: P.white, trail: 'line' },
  radius: 9,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    // 말뚝 한 방에 쓰러진 닭은 꿸 것이 없다
    if (target.dead) return false;
    const lv = ctx.level;
    const awake = ctx.awakened;
    if (!draggable(target, awake)) {
      ctx.hit(target, { damage: embed(lv), element: 'phys', status: lv >= 3 ? PIN : undefined, noProc: true });
      ctx.fx('dust', p.x, p.y, { s: 0.6 });
      // 각성: 우두머리는 끌리지 않지만 말뚝이 멈추지 않는다
      if (awake) return false;
      p.pierce = 0;
      return;
    }
    const sk = skewers(ctx);
    const s = (sk[p.id] ??= { proj: p, pid: p.id, ids: [] });
    if (s.ids.length >= (p.args[0] ?? 2)) return false;
    s.ids.push(target.id);
    if (lv >= 2 && s.ids.length >= 2) {
      for (const id of s.ids) {
        const e = alive(ctx, id);
        if (e !== null) ctx.hit(e, { damage: CLASH, element: 'phys', noProc: true });
      }
    }
    return false;
  },
  onExpire(p, ctx) {
    const sk = skewers(ctx);
    const s = sk[p.id];
    delete sk[p.id];
    const list: Enemy[] = [];
    if (s !== undefined && s.pid === p.id) {
      for (const id of s.ids) {
        const e = alive(ctx, id);
        if (e !== null) list.push(e);
      }
    }
    const lv = ctx.level;
    const ahead = p.radius + 10;
    const wall = ctx.world.blocked(p.x + Math.cos(p.angle) * ahead, p.y + Math.sin(p.angle) * ahead, 1);
    if (!wall) {
      for (const e of list) ctx.applyStatus(e, DROP);
      return;
    }
    ctx.fx('dust', p.x, p.y, { s: 0.8 });
    if (list.length === 0) return;
    const stun: StatusApply[] = [{ id: 'stun', power: 1, duration: lv >= 5 ? 1.6 : 1 }];
    for (const e of list) ctx.hit(e, { damage: SLAM, element: 'phys', status: stun });
    ctx.fx('shake', p.x, p.y, { s: 0.3 });
    ctx.fx('feathers', p.x, p.y, { n: 4 + 2 * list.length });
    if (lv >= 5) {
      const r = ar(ctx, BURST_R);
      ctx.hitCircle(p.x, p.y, r, { damage: BURST_PER * Math.min(BURST_COUNT, list.length), element: 'phys', knockback: 200 });
      ctx.fx('ring', p.x, p.y, { s: r, c: P.celadon });
    }
  },
});
