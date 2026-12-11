import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/** 바람이 다 넓어지는 데 걸리는 시간(초). 그동안 반지름이 처음의 두 배가 된다 */
const GROW_TIME = 0.6;
/** 밀려나는 닭을 지켜보는 시간과 수 (3단계 벽 · 각성 쓸기) */
const FLY_TIME = 0.5;
const FLY_MAX = 24;

/**
 * 부채가 밀어낸 닭 하나. depth = 몇 다리째인가(부채가 직접 민 닭 0, 그 닭이 쓸어 간 닭 1 …), hits = 이 닭이 쓸어 간 수.
 * 연장의 mem.fly 에 적고 부채의 update 가 0.05초마다 본다.
 */
export interface Flung {
  id: number;
  until: number;
  depth: number;
  hits: number;
}

/** 밀려난 닭을 적는다. 이미 적힌 닭이면 시간만 새로 잡고 더 얕은 다리를 남긴다. 24마리를 넘으면 오래된 것부터 잊는다 */
export function flung(ctx: PlayerCtx, id: number, depth: number): void {
  const m = ctx.mem as { fly?: Flung[] };
  const list = (m.fly ??= []);
  const until = ctx.time + FLY_TIME;
  for (const f of list) {
    if (f.id !== id) continue;
    f.until = until;
    if (depth < f.depth) f.depth = depth;
    return;
  }
  if (list.length >= FLY_MAX) list.shift();
  list.push({ id, until, depth, hits: 0 });
}

/**
 * 부채의 칼바람. 넓고, 닭을 모두 지나간다(onHit 은 늘 false).
 * args = [넓어지나(1/0), 뒤 바람인가(1/0), 단계, 처음 반지름(update 가 처음 볼 때 적는다)].
 * 뒤 바람(4단계)은 지나간 길의 닭 탄을 지운다 — 지우는 일은 부채의 update 가 한다.
 */
export default defineProjectile({
  id: 'p.gust',
  // 초승달 그림의 반 높이가 반지름 × scale × 1.55 다. 0.7 이면 그림이 맞는 둘레와 거의 같다
  look: { shape: 'blade', scale: 0.7, color: P.jade, core: P.celadon, trail: 'line', glow: 0.2 },
  radius: 30,
  motion: { kind: 'linear' },
  update(p) {
    if (p.args[0] !== 1) return;
    // 처음 반지름에는 범위 스탯이 이미 들어 있다. 그 값을 기준으로 두 배까지 키운다
    if (!((p.args[3] ?? 0) > 0)) p.args[3] = p.radius;
    p.radius = (p.args[3] ?? p.radius) * (1 + Math.min(1, p.age / GROW_TIME));
  },
  onHit(p, target, ctx) {
    if ((p.args[2] ?? 1) >= 3 || ctx.awakened) flung(ctx, target.id, 0);
    return false;
  },
});
