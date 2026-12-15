import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { clamp } from './_lib';

/** 두 번 굴려 하나라도 나올 확률 */
const twice = (p: number): number => 1 - (1 - p) ** 2;

/**
 * 쌍륙 (cards.md §12). 확률을 두 번 굴려 좋은 쪽을 쓴다.
 * - 치명타: 다른 패가 modifyHit 에서 치명타 확률을 다 더한 뒤(modifyLast) 남은 확률 c 를 1 − (1 − c)² 로 올린다. 5% → 9.75%, 50% → 75%.
 * - 상태이상: 확률이 1 보다 작은 항목만 새 배열에 옮겨 같은 식으로 올린다(엔진이 statusChance 를 더하니 그만큼 빼 둔다). 원본은 고치지 않는다.
 * - 패가 스스로 굴리는 확률은 _lib.roll 이 이 패를 보고 두 번 굴린다.
 * 흘리기(evade)와 패 고르기(luck)는 그대로다.
 */
export default defineCard({
  id: 'ssangnyuk',
  name: { ko: '쌍륙' },
  desc: { ko: '확률은 전부 두 번 굴려 좋은 쪽을 쓴다.' },
  detail: [{ ko: '치명타, 상태이상, 패의 확률에 듣는다' }, { ko: '공격을 흘릴 확률은 그대로다' }, { ko: '패를 고를 때도 그대로다' }],
  suit: 'luck',
  rank: 'gwang',
  icon: { motif: 'knot', variant: 1, tint: P.gardenia },
  unlock: 'ach.paeyoksim',
  modifyLast: true,
  hooks: {
    modifyHit(ctx, spec) {
      const add = spec.critAdd ?? 0;
      const c = clamp(ctx.stat('critChance') + add, 0, 1);
      spec.critAdd = add + c * (1 - c);
      const list = spec.status;
      if (list === undefined || !list.some((s) => s.chance !== undefined && s.chance < 1)) return;
      const sc = ctx.stat('statusChance');
      spec.status = list.map((s): StatusApply => {
        if (s.chance === undefined || s.chance >= 1) return s;
        return { ...s, chance: twice(clamp(s.chance + sc, 0, 1)) - sc };
      });
    },
  },
});
