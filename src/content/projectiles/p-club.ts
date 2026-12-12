import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, bonus, gate, hasStatus } from '../weapons/_lib';

/** 왼손 오른손을 이 안에 잇달아 맞으면 기절한다 */
const PAIR = 0.6;
/** 5단계: 기절한 닭을 때리면 둘레가 함께 울린다 */
const RING = 70;
/** 각성: 기절한 채 쓰러진 닭 둘레가 기절한다 */
const SPREAD = 110;
const SPREAD_STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.6 }];

interface Mem {
  /** 닭마다 마지막으로 맞은 손(1 오른손 · -1 왼손)과 그 시각 */
  lr?: Record<number, { s: number; t: number }>;
}

/** 둘레(r) 의 다른 닭들을 친다. 맞히는 동안 다른 enemiesIn 이 같은 그릇을 쓰지 않게 옮겨 둔다 */
function around(ctx: PlayerCtx, x: number, y: number, r: number, skip: number, damage: number, status?: StatusApply[]): void {
  for (const o of ctx.enemiesIn(x, y, r).slice()) {
    if (o.id === skip || o.dead) continue;
    ctx.hit(o, { damage, element: 'phys', status, noProc: true });
  }
}

/**
 * 다듬이 방망이. 바깥으로 벌어졌다가 안으로 휘어(curve) 260쯤에서 조준선을 가로지른다. 두 방망이의 길이 만나는 그 자리가 제 거리다.
 * args = [초당 도는 각(왼손 · 오른손이 반대), 손(1 · -1), 단계, 각성이면 1].
 * 같은 닭을 반대 손이 0.6초 안에 잇달아 맞히면 반드시 기절한다(같은 닭은 2.5초에 한 번, 4단계 1.8초).
 * 2단계 기절한 닭에 덤 · 5단계 기절한 닭을 때리면 둘레가 울린다. 각성: 기절한 채 쓰러지면 옆 닭이 기절한다.
 */
export default defineProjectile({
  id: 'p.club',
  look: { shape: 'bone', scale: 1.2, color: P.celadon, trail: 'line', spin: 16 },
  radius: 7,
  motion: { kind: 'curve', turn: 0 },
  onHit(p, target, ctx) {
    const lv = ctx.level;
    const side = p.args[1] ?? 1;
    // 맞기 전의 기절인가: 이 방망이는 기절을 싣지 않으니 지금 보이는 기절은 앞서 걸린 것이다
    const stunned = hasStatus(target, 'stun');
    const lr = ((ctx.mem as Mem).lr ??= {});
    const prev = lr[target.id];
    lr[target.id] = { s: side, t: ctx.time };
    if (stunned) {
      if (lv >= 2) bonus(ctx, target, p.damage * 0.4, 'phys');
      if (lv >= 5) {
        const r = ar(ctx, RING);
        around(ctx, target.x, target.y, r, target.id, 10);
        ctx.fx('ring', target.x, target.y, { s: r, c: P.celadon });
      }
    }
    if (target.dead) {
      if (ctx.awakened && stunned) {
        const r = ar(ctx, SPREAD);
        around(ctx, target.x, target.y, r, target.id, 12, SPREAD_STUN);
        ctx.fx('ring', target.x, target.y, { s: r, c: P.celadon });
      }
      return;
    }
    if (prev === undefined || prev.s === side || ctx.time - prev.t > PAIR) return;
    if (!gate(ctx, 'st', target.id, lv >= 4 ? 1.8 : 2.5)) return;
    ctx.applyStatus(target, { id: 'stun', power: 1, duration: lv >= 4 ? 0.7 : 0.4 });
    ctx.fx('spark', target.x, target.y, { n: 6, c: P.celadon });
  },
});
