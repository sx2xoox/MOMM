import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 홰치는 시간(울음의 전조)과 그동안 날개를 치는 횟수 */
const FLAP_TIME = 0.8;
const FLAPS = 3;

/**
 * 홰치기. 날아다니며 거리를 재다가 홰를 치고 운다. 전조 0.8초 동안 날개를 크게 세 번 치고(깃이 날린다),
 * 4.2초면 울음이 다 찬다. 날아서 자작나무를 넘는다. 호위가 앞을 막고 있을 때가 가장 고약하다.
 * e.data: hw_flap 이번 전조에 친 날개 수.
 */
export default defineEnemy({
  id: 'hwaechigi',
  name: { ko: '홰치기' },
  blurb: { ko: '홰를 치고 나서 운다. 순서는 꼭 지킨다.' },
  lore: [{ ko: '계림의 흰 닭이 울던 가지를 탐낸다.' }, { ko: '자리가 나지 않아 옆 가지에서 운다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 34,
    palette: { body: P.white, tail: P.white },
    comb: 'crown',
    wattle: true,
    tail: 'long',
    eye: 'closed',
    beak: 'long',
    pattern: 'solid',
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.5,
  },
  hp: 32,
  speed: 90,
  radius: 13,
  mass: 0.8,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 340, max: 480, strafe: true },
  attacks: [
    // 화면 밖에서 울기 시작하지 않게 620 안에서만 운다
    { kind: 'crow', cooldown: 7, warmup: 2, range: [0, 620], windup: FLAP_TIME, charge: 4.2, radius: 320, damage: 18, buff: 0.4 },
  ],
  flying: true,
  onTick(e, ctx) {
    const d = e.data;
    if (e.anim !== 'windup') {
      d.hw_flap = 0;
      return;
    }
    const done = d.hw_flap ?? 0;
    if (done >= FLAPS || e.animT < done * (FLAP_TIME / FLAPS)) return;
    d.hw_flap = done + 1;
    ctx.fx('feathers', e.x, e.y - 10, { n: 3, c: P.white });
    ctx.fx('dust', e.x, e.y, { s: 0.6 });
  },
});
