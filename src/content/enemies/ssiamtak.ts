import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 씨암탉. 느리게 다가오며 병아리를 셋씩 불러낸다(살아 있는 것은 아홉까지).
 * 부른 병아리는 씨암탉의 무리에 들어서, 씨암탉이 쓰러지면 한꺼번에 흩어진다. 큰 것을 먼저 잡을 값이 여기서 나온다.
 */
export default defineEnemy({
  id: 'ssiamtak',
  name: { ko: '씨암탉' },
  blurb: { ko: '사위가 와도 못 잡았다. 그래서 이만큼 컸다.' },
  lore: [{ ko: '날개 밑에 병아리가 몇인지 본인도 모른다.' }, { ko: '부르면 나온다. 부를 때마다 나온다.' }],
  tier: 'heavy',
  look: {
    body: 'fat',
    size: 44,
    palette: { body: P.henBrown, mark: P.henRust },
    comb: 'droop',
    wattle: true,
    tail: 'stub',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'barred',
    gait: 0,
  },
  hp: 110,
  speed: 44,
  radius: 22,
  mass: 3,
  touch: 12,
  xp: 7,
  move: { kind: 'chase' },
  attacks: [
    // 꼬꼬댁: 부른 병아리는 엔진이 부른 닭의 무리에 넣는다
    { kind: 'summon', enemy: 'byeongari', count: 3, max: 9, cooldown: 7, warmup: 2, windup: 0.8, recover: 0.5 },
  ],
});
