import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { dashBack, lv } from './_lib';

/** 회피로 베는 거리(밤손님 가운데에서. 닭의 몸 반지름은 엔진이 더한다) */
const REACH = 44;
/** 베어 쓰러뜨려 회피를 돌려받는 간격. 무적이 붙은 회피를 끝없이 잇지 못하게 막는 한도다 */
const AGAIN = 1.5;

interface Mem {
  /** 이번 회피에서 이미 벤 닭 */
  cut?: Record<number, true>;
}

/** 회피하는 동안 스친 닭마다 한 번씩 벤다 */
function cut(ctx: PlayerCtx): void {
  const m = ctx.mem as Mem;
  const done = (m.cut ??= {});
  const pl = ctx.player;
  // 베는 도중 쓰러진 닭의 훅이 enemiesIn 을 또 부를 수 있으니 먼저 옮겨 둔다
  const hit = ctx.enemiesIn(pl.x, pl.y, REACH).filter((e) => !e.dead && done[e.id] !== true);
  if (hit.length === 0) return;
  const dmg = lv(ctx, 45);
  for (const e of hit) {
    done[e.id] = true;
    const x = e.x;
    const y = e.y;
    ctx.hit(e, { damage: dmg, element: 'shadow', status: [{ id: 'curse', power: 0.2, duration: 4 }] });
    ctx.fx('slash', x, y, { a: Math.atan2(y - pl.y, x - pl.x), c: P.shade });
  }
}

/**
 * 어둑시니 (cards.md §9). 회피가 칼이 된다: 스친 닭마다 그림자 피해 lv(45) 와 저주 20% 4초.
 * 벤 닭이 그 타격으로 쓰러지면 회피 한 번이 곧바로 돌아온다(dashBack, 1.5초에 한 번).
 * 쓰러짐은 onKill 의 출처로 가린다: 함께하기의 손님 쪽에서도 방장이 알려 준 처치로 똑같이 돈다.
 */
export default defineCard({
  id: 'eoduksini',
  name: { ko: '어둑시니' },
  desc: { ko: '회피가 닭을 벤다. 베어 쓰러뜨리면 또 쓴다.' },
  detail: [{ ko: '회피로 스친 닭에 그림자 피해 45' }, { ko: '저주 20%를 4초 건다' }, { ko: '쓰러뜨리면 회피가 돌아온다. 1.5초에 한 번' }],
  suit: 'shadow',
  rank: 'gwang',
  icon: { motif: 'silhouette', tint: P.shade },
  unlock: 'ach.teolkkeut',
  hooks: {
    onDash(ctx) {
      (ctx.mem as Mem).cut = {};
    },
    onTick(ctx) {
      if (ctx.player.dashT > 0) cut(ctx);
    },
    onDashEnd(ctx) {
      cut(ctx);
    },
    onKill(ctx, ev) {
      if (ev.source.kind !== ctx.source.kind || ev.source.id !== ctx.source.id) return;
      if (dashBack(ctx, AGAIN)) ctx.fx('ink', ctx.player.x, ctx.player.y, { n: 4, c: P.shade });
    },
  },
});
