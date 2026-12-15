import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 개평 (cards.md §12). 다시 뽑기 +1(장마다). 판 진행 층은 남은 횟수를 "스탯 − 이번 판에 쓴 횟수"로 센다(run.rerollsLeft),
 * 그래서 얻는 즉시 한 번 더 뽑을 수 있다.
 */
export default defineCard({
  id: 'gaepyeong',
  name: { ko: '개평' },
  desc: { ko: '다시 뽑기가 는다.' },
  detail: [{ ko: '장마다 다시 뽑기 +1' }],
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'coin', variant: 0, tint: P.gardenia },
  mods: (n) => [{ stat: 'rerolls', add: n }],
});
