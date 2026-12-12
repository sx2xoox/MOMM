import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { flockWatch, free, sinceLost } from './_flock';

/** 기절이 풀린 뒤 달아나는 시간. 엔진의 기절 0.8초와 합쳐 대장이 쓰러진 때부터 3초다 */
const FLEE_FOR = 2.2;

/** 병아리. 떼로 몰려든다. 대장을 잃으면 잠깐 달아난다. 무리 없이 나온 병아리는 달아나지 않는다. */
export default defineEnemy({
  id: 'byeongari',
  name: { ko: '병아리' },
  blurb: { ko: '혼자서는 아무것도 아니다. 혼자 오는 일이 없다.' },
  lore: [{ ko: '어미 뒤를 따라 걷는 것 말고는 배운 게 없다.' }, { ko: '어미가 쓰러지면 그것마저 잊는다.' }],
  tier: 'fodder',
  look: {
    body: 'chick',
    size: 16,
    palette: { body: P.henCream, beak: P.persimmon, leg: P.leg },
    comb: 'none',
    tail: 'none',
    eye: 'dot',
    beak: 'short',
    pattern: 'solid',
    gait: 1,
  },
  hp: 9,
  speed: 104,
  radius: 8,
  mass: 0.4,
  touch: 6,
  xp: 1,
  move: { kind: 'swarm', jitter: 0.6 },
  noLeader: true,
  onTick(e, ctx) {
    // 겁쟁이: 대장을 잃은 걸 안 때(기절이 풀리는 틱)부터 2.2초 달아났다가 다시 몰려든다 (끝까지 달아나면 섬멸이 술래잡기가 된다)
    if (flockWatch(e, ctx) === 'lost') ctx.fx('feathers', e.x, e.y, { n: 2 });
    if (sinceLost(e, ctx) < FLEE_FOR && free(e)) {
      const t = ctx.target(e);
      if (t !== null) ctx.moveAway(e, t.x, t.y, 1.3);
    }
  },
});
