import { defineProp } from '@/sim/registry';

/**
 * 기름통. 길과 탄을 막다가 부서지면 터진다.
 * 둘레의 닭은 곧바로 불에 맞아 타고, 밤손님에게는 0.45초 전조 원이 찬 뒤에 들어간다.
 * 터진 자리에는 불이 3초 남는다. 터짐이 닿는 옆 기름통은 따라 터진다(엔진의 이어 터짐).
 * 불은 닭의 장판이라 밤손님만 데인다. 설계서의 불 장판 "닭 피해 6" 은 burst.zone 이 닭을 치지 못해 뺐고,
 * 그 대신 터짐에 맞은 닭이 화상으로 3초 동안 탄다.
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
    },
  },
});
