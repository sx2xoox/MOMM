import { angleDiff } from '@/core/math';
import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { Enemy } from '@/sim/types';

const EVERY = 0.25;
const RANGE = 300;
const HALF = Math.PI / 4;
const PUSH = 110;
const MAX = 24;
/** 잎이 앞으로 흘러가 보이게, 0.25초마다 이 거리들을 돌아가며 뿌린다 */
const DRIFT = [90, 170, 250];

/**
 * 풍백 (cards.md §11). 0.25초마다 겨눈 쪽 부채꼴(±45°) 300 안의 닭을 가까운 순으로 24마리까지 겨눈 쪽으로 민다(110 × 밀어내는 힘).
 * 밀치기는 닭 무게로 나뉘고 엔진이 잦아들게 한다. 우두머리는 밀지 않는다. 겨누는 쪽이 곧 벽이다.
 */
export default defineCard({
  id: 'pungbaek',
  name: { ko: '풍백' },
  desc: { ko: '겨눈 쪽으로 늘 맞바람이 분다.' },
  detail: [{ ko: '앞쪽 300 안의 닭이 계속 밀려난다' }, { ko: '무거운 닭은 덜 밀린다' }, { ko: '우두머리는 밀리지 않는다' }],
  suit: 'wind',
  rank: 'gwang',
  icon: { motif: 'gust', variant: 1, tint: P.jade },
  unlock: 'ach.ogyeong',
  hooks: {
    onTick(ctx) {
      if (!ctx.every('w', EVERY)) return;
      const pl = ctx.player;
      if (!pl.alive || pl.downed) return;
      const a = pl.aim;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const near: Array<{ e: Enemy; d: number }> = [];
      for (const e of ctx.enemiesIn(pl.x, pl.y, RANGE)) {
        if (e.dead || e.boss !== null) continue;
        const dx = e.x - pl.x;
        const dy = e.y - pl.y;
        const d = Math.hypot(dx, dy);
        if (d > 1e-3 && Math.abs(angleDiff(a, Math.atan2(dy, dx))) > HALF) continue;
        near.push({ e, d });
      }
      near.sort((p, q) => p.d - q.d);
      const force = PUSH * ctx.stat('knockback');
      for (let i = 0; i < near.length && i < MAX; i++) ctx.knock(near[i]!.e, cx, cy, force);
      // 바람 줄기가 늘 보여야 규칙이 읽힌다: 닭이 없어도 부채꼴 안에 잎을 띄운다
      const m = ctx.mem as { k?: number };
      const k = (m.k = ((m.k ?? -1) + 1) % DRIFT.length);
      const r = DRIFT[k]!;
      const side = ((k % 2) * 2 - 1) * r * 0.25;
      ctx.fx('leaf', pl.x + cx * r - cy * side, pl.y + cy * r + cx * side, { n: 2, a, c: P.jade });
    },
  },
});
