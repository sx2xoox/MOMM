import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { capped } from '../weapons/_lib';
import { ar } from './_lib';

const DELAY = 0.8;
const RADIUS = 70;
const SHARE = 0.35;
const QUEUE = 80;
const MERGE = 40;
/** 천둥은 꽹과리다(사물놀이에서 꽹과리가 천둥, 장구가 비) */
const THUNDER = 'kk_gaeng';

interface Thunder {
  x: number;
  y: number;
  d: number;
  at: number;
}

/**
 * 비광 (cards.md §7). 광. 내 타격(연장 · 재주)마다 0.8초 뒤 그 자리에 천둥이 친다: 둘레 70에 그 피해의 35%(raw 벼락 피해).
 * 규칙이 바뀌는 곳: 한 마리만 치던 연장도 전부 범위 피해를 얻는다. 번개가 먼저, 천둥이 나중이다.
 * 기다리는 천둥은 mem.q 에 80개까지. 꽉 차면 40 안의 가장 가까운 천둥에 피해를 더한다. 천둥 소리는 1초에 8번까지.
 */
export default defineCard({
  id: 'bigwang',
  name: { ko: '비광' },
  desc: { ko: '내가 때린 자리마다 천둥이 뒤따라 친다.' },
  detail: [{ ko: '내 타격마다 0.8초 뒤 그 자리에 천둥' }, { ko: '둘레 70에 그 피해의 35%' }],
  suit: 'shock',
  rank: 'gwang',
  icon: { motif: 'stormcloud', variant: 1, tint: P.violet },
  unlock: 'ach.bamjigi',
  hooks: {
    onHit(ctx, ev) {
      const d = ev.damage * SHARE;
      if (!(d > 0)) return;
      const m = ctx.mem as { q?: Thunder[] };
      const q = (m.q ??= []);
      if (q.length < QUEUE) {
        q.push({ x: ev.x, y: ev.y, d, at: ctx.time + DELAY });
        return;
      }
      let near: Thunder | null = null;
      let nd = MERGE * MERGE;
      for (const s of q) {
        const dd = (s.x - ev.x) ** 2 + (s.y - ev.y) ** 2;
        if (dd <= nd) {
          nd = dd;
          near = s;
        }
      }
      if (near !== null) near.d += d;
    },
    onTick(ctx) {
      const q = (ctx.mem as { q?: Thunder[] }).q;
      // 늘 같은 지연으로 넣으니 앞의 것이 가장 먼저 친다
      if (q === undefined || q.length === 0 || (q[0]?.at ?? Infinity) > ctx.time + 1e-9) return;
      const r = ar(ctx, RADIUS);
      let k = 0;
      while (k < q.length && (q[k]?.at ?? Infinity) <= ctx.time + 1e-9) {
        const s = q[k++];
        if (s === undefined) break;
        ctx.hitCircle(s.x, s.y, r, { damage: s.d, element: 'shock', raw: true });
        ctx.fx('ring', s.x, s.y, { s: r, c: P.violet });
        if (capped(ctx, 'snd', 8)) ctx.fx('sfx', s.x, s.y, { str: THUNDER });
      }
      q.splice(0, k);
    },
  },
});
