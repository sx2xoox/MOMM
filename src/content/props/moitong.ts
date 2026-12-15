import { defineProp } from '@/sim/registry';

/**
 * 모이통. 길과 탄을 막는다. 부수면 낟알 묶음이 하나는 꼭 나오고, 둘째 · 셋째 묶음은 따로 굴린다.
 * 초경에서 "부술 만한 것"을 가르치는 소품이다.
 */
export default defineProp({
  id: 'moitong',
  name: { ko: '모이통' },
  rig: 'moitong',
  rect: { w: 56, h: 24 },
  solid: true,
  hp: 40,
  drop: [
    { kind: 'xp', chance: 1, value: 5 },
    { kind: 'xp', chance: 0.7, value: 5 },
    { kind: 'xp', chance: 0.4, value: 5 },
  ],
});
