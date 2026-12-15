import { enemyEvery } from '@/content/_lib/clock';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { flockWatch, free } from './_flock';

/** 대장을 잃은 뒤 달려드는 시간과 빠르기(정의 속도의 배율) */
const RUN = Object.freeze({ time: 5, speed: 2, emberEvery: 0.2 });

/**
 * 순장닭. 평소에는 멀찍이 둘러서 있고 닿아도 다치지 않는다. 밤손님이 제 발로 들어와야 터진다.
 * 대장이 쓰러지면(무리가 굳었다 풀리는 때) 5초 동안 달려든다. 터지기는 새 대장이 설 때쯤부터 나간다.
 * 무리 없이 나온 순장닭은 처음부터 달려든다.
 */
export default defineEnemy({
  id: 'sunjangdak',
  name: { ko: '순장닭' },
  blurb: { ko: '대장이 가면 따라간다. 혼자 가지는 않는다.' },
  lore: [{ ko: '평소에는 멀찍이 둘러서 있기만 한다.' }, { ko: '대장이 쓰러지면 등에 진 것에 불을 붙인다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 28,
    palette: { body: P.henWhite },
    comb: 'single',
    tail: 'stub',
    eye: 'closed',
    beak: 'short',
    pattern: 'solid',
    extras: [
      { kind: 'bomb', color: P.cinnabar, amount: 0.8 },
      { kind: 'bandana', color: P.white },
    ],
    gait: 0.5,
  },
  hp: 24,
  speed: 88,
  radius: 12,
  mass: 0.9,
  touch: 0,
  xp: 3,
  move: { kind: 'orbit', radius: 320 },
  attacks: [
    {
      kind: 'burst',
      cooldown: 1,
      range: [0, 64],
      windup: 0.35,
      fuse: 0.6,
      radius: 92,
      damage: 20,
      status: [{ id: 'burn', power: 4, duration: 3 }],
    },
  ],
  noLeader: true,
  resist: { fire: 0.6 },
  onTick(e, ctx) {
    const d = e.data;
    const now = ctx.time;
    const first = d.fw_lid === undefined;
    const news = flockWatch(e, ctx);
    // 대장이 사라졌다(처음부터 대장이 없던 무리도 같다): 등에 진 것에 불을 붙인다
    if (news === 'lost' || (first && news === 'none')) {
      d.sj_until = now + RUN.time;
      ctx.fx('ring', e.x, e.y, { c: P.vermilion, s: 30 });
    }
    const running = e.flockId < 0 || now < (d.sj_until ?? -1);
    if (!running || !free(e)) return;
    const t = ctx.target(e);
    if (t === null) return;
    ctx.moveToward(e, t.x, t.y, RUN.speed);
    if (enemyEvery(e, ctx, 'sunjangdak', RUN.emberEvery)) ctx.fx('ember', e.x, e.y, { n: 2, c: P.vermilion });
  },
});
