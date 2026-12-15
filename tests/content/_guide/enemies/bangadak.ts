import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 방아닭. 다가와 제자리에서 방아를 찧는다. 몸으로는 밀지 않는다. 전조 원이 보이면 비켜서면 된다. */
export default defineEnemy({
  id: 'guide-bangadak',
  name: { ko: '방아닭' },
  blurb: { ko: '하루 종일 방아만 찧는다. 무엇을 찧든 상관없다.' },
  lore: [{ ko: '방앗간에서 쫓겨난 뒤로 버릇만 남았다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 30,
    palette: { body: P.henBrown, wing: P.henRust, mark: P.henCream },
    comb: 'single',
    eye: 'angry',
    beak: 'long',
    pattern: 'speckled',
    gait: 0.4,
  },
  hp: 40,
  speed: 66,
  radius: 15,
  touch: 0,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [{ kind: 'slam', cooldown: 2.6, warmup: 0.8, windup: 0.6, radius: 70, damage: 12, recover: 0.5 }],
});
