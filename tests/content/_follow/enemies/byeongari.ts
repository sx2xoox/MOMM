import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 병아리. 씨암탉의 알에서 깬다. 혼자서는 아무것도 아니다. 혼자 오는 일이 없다. */
export default defineEnemy({
  id: 'follow-byeongari',
  name: { ko: '병아리' },
  blurb: { ko: '깨자마자 달려든다. 어디로 가는지는 모른다.' },
  tier: 'fodder',
  look: {
    body: 'chick',
    size: 16,
    palette: { body: P.chick },
    eye: 'angry',
    beak: 'short',
    gait: 0.9,
  },
  hp: 10,
  speed: 105,
  radius: 8,
  touch: 0,
  xp: 1,
  move: { kind: 'swarm', jitter: 0.4 },
  attacks: [{ kind: 'slam', cooldown: 1.6, warmup: 0.6, windup: 0.4, radius: 26, damage: 5, recover: 0.3 }],
});
