import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import type { TuhoMem } from '../projectiles/p-tuhosal';
import { POWER } from '../projectiles/p-tuhosal';
import { alive, biggest, due, later, lead, soon } from './_lib';

/** 독 삼은 닭을 놓지 않는 거리 · 새로 고르는 거리 */
const KEEP = 460;
const PICK = 420;

/** 독 삼은 닭에게 살 하나를 던지고, 그 닭에 표를 낸다 */
function toss(ctx: PlayerCtx, pot: Enemy): void {
  const pl = ctx.player;
  const at = lead(pot, 0.55);
  ctx.shoot({
    proj: 'p.tuhosal',
    x: pl.x,
    y: pl.y,
    angle: Math.atan2(at.y - pl.y, at.x - pl.x),
    speed: 0,
    damage: 0,
    tx: at.x,
    ty: at.y,
    args: [pot.id],
  });
  ctx.fx('ring', pot.x, pot.y, { s: pot.radius + 12, c: P.venom, id: pot.id });
}

/**
 * 투호. 가장 큰 닭 하나를 독(항아리)으로 삼아 살을 던져 넣는다. 들어간 살마다 독이 한 겹 쌓인다.
 * 들어갔는지는 살(p.tuhosal)이 떨어질 때 가린다. update 가 독 삼은 닭의 자리를 적어 두고, 쓰러지면(2단계) 고인 독을 쏟는다.
 */
export default defineSkill({
  id: 'tuho',
  name: { ko: '투호' },
  desc: { ko: '가장 큰 닭을 독 삼아 살을 던져 넣는다.' },
  detail: [
    { ko: '살 하나 피해 5 · 독 한 겹(초당 0.8, 5초)' },
    { ko: '같은 닭에 꽂힐수록 독이 쌓인다' },
    { ko: '1.6초에 하나' },
  ],
  element: 'poison',
  suit: 'poison',
  icon: { motif: 'tuho', tint: P.venom },
  cooldown: 1.6,
  unlock: 'ach.jeongye',
  levels: [
    { desc: { ko: '독 삼은 닭이 쓰러지면 고인 독이 쏟아진다.' } },
    { desc: { ko: '다섯째 살마다 굵은 살이다.' } },
    { desc: { ko: '살을 두 개씩 던진다.' } },
    { desc: { ko: '독 삼은 닭은 느려진다. 독이 오래 간다.' } },
  ],
  awaken: {
    requires: 'ssiganjang',
    name: { ko: '넘치는 독' },
    desc: { ko: '살 열 개가 꽂히면 독이 넘쳐 옆 닭도 젖는다.' },
  },
  cast(ctx) {
    const m = ctx.mem as TuhoMem;
    const pl = ctx.player;
    let pot = alive(ctx, m.pot ?? -1);
    if (pot === null || Math.hypot(pot.x - pl.x, pot.y - pl.y) > KEEP) {
      pot = biggest(ctx, pl.x, pl.y, PICK);
      if (pot === null) {
        m.pot = undefined;
        soon(ctx, 0.5);
        return;
      }
      m.pot = pot.id;
      m.n = 0;
      m.px = pot.x;
      m.py = pot.y;
    }
    toss(ctx, pot);
    if (ctx.level < 4) return;
    const id = pot.id;
    later(ctx, 0.15, (c) => {
      const e = alive(c, id);
      if (e !== null) toss(c, e);
    });
  },
  update(ctx) {
    due(ctx);
    const m = ctx.mem as TuhoMem;
    if (m.pot === undefined) return;
    const pot = alive(ctx, m.pot);
    if (pot !== null) {
      m.px = pot.x;
      m.py = pot.y;
      return;
    }
    // 독 삼은 닭이 쓰러졌다. 2단계부터 마지막 자리에 고인 독을 쏟는다. 다음 살은 새 독을 고른다
    if (ctx.level >= 2 && m.px !== undefined && m.py !== undefined) {
      const n = Math.min(m.n ?? 0, 15);
      ctx.zone({
        x: m.px,
        y: m.py,
        shape: { kind: 'circle', r: 70 },
        visual: 'poison',
        color: P.venom,
        duration: 3,
        tick: 0.5,
        damage: 2 + 0.4 * n,
        element: 'poison',
        status: [{ id: 'poison', power: POWER, duration: 3, stacks: 1 }],
      });
      ctx.fx('dust', m.px, m.py, { s: 1.2, c: P.venom });
    }
    m.pot = undefined;
    m.n = 0;
  },
});
