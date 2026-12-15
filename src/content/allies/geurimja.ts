import { defineAlly } from '@/sim/registry';

/** 여우가 회피하며 떠난 자리에 서 있는 시간(초). 부르는 쪽(characters/yeou)도 이 값을 준다 */
export const CLONE_LIFE = 1.5;

/**
 * 그림자 분신 (여우의 회피). 떠난 자리에 잠깐 서서 둘레 닭의 눈길을 끈다. 닭은 분신을 쫀다.
 * 체력이 없어 맞지 않고, 몸으로 막지도 않는다. 하는 일은 서 있는 것뿐이다.
 * 숨바꼭질의 분신(sumeunbunsin)이 이 그림을 빌린다. 하는 일이 달라 id 가 따로다(arsenal §7).
 */
export default defineAlly({
  id: 'geurimja',
  name: { ko: '그림자 분신' },
  rig: 'geurimja',
  radius: 12,
  life: CLONE_LIFE,
  taunt: true,
  brain() {
    // 서 있기만 한다. 눈길은 엔진이 taunt 로 끈다
  },
});
