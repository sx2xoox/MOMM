import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { alive, densest, due, later, lead, soon } from './_lib';

const REACH = 340;
/** 낱알 사이의 틈(초) */
const GAP = 0.08;
/** 모자라서 다시 쓰는 닭에게는 이만큼 흩어 던진다 */
const JITTER = 30;

interface GonggiMem {
  /** 이번 차례: 1~4 낱알, 5 꺾기 (5단계는 2부터) */
  step?: number;
}

/** 낱알 하나를 그 닭이 0.5초 뒤에 있을 자리로 던진다 */
function toss(ctx: PlayerCtx, id: number, jitter: boolean): void {
  const e = alive(ctx, id);
  if (e === null) return;
  const at = lead(e, 0.5);
  const tx = at.x + (jitter ? ctx.rng.range(-JITTER, JITTER) : 0);
  const ty = at.y + (jitter ? ctx.rng.range(-JITTER, JITTER) : 0);
  const pl = ctx.player;
  ctx.shoot({ proj: 'p.gonggi', x: pl.x, y: pl.y, angle: Math.atan2(ty - pl.y, tx - pl.x), speed: 0, damage: 0, tx, ty, args: [0, 0] });
}

/**
 * 공기놀이. 한 알 · 두 알 · 세 알 · 네 알 · 꺾기 차례로 돌을 던진다. 차례는 mem.step(길목마다 처음부터).
 * 낱알은 서로 다른 닭에게 0.08초 간격으로, 꺾기는 닭이 가장 많이 모인 곳에 한 번. 떨어진 자리에 독한 공기가 남는다(p.gonggi).
 */
export default defineSkill({
  id: 'gonggi',
  name: { ko: '공기놀이' },
  desc: { ko: '돌 다섯 알을 던진다. 떨어진 자리 공기가 독해진다.' },
  detail: [
    { ko: '한 알, 두 알, 세 알, 네 알, 꺾기 차례로' },
    { ko: '돌 하나 피해 3 · 독 구름 2.5초' },
    { ko: '꺾기는 다섯 알이 한자리에 · 재사용 5초' },
  ],
  element: 'poison',
  suit: 'poison',
  icon: { motif: 'gonggi', tint: P.venom },
  cooldown: 5,
  levels: [
    { desc: { ko: '독한 공기가 넓게, 오래 남는다.' } },
    { desc: { ko: '꺾기에 걸린 닭은 넘어진다.' } },
    { desc: { ko: '떨어진 돌을 다시 집어 던진다.' } },
    { desc: { ko: '두 알부터 센다. 꺾기가 자주 온다.' } },
  ],
  awaken: {
    requires: 'sseogeundalgyal',
    name: { ko: '탁한 공기' },
    desc: { ko: '꺾기를 하면 독한 공기가 6초 동안 몸에 붙어 다닌다.' },
  },
  cast(ctx) {
    const m = ctx.mem as GonggiMem;
    const low = ctx.level >= 5 ? 2 : 1;
    const step = Math.max(low, m.step ?? low);
    const pl = ctx.player;
    // enemiesIn 의 배열은 다음 호출 때 다시 쓰이니 떠서 섞는다
    const near = ctx.enemiesIn(pl.x, pl.y, REACH).filter((e) => !e.dead);
    if (near.length === 0) {
      soon(ctx, 0.5);
      return;
    }
    if (step < 5) {
      ctx.rng.shuffle(near);
      for (let i = 0; i < step; i++) {
        const id = near[i % near.length]!.id;
        const again = i >= near.length;
        later(ctx, GAP * i, (c) => toss(c, id, again));
      }
    } else {
      const c = densest(ctx, REACH, 70) ?? near[0]!;
      const at = lead(c, 0.5);
      ctx.shoot({
        proj: 'p.gonggi',
        x: pl.x,
        y: pl.y,
        angle: Math.atan2(at.y - pl.y, at.x - pl.x),
        speed: 0,
        damage: 0,
        tx: at.x,
        ty: at.y,
        size: 2,
        args: [1, 0],
      });
      ctx.say({ ko: '꺾기.' });
      if (ctx.awakened) {
        // 탁한 공기: 몸에 붙어 다니는 독한 공기
        ctx.zone({
          x: pl.x,
          y: pl.y,
          shape: { kind: 'circle', r: 90 },
          visual: 'poison',
          color: P.venom,
          duration: 6,
          tick: 0.5,
          damage: 9,
          element: 'poison',
          status: [{ id: 'poison', power: 0.2, duration: 1, stacks: 1 }],
          follow: true,
        });
      }
    }
    m.step = step >= 5 ? low : step + 1;
  },
  update(ctx) {
    due(ctx);
  },
});
