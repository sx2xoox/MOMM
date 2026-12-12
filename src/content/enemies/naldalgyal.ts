import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 날달걀. 떼로 굴러온다. 치는 것은 없고 닿는 몸뿐이다.
 * 깨지면 그 자리에 노른자가 2.5초 남아 발을 묶는다(피해 없음). 발밑에서 깰수록 손해이고, 멀리서 깨면 아무 일도 아니다.
 */
export default defineEnemy({
  id: 'naldalgyal',
  name: { ko: '날달걀' },
  blurb: { ko: '굴러온다. 깨지면 바닥이 미끄럽다.' },
  lore: [{ ko: '다리가 먼저 났다. 나머지는 아직이다.' }, { ko: '깨져도 아까워하는 닭이 없다. 많으니까.' }],
  tier: 'fodder',
  look: {
    body: 'egg',
    size: 18,
    palette: { body: P.henWhite },
    comb: 'none',
    tail: 'none',
    eye: 'dot',
    beak: 'none',
    pattern: 'solid',
    gait: 1,
  },
  hp: 10,
  speed: 98,
  radius: 9,
  mass: 0.5,
  touch: 6,
  xp: 1,
  move: { kind: 'swarm', jitter: 0.4 },
  noLeader: true,
  onDeath(e, ctx) {
    // 노른자 자리: 피해 없이 발만 묶는다
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: 36 },
      visual: 'web',
      color: P.dawn,
      delay: 0.45,
      duration: 2.5,
      damage: 0,
      slow: 0.35,
    });
  },
});
