import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { alive, densest, due, later, lead, soon } from '@/content/skills/_lib';

const REACH = 340;

/** 낱알 하나를 그 닭이 0.5초 뒤에 있을 자리로 던진다. 다시 쓰는 닭이면 ±30 흩는다 */
function toss(ctx: PlayerCtx, id: number, jitter: boolean): void {
  const e = alive(ctx, id);
  if (e === null) return;
  const at = lead(e, 0.5);
  const tx = at.x + (jitter ? ctx.rng.range(-30, 30) : 0);
  const ty = at.y + (jitter ? ctx.rng.range(-30, 30) : 0);
  const pl = ctx.player;
  ctx.shoot({ proj: 'verify-p.gonggi', x: pl.x, y: pl.y, angle: Math.atan2(ty - pl.y, tx - pl.x), speed: 0, damage: 0, tx, ty, args: [0, 0] });
}

/**
 * 공기놀이 (docs/plan/skills.md). 한 알 · 두 알 · 세 알 · 네 알 · 꺾기 차례로 돌을 던진다.
 * 차례는 mem.step(길목마다 처음부터). 낱알은 later 로 0.08초 간격, 겨눌 닭이 없으면 soon 으로 0.5초 뒤에 다시 본다.
 */
export default defineSkill({
  id: 'verify-gonggi',
  name: { ko: '공기놀이' },
  desc: { ko: '돌 다섯 알을 던진다. 떨어진 자리 공기가 독해진다.' },
  detail: [{ ko: '한 알, 두 알, 세 알, 네 알, 꺾기 차례로' }, { ko: '돌 하나 피해 7 · 독 구름 2.5초' }, { ko: '꺾기는 다섯 알이 한자리에 · 재사용 5초' }],
  element: 'poison',
  suit: 'poison',
  icon: { motif: 'gonggi' },
  cooldown: 5,
  levels: [
    { desc: { ko: '독한 공기가 넓게, 오래 남는다.' } },
    { desc: { ko: '꺾기에 걸린 닭은 넘어진다.' } },
    { desc: { ko: '떨어진 돌을 다시 집어 던진다.' } },
    { desc: { ko: '두 알부터 센다. 꺾기가 자주 온다.' } },
  ],
  awaken: {
    requires: 'verify-sseogeundalgyal',
    name: { ko: '탁한 공기' },
    desc: { ko: '꺾기를 하면 독한 공기가 5초 동안 몸에 붙어 다닌다.' },
  },
  cast(ctx) {
    const m = ctx.mem as { step?: number };
    const low = ctx.level >= 5 ? 2 : 1;
    const step = m.step ?? low;
    const pl = ctx.player;
    // enemiesIn 의 배열은 다음 호출 때 다시 쓰이니 복사해서 섞는다
    const near = ctx.enemiesIn(pl.x, pl.y, REACH).slice();
    if (near.length === 0) {
      soon(ctx, 0.5);
      return;
    }
    if (step < 5) {
      ctx.rng.shuffle(near);
      for (let i = 0; i < step; i++) {
        const e = near[i % near.length];
        if (e === undefined) break;
        const id = e.id;
        const again = i >= near.length;
        later(ctx, 0.08 * i, (c) => toss(c, id, again));
      }
    } else {
      const c = densest(ctx, REACH, 70) ?? near[0];
      if (c === undefined) return;
      const at = lead(c, 0.5);
      ctx.shoot({ proj: 'verify-p.gonggi', x: pl.x, y: pl.y, angle: Math.atan2(at.y - pl.y, at.x - pl.x), speed: 0, damage: 0, tx: at.x, ty: at.y, size: 2, args: [1, 0] });
      ctx.say({ ko: '꺾기.' });
      if (ctx.awakened) {
        ctx.zone({ x: pl.x, y: pl.y, shape: { kind: 'circle', r: 90 }, visual: 'poison', color: P.venom, duration: 5, tick: 0.5, damage: 3, element: 'poison', status: [{ id: 'poison', power: 1, duration: 3, stacks: 1 }], follow: true });
      }
    }
    m.step = step >= 5 ? low : step + 1;
  },
  update(ctx) {
    due(ctx);
  },
});
