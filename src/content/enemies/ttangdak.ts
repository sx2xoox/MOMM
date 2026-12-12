import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 땅닭. 땅속으로 다가와(흙 두둑만 움직인다) 발밑에서 솟는다. 솟기 전 0.6초 동안 발밑에 반지름 64 의 원이 뜬다.
 * 솟은 뒤 1.6초는 땅 위에 서서 숨을 고른다. 잡을 틈이다. 두둑일 때도 피해는 그대로 받는다.
 * 날짐승(flying)으로 둔 것은 땅 밑으로 지나간다는 뜻이다: 소품을 돌아가지 않는다.
 */
export default defineEnemy({
  id: 'ttangdak',
  name: { ko: '땅닭' },
  blurb: { ko: '땅속으로 온다. 솟기 전에 흙이 들썩인다.' },
  lore: [{ ko: '알을 묻을 자리를 파다가 버릇이 됐다.' }, { ko: '솟고 나면 한동안 숨을 고른다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 28,
    palette: { body: P.henBrown, mark: P.inkSoft },
    comb: 'droop',
    tail: 'stub',
    eye: 'crazed',
    beak: 'long',
    pattern: 'patchy',
    gait: 0.6,
  },
  hp: 32,
  speed: 124,
  radius: 13,
  mass: 1,
  touch: 8,
  xp: 3,
  move: { kind: 'chase' },
  flying: true,
  // 솟기
  attacks: [{ kind: 'slam', cooldown: 4, range: [0, 70], windup: 0.6, radius: 64, damage: 13, recover: 1.6 }],
  onTick(e, ctx) {
    // 엔진은 날짐승이 움직이면 fly 로 둔다. 땅닭은 날지 않고 땅을 판다
    if (e.anim === 'fly') ctx.setAnim(e, 'burrow');
  },
});
