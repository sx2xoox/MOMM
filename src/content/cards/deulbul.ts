import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { Enemy } from '@/sim/types';
import { ar, clamp, hasStatus, lv } from './_lib';

const RANGE = 120;

/**
 * 들불 (cards.md §5). 불타던 닭이 쓰러지면 둘레의 닭 2마리(장마다 +1)에 화상 3초가 옮겨붙는다.
 * 불타지 않는 닭을 먼저, 가까운 닭부터 고른다. 큰 닭이 쓰러질수록 불이 굵다(최대 체력의 5%, lv(4) ~ lv(30)).
 * 3초면 병아리 하나를 태울 만큼이라 떼 안에서 불이 이어 번진다. 쥐불놀이 비기 · 부싯돌 각성의 열쇠.
 */
export default defineCard({
  id: 'deulbul',
  name: { ko: '들불' },
  desc: { ko: '불타는 닭이 쓰러지면 옆으로 번진다.' },
  detail: [{ ko: '둘레 120 안의 닭 2마리에 화상 3초' }, { ko: '큰 닭이 쓰러질수록 불이 굵다' }, { ko: '장마다 옮겨붙는 닭 +1' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'wisp', variant: 2, tint: P.wisp },
  hooks: {
    onKill(ctx, ev) {
      if (!ev.statuses.includes('burn')) return;
      const x = ev.x;
      const y = ev.y;
      // enemiesIn 의 배열은 다음 호출 때 다시 쓰이니 골라 담아 둔다
      const near: Enemy[] = [];
      for (const e of ctx.enemiesIn(x, y, ar(ctx, RANGE))) if (!e.dead && e.spawnT <= 0) near.push(e);
      if (near.length === 0) return;
      const d2 = (e: Enemy): number => (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      near.sort((a, b) => Number(hasStatus(a, 'burn')) - Number(hasStatus(b, 'burn')) || d2(a) - d2(b));
      const power = clamp(ev.maxHp * 0.05, lv(ctx, 4), lv(ctx, 30));
      const n = Math.min(near.length, 1 + ctx.level);
      for (let i = 0; i < n; i++) {
        const e = near[i];
        ctx.applyStatus(e, { id: 'burn', power, duration: 3 });
        ctx.fx('spark', x, y, { a: Math.atan2(e.y - y, e.x - x), n: 3, c: P.wisp });
        ctx.fx('ember', e.x, e.y, { n: 4, c: P.wisp });
      }
    },
  },
});
