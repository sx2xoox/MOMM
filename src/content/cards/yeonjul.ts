import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 연줄 (cards.md §11). 장마다 꿰뚫기 +1, 탄 속도 +8%. 서릿발의 얼음 조각도 스탯을 타서 함께 꿰뚫는다. */
export default defineCard({
  id: 'yeonjul',
  name: { ko: '연줄' },
  desc: { ko: '쏜 것이 닭을 하나 더 꿰뚫는다.' },
  detail: [{ ko: '장마다 꿰뚫는 수 +1' }, { ko: '날아가는 속도 +8%' }],
  suit: 'wind',
  rank: 'tti',
  icon: { motif: 'kite', variant: 0, tint: P.jade },
  mods: (n) => [
    { stat: 'pierce', add: n },
    { stat: 'projSpeed', pct: 0.08 * n },
  ],
});
