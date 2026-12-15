import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 민얼굴. 떠다니며 거리를 재다가 운다(곡). 날짐승이라 석순과 알 더미를 넘어 다녀 구석에 몰리지 않는다.
 * 넋이라 몸으로 맞는 것은 조금 덜 받고, 달빛에는 약하다. 삼경의 울음 끊기 길목에 선다.
 */
export default defineEnemy({
  id: 'mineolgul',
  name: { ko: '민얼굴' },
  blurb: { ko: '부리가 없다. 그런데 운다.' },
  lore: [{ ko: '달걀귀신의 먼 친척이다. 얼굴은 집안 내력이다.' }, { ko: '곡을 하러 왔다가 눌러앉았다는 말도 있다.' }],
  tier: 'grunt',
  look: {
    body: 'ghost',
    size: 30,
    palette: { body: P.henWhite },
    comb: 'none',
    tail: 'none',
    eye: 'none',
    beak: 'none',
    pattern: 'solid',
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0,
  },
  hp: 30,
  speed: 62,
  radius: 13,
  mass: 0.6,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 300, max: 440 },
  flying: true,
  resist: { phys: 0.85, moon: 1.3 },
  // 곡. range: 화면 밖에서 울기 시작하지 않게 한다
  attacks: [{ kind: 'crow', cooldown: 8.5, warmup: 2, range: [0, 620], windup: 0.6, charge: 5.2, radius: 300, damage: 16, buff: 0.3 }],
});
