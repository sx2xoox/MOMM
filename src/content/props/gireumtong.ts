import { defineProp } from '@/sim/registry';

/**
 * 기름통. 길과 탄을 막다가 부서지면 터진다.
 * 둘레의 닭은 곧바로 불에 맞아 타고, 밤손님에게는 0.45초 전조 원이 찬 뒤에 들어간다.
 * 터진 자리에는 불이 3초 남는다. 터짐이 닿는 옆 기름통은 따라 터진다(엔진의 이어 터짐).
 * 남은 불은 밤손님도 닭도 데인다(닭은 틱마다 6, burst.zone.enemyDamage). 터짐에 맞은 닭은 화상으로 3초 동안 탄다.
 */
export default defineProp({
  id: 'gireumtong',
  name: { ko: '기름통' },
  rig: 'gireumtong',
  r: 16,
  solid: true,
  hp: 14,
  burst: {
    radius: 110,
    enemyDamage: 60,
    playerDamage: 14,
    element: 'fire',
    status: [{ id: 'burn', power: 4, duration: 3 }],
    zone: {
      shape: { kind: 'circle', r: 80 },
      visual: 'fire',
      delay: 0.45,
      duration: 3,
      tick: 0.5,
      damage: 4,
      element: 'fire',
      enemyDamage: 6,
    },
  },
});
