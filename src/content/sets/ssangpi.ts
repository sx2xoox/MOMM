import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';

const NAME = { ko: '쌍피' };

/** 족보가 선 것을 알린다(흔들기와 같다) */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.poison });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 쌍피 (cards.md §13). 독 3장. 중독을 걸 때마다 한 겹이 더 붙는다. 쌍피는 한 장이 피 두 장 몫이다.
 * modifyHit 은 탄 · 범위 · 장판(독 구름)과 ctx.applyStatus 에 모두 돌아서 옻 · 썩은 달걀 · 모깃불 · 병 주고 약 주고에도 듣는다.
 * 손님마마가 옮기는 한 겹만 뺀다(옮을 때마다 둘이 되면 앓는 닭이 끝없이 불어난다).
 * 원래 목록은 연장 · 장판이 계속 쓰는 것이라 고치지 않고, 바꾼 사본을 이 타격에만 넣는다.
 */
export default defineSet({
  id: 'ssangpi',
  name: NAME,
  desc: { ko: '중독이 한 겹씩 더 쌓인다.' },
  detail: [{ ko: '중독을 걸 때마다 +1겹' }, { ko: '독 구름과 패가 거는 중독도 같다' }],
  need: { suit: 'poison', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
    modifyHit(_ctx, spec) {
      const list = spec.status;
      if (list === undefined || list.length === 0 || spec.source?.id === 'sonnimmama') return;
      let out: StatusApply[] | null = null;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (s.id !== 'poison') continue;
        out ??= list.slice();
        // 겹 0 은 엔진이 한 겹으로 센다
        out[i] = { ...s, stacks: Math.max(1, s.stacks ?? 1) + 1 };
      }
      if (out !== null) spec.status = out;
    },
  },
});
