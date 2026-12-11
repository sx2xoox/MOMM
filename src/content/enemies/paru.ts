import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 친 북의 수. 머리 위에 숫자로 뜬다(headNumber) */
const N = 'paru_n';
/** 이만큼 치면 파루다 */
const LAST = 33;

/** 머리 위에 친 수를 띄운다. 27 을 넘으면 크게 */
function count(e: Enemy, ctx: EnemyCtx, n: number): void {
  ctx.fx('text', e.x, e.y - e.def.look.size - 8, { str: String(n), c: P.dawn, s: n > 27 ? 1.6 : 1 });
}

/**
 * 북. 0.45초 간격으로 세 번 친다. 칠 때마다 옥수수알 고리(짝수 번째는 π/12 돌린다).
 * 서른셋째 북에는 고리 대신 파루: 제자리 원 440 이 2.2초 뒤 터진다. 그동안 서 있는다. 그 안에 잡으면 파루는 없다.
 * 북 한 번에 1.4초, 재사용 2.6초라 서른세 번까지 45초쯤 걸린다.
 * 파루의 장판은 dawnHot 이 아니라서 둘레의 뒷소리가 받아 운다.
 */
function* drum(e: Enemy, ctx: EnemyCtx): Script {
  let n = e.data[N] ?? 0;
  for (let i = 0; i < 3; i++) {
    n += 1;
    e.data[N] = n;
    if (n >= LAST) {
      ctx.zone(e, { x: e.x, y: e.y, shape: { kind: 'circle', r: 440 }, visual: 'dawn', color: P.dawn, delay: 2.2, duration: 0, damage: 22 });
      ctx.fx('flash', e.x, e.y, { c: P.dawn, s: 0.3 });
      count(e, ctx, n);
      e.data[N] = 0;
      const end = ctx.time + 2.2;
      while (ctx.time < end - 1e-6) {
        ctx.stop(e);
        yield 0;
      }
      return;
    }
    const turn = n % 2 === 0 ? Math.PI / 12 : 0;
    ctx.pattern(e, { shape: 'ring', proj: 'eb.kernel', count: 12, speed: 170, damage: 7, range: 560, angle: ctx.aim(e) + turn });
    ctx.fx('ring', e.x, e.y, { c: P.dawn, s: 40 });
    if (i < 2) yield 0.45;
  }
  count(e, ctx, n);
}

/** 파루. 오경의 사냥감. 북을 서른세 번 치기 전에 잡는다. 친 수가 머리 위에 뜬다. */
export default defineEnemy({
  id: 'paru',
  name: { ko: '파루' },
  blurb: { ko: '서른세 번 치면 밤이 끝난다. 세고 있다.' },
  lore: [{ ko: '오경 삼점에 치는 북이다. 통금이 풀린다.' }, { ko: '밤손님에게는 문이 닫히는 소리다.' }],
  tier: 'elite',
  look: {
    body: 'fat',
    size: 60,
    palette: { body: P.henBrown, mark: P.henRust },
    comb: 'rose',
    wattle: true,
    tail: 'fan',
    eye: 'closed',
    beak: 'short',
    pattern: 'barred',
    extras: [
      { kind: 'drum', color: P.cinnabar, amount: 1 },
      { kind: 'bandana', color: P.white },
    ],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.2,
  },
  hp: 540,
  speed: 46,
  radius: 26,
  mass: 5,
  touch: 12,
  xp: 40,
  move: { kind: 'keepRange', min: 280, max: 420 },
  headNumber: N,
  attacks: [
    // 북 (글로 읽는 공격)
    { kind: 'script', cooldown: 2.6, warmup: 1.5, range: [0, 620], windup: 0.5, recover: 0.3, weight: 3, run: drum },
    // 소리꾼 부르기
    { kind: 'summon', enemy: 'dwitsori', count: 3, max: 6, cooldown: 12, warmup: 4, windup: 0.6, recover: 0.4 },
    // 북채
    {
      kind: 'shoot',
      cooldown: 4,
      range: [220, 520],
      windup: 0.5,
      recover: 0.3,
      pattern: { shape: 'aimed', proj: 'eb.bone', count: 2, spread: 0.2, speed: 260, damage: 9 },
    },
  ],
});
