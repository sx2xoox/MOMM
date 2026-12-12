import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, lead } from '../skills/_lib';

const STONE: StatusApply = { id: 'poison', power: 0.2, duration: 3, stacks: 1 };
const CLOUD: StatusApply = { id: 'poison', power: 0.2, duration: 1, stacks: 1 };
/** 4단계: 떨어진 돌을 다시 집어 던지는 거리(그 자리 34 밖 · 180 안) */
const PICK_MIN = 34;
const PICK_MAX = 180;

/** 떨어진 자리에 독한 공기를 깐다 */
function cloud(ctx: PlayerCtx, x: number, y: number, r: number, duration: number): void {
  ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r },
    visual: 'poison',
    color: P.venom,
    duration,
    tick: 0.5,
    damage: 0.3,
    element: 'poison',
    status: [CLOUD],
  });
}

/**
 * 공기놀이의 돌. 던져서 0.5초 뒤에 떨어진다. args = [0 낱알 · 1 꺾기, 0 첫 번째 · 1 다시 집어 던진 것].
 * onExpire 의 ctx 는 재주의 것이라 단계(ctx.level)를 그대로 읽는다.
 */
export default defineProjectile({
  id: 'p.gonggi',
  look: { shape: 'stone', scale: 0.8, color: P.venom, core: P.white, trail: 'dots', spin: 6 },
  radius: 6,
  motion: { kind: 'lob', airtime: 0.5 },
  ghost: true,
  onExpire(p, ctx) {
    const lv = ctx.level;
    if ((p.args[1] ?? 0) === 1) {
      // 다시 집어 던진 돌: 피해 2 에 독 1겹, 구름은 없다
      const r = ar(ctx, 30);
      ctx.hitCircle(p.x, p.y, r, { damage: 2, element: 'poison', status: [STONE] });
      ctx.fx('dust', p.x, p.y, { s: 0.5, c: P.venom });
      return;
    }
    if ((p.args[0] ?? 0) === 1) {
      // 꺾기: 다섯 알이 한자리에
      const r = ar(ctx, 70);
      const status: StatusApply[] = [{ ...STONE, stacks: 3 }];
      if (lv >= 3) status.push({ id: 'stun', power: 1, duration: 0.8 });
      ctx.hitCircle(p.x, p.y, r, { damage: lv >= 3 ? 18 : 12, element: 'poison', status });
      cloud(ctx, p.x, p.y, lv >= 2 ? 84 : 70, lv >= 2 ? 6 : 4);
      ctx.fx('ring', p.x, p.y, { s: r, c: P.venom });
      ctx.fx('dust', p.x, p.y, { s: 1.4, c: P.venom });
      ctx.fx('sfx', p.x, p.y, { str: 'hit_soft' });
      return;
    }
    const r = ar(ctx, 30);
    ctx.hitCircle(p.x, p.y, r, { damage: 3, element: 'poison', status: [STONE] });
    cloud(ctx, p.x, p.y, lv >= 2 ? 48 : 36, lv >= 2 ? 4.5 : 2.5);
    ctx.fx('dust', p.x, p.y, { s: 0.6, c: P.venom });
    if (lv < 4) return;
    // 4단계: 떨어진 돌을 다시 집어, 가까운 다른 닭에게 던진다
    const t = ctx.nearestEnemy(p.x, p.y, PICK_MAX, (e) => Math.hypot(e.x - p.x, e.y - p.y) > PICK_MIN);
    if (t === null) return;
    const at = lead(t, 0.5);
    ctx.shoot({
      proj: 'p.gonggi',
      x: p.x,
      y: p.y,
      angle: Math.atan2(at.y - p.y, at.x - p.x),
      speed: 0,
      damage: 0,
      tx: at.x,
      ty: at.y,
      args: [0, 1],
    });
  },
});
