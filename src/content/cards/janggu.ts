import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { capped } from '../weapons/_lib';

const EVERY = 4;

/**
 * 장구 (cards.md §7). 연장의 네 번째 타격마다 벼락이 실린다: 그 타격의 피해 +50%(장마다 +50%)와 감전(세기 0.4, 3번, 4초).
 * 세는 것은 타격이다(발사는 세지 않는다). 탄 · 휘두르기 · 장판 연장이 같은 식으로 돌고, 여러 알이 퍼지는 연장은 알마다 센다.
 * 평균으로는 연장 피해 +12.5% × 장수다. 값은 박자에 있다: 넷째 타격을 대장닭에게 맞추는 사람이 더 번다.
 * 세는 수는 길목마다 처음부터. 상태이상만 거는 손짓(피해 0)은 타격이 아니라 세지 않는다.
 */
export default defineCard({
  id: 'janggu',
  name: { ko: '장구' },
  desc: { ko: '연장의 네 번째 타격마다 벼락이 실린다.' },
  detail: [{ ko: '그 타격의 피해 +50%' }, { ko: '맞은 닭은 감전된다' }, { ko: '장마다 피해 +50%' }],
  suit: 'shock',
  rank: 'tti',
  icon: { motif: 'janggu', variant: 1, tint: P.violet },
  hooks: {
    modifyHit(ctx, spec, target) {
      if (spec.source?.kind !== 'weapon' || !(spec.damage > 0)) return;
      const m = ctx.mem as { k?: number };
      m.k = (m.k ?? 0) + 1;
      if (m.k % EVERY !== 0) return;
      spec.damage *= 1 + 0.5 * ctx.level;
      // 연장이 넘긴 목록은 다른 타격과 함께 쓰는 것일 수 있다: 고치지 않고 새로 만든다
      spec.status = [...(spec.status ?? []), { id: 'shock', power: 0.4, stacks: 3, duration: 4 }];
      ctx.fx('spark', target.x, target.y, { c: P.violet, n: 8 });
      // 덩: 궁편과 채편을 함께 친다
      if (capped(ctx, 'snd', 6)) {
        ctx.fx('sfx', target.x, target.y, { str: 'jg_kung' });
        ctx.fx('sfx', target.x, target.y, { str: 'jg_deok' });
      }
    },
  },
});
