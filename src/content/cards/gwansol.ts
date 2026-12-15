import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 관솔 (cards.md §5). 불 피해가 는다. 맞힌 피해에서 세기를 얻는 화상(불똥)도 이 덕을 같이 본다 */
export default defineCard({
  id: 'gwansol',
  name: { ko: '관솔' },
  desc: { ko: '불 피해가 는다.' },
  detail: [{ ko: '장마다 불 피해 +10%' }],
  suit: 'fire',
  rank: 'pi',
  icon: { motif: 'torch', tint: P.wisp },
  mods: (stacks) => [{ stat: 'dmgFire', pct: 0.1 * stacks }],
});
