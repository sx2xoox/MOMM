import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 공산명월 (cards.md §10 · §2). 훅은 없다. 달 도우미(cards/_lib 의 moonPhase · moonBright · fullMoon)가
 * 이 패를 쥐었는지 보고 달을 멈춘다: 차오름은 늘 1, 밝음은 늘 참, 보름 사건은 길목 시간 12초마다.
 * 그래서 송편은 늘 가득, 달맞이는 늘 두 번, 옥토끼와 삼팔광땡은 두 배로 자주 온다.
 */
export default defineCard({
  id: 'gongsanmyeongwol',
  name: { ko: '공산명월' },
  desc: { ko: '달이 기울지 않는다. 늘 보름이다.' },
  detail: [{ ko: '보름을 따지는 패와 족보가 늘 켜진다' }, { ko: '보름마다 오는 일은 12초마다 온다' }, { ko: '재주 피해 +25%, 범위 +15%' }],
  suit: 'moon',
  rank: 'gwang',
  // 화투 팔월: 민둥산 위의 보름달
  icon: { motif: 'fullmoon', variant: 2, tint: P.moon },
  mods: () => [
    { stat: 'skillPower', pct: 0.25 },
    { stat: 'area', pct: 0.15 },
  ],
});
