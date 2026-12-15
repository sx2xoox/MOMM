import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { crowing } from './_lib';

/**
 * 새벽달 (cards.md §10). 우는 닭이 하나라도 있으면 재주의 재사용이 (1 + 장수)배로 흐른다.
 * 재사용은 쓸 때 정해져 가속 스탯으로는 줄지 않으니 남은 시간을 틱마다 직접 깎는다. 고유 재주는 빼고 준다.
 * 우는 닭 찾기는 0.1초에 한 번만 하고 결과를 mem.c 에 둔다.
 */
export default defineCard({
  id: 'saebyeokdal',
  name: { ko: '새벽달' },
  desc: { ko: '닭이 우는 동안 재주가 빨리 돈다.' },
  detail: [{ ko: '우는 닭이 있으면 재사용이 2배로 흐른다' }, { ko: '장마다 +1배' }],
  suit: 'moon',
  rank: 'tti',
  icon: { motif: 'mountain', variant: 1, tint: P.moon },
  hooks: {
    onTick(ctx) {
      const m = ctx.mem as { c?: boolean };
      if (ctx.every('c', 0.1)) m.c = ctx.world.enemies.some((e) => !e.dead && crowing(e));
      if (m.c !== true) return;
      const d = ctx.dt * ctx.level;
      for (const s of ctx.player.skills) ctx.refund(d, s.defId);
    },
  },
});
