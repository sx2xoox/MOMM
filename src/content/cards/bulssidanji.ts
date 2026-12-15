import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { again, alive } from './_lib';

const STEP = 0.5;
const GROW = 1.05;
const KEEP = 2;
const PRUNE = 5;

/**
 * 불씨 단지 (cards.md §5). 광. 내가 붙인 화상은 꺼지지 않고, 0.5초마다 ×1.05(1초에 약 +10%) 거세져 처음 세기의 2배에서 멈춘다.
 * 규칙이 바뀌는 곳: 화상의 지속 시간이 뜻을 잃는다. 한 번 스친 닭은 끝까지 탄다.
 * 처음 본 세기는 mem.base 에 닭 id 별로 적는다. 더 센 불이 새로 붙어 2배를 넘으면 그 값이 새 처음 세기다.
 */
export default defineCard({
  id: 'bulssidanji',
  name: { ko: '불씨 단지' },
  desc: { ko: '화상이 꺼지지 않고 탈수록 거세진다.' },
  detail: [{ ko: '내 화상은 닭이 쓰러질 때까지 간다' }, { ko: '1초마다 세기 +10%, 처음의 2배까지' }],
  suit: 'fire',
  rank: 'gwang',
  icon: { motif: 'emberjar', variant: 1, tint: P.wisp },
  hooks: {
    onTick(ctx) {
      const m = ctx.mem as { base?: Record<number, number> };
      const base = (m.base ??= {});
      if (ctx.every('prune', PRUNE)) {
        for (const id of Object.keys(base)) if (alive(ctx, Number(id)) === null) delete base[Number(id)];
      }
      if (!ctx.every('b', STEP)) return;
      const slot = ctx.player.slot;
      for (const e of ctx.world.enemies) {
        if (e.dead) continue;
        const b = e.statuses.burn;
        if (b === undefined || b.t <= 0 || b.by !== slot) continue;
        let b0 = base[e.id];
        if (b0 === undefined || b.power > b0 * 2) b0 = base[e.id] = b.power;
        again(ctx, e, 'burn', Math.min(b0 * 2, b.power * GROW), KEEP);
      }
    },
  },
});
